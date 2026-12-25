# ReqRes Exporter

Copy or save HTTP request+response pairs to clipboard or file with one click in Caido.

<img width="605" height="169" alt="Context menu: Plugins → ReqRes Exporter" src="docs/screenshot.png" />

Built for bug-bounty reports and feeding AI context. It is the Caido equivalent of Burp's [Copy Request Response](https://portswigger.net/bappstore/0d05f52c00a64cb2b2bea68744f6316c), with a few extras.

---

## Install

In Caido: **Settings → Plugins → Install Package**, pick `plugin_package.zip` from this project's `dist/`, or from a GitHub release.

The sidebar gets a new **ReqRes Exporter** tab for settings.

---

## Commands (right-click menu)

Right-click one or more requests in **HTTP History**, **Search**, **Sitemap**, **Replay**, or any request/response pane:

| Command | What it does | Shortcut |
|---|---|---|
| **Copy Request & Response** | Full request + full response, using your default format. | **Ctrl/Cmd+Shift+C** |
| **Copy Req + Res Headers** | Request as-is, response with **no body** — the Burp parity move for "I want to see what the server returned without the payload". | **Ctrl/Cmd+Shift+H** |
| **Copy Headers Only** | Both sides, headers only. No bodies at all. | — |
| **Copy with Template** | Pick a named template you've saved. Templates let you combine include-flags + per-direction header exclusions. See [Templates](#templates). | — |
| **Save Request & Response to File** | Writes to your output directory. By default all selected requests go into **one combined file**; untick "Save all selected to a single file" in settings to get one file per request. | — |
| **Save with Template** | Pick a template and save it — e.g. a template with "response body off" gives you a save-headers-only file. | — |

Labels follow what the mode actually prints: if the response body is off, the label line becomes `===== RESPONSE (headers only) =====` so a later reader can tell at a glance.

Every command works on a single selection or a multi-selection. Keyboard shortcuts only fire in HTTP History and Sitemap (those are the pages Caido exposes the selection from).

---

## Settings (sidebar tab)

### Save to File

- **Directory** — where saved files land. Defaults to `~/Downloads` (or the Windows equivalent) if left empty.
- **Save all selected to a single file** — **on by default**. When off, each selected request writes to its own file.

### Default Format

The format every copy/save command uses *unless* you pick "Copy with Template" and choose a different one. Same editor shape as the template editor below — see [Format fields](#format-fields).

### Templates

Named formats. Shipped templates:

- **Natural** — full request + full response, no labels, no separators, nothing but the HTTP messages.
- **Full** — full request + full response with labels, separators, bundle header, timestamp and numbering.
- **Req Full · Res Headers** — request full, response headers only. Same shape as the "Copy Request + Response Headers" command but you can tweak it (e.g. also exclude specific response headers).
- **Headers Only** — both headers only, both bodies off.

Any template can be the **Default** — the Copy and Save commands then use it. Max **10** templates.

The grey line under each template's name is its auto-generated summary: `req: <mode> · res: <mode> · <exclude count> hdr excl · <decoration>`. You can't edit it; it just re-reads the template.

**Adding and removing excluded headers**: in the editor, type the name (or regex) in the input, press Enter or click **+**. Each entry becomes a chip; click the **×** on a chip to remove it. Hover turns the × red so it's obvious. Changes aren't saved until you click **Save**.

---

## Format fields

Both the Default Format editor and the Template editor expose the same fields, grouped:

### Request / Response (per direction)

- **Headers** — include the start line + headers of this side.
- **Body** — include the body. If both are off for one direction, that direction is omitted entirely from the output.
- **Exclude list** — header names or regex patterns to drop *from this direction only*. See [Exclude syntax](#exclude-syntax).

### Labels & separator (collapsible)

Three optional strings controlling what sits around each message:

- **Request label** — defaults to `===== REQUEST =====`. Checkbox toggles whether it's printed.
- **Response label** — defaults to `===== RESPONSE =====`.
- **Separator** — defaults to a long horizontal rule. Printed between pairs in a bundle and between the bundle header and the first pair.

### Decoration (collapsible)

- **Show bundle header** — `# ReqRes Exporter — N requests` at the top.
- **Show timestamp** — `# Exported: <iso-8601>` after the bundle header.
- **Show numbering for multiple** — `[N/M] /path` between pairs when more than one is selected. The host is dropped on purpose; it's in the request's first line right below.

---

## Exclude syntax

The exclude list is per-direction. Each entry is a **case-insensitive regex pattern** anchored to the full header name (`^<pattern>$`). You don't need to write the anchors.

| Entry | What it matches |
|---|---|
| `cookie` | just the `Cookie` header (exact match, case-insensitive) |
| `authorization` | just the `Authorization` header |
| `sec-.*` | every `Sec-*` header (`Sec-Ch-Ua`, `Sec-Fetch-Dest`, etc.) |
| `(cookie|authorization)` | either `Cookie` or `Authorization` |
| `x-.*` | every `X-*` header |
| `access-control-.*` | every CORS header the response sent back |

If a pattern isn't a valid regex, the plugin falls back to a literal case-insensitive match on the name — a typo like `co(okie` still just excludes a header literally called that, rather than crashing.

**Chaining**: an `Exclude Request Headers` list of `cookie, sec-.*, user-agent` strips all three off the *request*. The `Exclude Response Headers` list is independent — put `set-cookie, date, access-control-.*` there if you want the response trimmed differently.

---

## What the output looks like

Single pair (default format):

```
# ReqRes Exporter — 1 request
# Exported: 2026-12-24T10:24:26.363Z
────────────────────────────────────────────────────────────────────────
===== REQUEST =====
POST /anything/second HTTP/1.1
Host: httpbin.org
Content-Type: application/json
Accept: application/json
Content-Length: 50

{
  "title": "test",
  "vuln": "idor",
  "payload": "../"
}

===== RESPONSE =====
HTTP/1.1 200 OK
...
```

Three pairs, single-file mode (new default):

```
# ReqRes Exporter — 3 requests
# Exported: 2026-12-24T10:24:26.363Z
────────────────────────────────────────────────────────────────────────
[1/3] /anything/first
────────────────────────────────────────────────────────────────────────
===== REQUEST =====
GET /anything/first?id=1&name=salman HTTP/1.1
...

────────────────────────────────────────────────────────────────────────
[2/3] /anything/second
────────────────────────────────────────────────────────────────────────
===== REQUEST =====
POST /anything/second HTTP/1.1
...
```

Body handling, automatically:

- JSON is **pretty-printed**. The re-indenter walks the text — it never round-trips through `JSON.parse`, so 64-bit IDs and duplicate keys survive unchanged.
- `Content-Encoding: gzip|br|deflate|...` → replaced with `(compressed body omitted: <enc>)` instead of a wall of garbage.
- Binary bodies (>10% non-text in the first 4 KB) → `(binary body omitted)`.
- Empty bodies → section's body is skipped silently.

---

## Filenames

### Single-file (default when `>1` request selected)

```
ReqRes-<N>-<host>-<yyyy-mm-dd_hh-mm-ss>.txt
```

If the selection spans multiple hosts, the host part becomes `<first-host>+<count-extra>`.

### Per-pair (unchecked setting)

```
<host>_<path>_<yyyy-mm-dd_hh-mm-ss>.txt
```

Unsafe characters are replaced with `_`, path is truncated to 60 chars. If two pairs would collide, `_2`, `_3`, … is appended.

Timestamps are seconds-precision, not milliseconds — no more 23-character suffixes.

---

## Where files go

- If you've set an **Output Directory** in settings, there.
- Otherwise the backend's `getDefaultDir()` returns `~/Downloads` (Linux/macOS) or `C:\Users\<name>\Downloads` (Windows).

---

## Safety nets

- **Selecting more than 5 requests**: you get a confirm prompt first, so a stray Ctrl+A doesn't silently push 2000 requests through.
- **Output over 1 MB**: another confirm. Very large clipboard pastes can hang the receiving app; large files can take a moment to open.
- **Bulk fetches** are capped at 8 concurrent GraphQL requests to Caido.
- **Filename safety**: the backend refuses path separators (`/`, `\`) and `.` / `..` as filenames.

---

## Development

```bash
pnpm install
pnpm build         # produces dist/plugin_package.zip
pnpm typecheck
pnpm watch         # rebuild on change
```

Install the built zip into Caido via **Settings → Plugins → Install Package**.

### Tests

`plugin/src/*.test.ts` run under `node --test`, but **the repo's Node must be compiled with TypeScript support**. Debian/Kali's packaged `node` is not, so on those distros use:

```bash
npx tsx --test plugin/src/*.test.ts
```

(`tsx` is a devDep.)

### Project shape

- `plugin/src/format.ts` — pure functions: parse HTTP messages, format bundles, filter headers, pretty-print JSON, make filenames. No SDK imports. This is the only file you need to edit to change output.
- `plugin/src/index.ts` — Caido plugin surface: commands, menu items, shortcut, sidebar settings page, storage. Imports `format.ts`.
- `plugin/src/util.ts` — concurrency helper.
- `backend/src/index.ts` — a tiny Caido backend that only does two things: returns the default download directory, and writes files to disk. The frontend builds the file contents; the backend never looks at them.

### Storage model

Caido's `sdk.storage.set(...)` is **per-plugin, global**. Your output directory, "save as single file" setting, default format, and templates persist:

- across Caido restarts,
- across every project/workspace,
- for the installed plugin instance (uninstall erases storage).

Shape:

```ts
type StorageData = {
  outputDir: string;
  saveAsSingleFile: boolean;
  defaultTemplate: Format;
  templates: Template[]; // Template = Format + { id, name }
};
```

Old v1.0–1.2 storage is migrated on load: a legacy flat `excludeHeaders` list is applied to both `excludeRequestHeaders` and `excludeResponseHeaders`.
