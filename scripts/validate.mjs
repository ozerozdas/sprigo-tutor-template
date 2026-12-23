#!/usr/bin/env node
// Dependency-free validator for this tutor repository. It checks the same essentials the Sprigo app checks when it
// imports a repository tutor: the index and manifest fields, relative path rules, size limits, SVG contract and
// forbidden markup/CSS. The app still runs the full XML parse, DOMPurify sanitization and contract check on import.
//
// Usage: node scripts/validate.mjs [repository-root]
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(process.argv[2] ?? DEFAULT_ROOT);

// Limits and rules mirrored from the app (src/tutors.ts, src/tutorArt.ts, src/tutorRepo.ts).
const INDEX_FILE = "sprigo-tutors.json";
const MANIFEST_FILE = "sprigo-tutor.json";
const MANIFEST_MAX = 128 * 1024;
const INDEX_MAX = 512 * 1024;
const CHARACTER_SVG_MAX = 256 * 1024;
const SCENE_SVG_MAX = 512 * 1024;
const SCENE_IMAGE_MAX = 2 * 1024 * 1024;
const PACKAGE_MAX = 4 * 1024 * 1024;
const TUTORS_MAX = 20;
const PATH_MAX = 200;
const NAME_MAX = 40;
const PERSONA_MAX = 1500;
const TOPIC_GOAL_MAX = 200;
const TOPICS_MAX = 6;
const STORY_MAX = 8;
const STORY_TEXT_MAX = 160;
const MAX_LEVEL = 100;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const VOICE = /^[ab][fm]_[a-z]+$/;
const TOPIC_ID = /^[a-z][A-Za-z0-9]{0,31}$/;
const KOKORO_VOICES = [
  "af_alloy", "af_aoede", "af_bella", "af_heart", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
  "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa",
  "bf_alice", "bf_emma", "bf_isabella", "bf_lily",
  "bm_daniel", "bm_fable", "bm_george", "bm_lewis",
];
const FACE_ENUMS = {
  head: ["round", "oval", "square"], ears: ["small", "big"], eyes: ["round", "almond", "sleepy"],
  brows: ["flat", "arched", "thick"], nose: ["button", "long", "wide"], mouth: ["small", "wide", "smile"],
  hair: ["short", "bun", "long", "curly", "ponytail", "bald"], facialHair: ["none", "beard", "mustache"],
  outfit: ["shirt", "chef", "coat", "blazer", "tshirt"], accessory: ["none", "glasses", "chefHat", "cap", "earrings"],
};
const MANIFEST_KEYS = new Set(["format", "id", "version", "name", "gender", "color", "kokoroVoice", "persona", "face", "topics", "story", "art"]);
const FORBIDDEN_TAGS = new Set(["script", "foreignobject", "iframe", "object", "embed", "audio", "video", "link", "meta", "base", "form", "input", "button", "textarea", "a"]);
const ALLOWED_AT_RULES = new Set(["media", "supports", "keyframes", "-webkit-keyframes"]);

const errors = [];
const err = (where, message) => errors.push(`${where}: ${message}`);
const bytesOf = (text) => Buffer.byteLength(text, "utf8");

function isObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Same relative-path rules the app applies to index folders, manifest `art.*` and repo subfolders. */
function artPathProblem(path) {
  if (typeof path !== "string" || !path) return "must be a relative file path";
  if (path.length > PATH_MAX) return `is longer than ${PATH_MAX} characters`;
  if (/[\u0000-\u001f\u007f]/.test(path)) return "contains control characters";
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return "must be a relative path, not a URL";
  if (path.startsWith("/") || path.startsWith("\\")) return "must be a relative path, not an absolute path";
  if (path.includes("\\")) return "must use / between folders";
  if (path.includes("?") || path.includes("#")) return "must not contain a query or fragment";
  if (/%2e|%2f|%5c/i.test(path)) return "must not contain percent-encoded path separators";
  if (path.split("/").some((s) => s === "" || s === "." || s === "..")) return "must not contain empty, . or .. segments";
  return null;
}

function insideRoot(rel) {
  const full = resolve(root, rel);
  return full === root || full.startsWith(root + sep) ? full : null;
}

function readTextFile(rel, where, max, errorsOut) {
  const full = insideRoot(rel);
  if (!full) { err(where, "escapes the repository root"); return null; }
  if (!existsSync(full) || !statSync(full).isFile()) { err(where, `file not found (${rel})`); return null; }
  const size = statSync(full).size;
  if (max !== null && size > max) { err(where, `is ${size} bytes, larger than ${max / 1024} KB`); return null; }
  try {
    return { text: readFileSync(full, "utf8"), size, full };
  } catch (e) {
    err(where, `could not be read (${e.message})`);
    return null;
  }
}

function checkTrimmedString(value, path, min, max) {
  if (typeof value !== "string") { err(path, "must be a string"); return; }
  const t = value.trim();
  if (t.length < min) err(path, min === 1 ? "must not be empty" : `must be at least ${min} characters`);
  if (t.length > max) err(path, `must be at most ${max} characters`);
}

function checkManifest(manifest, where) {
  if (!isObject(manifest)) { err(where, "must be a JSON object"); return; }
  for (const key of Object.keys(manifest)) if (!MANIFEST_KEYS.has(key)) err(where, `unknown field "${key}"`);
  for (const key of ["format", "id", "version", "name", "gender", "color", "kokoroVoice", "persona", "topics", "art"]) {
    if (manifest[key] === undefined) err(where, `missing required field "${key}"`);
  }
  if (manifest.format !== 2) err(where, "format must be 2");
  if (manifest.id !== undefined) {
    if (typeof manifest.id !== "string" || manifest.id.length > 64 || !SLUG.test(manifest.id)) err(where, "id must be a lowercase slug up to 64 characters (a-z, 0-9, single hyphens)");
  }
  if (manifest.version !== undefined) {
    if (typeof manifest.version !== "string" || manifest.version.length > 40 || !VERSION.test(manifest.version)) err(where, "version must be semver like 1.0.0");
  }
  checkTrimmedString(manifest.name, `${where} name`, 1, NAME_MAX);
  if (manifest.gender !== "f" && manifest.gender !== "m") err(where, 'gender must be "f" or "m"');
  if (typeof manifest.color !== "string" || !COLOR.test(manifest.color)) err(where, "color must be a hex color like #2f80ed");
  if (typeof manifest.kokoroVoice !== "string" || !VOICE.test(manifest.kokoroVoice)) err(where, "kokoroVoice must look like af_heart or am_michael");
  else {
    if (!KOKORO_VOICES.includes(manifest.kokoroVoice)) err(where, `kokoroVoice "${manifest.kokoroVoice}" is not one of the app's Kokoro voices`);
    if (manifest.gender === "f" || manifest.gender === "m") {
      if (manifest.kokoroVoice[1] !== manifest.gender) err(where, `kokoroVoice "${manifest.kokoroVoice}" does not match gender "${manifest.gender}"`);
    }
  }
  checkTrimmedString(manifest.persona, `${where} persona`, 1, PERSONA_MAX);

  if (manifest.face !== undefined) {
    if (!isObject(manifest.face)) err(where, "face must be an object");
    else {
      const faceKeys = new Set([...Object.keys(FACE_ENUMS), "skin", "hairColor"]);
      for (const key of Object.keys(manifest.face)) if (!faceKeys.has(key)) err(where, `face.${key} is not a field`);
      for (const [key, values] of Object.entries(FACE_ENUMS)) {
        if (!values.includes(manifest.face[key])) err(where, `face.${key} must be one of ${values.join(", ")}`);
      }
      if (!Number.isInteger(manifest.face.skin) || manifest.face.skin < 0 || manifest.face.skin > 4) err(where, "face.skin must be an integer 0–4");
      if (!Number.isInteger(manifest.face.hairColor) || manifest.face.hairColor < 0 || manifest.face.hairColor > 5) err(where, "face.hairColor must be an integer 0–5");
    }
  }

  if (!Array.isArray(manifest.topics)) err(where, "topics must be an array");
  else {
    if (manifest.topics.length < 1 || manifest.topics.length > TOPICS_MAX) err(where, `topics must have 1–${TOPICS_MAX} entries`);
    const ids = new Set();
    for (const [i, topic] of manifest.topics.entries()) {
      const at = `${where} topics[${i}]`;
      if (!isObject(topic)) { err(at, "must be an object"); continue; }
      for (const key of Object.keys(topic)) if (key !== "id" && key !== "goal") err(at, `unknown field "${key}"`);
      if (typeof topic.id !== "string" || !TOPIC_ID.test(topic.id)) err(at, "id must start with a lowercase letter and use letters/digits (max 32)");
      else if (topic.id === "free") err(at, 'id "free" is reserved for free talk');
      else if (ids.has(topic.id)) err(at, `id "${topic.id}" is used twice`);
      else ids.add(topic.id);
      checkTrimmedString(topic.goal, `${at}.goal`, 1, TOPIC_GOAL_MAX);
    }
  }

  if (manifest.story !== undefined) {
    if (!Array.isArray(manifest.story)) err(where, "story must be an array");
    else {
      if (manifest.story.length > STORY_MAX) err(where, `story must have at most ${STORY_MAX} entries`);
      const levels = new Set();
      for (const [i, moment] of manifest.story.entries()) {
        const at = `${where} story[${i}]`;
        if (!isObject(moment)) { err(at, "must be an object"); continue; }
        for (const key of Object.keys(moment)) if (key !== "level" && key !== "text") err(at, `unknown field "${key}"`);
        if (!Number.isInteger(moment.level) || moment.level < 1 || moment.level > MAX_LEVEL) err(at, `level must be an integer 1–${MAX_LEVEL}`);
        else if (levels.has(moment.level)) err(at, `level ${moment.level} is used twice`);
        else levels.add(moment.level);
        checkTrimmedString(moment.text, `${at}.text`, 1, STORY_TEXT_MAX);
      }
    }
  }

  if (manifest.art !== undefined) {
    if (!isObject(manifest.art)) err(where, "art must be an object");
    else {
      for (const key of Object.keys(manifest.art)) if (key !== "character" && key !== "scene") err(where, `art.${key} is not a field`);
      if (!manifest.art.character && !manifest.art.scene) err(where, "art needs character or scene");
      for (const key of ["character", "scene"]) {
        if (manifest.art[key] === undefined) continue;
        const problem = artPathProblem(manifest.art[key]);
        if (problem) err(`${where} art.${key}`, problem);
        else {
          const ext = extname(manifest.art[key]).slice(1).toLowerCase();
          if (key === "character" && ext !== "svg") err(`${where} art.character`, "must be an .svg file");
          if (key === "scene" && ext !== "svg" && ext !== "png" && ext !== "webp") err(`${where} art.scene`, "must be an .svg, .png or .webp file");
        }
      }
    }
  }
}

// ---- SVG / CSS checks ----

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, " ");
}

function normalizeCss(css) {
  return stripCssComments(css)
    .replace(/\\([0-9a-fA-F]{1,6})[ \t\r\n\f]?/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
    })
    .replace(/\\(.)/g, (_, c) => {
      const code = c.codePointAt(0);
      return /["'\\]/.test(c) || code < 0x20 || code === 0x7f ? " " : c;
    });
}

function checkCss(css, where, errorsOut) {
  const text = normalizeCss(css);
  for (const m of text.matchAll(/@([A-Za-z-]+)/g)) {
    if (!ALLOWED_AT_RULES.has(m[1].toLowerCase())) errorsOut.push(`${where}: uses forbidden at-rule @${m[1]} (only @media, @supports and @keyframes are allowed)`);
  }
  for (const m of text.matchAll(/url\s*\(([^)]*)\)/gi)) {
    const inner = m[1].trim().replace(/^["']|["']$/g, "").trim();
    if (!/^#[A-Za-z0-9_-]+$/.test(inner)) errorsOut.push(`${where}: url(${inner}) must point inside the SVG with url(#id)`);
  }
  for (const m of text.matchAll(/(?:image-set|image|src|cross-fade|attr|expression)\s*\(/gi)) {
    errorsOut.push(`${where}: uses forbidden CSS function ${m[0].replace(/\s+$/, "")}`);
  }
  if (/(?:^|[;{\s])behavior\s*:/i.test(text) || /-moz-binding\s*:/i.test(text)) errorsOut.push(`${where}: behavior / -moz-binding is not allowed`);
  if (/\b(?:https?|ftp|javascript|data|file)\s*:/i.test(text) || text.includes("://")) errorsOut.push(`${where}: external URLs or schemes are not allowed in CSS`);
}

function parseAttrs(source) {
  const attrs = new Map();
  for (const m of source.matchAll(/([A-Za-z_:][A-Za-z0-9:._-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs.set(m[1], m[2] ?? m[3] ?? "");
  }
  return attrs;
}

// ---- :host selector restriction (mirrors hostSelectorAllowed in the app's src/tutorArt.ts) ----

function skipCssString(css, i) {
  const quote = css[i];
  i++;
  while (i < css.length) {
    if (css[i] === quote) return i + 1;
    if (css[i] === "\n" || css[i] === "\r") return i;
    i++;
  }
  return i;
}

function findMatchingBrace(css, open) {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const ch = css[i];
    if (ch === '"' || ch === "'") { i = skipCssString(css, i) - 1; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth === 0) return i; }
  }
  return css.length;
}

function findRuleBoundary(css, from) {
  let paren = 0, bracket = 0;
  for (let i = from; i < css.length; i++) {
    const ch = css[i];
    if (ch === '"' || ch === "'") { i = skipCssString(css, i) - 1; continue; }
    if (ch === "(") paren++;
    else if (ch === ")") paren = Math.max(0, paren - 1);
    else if (ch === "[") bracket++;
    else if (ch === "]") bracket = Math.max(0, bracket - 1);
    else if (paren === 0 && bracket === 0) {
      if (ch === "{") return { at: i, ch: "{" };
      if (ch === ";") return { at: i, ch: ";" };
      if (ch === "}") return { at: i, ch: "" };
    }
  }
  return { at: css.length, ch: "" };
}

function splitTopLevel(s, delim) {
  const out = [];
  let start = 0, paren = 0, bracket = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' || ch === "'") { i = skipCssString(s, i) - 1; continue; }
    if (ch === "(") paren++;
    else if (ch === ")") paren = Math.max(0, paren - 1);
    else if (ch === "[") bracket++;
    else if (ch === "]") bracket = Math.max(0, bracket - 1);
    else if (ch === delim && paren === 0 && bracket === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}

/** A selector may mention :host only as a leading :host / :host(...) compound followed by a descendant (whitespace)
 *  or child (>) combinator with a non-empty selector. Bare :host, :host(...) without a combinator, :is(:host),
 *  :where(:host), :host-context(...), sibling combinators and a later :host are all dropped by the app. */
function hostSelectorAllowed(selector) {
  const s = selector.trim();
  if (!/:host/i.test(s)) return true;
  if (!/^:host(?![\w-])/i.test(s)) return false;
  let i = 5;
  if (s[i] === "(") {
    let depth = 0, closed = false;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"' || ch === "'") { i = skipCssString(s, i) - 1; continue; }
      if (ch === "(") depth++;
      else if (ch === ")") { depth--; if (depth === 0) { i++; closed = true; break; } }
    }
    if (!closed) return false;
  }
  const restRaw = s.slice(i);
  if (/:host/i.test(restRaw)) return false;
  if (restRaw.startsWith(">")) return restRaw.slice(1).trim().length > 0;
  if (!/^\s/.test(restRaw)) return false;
  const after = restRaw.trimStart();
  if (!after || /^[+~]/.test(after)) return false;
  if (after.startsWith(">")) return after.slice(1).trim().length > 0;
  return true;
}

function checkHostSelectors(css, where, errorsOut) {
  const text = normalizeCss(css);
  const report = (prelude) => {
    for (const sel of splitTopLevel(prelude, ",")) {
      const s = sel.trim();
      if (/:host/i.test(s) && !hostSelectorAllowed(s)) {
        errorsOut.push(`${where}: selector "${s}" uses :host in a form the app drops (only a leading :host or :host(...) followed by a descendant or child combinator is allowed)`);
      }
    }
  };
  const walk = (sheet) => {
    let i = 0;
    while (i < sheet.length) {
      while (i < sheet.length && /\s/.test(sheet[i])) i++;
      if (i >= sheet.length) break;
      if (sheet[i] === ";" || sheet[i] === "}") { i++; continue; }
      if (sheet[i] === "@") {
        const nameMatch = /^@([A-Za-z-]+)/.exec(sheet.slice(i));
        const boundary = findRuleBoundary(sheet, i + 1);
        if (!nameMatch) {
          i = boundary.ch === "{" ? findMatchingBrace(sheet, boundary.at) + 1 : boundary.at + 1;
          continue;
        }
        const name = nameMatch[1].toLowerCase();
        if (boundary.ch !== "{") { i = boundary.at + 1; continue; }
        const close = findMatchingBrace(sheet, boundary.at);
        const block = sheet.slice(boundary.at + 1, close);
        i = close >= sheet.length ? sheet.length : close + 1;
        if (name === "media" || name === "supports") walk(block);
        // @keyframes selectors are from/to/percent and other at-rules are reported by checkCss.
        continue;
      }
      const boundary = findRuleBoundary(sheet, i);
      if (boundary.ch !== "{") { i = boundary.at + 1; continue; }
      report(sheet.slice(i, boundary.at));
      const close = findMatchingBrace(sheet, boundary.at);
      i = close >= sheet.length ? sheet.length : close + 1;
    }
  };
  walk(text);
}

function checkSvg(text, kind, where) {
  const out = [];
  const add = (message) => out.push(`${where}: ${message}`);
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) add("doctype/entity declarations are not allowed");
  let markup = text.replace(/<!--[\s\S]*?-->/g, " ");
  // Collect and check <style> bodies separately, then remove them from the tag scan.
  for (const m of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
    checkCss(m[1], `${where} <style>`, out);
    checkHostSelectors(m[1], `${where} <style>`, out);
  }
  markup = markup.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ");
  const body = markup.replace(/^\s*(?:<\?xml[\s\S]*?\?>\s*)?/, "").trim();
  if (!/^<svg(?=[\s>/])/.test(body)) { add("must have an <svg> root element"); return out; }
  if (!/<\/svg\s*>\s*$/.test(body)) add("must close its <svg> root element");
  // Root start tag (attributes may contain > inside quotes).
  let end = -1;
  for (let i = 4; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"' || ch === "'") { const q = ch; i++; while (i < body.length && body[i] !== q) i++; continue; }
    if (ch === ">") { end = i; break; }
  }
  if (end < 0) { add("root <svg> tag is not closed"); return out; }
  const rootAttrs = parseAttrs(body.slice(4, end));
  const viewBox = (rootAttrs.get("viewBox") ?? "").trim();
  const box = viewBox ? viewBox.split(/[\s,]+/).filter(Boolean).map(Number) : [];
  if (kind === "character") {
    const want = [0, 0, 200, 200];
    if (box.length !== 4 || box.some((v, i) => v !== want[i])) add('must use viewBox="0 0 200 200"');
  } else {
    if (box.length !== 4 || box.some((v) => !Number.isFinite(v))) add("must have a numeric 4-value viewBox");
  }

  const tags = [];
  for (const m of markup.matchAll(/<([A-Za-z][A-Za-z0-9:._-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    tags.push({ name: m[1], attrs: m[2] });
  }
  for (const tag of tags) {
    const name = tag.name.toLowerCase();
    if (FORBIDDEN_TAGS.has(name)) add(`forbidden element <${tag.name}>`);
    for (const m of tag.attrs.matchAll(/([A-Za-z_:][A-Za-z0-9:._-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const attr = m[1];
      const value = m[2] ?? m[3] ?? "";
      const lower = attr.toLowerCase();
      if (lower.startsWith("on")) add(`event handler attribute ${attr} is not allowed`);
      if ((lower === "href" || lower === "xlink:href" || lower === "src") && !value.trim().startsWith("#")) {
        add(`attribute ${attr} may only point inside the SVG (#id)`);
      }
      if (lower === "style") checkCss(value, `${where} style attribute`, out);
    }
  }

  if (kind === "character") {
    const frames = new Set();
    for (const m of markup.matchAll(/data-mouth-frame\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) frames.add((m[1] ?? m[2] ?? "").trim());
    for (const f of ["0", "1", "2"]) if (!frames.has(f)) add(`is missing mouth frame ${f} (data-mouth-frame="${f}")`);
  } else {
    if (/\bdata-(?:mouth-frame|when)\s*=/.test(markup)) add("a scene SVG must be stateless (no data-mouth-frame or data-when)");
  }
  return out;
}

function checkImageHeader(rel, ext, where) {
  const full = insideRoot(rel);
  if (!full || !existsSync(full) || !statSync(full).isFile()) { err(where, `file not found (${rel})`); return 0; }
  const size = statSync(full).size;
  if (size > SCENE_IMAGE_MAX) { err(where, `is ${size} bytes, larger than 2 MB`); return size; }
  const head = readFileSync(full).subarray(0, 16);
  const ok = ext === "png"
    ? head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    : head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
  if (!ok) err(where, `is not really a ${ext.toUpperCase()} image`);
  return size;
}

// ---- Repository walk ----

let tutorCount = 0;
let usedIndex = false;
let folders = [];

const indexFile = insideRoot(INDEX_FILE);
if (existsSync(indexFile)) {
  usedIndex = true;
  const raw = readTextFile(INDEX_FILE, INDEX_FILE, INDEX_MAX, errors);
  if (raw) {
    let index = null;
    try { index = JSON.parse(raw.text); } catch { err(INDEX_FILE, "is not valid JSON"); }
    if (index !== null && !isObject(index)) err(INDEX_FILE, "must be a JSON object");
    else if (index !== null) {
      for (const key of Object.keys(index)) if (key !== "format" && key !== "tutors") err(INDEX_FILE, `unknown field "${key}"`);
      if (index.format !== 2) err(INDEX_FILE, "format must be 2");
      if (!Array.isArray(index.tutors)) err(INDEX_FILE, "tutors must be an array of folder paths");
      else {
        if (index.tutors.length < 1 || index.tutors.length > TUTORS_MAX) err(INDEX_FILE, `tutors must list 1–${TUTORS_MAX} folders`);
        const seen = new Set();
        for (const [i, folder] of index.tutors.entries()) {
          const problem = artPathProblem(folder);
          if (problem) { err(`${INDEX_FILE} tutors[${i}]`, problem); continue; }
          if (seen.has(folder)) err(`${INDEX_FILE} tutors[${i}]`, `"${folder}" is listed twice`);
          seen.add(folder);
        }
        if (!errors.length) folders = index.tutors;
      }
    }
  }
} else if (existsSync(insideRoot(MANIFEST_FILE))) {
  // Root manifest fallback (what the app uses when sprigo-tutors.json is missing): a single tutor at the root.
  folders = [""];
} else {
  err(INDEX_FILE, "not found (and no root sprigo-tutor.json fallback exists)");
}

const ids = new Map();
for (const folder of folders) {
  const prefix = folder ? `${folder}/` : "";
  const where = folder || ".";
  const manifestRel = `${prefix}${MANIFEST_FILE}`;
  const manifestFile = readTextFile(manifestRel, manifestRel, MANIFEST_MAX, errors);
  if (!manifestFile) continue;
  let manifest = null;
  try { manifest = JSON.parse(manifestFile.text); } catch { err(manifestRel, "is not valid JSON"); continue; }
  checkManifest(manifest, manifestRel);
  if (!isObject(manifest) || !isObject(manifest.art)) continue;
  tutorCount++;

  if (typeof manifest.id === "string") {
    if (ids.has(manifest.id)) err(manifestRel, `id "${manifest.id}" is also used by ${ids.get(manifest.id)} (ids must be unique in the repository)`);
    else ids.set(manifest.id, manifestRel);
  }

  let packageBytes = manifestFile.size;
  if (typeof manifest.art.character === "string" && !artPathProblem(manifest.art.character)) {
    const rel = `${prefix}${manifest.art.character}`;
    const file = readTextFile(rel, rel, CHARACTER_SVG_MAX, errors);
    if (file) {
      packageBytes += file.size;
      for (const problem of checkSvg(file.text, "character", rel)) errors.push(problem);
    }
  }
  if (typeof manifest.art.scene === "string" && !artPathProblem(manifest.art.scene)) {
    const rel = `${prefix}${manifest.art.scene}`;
    const ext = extname(rel).slice(1).toLowerCase();
    if (ext === "svg") {
      const file = readTextFile(rel, rel, SCENE_SVG_MAX, errors);
      if (file) {
        packageBytes += file.size;
        for (const problem of checkSvg(file.text, "scene", rel)) errors.push(problem);
      }
    } else if (ext === "png" || ext === "webp") {
      packageBytes += checkImageHeader(rel, ext, rel);
    }
  }
  if (packageBytes > PACKAGE_MAX) err(where, `package is ${packageBytes} bytes, larger than 4 MB`);
}

if (errors.length) {
  console.error(`✗ ${errors.length} problem${errors.length === 1 ? "" : "s"} in ${root}:`);
  for (const message of errors) console.error(`  - ${message}`);
  process.exit(1);
}
console.log(`✓ ${tutorCount} tutor${tutorCount === 1 ? "" : "s"} valid — ${usedIndex ? "index" : "root manifest"}, paths, limits, SVG contract and sanitizer rules passed.`);
