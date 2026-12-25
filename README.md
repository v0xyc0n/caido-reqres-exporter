# ReqRes Exporter

Copy or save HTTP request+response pairs to clipboard or file with one click:

<img width="605" height="169" alt="Context menu: Plugins → ReqRes Exporter" src="docs/screenshot.png" />

Mostly vibecoded and in daily use by me.

## Contents

- [Features](#features)
- [Templates](#templates)
- [Exclude syntax](#exclude-syntax)
- [Filenames](#filenames)
- [Why?](#why)
- [Why not just copy it manually?](#why-not-just-copy-it-manually)

## Features

Right-click one or more requests (in HTTP History, Search, Sitemap, or the request/response panes) to get:

- **Copy Request & Response** – copy using the default format (or press Cmd/Ctrl+Shift+C with requests selected in HTTP History or Sitemap)
- **Copy Req + Res Headers** – full request, response with no body (Cmd/Ctrl+Shift+H) — Burp's `Copy request + response headers`
- **Copy Headers Only** – copy without bodies
- **Copy with Template** – pick one of your templates
- **Save Request & Response to File** – all selected go into one combined file by default, or one file per request if you untick it in settings
- **Save with Template** – pick a template and save with it

Configure everything in the **ReqRes Exporter** tab in the sidebar:

- **Output directory** for saved files, and whether to save as one combined file or one file per request
- **Default format** – per-direction toggles (include headers / include body for request and response, independently), per-direction header excludes (regex, case-insensitive), and toggle labels, separator, bundle header, timestamp and numbering
- **Templates** – named formats for "Copy with Template" and "Save with Template"

JSON bodies are pretty-printed automatically. Compressed and binary bodies are replaced with a short placeholder instead of garbage. Labels adapt to what's actually printed — e.g. `===== RESPONSE (headers only) =====`. Exports over 1 MB or with more than 5 requests ask for confirmation first.

## Templates

Each template is a saved format: per-direction include toggles, per-direction exclude lists, and the decoration settings (labels, separator, bundle header, timestamp, numbering). Ships with:

- **Natural** – plain request/response, no decoration
- **Full** – everything on (labels, separator, bundle header, timestamp, numbering)
- **Req Full · Res Headers** – request full, response body off
- **Headers Only** – both headers only, both bodies off

Add your own in the sidebar — up to 10. Any template can be made the **Default**, which is what the plain Copy and Save commands use. Templates are exposed through "Copy with Template" and "Save with Template" in the context menu.

## Exclude syntax

Each entry in a per-direction Exclude list is a **case-insensitive regex anchored to the full header name** (`^<pattern>$`). Invalid regex falls back to a literal name match so a typo doesn't crash.

| Entry | Matches |
|---|---|
| `cookie` | just `Cookie` |
| `authorization` | just `Authorization` |
| `sec-.*` | every `Sec-*` header (`Sec-Ch-Ua`, `Sec-Fetch-Dest`, …) |
| `(cookie\|authorization)` | either |
| `x-.*` | every `X-*` header |
| `access-control-.*` | every CORS header the response sent |

Request and response excludes are independent — put `cookie, authorization, sec-.*` on the request side and `set-cookie, date, access-control-.*` on the response side.

Chips in the editor: type a name or regex, press Enter or **+**. Click the **×** on a chip (red on hover) to remove. Changes save when you click **Save Format**.

## Filenames

Single-file saves (default, multi-selection):

```
ReqRes-<N>-<host>-<yyyy-mm-dd_hh-mm-ss>.txt
```

If the selection spans multiple hosts the host becomes `<first-host>+<extra-count>`.

Per-pair saves (when "Save all selected to a single file" is off, or when only one request is selected):

```
<host>_<path>_<yyyy-mm-dd_hh-mm-ss>.txt
```

Unsafe characters are replaced with `_`; path is truncated to 60 chars. Collisions get `_2`, `_3`, …

Default output directory is your `~/Downloads` (or OS equivalent) unless you set one in the sidebar.

## Why?

Writing Pentest reports mostly. It is the equivalent for the Burp Plugin [Copy Request Response](https://portswigger.net/bappstore/0d05f52c00a64cb2b2bea68744f6316c), and I missed it in Caido. Also really useful for feeding context to AI for assistence in Bug Bounty.

## Why not just copy it manually?

Save yourself a few clicks. I especially found it useful for saving requests in BULK (just select more than one in your Caido history and it will save them all in the folder of your choosing, or stuffed into one combined file for your report).
