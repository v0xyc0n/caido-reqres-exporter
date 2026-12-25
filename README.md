# ReqRes Exporter

Copy or save HTTP request+response pairs to clipboard or file with one click:

<img width="605" height="169" alt="Context menu: Plugins → ReqRes Exporter" src="docs/screenshot.png" />

Mostly vibecoded and in daily use by me.

## Contents

- [Features](#features)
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
- **Default format** – per-direction toggles (include headers / include body for request and response, independently), per-direction header excludes (regex, case-insensitive, e.g. `cookie`, `sec-.*`, `access-control-.*`), and toggle labels, separator, bundle header, timestamp and numbering
- **Templates** – named formats for "Copy with Template" and "Save with Template". Comes with *Natural* (plain request/response, no decoration), *Full* (everything on), *Req Full · Res Headers*, and *Headers Only*. Any template can be made the default.

JSON bodies are pretty-printed automatically. Compressed and binary bodies are replaced with a short placeholder instead of garbage. Labels adapt to what's actually printed — e.g. `===== RESPONSE (headers only) =====`. Exports over 1 MB or with more than 5 requests ask for confirmation first.

## Why?

Writing Pentest reports mostly. It is the equivalent for the Burp Plugin [Copy Request Response](https://portswigger.net/bappstore/0d05f52c00a64cb2b2bea68744f6316c), and I missed it in Caido. Also really useful for feeding context to AI for assistence in Bug Bounty.

## Why not just copy it manually?

Save yourself a few clicks. I especially found it useful for saving requests in BULK (just select more than one in your Caido history and it will save them all in the folder of your choosing, or stuffed into one combined file for your report).
