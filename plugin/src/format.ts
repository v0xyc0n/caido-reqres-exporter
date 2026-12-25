export type Pair = {
  requestRaw: string;
  responseRaw: string | null;
  host: string;
  path: string;
};

export type Format = {
  // Per-direction content toggles.
  requestIncludeHeaders: boolean;
  requestIncludeBody: boolean;
  responseIncludeHeaders: boolean;
  responseIncludeBody: boolean;

  // Per-direction header exclusion (regex patterns, case-insensitive, matched
  // against the whole header name). An empty list excludes nothing.
  excludeRequestHeaders: string[];
  excludeResponseHeaders: string[];

  // Labels + separator.
  requestLabel: string;
  responseLabel: string;
  separator: string;
  showRequestLabel: boolean;
  showResponseLabel: boolean;
  showSeparator: boolean;

  // Bundle decoration.
  showBundleHeader: boolean;
  showTimestamp: boolean;
  showNumbering: boolean;
};

export type Template = Format & { id: string; name: string };

// Per-call overrides for processMessage, used by commands like "Copy Headers
// Only" and "Copy Request + Response Headers". Fields set here override the
// equivalent template fields for the duration of the call only.
export type RenderOptions = {
  requestIncludeHeaders?: boolean;
  requestIncludeBody?: boolean;
  responseIncludeHeaders?: boolean;
  responseIncludeBody?: boolean;
};

const NO_RESPONSE_TEXT = "(no response captured)";

export const DEFAULT_FORMAT: Format = {
  requestIncludeHeaders: true,
  requestIncludeBody: true,
  responseIncludeHeaders: true,
  responseIncludeBody: true,
  excludeRequestHeaders: [],
  excludeResponseHeaders: [],
  requestLabel: "===== REQUEST =====",
  responseLabel: "===== RESPONSE =====",
  separator: "─".repeat(72),
  showRequestLabel: true,
  showResponseLabel: true,
  showSeparator: true,
  showBundleHeader: true,
  showTimestamp: true,
  showNumbering: true,
};

export const INITIAL_TEMPLATES: Template[] = [
  {
    ...DEFAULT_FORMAT,
    id: "natural",
    name: "Natural",
    showRequestLabel: false,
    showResponseLabel: false,
    showSeparator: false,
    showBundleHeader: false,
    showTimestamp: false,
    showNumbering: false,
  },
  { ...DEFAULT_FORMAT, id: "full", name: "Full" },
  {
    ...DEFAULT_FORMAT,
    id: "req-full-res-headers",
    name: "Req Full · Res Headers",
    responseIncludeBody: false,
  },
  {
    ...DEFAULT_FORMAT,
    id: "headers-only",
    name: "Headers Only",
    requestIncludeBody: false,
    responseIncludeBody: false,
  },
];

// Migrate a legacy stored Format (v1.0 – v1.2) into the new shape. Old shape
// had a single `excludeHeaders` list applied to both directions and no
// per-direction include toggles; both are preserved when present.
export function migrateFormat(raw: unknown): Format {
  const r = (raw ?? {}) as Partial<Format> & { excludeHeaders?: string[] };
  const legacyExcl = Array.isArray(r.excludeHeaders) ? r.excludeHeaders : [];
  return {
    ...DEFAULT_FORMAT,
    ...r,
    excludeRequestHeaders:
      r.excludeRequestHeaders ?? legacyExcl ?? DEFAULT_FORMAT.excludeRequestHeaders,
    excludeResponseHeaders:
      r.excludeResponseHeaders ?? legacyExcl ?? DEFAULT_FORMAT.excludeResponseHeaders,
  };
}

// ─── HTTP Message Processing ──────────────────────────────────────────────────

type Message = { head: string; eol: string; body: string };

function splitMessage(raw: string): Message | null {
  for (const eol of ["\r\n", "\n"]) {
    const idx = raw.indexOf(eol + eol);
    if (idx !== -1) {
      return { head: raw.slice(0, idx), eol, body: raw.slice(idx + eol.length * 2) };
    }
  }
  return null;
}

function headerName(line: string): string | null {
  const colon = line.indexOf(":");
  return colon === -1 ? null : line.slice(0, colon).trim().toLowerCase();
}

function headerValue(msg: Message, name: string): string | null {
  for (const line of msg.head.split(msg.eol).slice(1)) {
    if (headerName(line) === name) return line.slice(line.indexOf(":") + 1).trim();
  }
  return null;
}

// Compile exclude patterns once. Each entry is treated as a case-insensitive
// regex matched against the full header name (anchored). Invalid regex falls
// back to a literal string match so a typo like "Co(okie" still excludes a
// header named "Co(okie" rather than throwing.
function compileExcludes(exclude: string[]): (name: string) => boolean {
  const patterns = exclude
    .map((e) => e.trim())
    .filter(Boolean)
    .map((e) => {
      try {
        return new RegExp(`^${e}$`, "i");
      } catch {
        const lit = e.toLowerCase();
        return { test: (s: string) => s.toLowerCase() === lit } as RegExp;
      }
    });
  if (patterns.length === 0) return () => false;
  return (name: string) => patterns.some((p) => p.test(name));
}

function filterHeaders(msg: Message, exclude: string[]): string {
  const shouldDrop = compileExcludes(exclude);
  const [startLine, ...headers] = msg.head.split(msg.eol);
  const kept = headers.filter((line) => {
    const name = headerName(line);
    return name === null || !shouldDrop(name);
  });
  return [startLine, ...kept].join(msg.eol);
}

function looksBinary(body: string): boolean {
  const len = Math.min(body.length, 4096);
  let bad = 0;
  for (let i = 0; i < len; i++) {
    const c = body.charCodeAt(i);
    if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 0xfffd) bad++;
  }
  return len > 0 && bad / len > 0.1;
}

// Re-indents textually instead of JSON.stringify(JSON.parse(...)) so numbers beyond
// double precision (e.g. 64-bit IDs) and duplicate keys survive unchanged.
export function prettyJson(body: string): string {
  const text = body.trim();
  if (!/^[[{]/.test(text)) return body;
  try {
    JSON.parse(text);
  } catch {
    return body;
  }

  let out = "";
  let depth = 0;
  let inString = false;
  const newline = () => "\n" + "  ".repeat(depth);

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inString = false;
      continue;
    }
    switch (c) {
      case '"':
        inString = true;
        out += c;
        break;
      case "{":
      case "[": {
        let j = i + 1;
        while (j < text.length && /\s/.test(text[j])) j++;
        if (text[j] === "}" || text[j] === "]") {
          out += c + text[j];
          i = j;
        } else {
          depth++;
          out += c + newline();
        }
        break;
      }
      case "}":
      case "]":
        depth--;
        out += newline() + c;
        break;
      case ",":
        out += "," + newline();
        break;
      case ":":
        out += ": ";
        break;
      case " ":
      case "\t":
      case "\n":
      case "\r":
        break;
      default:
        out += c;
    }
  }
  return out;
}

function renderBody(msg: Message): string {
  const encoding = headerValue(msg, "content-encoding");
  if (encoding && encoding.toLowerCase() !== "identity") {
    return `(compressed body omitted: ${encoding})`;
  }
  if (looksBinary(msg.body)) return "(binary body omitted)";
  return prettyJson(msg.body);
}

type MessageOptions = {
  excludeHeaders: string[];
  includeHeaders: boolean;
  includeBody: boolean;
};

// Returns the formatted message. Returns null when both headers and body are
// excluded, so callers can skip the section entirely.
export function processMessage(raw: string, opts: MessageOptions): string | null {
  if (!opts.includeHeaders && !opts.includeBody) return null;

  const msg = splitMessage(raw);
  if (!msg) {
    // Can't parse — return as-is when anything was requested, else null.
    return raw.trimEnd();
  }

  const head = opts.includeHeaders ? filterHeaders(msg, opts.excludeHeaders) : "";
  const hasBody = msg.body.trim() !== "";
  const wantBody = opts.includeBody && hasBody;

  if (opts.includeHeaders && !wantBody) return head;
  if (!opts.includeHeaders && wantBody) return renderBody(msg).trimEnd();
  if (!opts.includeHeaders && !wantBody) return head; // never-both edge: empty
  return head + msg.eol + msg.eol + renderBody(msg).trimEnd();
}

// ─── Output ───────────────────────────────────────────────────────────────────

// Section header for a pair inside a multi-pair bundle. The host and query are
// dropped on purpose — they already appear in the request's first line below.
function pairSectionHeader(pair: Pair, index: number, total: number): string {
  const pathOnly = pair.path.split("?")[0] || pair.path;
  return `[${index + 1}/${total}] ${pathOnly}`;
}

function resolveRequestOptions(format: Format, opts: RenderOptions): MessageOptions {
  return {
    excludeHeaders: format.excludeRequestHeaders,
    includeHeaders: opts.requestIncludeHeaders ?? format.requestIncludeHeaders,
    includeBody: opts.requestIncludeBody ?? format.requestIncludeBody,
  };
}

function resolveResponseOptions(format: Format, opts: RenderOptions): MessageOptions {
  return {
    excludeHeaders: format.excludeResponseHeaders,
    includeHeaders: opts.responseIncludeHeaders ?? format.responseIncludeHeaders,
    includeBody: opts.responseIncludeBody ?? format.responseIncludeBody,
  };
}

// Append a parenthesised mode suffix to a label when only part of the message
// is being printed. Keeps any trailing ===== decoration intact, so
// "===== REQUEST =====" becomes "===== REQUEST (headers only) =====".
function annotateLabel(base: string, includeHeaders: boolean, includeBody: boolean): string {
  if (includeHeaders && includeBody) return base;
  const suffix = includeHeaders ? "headers only" : includeBody ? "body only" : "empty";
  const trailing = base.match(/\s*=+\s*$/);
  if (trailing) {
    const stem = base.slice(0, base.length - trailing[0].length).replace(/\s+$/, "");
    return `${stem} (${suffix})${trailing[0].replace(/^\s*/, " ")}`;
  }
  return `${base} (${suffix})`;
}

function formatPair(
  pair: Pair,
  format: Format,
  opts: RenderOptions,
  index: number,
  total: number
): string {
  const separator = format.showSeparator && format.separator ? format.separator : null;
  const lines: string[] = [];

  if (separator) lines.push(separator);
  if (format.showNumbering && total > 1) {
    lines.push(pairSectionHeader(pair, index, total));
    if (separator) lines.push(separator);
  }

  const reqOpts = resolveRequestOptions(format, opts);
  const resOpts = resolveResponseOptions(format, opts);
  const reqText = processMessage(pair.requestRaw, reqOpts);
  const resText = pair.responseRaw ? processMessage(pair.responseRaw, resOpts) : NO_RESPONSE_TEXT;

  if (reqText !== null) {
    if (format.showRequestLabel && format.requestLabel) {
      lines.push(annotateLabel(format.requestLabel, reqOpts.includeHeaders, reqOpts.includeBody));
    }
    lines.push(reqText);
  }
  if (resText !== null) {
    if (reqText !== null) lines.push("");
    if (format.showResponseLabel && format.responseLabel) {
      const resLabel = pair.responseRaw
        ? annotateLabel(format.responseLabel, resOpts.includeHeaders, resOpts.includeBody)
        : format.responseLabel;
      lines.push(resLabel);
    }
    lines.push(resText);
  }

  return lines.join("\n");
}

export function formatBundle(pairs: Pair[], format: Format, opts: RenderOptions = {}): string {
  const header: string[] = [];
  if (format.showBundleHeader) {
    header.push(`# ReqRes Exporter — ${pairs.length} request${pairs.length === 1 ? "" : "s"}`);
  }
  if (format.showTimestamp) header.push(`# Exported: ${new Date().toISOString()}`);
  if (header.length > 0) header.push("");

  const bodies = pairs.map((p, i) => formatPair(p, format, opts, i, pairs.length));
  // Lone surrogates make Caido's frontend→backend bridge reject the string on save.
  return (header.join("\n") + bodies.join("\n\n") + "\n").toWellFormed();
}

export const LARGE_OUTPUT_BYTES = 1024 * 1024;

export function byteSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Short timestamp for filenames: YYYY-MM-DD_HH-MM-SS, no milliseconds.
function shortTimestamp(): string {
  return new Date().toISOString().replace("T", "_").replace(/\.\d+Z$/, "").replace(/:/g, "-");
}

function safeChunk(s: string, max: number): string {
  return s.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, max);
}

// One filename per pair: <host>_<path>_<timestamp>.txt
export function makeFilenames(pairs: Pair[]): string[] {
  const ts = shortTimestamp();
  const used = new Set<string>();
  return pairs.map((pair) => {
    const safeHost = safeChunk(pair.host, 80);
    const safePath = safeChunk(pair.path, 60);
    const base = `${safeHost}_${safePath}_${ts}`;
    let name = `${base}.txt`;
    for (let n = 2; used.has(name); n++) name = `${base}_${n}.txt`;
    used.add(name);
    return name;
  });
}

// Single filename for a combined bundle: ReqRes-<N>-<host>-<timestamp>.txt
// Host is taken from the first pair; "+N" appended when pairs span more hosts.
export function makeCombinedFilename(pairs: Pair[]): string {
  const ts = shortTimestamp();
  if (pairs.length === 0) return `ReqRes-0-${ts}.txt`;
  const hosts = new Set(pairs.map((p) => p.host));
  const firstHost = safeChunk(pairs[0].host, 60);
  const hostPart = hosts.size > 1 ? `${firstHost}+${hosts.size - 1}` : firstHost;
  return `ReqRes-${pairs.length}-${hostPart}-${ts}.txt`;
}

export function templateSummary(format: Format): string {
  const parts: string[] = [];

  const reqMode = describeDirection(format.requestIncludeHeaders, format.requestIncludeBody);
  const resMode = describeDirection(format.responseIncludeHeaders, format.responseIncludeBody);
  parts.push(`req: ${reqMode} · res: ${resMode}`);

  const exclCount =
    format.excludeRequestHeaders.length + format.excludeResponseHeaders.length;
  if (exclCount > 0) parts.push(`${exclCount} hdr excl`);

  const deco: string[] = [];
  if (format.showRequestLabel || format.showResponseLabel) deco.push("labels");
  if (format.showSeparator) deco.push("separator");
  if (format.showBundleHeader) deco.push("header");
  if (format.showTimestamp) deco.push("timestamp");
  if (format.showNumbering) deco.push("numbering");
  if (deco.length > 0) parts.push(deco.join("+"));

  return parts.join(" · ");
}

function describeDirection(h: boolean, b: boolean): string {
  if (h && b) return "full";
  if (h) return "headers";
  if (b) return "body";
  return "off";
}
