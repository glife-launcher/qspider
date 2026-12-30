# `gl/` — the Girl Life launcher's fork of qspider

This repository is a fork of [QSPFoundation/qspider](https://github.com/QSPFoundation/qspider)
(MIT). Almost everything of ours lives in files upstream does not have; what
we changed *inside* upstream's own files is a set of small edits in twelve
files, and they are enumerated below rather than described.

It exists for two reasons.

**The engine.** The [Girl Life launcher](https://github.com/glife-launcher/GLreleases)
ships the qspider **standalone player**, and it ships it with a patched QSP
engine. That patch used to be applied to a downloaded upstream release zip by a
script in the launcher repo. Here the player is built and patched in one place,
and the launcher downloads the finished zip.

**The theme contract.** A qspider theme has no way to be told that the game
state changed, no way to read a game variable without rendering an element and
scraping it, no way to run engine code without clicking a button it drew
itself, and no way to know which dialog is open except by measuring the page.
`libs/gl-bridge/` publishes those as `window.qspiderGl` — see that library's
own README. Four things a library cannot publish are fixed in the player
itself: the game's palette custom properties now also land on `:root` (so a
theme's body-mounted widgets inherit them), `qsp-game-root` is a stacking
context (so a game's inline `z-index` cannot paint over the player's own
dialogs), a theme's `<script-link>` actually executes, and a link the game
wrote as `<a href="exec:…">` keeps that code in a `data-gl-exec` attribute
instead of rendering as a bare `#` whose meaning only a React handler knows.
One contract point in the global also needs the player's own panes to cooperate:
C15's portals are decided by the library, but the stats pane and the two lists
render through it only because `stats.tsx` and `default-transformers.tsx` hand
it their content (listed below).
One defect is fixed in place, because nothing outside the player can reach it:
a save names the extra `.qsp` files (a mod's `mod/*.qsp`) its game had open,
the engine sleeps on a load until the player says each one is open, and an
include that could not be fetched left it asleep for good — the previous
screen's actions stayed on screen wired to the save's. The `open_game` handler
now warns and lets the load go on without that file (listed below).
And the markup itself is guarded, because game text, a mod or a save's strings
are all untrusted HTML to a player that shares an origin with its launcher. The
guards are upstream 2.0's, carried back to this base: `<script>`, `<base>`,
`<meta>`, `<embed>`, `<object>`, `<applet>`, `<frame>`, `<frameset>` and
`<command>` never reach the document, also not through a `tag=` attribute or as
`svg:script`; a dashed handler (`-onclick`) no longer becomes a live one; an
`<iframe>` is sandboxed to `allow-scripts` alone; script URLs and `data:` links
are neutralised in every spelling. Two things go further than upstream:
`<link>` is dropped too, and with it an iframe's `srcdoc`, which could carry
one, because a preconnect opens a connection that no Content-Security-Policy
directive can stop (measured on WebKit); and a failed fetch is no longer retried
through `proxy.qspider.xyz`, which told a third party what the player was
loading. `<style>` stays: games style themselves.
Nothing in any of it knows which game is running: no variable names, no
setting keys, no location ids. A theme detects it with one integer
(`window.qspiderGl.contract`, currently **2**) and must keep working on stock
qspider, where the global is simply absent.

The contract points in the global, by the contract number that brought them:

| contract | points |
|---|---|
| 1 | C2 events, C3 variables and `exec`, C4 overlay, C6 panel content, C8 hotkeys, C9 actions, C10 panel attributes, C11 `ready`, C14 save events |
| 2 | **C15 per-section portals** — `portals.set(spec)` / `portals.clear()`: the player renders each section of the stats pane, and the action and object lists, into elements the theme names. A section is a *run*: a node the theme's `header` function recognises starts it, every following top-level node belongs to it until the next header, and the run before the first header is the section `''`. Whatever has no container in the document renders in place, in order; with no spec set the pane renders exactly as upstream. `libs/gl-bridge/README.md` has the API |

Upstream is currently pinned at **v1.3.1**.

## Branches and remotes

| name | what |
|---|---|
| `gl-main` | our branch, and the only one we push. Cut from tag `v1.3.1`. |
| `upstream` remote | `QSPFoundation/qspider`. Read-only; we never push to it. |
| `origin` remote | `glife-launcher/qspider`, the fork. |

Upstream tags are merged **into** `gl-main` (`git fetch upstream && git merge v1.3.2`),
never the other way round. We do not maintain a branch that tracks
`upstream/main`; the fork's history is upstream's history plus our commits.

We do not edit upstream files unless a change requires it. In particular
`package.json` and `package-lock.json` are upstream's — the node version is
pinned in `.nvmrc` rather than in an `engines` field for exactly that reason —
and no dependency is added: everything we build uses React, xoid and Mousetrap,
which the tree already has.

## Cutting a player release

```sh
git tag gl-v1.3.1-1        # <upstream version>-<our build number>
git push origin gl-main --tags
```

The tag push runs `.github/workflows/gl-player.yml`, which builds the player,
swaps the engine in, zips it in upstream's layout (`index.html` and `assets/`
at the zip root) and publishes `qspider-player-standalone.zip` as a GitHub
release asset, with its sha256 in the release notes. The launcher's
`launcher/scripts/fetch-player.sh` points its `URL` and `QSPIDER_VERSION` at
that release and needs no other change.

`workflow_dispatch` runs the same build and uploads the zip as a workflow
artifact instead of publishing a release — that is the way to test a change
before tagging.

Upstream's own `demo.yml`, `main.yml` and `prerelease.yml` are kept in the tree
(deleting them would be a permanent merge conflict) and are **disabled** in this
fork's Actions settings.

## What differs from upstream, and how that is checked

**There is no byte-for-byte parity claim, and there deliberately is not one.**
Until the bridge landed, the fork was upstream plus an engine swap, and a local
build reproduced upstream's release zip apart from that one file. A fork whose
whole point is to expose capabilities upstream does not expose cannot keep that
property, and a claim kept past the day it stopped being true is worse than no
claim. What replaces it is three things that can each be re-run.

**1. The named list of files that differ from upstream `v1.3.1`.** Produce it,
do not trust this table:

```sh
git diff --stat v1.3.1..gl-main          # tracked changes, ours included
git diff --name-only v1.3.1..gl-main | grep -v '^gl/' | grep -v '^\.github/workflows/gl-player\.yml$'
```

Everything the second command prints is the whole of our footprint outside our
own directory:

| path | what | upstream commits on it since v1.3.1 |
|---|---|---|
| `.nvmrc` | new file: the node pin | — (upstream has no such file) |
| `libs/gl-bridge/` | new library: `window.qspiderGl`, the theme contract, plus `gl.css`. No upstream file inside it | — |
| `libs/renderer/src/game-runner.tsx` | an import, a lint exemption for it, and `<GlBridge />` in the JSX list — **3 lines** | 1 |
| `libs/renderer/src/theme-core/css-variables.tsx` | `:root, ` prefixed to the two generated selector strings, so a theme's body-mounted widgets inherit the game's colours — **2 tokens** | 0 |
| `libs/renderer/src/theme-core/script-links.tsx` | the component body: it now creates the `<script>` imperatively in an effect, because react-dom deliberately builds `<script>` elements that cannot execute. The tag's public shape is unchanged | 0 |
| `libs/renderer/src/theme-core/stats.tsx` | C15: `<qsp-stats-content>` renders `<GlStatsSections content={content} />` instead of `<Markup content={content} />`; the now-unused `Markup` import is replaced by ours and its lint exemption — **+3 / -2 lines**. With no portal spec set, `GlStatsSections` returns that same `<Markup>` | 0 |
| `libs/renderer/src/transformers/default-transformers.tsx` | C15: `qsp-actions-list` and `qsp-objects-list` are wrapped in `<GlListPortal slot="…">`, plus one import and its lint exemption at the TOP of the file (upstream's one later commit adds imports near line 57 and entries at the end, so neither hunk meets it) — **2 lines + 2 wraps**. Hardening: `defaultTransform` returns `null` for a dropped tag, plus one import — **2 lines** | 1 |
| `libs/renderer/src/transformers/base/link.tsx` | the rendered exec anchor carries the `exec:` payload verbatim as `data-gl-exec`, because `href` is always `#` and the code is otherwise only in a React handler — **one attribute**, no behaviour change, absent on the action form | 0 |
| `libs/renderer/src/content/attributes.ts` | hardening: the dropped-tag list and `isDroppedTag`, the dash-blind `on*` check, the iframe sandbox, a dropped `tag=` rendered as an inert `<span>`. Upstream 2.0 has the same checks in `convert-attributes.ts`; on a merge take theirs, add `link` to its list and drop `srcdoc` beside `sandbox` | 5 (rewritten in 2.0) |
| `libs/renderer/src/content/element.tsx` | hardening: a dropped tag renders nothing — **1 line** and an import name | 3 |
| `libs/game-state/src/attributes.ts` | hardening: the URL guards for `href`, `xlink:href`, `action`, `formaction` and `src`, upstream 2.0's own code; on a merge take theirs | 8 |
| `libs/utils/src/fetch.ts` | `fetchProxyFallback` is a plain `fetch`: no retry through `proxy.qspider.xyz`. Upstream 2.0 still has the retry, so this one stays ours | 1 |
| `apps/player-standalone/src/main.tsx` | one `import '…/gl-bridge/src/gl.css'` and its lint exemption — **2 lines** | 1 |
| `libs/game-state/src/qsp-api.ts` | the `open_game` handler's body wrapped in a `try`: an include (`isNewGame` false) that cannot be fetched or opened gets a `console.warn` naming the file and the engine's `onOpened()`, so the load goes on without it; a new game file still rejects exactly as upstream. The comment, the `try`, the `catch` block and a second `onOpened()` — **+12 lines**, and the ten-line body re-indented one level (`git diff -w` shows only the twelve). Upstream's two later commits on this file (qsp 5.9.4, the debugger) touch the imports, the API functions, two other handlers and a new `debug` one, not this one: a trial merge of `upstream/main` (2026-10-22) auto-merges the file | 2 |

The last column dates the moment it was written, so regenerate it rather than
trusting it:

```sh
git fetch upstream
for f in $(git diff --name-only v1.3.1..gl-main | grep -v '^gl/' | grep -v gl-player.yml); do
  printf '%s\t%s\n' "$(git log --oneline v1.3.1..upstream/main -- "$f" | wc -l)" "$f"
done
```

No upstream file is reformatted, re-ordered or tidied, `package.json` and
`package-lock.json` are untouched, and nx is not bumped — so an upstream tag
still merges into `gl-main` with a conflict surface of one JSX list, one
component body, one attribute, one swapped JSX element, two wrapped transformer
entries, one `try` around a handler body, four one-line insertions and, in
four more files, the markup and fetch hardening.

**2. The engine export check.** `gl/tools/build-player.sh` swaps our patched
wasm over the stock one by filename glob and then runs
`gl/tools/check-engine-exports.mjs`, which parses the wasm export section and
the emscripten glue's export-binding chain and exits 1 if the glue reads a name
the wasm does not export. That is the gate on every qspider bump.

**3. The player is driven through a real game by the launcher's headless gate
battery** on a stand laid from the built zip, including a driver written
against this contract and, as its control, the same driver run against a stock
build — where it asserts the contract is **absent**. A theme written for the
contract must keep working on stock qspider, and that control is what keeps it
honest.

## The engine patch

`gl/engine-patch/` holds our build of `qsp-engine.wasm` plus the three libqsp
patches it is built from and a README with the citations. The short version:
the modern engine gives every location call a local scope for `RESULT`, so a
`gs`-called location's result is discarded on return, while the classic QSP
5.7.0 desktop player leaks it — and Girl Life's jobs framework relies on the
leak, so under a stock engine the "start work" action never appears for any job.
Two more patches restore classic boolean operators and unary plus.

The build swaps our wasm over the stock one **by filename glob**, because the
glue references the engine by its content-hashed name. Nothing about that
checks the two builds are still interchangeable, so `gl/tools/build-player.sh`
runs `gl/tools/check-engine-exports.mjs`, which parses the wasm export section
and the emscripten glue's export-binding chain and exits 1 if the glue reads a
name the wasm does not export. **On every qspider bump, that check is the gate**
— if it goes red, the engine must be rebuilt against the new `@qsp/wasm-engine`
before the player can ship.

Rebuilding the engine from source needs emscripten, which is not set up here.

## The node pin

Upstream pins nothing: no `engines`, no `packageManager`, no `.nvmrc`. An
unpinned toolchain makes a build unreproducible for no gain, so `.nvmrc`
carries the exact version our builds use (**24.2.0**) and the workflow reads it
through `setup-node`'s `node-version-file`. Change it only deliberately.
