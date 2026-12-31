import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runHook } from '../agent-guard.mjs';

let temporary;
let root;

const write = (file, content) => {
  const target = path.resolve(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
};

const hook = (event, input = {}) => runHook(event, { sessionId: 's1', ...input }, root);
const bash = (command) => ({ toolName: 'bash', toolArgs: { command } });

beforeEach(() => {
  temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agent-guard-')));
  root = path.join(temporary, 'repo');
  vi.stubEnv('AGENT_GUARD_STATE_DIR', path.join(temporary, 'state'));
  vi.stubEnv('HOME', path.join(temporary, 'home'));
  vi.stubEnv('COPILOT_HOME', path.join(temporary, 'home', '.copilot'));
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
  const edit = { toolName: 'edit', toolArgs: { path: path.join(root, 'AGENTS.md') }, sessionId: 'subagent' };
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
