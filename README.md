# Sprigo tutor template

An example repository of **format 2 animated SVG tutors** for [Sprigo](https://github.com/ozerozdas/sprigo), with the
manifest/index schemas, a standalone preview and a dependency-free validator.

Sprigo can import tutors straight from a public GitHub repository. This repository is a working starting point: one
example tutor (`Moss the gardener`), a root index, the JSON Schemas its manifests are written against, a browser preview
you can open locally, and a validation script that runs in CI.

Licence: [MIT](LICENSE).

## The example tutor

**Moss**, a slow-talking greenhouse snail who tends a windowsill herb garden. Every state and mouth frame the app
drives:

![Moss model sheet](preview/exports/moss-the-gardener-sheet.png)

His scene, a greenhouse window at night:

![Moss's scene](preview/exports/moss-the-gardener-scene.webp)

The images in `preview/exports/` are static renders of the tutor's SVGs for this README; the app uses only the files
under `tutors/`.

## Quick start

1. Click **Use this template → Create a new repository** on GitHub and make the new repository **public**.
2. Copy `tutors/moss-the-gardener` to `tutors/<your-slug>`, edit its `sprigo-tutor.json` and art, and list the folder
   in `sprigo-tutors.json` (details in [Build your own tutor](#build-your-own-tutor)).
3. Run `node scripts/validate.mjs`, push, and paste your repository URL into Sprigo under
   **My tutors → Import a tutor → From a repo**.
4. Set a description and the **`sprigo-tutor`** topic on the new repository — GitHub doesn't copy them from a template
   (see [After creating a repository from this template](#after-creating-a-repository-from-this-template)) — so others
   can find it: [all repositories tagged `sprigo-tutor`](https://github.com/topics/sprigo-tutor).

## What is in here

```
sprigo-tutors.json                     index: the tutors in this repository
tutors/moss-the-gardener/
  sprigo-tutor.json                    manifest (format 2)
  character.svg                        animated character (200×200 viewBox, mouth frames, states)
  scene.svg                            animated scene (stateless)
schema/
  sprigo-tutor.schema.json             JSON Schema for sprigo-tutor.json, from Sprigo's Zod schema
  sprigo-tutors.schema.json            JSON Schema for sprigo-tutors.json
preview/index.html                     standalone preview (no dependencies, no build step)
preview/exports/                       static PNG/WebP renders of the example tutor, used by this README
scripts/validate.mjs                   dependency-free validator (Node)
.github/workflows/validate.yml         CI: runs the validator on every push and pull request
.github/social-preview.svg / .png      GitHub social preview card (upload the PNG in Settings → Social preview)
```

## After creating a repository from this template

GitHub copies only the files from a template, not its description, topics or website. Set them once on your new
repository (Settings → General / the ⚙ next to "About"), or with the GitHub CLI:

```sh
gh repo edit <owner>/<repo> \
  --description "<Tutor name> — animated tutor for Sprigo (format 2)" \
  --homepage "https://github.com/ozerozdas/sprigo" \
  --add-topic sprigo --add-topic sprigo-tutor --add-topic ai-tutor --add-topic language-learning
```

Don't add `template` or `sprigo-template`; those belong to this template only. The social preview image isn't copied
either: upload `.github/social-preview.png` (or your own) under Settings → Social preview.

## Build your own tutor

1. Copy the example folder: `tutors/moss-the-gardener` → `tutors/<your-slug>`. The slug is lowercase letters, digits and
   single hyphens (`yes`/`no` — no spaces, no underscores), max 64 characters.
2. Edit `sprigo-tutor.json`:
   - `id` must match your folder name (unique in this repository) and `version` is semver (`1.0.0`).
   - `name`, `gender` (`f`/`m`), `color` (hex like `#2f80ed`), `kokoroVoice` (one of the app's Kokoro voices, matching
     the gender — e.g. `am_michael`, `af_heart`), `persona` (max 1500 characters), `topics` (1–6) and optional `story`.
   - `art.character` / `art.scene` are paths **relative to your tutor folder**: `character.svg`, `scene.svg`, `bg.png`…
     No `..`, no leading `/`, no URLs, no backslashes, no query/fragment. `character` must be `.svg`; `scene` may be
     `.svg`, `.png` or `.webp`.
3. Draw and animate the art (see the contract below). The example shows every feature: a blink keyframe, four mouth
   frames, `idle` / `thinking` / `listening` parts, CSS that honours reduced motion, and a stateless animated scene.
4. Add your folder to the root `sprigo-tutors.json`:

   ```json
   {
     "format": 2,
     "tutors": ["tutors/moss-the-gardener", "tutors/your-slug"]
   }
   ```

   Up to 20 folders per index. A repository without an index can still put a single `sprigo-tutor.json` at its root.
5. Run `node scripts/validate.mjs` and fix anything it reports.

## Preview locally

The preview needs no install:

```bash
python3 -m http.server 8080
# then open http://localhost:8080/preview/
```

It reads the repository's `sprigo-tutors.json` automatically (first tutor, or pick another from the list). If you open
`preview/index.html` directly from disk (no web server), use the **folder picker** to choose `tutors/<your-slug>/` (or
the whole repository folder), or pick a single exported tutor `.json` bundle.

The preview is intentionally lightweight: it **does not run the app's sanitizer**. Run `node scripts/validate.mjs`
and import the repository in Sprigo (which runs DOMPurify, the CSS allowlist and the contract check) for the final
check.

The preview renders the character in a **Shadow DOM** with the same scoped stylesheet the Sprigo app injects, and gives
you the same controls the app drives:

- **state buttons** — `Idle`, `Talking`, `Thinking`, `Listening` set the host's `data-state` (and `data-parts`, which
  falls back to `idle` when the SVG has no `data-when` part for that state);
- **fake amplitude slider** — maps 0–1 to mouth frame 0–3 using the app's `amplitudeToMouth` thresholds
  (`< 0.1 → 0`, `< 0.35 → 1`, `< 0.65 → 2`, else `3`, clamped to the highest frame the SVG defines), applied while
  the state is `Talking`;
- **system reduced motion** — `prefers-reduced-motion: reduce` sets `data-reduced` on the host and pauses animations,
  just like the app.

## Validate

```bash
node scripts/validate.mjs
# or point it at another checkout / copy:
node scripts/validate.mjs path/to/repo
```

It runs without dependencies (Node 18+) and checks the essentials the app checks on import:

- `sprigo-tutors.json`: valid JSON, format 2, 1–20 unique relative folder paths passing the path rules, ≤ 512 KB.
- each `sprigo-tutor.json`: ≤ 128 KB, required fields, field rules and lengths, the allowed `kokoroVoice` list and
  gender match, unique topic ids and story levels, allowed keys, relative art paths and extensions, `art` has at least
  one file.
- files: character ≤ 256 KB, scene SVG ≤ 512 KB, PNG/WebP scene ≤ 2 MB (magic bytes checked), manifest + art ≤ 4 MB.
- SVGs: `<svg>` root, XML shape, character `viewBox="0 0 200 200"`, scene numeric 4-value `viewBox` and stateless
  (no `data-mouth-frame` / `data-when`), mouth frames 0, 1 and 2 present, no forbidden elements (`script`,
  `foreignObject`, `iframe`, `object`, `embed`, `audio`, `video`, `link`, `meta`, `base`, `form`, `input`, `button`,
  `textarea`, `a`), no `on*` event attributes, no external `href`/`xlink:href`/`src`, no external CSS: only
  `@media`/`@supports`/`@keyframes` at-rules, `url(#id)` only, no `url()`/`image-set()`/`attr()`/`expression()`/
  external schemes.
- `:host` selectors: only a leading `:host` or `:host(...)` followed by a descendant or child combinator is accepted
  (`:host([data-state="talking"]) .cheek`); bare `:host`, `:host(...)` without a combinator, `:is(:host)`,
  `:where(:host)`, `:host-context(...)` and `:host` with sibling combinators are errors.

The Sprigo app does the full job on import: XML parsing, DOMPurify sanitization, the CSS sanitizer and the contract
check. The CI workflow (`.github/workflows/validate.yml`) runs this script on every push and pull request.

The JSON Schemas in `schema/` are generated from Sprigo's Zod schemas (`TUTOR_MANIFEST_JSON_SCHEMA` in
`src/tutors.ts` and `TUTOR_INDEX_JSON_SCHEMA` in `src/tutorRepo.ts`) with Zod's `z.toJSONSchema`. JSON Schema cannot
express a few rules (the voice list and gender match, unique topic ids / story levels, path rules, at least one art
file), so the validator and the app enforce those too.

## Share it in Sprigo

1. Push this repository to a **public** GitHub repository. No tokens or sign-in are used, and private repositories are
   not supported.
2. In Sprigo open **My tutors → Import a tutor → From a repo**.
3. Paste one of:
   - `https://github.com/<owner>/<repo>` — reads the root `sprigo-tutors.json` index (or a root `sprigo-tutor.json`);
   - `https://github.com/<owner>/<repo>/tree/<ref>/<folder>` — the repository at a branch, tag or commit, in that
     folder (ref must be one path segment: branches with `/` in the name are not supported here — use a tag, commit or
     a direct manifest link);
   - `https://example.com/path/sprigo-tutor.json` — a direct https link to one manifest (assets must stay on the same
     origin).
4. **Find tutors**, tick the ones you want, preview them, confirm you are responsible for the content and **Import
   selected**.

Only `https` is accepted. Requests never follow redirects, and private, loopback and local-network hosts are refused.
Relative art paths are resolved against the manifest URL and must stay on the same origin. Repo tutors are stored as
imported (they never write learner memory).

### Make it findable

Add the `sprigo-tutor` topic to your repository so it shows up on
[github.com/topics/sprigo-tutor](https://github.com/topics/sprigo-tutor). A short description naming your tutors and a
release tag (for example `v1.0.0`) also help: learners can then pin a version with
`https://github.com/<owner>/<repo>/tree/v1.0.0`.

### Updating a tutor

Bump `version` in the tutor's manifest (any different string counts as an update) and push. In Sprigo, a tutor imported
from a repo shows **Update**: it refetches the manifest and art, shows the version change (for example
`v1.0.0 → v1.1.0`), and replaces the tutor's details and art while keeping the tutor's id, its relationship and its
memories. If you edited the tutor in the app first, Sprigo warns that updating replaces your edits. You can edit a repo
tutor's name, persona, topics and voice in **My tutors**; its art is locked to the package while editing.

Re-importing a `.json` file always creates a new tutor.

## Art contract (format 2)

The full specification is in Sprigo's `docs/TUTOR_SPEC.md`. The short version:

### Character (`character.svg`, ≤ 256 KB)

- Root `<svg viewBox="0 0 200 200">` — the app draws it inside a locked Shadow DOM host, 100% × 100%,
  `preserveAspectRatio="xMidYMid meet"`.
- **Mouth frames:** elements with `data-mouth-frame="0"` (closed) … `"3"` (widest). Frames `0`, `1` and `2` are
  required; `3` is optional. The app shows only the frame matching the host's `data-mouth="0..3"`.
- **State parts (optional extra art):** elements with `data-when="idle"`, `"talking"`, `"thinking"` or `"listening"`.
  The app shows only the matching part (and falls back to `idle` when the SVG has none for the current state). Use these
  for things that should appear only in a state — the example's thought bubble and listening waves.
- **Do not try to style the host itself.** The app sets `data-state="idle|talking|thinking|listening"`,
  `data-mouth="0..3"` and `data-reduced` (empty, when reduced motion is on) on the host element. Author selectors may
  only target the host as a leading `:host` / `:host(...)` compound followed by a descendant or child combinator —
  for example `:host([data-state="talking"]) .cheek { opacity: 0.8; }`. Bare `:host { }`, `:host(...) { }`,
  `:is(:host)`, `:where(:host)`, `:host-context(...)` and sibling combinators are dropped.
- **Author CSS:** `<style>` is allowed and sanitized. Only `@media`, `@supports`, `@keyframes` (and
  `@-webkit-keyframes`) at-rules survive; `@import`, `@font-face`, `@namespace`, `@charset`, `@container` and any
  other at-rule are dropped. Only internal `url(#id)` references are allowed; `url(http…)`, `image-set()`,
  `attr()`, `expression()`, `behavior`, `-moz-binding`, URL-looking strings in custom properties and declarations are
  dropped. `@keyframes` selectors may be `from`, `to` or percentages. No backslash escapes survive (the sanitizer
  normalizes them). Wrap animations in `@media (prefers-reduced-motion: no-preference)` or neutralise them under
  `prefers-reduced-motion: reduce` — the app also pauses all animations and removes transitions while
  `data-reduced` is set.
- **No scripts or active content:** `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<audio>`,
  `<video>`, `<link>`, `<meta>`, `<base>`, forms, `<a>` (children are kept) are removed; every `on*` attribute is
  removed; `href`, `xlink:href` and `src` may only start with `#`.
- State values the app currently sends are `idle`, `talking` and `thinking`; `listening` is part of the same contract
  (the renderer and the preview support it) for screens or tools that drive it.
- Mouth output comes from the app's voice analyser (`onMouth`), mapped by `amplitudeToMouth` to 0–3 clamped to the
  frames present.

### Scene (`scene.svg`, ≤ 512 KB, or PNG/WebP ≤ 2 MB)

- Stateless: no mouth frames, no `data-when`; it only needs a numeric 4-value `viewBox` (for example
  `viewBox="0 0 400 300"`). It is sanitized with the same rules. PNG/WebP scenes follow the classic image rules.

### Limits

| Item | Limit |
| --- | --- |
| `sprigo-tutor.json` | 128 KB |
| `sprigo-tutors.json` | 512 KB, ≤ 20 folders |
| Character SVG | 256 KB |
| Scene SVG | 512 KB |
| Scene PNG / WebP | 2 MB |
| Whole tutor package (manifest + art) | 4 MB |
| `id` | ≤ 64 chars, lowercase slug |
| `name` | 1–40 chars (trimmed) |
| `persona` | 1–1500 chars |
| Topics | 1–6, id `^[a-z][A-Za-z0-9]{0,31}$` (not `free`), unique, goal ≤ 200 chars |
| Story | ≤ 8 moments, level 1–100 unique, text ≤ 160 chars |
| Art paths | ≤ 200 chars, relative, no `..`/empty segments/URLs/backslashes/query/fragment |

## Example manifest

```json
{
  "format": 2,
  "id": "moss-the-gardener",
  "version": "1.0.0",
  "name": "Moss",
  "gender": "m",
  "color": "#4f8a5b",
  "kokoroVoice": "am_michael",
  "persona": "Moss is a slow-talking greenhouse snail who tends a tiny herb garden on the windowsill…",
  "topics": [
    { "id": "garden", "goal": "plan a small herb garden for a windowsill and talk about what each plant needs" }
  ],
  "story": [
    { "level": 1, "text": "Moss says he once carried a whole lettuce leaf across the greenhouse on his back." }
  ],
  "art": { "character": "character.svg", "scene": "scene.svg" }
}
```
