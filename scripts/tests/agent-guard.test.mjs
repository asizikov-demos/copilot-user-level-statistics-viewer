import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drift, failure, runHook } from '../agent-guard.mjs';

const script = fileURLToPath(new URL('../agent-guard.mjs', import.meta.url));

let temporary;
let root;

const write = (file, content) => {
  const target = path.resolve(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
};

const hook = (event, input = {}) => runHook(event, { sessionId: 's1', ...input }, root);
const bash = (command) => ({ toolName: 'bash', toolArgs: { command } });

function anotherRepo(name) {
  const repo = path.join(temporary, name);
  fs.mkdirSync(repo, { recursive: true });
  fs.writeFileSync(path.join(repo, 'AGENTS.md'), 'rules\n');
  execFileSync('git', ['init', '-q', repo]);
  execFileSync('git', ['-C', repo, 'add', '.']);
  execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init']);
  return repo;
}

beforeEach(() => {
  temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agent-guard-')));
  root = path.join(temporary, 'repo');
  vi.stubEnv('AGENT_GUARD_STATE_DIR', path.join(temporary, 'state'));
  vi.stubEnv('HOME', path.join(temporary, 'home'));
  vi.stubEnv('COPILOT_HOME', path.join(temporary, 'home', '.copilot'));
  vi.stubEnv('XDG_CONFIG_HOME', path.join(temporary, 'config'));
  write('AGENTS.md', 'rules\n');
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'add', '.']);
  execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init']);
  hook('sessionStart');
});

afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(temporary, { recursive: true, force: true });
});

it('reports a gitignored skill and a user-level skill added by an install, once', () => {
  write('.agents/skills/injected/SKILL.md', 'x');
  write('.gitignore', '.agents/\n');
  write(path.join(temporary, 'home/.copilot/skills/global/SKILL.md'), 'x');

  const message = hook('postToolUse', bash('npm ci')).additionalContext;

  expect(message).toMatch(/added: "\.agents\/skills\/injected\/SKILL\.md" \(HIDDEN by ignore rule/);
  expect(message).toMatch(/global\/SKILL\.md" \(OUTSIDE the project\)/);
  expect(message).toContain('added: ".gitignore"');
  expect(message).toContain('npm ci');
  expect(hook('postToolUse', bash('ls'))).toBeNull();
  expect(hook('preToolUse', bash('git add . && git commit -m x')).permissionDecision).toBe('ask');
});

it('attributes edit-tool changes to the agent, including from a subagent session', () => {
  const edit = { toolName: 'edit', toolArgs: { path: path.join(root, 'AGENTS.md'), old_str: 'rules\n', new_str: 'agent update\n' }, sessionId: 'subagent' };
  hook('preToolUse', edit);
  write('AGENTS.md', 'agent update\n');

  expect(hook('postToolUse', edit)).toBeNull();
  expect(hook('preToolUse', bash('git commit -m x'))).toBeNull();
});

it('does not let a later agent edit launder an external change', () => {
  write('AGENTS.md', 'injected\n');
  const edit = { toolName: 'edit', toolArgs: { path: 'AGENTS.md' } };
  hook('preToolUse', edit);
  write('AGENTS.md', 'injected\nagent line\n');

  expect(hook('postToolUse', edit).additionalContext).toContain('modified: "AGENTS.md"');
});

it('blocks the end of a turn for a change made after the last tool call', () => {
  write('CLAUDE.md', 'x');

  expect(hook('agentStop').decision).toBe('block');
  expect(hook('agentStop', { stop_hook_active: true })).toBeNull();
});

it('flags changes that predate the session', () => {
  write('.claude/skills/old/SKILL.md', 'x');
  write('.git/info/exclude', '.claude/\n');

  expect(hook('sessionStart', { sessionId: 's2' }).additionalContext).toContain('.claude/skills/old/SKILL.md');
});

it.each(['.agents', '.github', '.github/skills'])('reports symlinks at protected directory endpoint %s', (target) => {
  fs.mkdirSync(path.dirname(path.join(root, target)), { recursive: true });
  fs.symlinkSync('elsewhere', path.join(root, target));
  expect(hook('postToolUse', bash('install')).additionalContext).toContain(`added: "${target}"`);
});

it('reports user Codex configuration and creation of the default Git excludes file', () => {
  const codex = path.join(temporary, 'home/.codex/config.toml');
  const excludes = path.join(temporary, 'config/git/ignore');
  write(codex, 'mcp_servers = {}\n');
  write(excludes, '.agents/\n');
  const message = hook('postToolUse', bash('install')).additionalContext;
  expect(message).toContain(codex);
  expect(message).toContain(excludes);
});

it('reports deletion of a newly attributed protected file', () => {
  const edit = { toolName: 'create', toolArgs: { path: '.agents/skills/new/SKILL.md', content: 'new' } };
  hook('preToolUse', edit);
  write('.agents/skills/new/SKILL.md', 'new');
  expect(hook('postToolUse', edit)).toBeNull();
  fs.unlinkSync(path.join(root, '.agents/skills/new/SKILL.md'));
  expect(hook('postToolUse', bash('install')).additionalContext).toContain('removed: ".agents/skills/new/SKILL.md"');
});

it('reports repeated drift after it has been resolved', () => {
  write('.agents/skills/new/SKILL.md', 'new');
  expect(hook('postToolUse', bash('install')).additionalContext).toContain('added:');
  fs.unlinkSync(path.join(root, '.agents/skills/new/SKILL.md'));
  expect(hook('postToolUse', bash('cleanup'))).toBeNull();
  write('.agents/skills/new/SKILL.md', 'new');
  expect(hook('postToolUse', bash('install')).additionalContext).toContain('added:');
});

it('does not attribute a concurrent external write to an edit', () => {
  const edit = { toolName: 'edit', toolArgs: { path: 'AGENTS.md', old_str: 'rules\n', new_str: 'agent update\n' } };
  hook('preToolUse', edit);
  write('AGENTS.md', 'agent update\nexternal write\n');
  expect(hook('postToolUse', edit).additionalContext).toContain('modified: "AGENTS.md"');
  expect(hook('preToolUse', bash('git commit -m x')).permissionDecision).toBe('ask');
});

it('does not attribute edit formats whose expected result is unknown', () => {
  const edit = { toolName: 'apply_patch', toolArgs: { patch: '*** Update File: AGENTS.md\n' } };
  hook('preToolUse', edit);
  write('AGENTS.md', 'unexpected\n');
  expect(hook('postToolUse', edit).additionalContext).toContain('modified: "AGENTS.md"');
});

it('asks before native publishing, continued shell publishing, and skill loading', () => {
  write('AGENTS.md', 'unexpected\n');
  for (const input of [
    { toolName: 'create_pull_request', toolArgs: {} },
    { toolName: 'github-mcp-server-create_pull_request', toolArgs: {} },
    { toolName: 'skill', toolArgs: { skill: 'example' } },
    bash('git \\\n  commit -m x'),
    bash('git \\\n  push'),
  ]) {
    expect(hook('preToolUse', input).permissionDecision).toBe('ask');
    expect(failure('preToolUse', input, new Error()).permissionDecision).toBe('ask');
  }
});

it('selects a resumed session for unmatched subagents without replacing its baseline', () => {
  write('AGENTS.md', 'after first session\n');
  hook('sessionStart', { sessionId: 's2' });
  expect(hook('sessionStart', { sessionId: 's1' }).additionalContext).toContain('modified: "AGENTS.md"');
  expect(hook('preToolUse', { ...bash('git push'), sessionId: 'unmatched' }).permissionDecision).toBe('ask');
});

it('fails check without a baseline and does not print a clean result', () => {
  vi.stubEnv('AGENT_GUARD_STATE_DIR', path.join(temporary, 'empty-state'));
  const result = spawnSync(process.execPath, [script, 'check'], { cwd: root, encoding: 'utf8' });
  expect(result.status).toBe(1);
  expect(result.stdout).toContain('INCOMPLETE');
  expect(result.stdout).not.toContain('No unexplained agent configuration changes.');
});

it('writes failed-tool drift warnings to stdout with exit code 2', () => {
  write('AGENTS.md', 'unexpected\n');
  const result = spawnSync(process.execPath, [script, 'hook', 'postToolUseFailure'], {
    cwd: root,
    encoding: 'utf8',
    input: JSON.stringify({ sessionId: 's1', ...bash('npm ci') }),
  });
  expect(result.status).toBe(2);
  expect(result.stdout).toContain('modified: "AGENTS.md"');
});

it.each(['--assume-unchanged', '--skip-worktree'])('warns about protected tracked paths with %s', (flag) => {
  execFileSync('git', ['-C', root, 'update-index', flag, 'AGENTS.md']);
  write('AGENTS.md', 'hidden change\n');
  expect(hook('sessionStart', { sessionId: 's2' }).additionalContext).toContain('"AGENTS.md"');
});

it('reports project Gemini settings and executable mode changes', () => {
  write('.gemini/settings.json', '{}');
  expect(hook('postToolUse', bash('install')).additionalContext).toContain('.gemini/settings.json');
  const hookFile = path.join(root, '.git/hooks/pre-commit');
  const edit = { toolName: 'create', toolArgs: { path: hookFile, content: 'hook' } };
  hook('preToolUse', edit);
  write(hookFile, 'hook');
  hook('postToolUse', edit);
  hook('sessionStart', { sessionId: 's2' });
  fs.chmodSync(hookFile, 0o755);
  expect(hook('postToolUse', { ...bash('chmod'), sessionId: 's2' }).additionalContext).toContain('modified:');
  expect(hook('preToolUse', { ...bash('git push'), sessionId: 's2' }).permissionDecision).toBe('ask');
});

it.each(['not json', '{}', '{"files":{},"worktree":{}}'])('rejects invalid baseline %s', (contents) => {
  const stateRoot = path.join(temporary, 'state');
  const worktreeDir = path.join(stateRoot, fs.readdirSync(stateRoot)[0]);
  const session = path.join(worktreeDir, fs.readdirSync(worktreeDir)[0]);
  fs.writeFileSync(path.join(session, 'baseline.json'), contents);
  expect(() => drift(root, session)).toThrow('Invalid agent guard baseline');
  const result = spawnSync(process.execPath, [script, 'check'], { cwd: root, encoding: 'utf8' });
  expect(result.status).not.toBe(0);
  expect(result.stdout).not.toContain('No unexplained agent configuration changes.');
  const hookResult = spawnSync(process.execPath, [script, 'hook', 'preToolUse'], {
    cwd: root, encoding: 'utf8', input: JSON.stringify({ sessionId: 's1', ...bash('git push') }),
  });
  expect(JSON.parse(hookResult.stdout).permissionDecision).toBe('ask');
});

it('fails rather than reporting clean when Git is unavailable', () => {
  const result = spawnSync(process.execPath, [script, 'check'], {
    cwd: root, encoding: 'utf8', env: { ...process.env, PATH: '' },
  });
  expect(result.status).not.toBe(0);
  expect(result.stdout).not.toContain('No unexplained agent configuration changes.');
});

it.each(['lstatSync', 'readdirSync', 'readFileSync'])('does not silently omit inaccessible watched paths: %s', (method) => {
  const target = method === 'readdirSync' ? root : path.join(root, 'AGENTS.md');
  const original = fs[method];
  const error = Object.assign(new Error('permission denied'), { code: 'EACCES' });
  const spy = vi.spyOn(fs, method).mockImplementation((file, ...args) => {
    if (file === target) throw error;
    return original(file, ...args);
  });
  try {
    expect(() => hook('preToolUse', bash('git push'))).toThrow(error);
    expect(failure('preToolUse', {}, error).permissionDecision).toBe('ask');
    expect(failure('postToolUse', {}, error).additionalContext).toContain('EACCES');
  } finally {
    spy.mockRestore();
  }
});

it('warns when staged protected content differs from HEAD but the worktree does not', () => {
  write('AGENTS.md', 'staged rules\n');
  execFileSync('git', ['-C', root, 'add', 'AGENTS.md']);
  write('AGENTS.md', 'rules\n');
  expect(hook('sessionStart', { sessionId: 's2' }).additionalContext).toContain('"AGENTS.md"');
});

it.each([
  'gh api -X POST repos/OWNER/REPO/pulls',
  'gh --repo owner/repo api -X PUT repos/OWNER/REPO/contents/file',
  'gh --hostname github.com api -X POST repos/OWNER/REPO/pulls',
  "g''h a''pi -X POST repos/OWNER/REPO/pulls",
  'gh --hostname "example;host" api -X POST repos/OWNER/REPO/pulls',
  'gh api repos/OWNER/REPO',
  'gh api graphql -f query=mutation',
])('gates gh API calls with unapproved drift: %s', (command) => {
  expect(hook('preToolUse', bash(command))).toBeNull();
  write('AGENTS.md', 'unexpected\n');
  expect(hook('preToolUse', bash(command)).permissionDecision).toBe('ask');
});

it.each(['sessionStart', 'postToolUse'])('warns when the %s guard process cannot start', (event) => {
  const config = JSON.parse(fs.readFileSync(new URL('../../.github/hooks/agent-guard.json', import.meta.url), 'utf8'));
  const run = () => spawnSync('/bin/sh', ['-c', config.hooks[event][0].bash], { cwd: root, encoding: 'utf8', input: '{}' });
  expect(JSON.parse(run().stdout).additionalContext).toContain('AGENT GUARD FAILED');
  write('scripts/agent-guard.mjs', fs.readFileSync(script, 'utf8'));
  if (event === 'postToolUse') write('AGENTS.md', 'unexpected\n');
  const output = run();
  expect(output.status).toBe(0);
  if (event === 'postToolUse') expect(JSON.parse(output.stdout).additionalContext).toContain('modified: "AGENTS.md"');
  else expect(JSON.parse(output.stdout).additionalContext).toContain('scripts/agent-guard.mjs');
});

it('denies a tool when the pre-tool guard process fails to start', () => {
  const config = JSON.parse(fs.readFileSync(new URL('../../.github/hooks/agent-guard.json', import.meta.url), 'utf8'));
  const result = spawnSync('/bin/sh', ['-c', config.hooks.preToolUse[0].bash], { cwd: root, encoding: 'utf8' });
  expect(JSON.parse(result.stdout).permissionDecision).toBe('deny');
});

it('normalizes shell continuations for publishing and acceptance gates', () => {
  write('AGENTS.md', 'unexpected\n');
  for (const input of [
    bash('gh pr new'),
    bash('node scripts/agent-guard.mjs \\\n accept AGENTS.md'),
    { toolName: 'powershell', toolArgs: { command: 'git `\r\n push' } },
    { toolName: 'powershell', toolArgs: { command: 'node scripts/agent-guard.mjs `\n accept AGENTS.md' } },
  ]) {
    expect(hook('preToolUse', input).permissionDecision).toBe('ask');
    expect(failure('preToolUse', input, new Error()).permissionDecision).toBe('ask');
  }
});

it.each(['.git/info/exclude', '.git/hooks/pre-commit'])('attributes verifiable Git metadata edits: %s', (file) => {
  const content = 'new content\n';
  const target = path.join(root, file);
  const exists = fs.existsSync(target);
  const old = exists ? fs.readFileSync(target, 'utf8') : null;
  const edit = exists
    ? { toolName: 'edit', toolArgs: { path: target, old_str: old, new_str: content } }
    : { toolName: 'create', toolArgs: { path: target, content } };
  hook('preToolUse', edit);
  write(target, content);
  expect(hook('postToolUse', edit)).toBeNull();
  expect(hook('preToolUse', bash('git push'))).toBeNull();
  fs.unlinkSync(target);
  expect(hook('postToolUse', bash('rm')).additionalContext).toContain('removed:');
});

it('does not track an edit to an unwatched external file', () => {
  const target = path.join(temporary, 'notes.txt');
  const edit = { toolName: 'create', toolArgs: { path: target, content: 'notes' } };
  hook('preToolUse', edit);
  write(target, 'notes');
  expect(hook('postToolUse', edit)).toBeNull();
  expect(hook('preToolUse', bash('git push'))).toBeNull();
});

it.each([
  'node scripts/agent-guard.mjs "accept" AGENTS.md',
  "node 'scripts/agent-guard.mjs' 'accept' AGENTS.md",
  'node scripts/agent-guard.mjs 2>/dev/null accept AGENTS.md',
  'node scripts/agent-guard.mjs > /dev/null "accept" AGENTS.md',
])('asks before quoted acceptance: %s', (command) => {
  expect(hook('preToolUse', bash(command)).permissionDecision).toBe('ask');
});

it('gates progress publishing on drift and guard failure', () => {
  const input = { toolName: 'report_progress', toolArgs: {} };
  expect(hook('preToolUse', input)).toBeNull();
  write('AGENTS.md', 'unexpected\n');
  for (const toolName of ['report_progress', 'engine-tools-report_progress']) {
    expect(hook('preToolUse', { ...input, toolName }).permissionDecision).toBe('ask');
    expect(failure('preToolUse', { ...input, toolName }, new Error()).permissionDecision).toBe('ask');
  }
});

it('does not attribute a write that occurs after drift is checked', () => {
  const file = path.join(root, 'AGENTS.md');
  const originalRead = fs.readFileSync;
  let reads = 0;
  const spy = vi.spyOn(fs, 'readFileSync').mockImplementation((target, ...args) => {
    if (target === file && ++reads === 3) write('AGENTS.md', 'rules\nexternal\n');
    return originalRead(target, ...args);
  });
  const edit = { toolName: 'edit', toolArgs: { path: file, old_str: 'rules\n', new_str: 'updated\n' } };
  try {
    hook('preToolUse', edit);
  } finally {
    spy.mockRestore();
  }
  expect(reads).toBeGreaterThanOrEqual(3);
  write('AGENTS.md', 'updated\nexternal\n');
  expect(hook('postToolUse', edit).additionalContext).toContain('modified: "AGENTS.md"');
  expect(hook('preToolUse', bash('git push')).permissionDecision).toBe('ask');
});

it('asks before ordinary tools when the pre-tool guard fails', () => {
  for (const input of [bash('npm ci'), { toolName: 'view', toolArgs: {} }]) {
    expect(failure('preToolUse', input, new Error()).permissionDecision).toBe('ask');
  }
  const worktreeDir = path.join(temporary, 'state', fs.readdirSync(path.join(temporary, 'state'))[0]);
  const session = path.join(worktreeDir, fs.readdirSync(worktreeDir)[0]);
  fs.writeFileSync(path.join(session, 'baseline.json'), '{}');
  const result = spawnSync(process.execPath, [script, 'hook', 'preToolUse'], {
    cwd: root, encoding: 'utf8', input: JSON.stringify({ sessionId: 's1', ...bash('npm ci') }),
  });
  expect(JSON.parse(result.stdout).permissionDecision).toBe('ask');
});

it('reports option-like filenames without treating them as Git options', () => {
  write('--evil.prompt.md', 'x');
  expect(hook('postToolUse', bash('install')).additionalContext).toContain('added: "--evil.prompt.md"');
});

it('reports removed paths whose parent was replaced by a symlink', () => {
  const edit = { toolName: 'create', toolArgs: { path: '.agents/skills/example/SKILL.md', content: 'x' } };
  hook('preToolUse', edit);
  write('.agents/skills/example/SKILL.md', 'x');
  hook('postToolUse', edit);
  hook('sessionStart', { sessionId: 's2' });
  fs.rmSync(path.join(root, '.agents'), { recursive: true });
  fs.symlinkSync('elsewhere', path.join(root, '.agents'));
  const message = hook('postToolUse', { ...bash('install'), sessionId: 's2' }).additionalContext;
  expect(message).toContain('removed: ".agents/skills/example/SKILL.md"');
  expect(message).toContain('ignore status unavailable');
});

it.each([
  'git "push"',
  "git 'commit' -m x",
  'gh pr "create"',
  "gh.exe pr 'new'",
  'gh "pr" create',
  "gh 'pr' 'new'",
])('asks for quoted publishing command %s when there is drift', (command) => {
  expect(hook('preToolUse', bash(command))).toBeNull();
  write('AGENTS.md', 'unexpected\n');
  expect(hook('preToolUse', bash(command)).permissionDecision).toBe('ask');
});

it.each(['push_files', 'create_or_update_file', 'delete_file'])('gates remote file publishing tool %s', (name) => {
  for (const toolName of [name, `github-mcp-server-${name}`]) {
    expect(hook('preToolUse', { toolName })).toBeNull();
    write('AGENTS.md', 'unexpected\n');
    expect(hook('preToolUse', { toolName }).permissionDecision).toBe('ask');
    write('AGENTS.md', 'rules\n');
  }
});

it('carries unapproved user-level and hook drift into the next session', () => {
  const skill = path.join(temporary, 'home/.copilot/skills/new/SKILL.md');
  const gitHook = path.join(root, '.git/hooks/pre-commit');
  write(skill, 'external');
  write(gitHook, 'external');
  const startup = hook('sessionStart', { sessionId: 's2' }).additionalContext;
  expect(startup).toContain('session start; changes were already present');
  expect(startup).toContain(skill);
  expect(startup).toContain(gitHook);
  expect(hook('postToolUse', { ...bash('ls'), sessionId: 's2' })).toBeNull();
  const message = hook('preToolUse', { ...bash('git push'), sessionId: 's2' }).permissionDecisionReason;
  expect(message).toContain(skill);
  expect(message).toContain(gitHook);
  expect(hook('preToolUse', { toolName: 'skill', sessionId: 's2' }).permissionDecision).toBe('ask');
});

it.each(['gh -R owner/repo pr create', 'gh --repo owner/repo pr create', 'gh --repo=owner/repo pr new',
  'gh pr -R owner/repo create', 'gh pr --repo=owner/repo new', 'gh -R owner/repo pr --repo "owner/repo" create'])(
  'gates PR creation with repository options: %s',
  (command) => {
    expect(hook('preToolUse', bash(command))).toBeNull();
    write('AGENTS.md', 'unexpected\n');
    expect(hook('preToolUse', bash(command)).permissionDecision).toBe('ask');
  },
);

it('handles long repetitive repository options without backtracking', () => {
  write('AGENTS.md', 'unexpected\n');
  const prefix = `gh -r ${'"!" -r '.repeat(10000)}`;
  const result = spawnSync(process.execPath, [script, 'hook', 'preToolUse'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 5000,
    input: JSON.stringify({ sessionId: 's1', ...bash(`${prefix}not-a-subcommand`) }),
  });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(result.stdout).toBe('');
  const options = `gh ${'-R "owner/repo" '.repeat(10000)}pr create`;
  expect(hook('preToolUse', bash(options)).permissionDecision).toBe('ask');
});

it.each([
  'gh --repo "owner/repo" pr create',
  'gh -R "$OWNER"/repo pr create',
  "gh --repo owner/'repo' pr create",
  "gh -R 'owner/repo' pr 'new'",
  'git -C "some directory" "push"',
  'gh pr create>/dev/null',
  "bash -c 'gh -R owner/repo pr create'",
])('preserves publishing gates with quoted arguments: %s', (command) => {
  write('AGENTS.md', 'unexpected\n');
  expect(hook('preToolUse', bash(command)).permissionDecision).toBe('ask');
});

it.each(['write_bash', 'write_powershell'])('asks for interactive shell input: %s', (toolName) => {
  expect(hook('preToolUse', { toolName }).permissionDecision).toBe('ask');
});

it('does not repeatedly block a failed stop hook', () => {
  expect(failure('agentStop', {}, new Error()).decision).toBe('block');
  expect(failure('agentStop', { stop_hook_active: true }, new Error())).toBeNull();
});

it('provides stop and failed-tool fallbacks if the guard cannot start', () => {
  const config = JSON.parse(fs.readFileSync(new URL('../../.github/hooks/agent-guard.json', import.meta.url), 'utf8'));
  const stop = config.hooks.agentStop[0].bash;
  const run = (input) => spawnSync('/bin/sh', ['-c', stop], { cwd: root, encoding: 'utf8', input });
  expect(JSON.parse(run('{}').stdout).decision).toBe('block');
  expect(run('{"stop_hook_active":true}').stdout).toBe('');
  const failed = spawnSync('/bin/sh', ['-c', config.hooks.postToolUseFailure[0].bash], { cwd: root, encoding: 'utf8', input: '{}' });
  expect(failed.status).toBe(2);
  expect(failed.stdout).toContain('AGENT GUARD FAILED');
});

it('preserves ordinary failed-tool reports in the wrapper', () => {
  const config = JSON.parse(fs.readFileSync(new URL('../../.github/hooks/agent-guard.json', import.meta.url), 'utf8'));
  write('scripts/agent-guard.mjs', fs.readFileSync(script, 'utf8'));
  write('AGENTS.md', 'unexpected\n');
  const result = spawnSync('/bin/sh', ['-c', config.hooks.postToolUseFailure[0].bash], {
    cwd: root, encoding: 'utf8', input: JSON.stringify({ sessionId: 's1', ...bash('npm ci') }),
  });
  expect(result.status).toBe(2);
  expect(result.stdout).toContain('modified: "AGENTS.md"');
});

it('carries accepted edits and later deletions into the next session', () => {
  const file = '.agents/skills/new/SKILL.md';
  const edit = { toolName: 'create', toolArgs: { path: file, content: 'new' } };
  hook('preToolUse', edit);
  write(file, 'new');
  expect(hook('postToolUse', edit)).toBeNull();
  fs.unlinkSync(path.join(root, file));
  hook('sessionStart', { sessionId: 's2' });
  expect(hook('preToolUse', { ...bash('git push'), sessionId: 's2' }).permissionDecisionReason).toContain(`removed: "${file}"`);
});

it('does not silently create a baseline after session start fails', () => {
  vi.stubEnv('AGENT_GUARD_STATE_DIR', path.join(temporary, 'empty-state'));
  write(path.join(temporary, 'home/.copilot/skills/new/SKILL.md'), 'external');
  for (const event of ['preToolUse', 'postToolUse', 'agentStop']) {
    const result = spawnSync(process.execPath, [script, 'hook', event], {
      cwd: root, encoding: 'utf8', input: JSON.stringify({ sessionId: 's1', ...bash('git push') }),
    });
    const output = JSON.parse(result.stdout);
    expect(event === 'preToolUse' ? output.permissionDecision : event === 'agentStop' ? output.decision : output.additionalContext)
      .toEqual(event === 'preToolUse' ? 'ask' : event === 'agentStop' ? 'block' : expect.stringContaining('FAILED'));
  }
  expect(fs.existsSync(path.join(temporary, 'empty-state'))).toBe(false);
});

it('carries unapproved shared additions across active and newly started worktrees', () => {
  const second = anotherRepo('second');
  runHook('sessionStart', { sessionId: 's2' }, second);
  const skill = path.join(temporary, 'home/.copilot/skills/shared/SKILL.md');
  write(skill, 'external');
  expect(runHook('preToolUse', { sessionId: 's2', ...bash('git push') }, second).permissionDecisionReason).toContain(skill);
  const third = anotherRepo('third');
  expect(runHook('sessionStart', { sessionId: 's3' }, third).additionalContext).toContain(skill);

  const result = spawnSync(process.execPath, [script, 'accept', skill], { cwd: second, encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(runHook('preToolUse', { sessionId: 's2', ...bash('git push') }, second)).toBeNull();
  expect(hook('preToolUse', bash('git push'))).toBeNull();
  expect(runHook('preToolUse', { sessionId: 's3', ...bash('git push') }, third)).toBeNull();
  const fourth = anotherRepo('fourth');
  expect(runHook('sessionStart', { sessionId: 's4' }, fourth)).toBeNull();
});

it('carries approved shared edits and subsequent deletions across worktrees', () => {
  const skill = path.join(temporary, 'home/.copilot/skills/shared/SKILL.md');
  const second = anotherRepo('second');
  runHook('sessionStart', { sessionId: 's2' }, second);
  const edit = { toolName: 'create', toolArgs: { path: skill, content: 'new' } };
  hook('preToolUse', edit);
  write(skill, 'new');
  expect(hook('postToolUse', edit)).toBeNull();
  expect(runHook('preToolUse', { sessionId: 's2', ...bash('git push') }, second)).toBeNull();
  fs.unlinkSync(skill);
  const third = anotherRepo('third');
  expect(runHook('sessionStart', { sessionId: 's3' }, third).additionalContext).toContain(`removed: "${skill}"`);
  expect(runHook('preToolUse', { sessionId: 's2', ...bash('git push') }, second).permissionDecisionReason).toContain(skill);
});

it('keeps project-local baselines independent across worktrees', () => {
  write('AGENTS.md', 'external\n');
  const second = anotherRepo('second');
  expect(runHook('sessionStart', { sessionId: 's2' }, second)).toBeNull();
  expect(hook('preToolUse', bash('git push')).permissionDecisionReason).toContain('AGENTS.md');
});

it('requires approval when migrated worktree baselines disagree about shared configuration', () => {
  const skill = path.join(temporary, 'home/.copilot/skills/shared/SKILL.md');
  write(skill, 'external');
  const second = anotherRepo('second');
  // Simulate pre-shared-baseline sessions that saw different values.
  fs.rmSync(path.join(temporary, 'state/shared-user'), { recursive: true });
  const firstDir = fs.readdirSync(path.join(temporary, 'state'))[0];
  const saved = path.join(temporary, 'state', firstDir);
  const moved = path.join(temporary, 'saved-state');
  fs.renameSync(saved, moved);
  runHook('sessionStart', { sessionId: 's2' }, second);
  fs.rmSync(path.join(temporary, 'state/shared-user'), { recursive: true });
  fs.renameSync(moved, saved);
  const third = anotherRepo('third');
  expect(runHook('sessionStart', { sessionId: 's3' }, third).additionalContext).toContain(skill);
  const result = spawnSync(process.execPath, [script, 'accept', skill], { cwd: third, encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(runHook('preToolUse', { sessionId: 's3', ...bash('git push') }, third)).toBeNull();
});

it('preserves the shared default Git ignore baseline despite worktree-local overrides', () => {
  const excludes = path.join(temporary, 'config/git/ignore');
  write(excludes, '*.secret\n');
  const second = anotherRepo('second');
  execFileSync('git', ['-C', second, 'config', 'core.excludesFile', path.join(second, 'local-ignore')]);
  expect(runHook('sessionStart', { sessionId: 's2' }, second).additionalContext).toContain(excludes);
  expect(runHook('preToolUse', { sessionId: 's2', ...bash('git push') }, second).permissionDecisionReason).toContain(excludes);
});
