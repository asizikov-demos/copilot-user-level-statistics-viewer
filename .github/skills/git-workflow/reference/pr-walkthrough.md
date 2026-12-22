# Changes walkthrough workflow

Use this reference after opening or updating a PR with user-visible UI
changes. Non-visual PRs don't need a walkthrough.

Show only the bundled synthetic sample or generated synthetic data; never use
or publish real report data, including in screenshots.

## Route

Publish with the host's PR artifact tools. In the GitHub Copilot app they are
deferred: search tools for `pull_request_artifact` to load
`publish_pull_request_artifact`, `list_pull_request_artifacts`, and
`get_pull_request_artifact`.

- Use `type: "embedded_html"` with each image inlined as a `data:` URI.
  Markdown (`generic`) artifacts strip `data:` images, and these tools cannot
  upload files.
- `gh api` cannot publish PR artifacts (`POST .../pulls/<n>/artifacts` returns
  404). Do not install `gh` extensions, build tools, or download binaries.
- Publish after the final push: the artifact is pinned to the PR head commit.
  After follow-up pushes, publish again under the same name to add a version.

## Build the page

Save screenshots outside the repository, such as in the session artifacts
folder. Crop each one to the changed area and keep it to roughly 150 KB or
less, for example a JPEG at about 70% quality and at most 1400 px wide.

Generate one self-contained, single-line ASCII HTML file. The publishing step
below depends on both properties:

```sh
python3 - "$DIR" <<'EOF'
import base64, html, pathlib, sys
d = pathlib.Path(sys.argv[1])
sections = [  # (heading, image file in $DIR, what changed and where to find it)
    ("Overview: new chart", "after.jpg", "Open Overview and scroll to ..."),
]
parts = []
for title, img, text in sections:
    mime = "image/png" if img.endswith(".png") else "image/jpeg"
    b64 = base64.b64encode((d / img).read_bytes()).decode()
    parts.append(f'<h2>{html.escape(title)}</h2><p>{html.escape(text)}</p>'
                 f'<img alt="{html.escape(title)}" src="data:{mime};base64,{b64}">')
page = ('<!doctype html><html><head><meta charset="utf-8"><title>Changes walkthrough</title>'
        '<style>body{font-family:system-ui,sans-serif;margin:16px;max-width:1100px}'
        'img{max-width:100%;border:1px solid #d0d7de}</style></head><body>'
        '<h1>Changes walkthrough</h1><p>Screenshots use synthetic data only.</p>'
        + "".join(parts) + '</body></html>')
(d / "walkthrough.html").write_bytes(page.encode("ascii", "xmlcharrefreplace"))
EOF
```

## Publish

Shell output over about 20 KB is not returned inline, so read the file in
chunks with `run_program` and pass it to the publish tool. Set `file` to the
absolute path:

```js
const file = '/absolute/path/walkthrough.html';
const size = await tools.call('bash', { command: `wc -c < '${file}'`, description: 'Walkthrough size' });
const total = Number(size.content.trim().split('\n')[0]);
let body = '';
for (let off = 0; off < total; off += 15000) {
  const r = await tools.call('bash', { command: `tail -c +${off + 1} '${file}' | head -c 15000`, description: 'Read walkthrough chunk' });
  if (r.isError) return r.content;
  body += r.content.replace(/\n?<shellId:[^>]*>\s*$/, '');
}
if (body.length !== total) return { error: 'length mismatch', total, got: body.length };
const p = await tools.call('publish_pull_request_artifact', { name: 'Changes walkthrough', type: 'embedded_html', body });
return { resultType: p.resultType, content: p.content };
```

## Verify

- `list_pull_request_artifacts` shows **Changes walkthrough** pinned to the
  current PR head. `get_pull_request_artifact` returns at most 131,072
  characters of the body, so it cannot prove the images are complete.
- When a browser is available, open the PR's **Artifacts** tab, select the
  walkthrough, and switch from **Source** to **Preview**. Check that every
  image renders down to its bottom edge.
- Include the artifact URL
  (`https://github.com/<owner>/<repo>/pull/<n>/artifacts/<number>`) in the
  handoff and tell reviewers to switch to **Preview**.
- If an artifact shows real data or was published by mistake, delete it with
  `gh api --method DELETE repos/<owner>/<repo>/pulls/<n>/artifacts/<number>`.

## Fallback

If the artifact tools are not found or publishing fails, do not substitute
another channel. A PR body or comment attachment, or a GitHub Actions
artifact, does not count. Keep `walkthrough.html` in the session artifacts
folder and report the blocker and the file path in the handoff so the user can
publish it.
