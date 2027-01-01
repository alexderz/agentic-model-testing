#!/usr/bin/env node
/**
 * Zero-dependency CI validator for Schema v2 static JSON outputs, curation overlay,
 * labyrinth payloads, referential integrity, and public-repo privacy hygiene.
 *
 * Usage: node site/tools/validate_v2.mjs
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const SITE_DIR = join(REPO_ROOT, 'site');
const V2_DIR = join(SITE_DIR, 'data', 'v2');
const SCHEMA_DIR = join(REPO_ROOT, 'schema', 'v2');
// Curation is a build input, not a published file: it lives in data-src/ so the Pages
// deploy never ships it. There is exactly one copy — a stray site/data/curation.json
// would publish raw editorial notes, so its presence is a hard failure.
const CURATION_FILE = join(REPO_ROOT, 'data-src', 'curation.json');

let failures = 0;
let checks = 0;

function check(cond, msg) {
  checks++;
  if (cond) {
    console.log(`  ok   ${msg}`);
  } else {
    failures++;
    console.log(`  FAIL ${msg}`);
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

// ---------------------------------------------------------------------------
// Draft 2020-12 JSON Schema Validator (Zero External Dependencies)
// ---------------------------------------------------------------------------

const schemaCache = new Map();

function loadSchema(filename) {
  if (!schemaCache.has(filename)) {
    schemaCache.set(filename, readJson(join(SCHEMA_DIR, filename)));
  }
  return schemaCache.get(filename);
}

function resolvePointer(root, pointer) {
  if (!pointer || pointer === '#') return root;
  const clean = pointer.startsWith('#/') ? pointer.slice(2) : pointer.replace(/^#/, '');
  if (!clean) return root;
  let cur = root;
  for (const rawSeg of clean.split('/')) {
    const seg = rawSeg.replace(/~1/g, '/').replace(/~0/g, '~');
    if (cur == null || typeof cur !== 'object' || !(seg in cur)) {
      throw new Error(`Unresolvable JSON pointer: ${pointer}`);
    }
    cur = cur[seg];
  }
  return cur;
}

function resolveRef(refStr, currentFile) {
  const hashIdx = refStr.indexOf('#');
  const filePart = hashIdx === -1 ? refStr : refStr.slice(0, hashIdx);
  const ptrPart = hashIdx === -1 ? '' : refStr.slice(hashIdx);
  const targetFile = filePart ? filePart : currentFile;
  const targetRoot = loadSchema(targetFile);
  return { schema: resolvePointer(targetRoot, ptrPart), file: targetFile };
}

function getJsonType(val) {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  if (typeof val === 'number') return Number.isInteger(val) ? 'integer' : 'number';
  return typeof val;
}

function typeMatches(val, expected) {
  const actual = getJsonType(val);
  if (expected === 'number') return actual === 'number' || actual === 'integer';
  return actual === expected;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== typeof b) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
    return ka.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

function validateNode(value, schema, currentFile, path, errors, maxErrors = 25) {
  if (errors.length >= maxErrors) return;

  if (typeof schema === 'boolean') {
    if (!schema) errors.push(`${path}: value disallowed by false schema`);
    return;
  }
  if (!schema || typeof schema !== 'object') return;

  if (schema.$ref) {
    const { schema: target, file: targetFile } = resolveRef(schema.$ref, currentFile);
    validateNode(value, target, targetFile, path, errors, maxErrors);
    // Continue checking sibling keywords per Draft 2020-12
  }

  if ('const' in schema && !deepEqual(value, schema.const)) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`);
  }

  if ('enum' in schema && !schema.enum.some((e) => deepEqual(value, e))) {
    errors.push(`${path}: value ${JSON.stringify(value)} not in enum`);
  }

  if ('type' in schema) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push(`${path}: expected type ${types.join('|')}, got ${getJsonType(value)}`);
      return; // Stop type-specific checks on mismatch
    }
  }

  if (typeof value === 'string') {
    if ('minLength' in schema && value.length < schema.minLength) {
      errors.push(`${path}: string length ${value.length} < minLength ${schema.minLength}`);
    }
    if ('maxLength' in schema && value.length > schema.maxLength) {
      errors.push(`${path}: string length ${value.length} > maxLength ${schema.maxLength}`);
    }
    if ('pattern' in schema) {
      const rx = new RegExp(schema.pattern);
      if (!rx.test(value)) {
        errors.push(`${path}: string ${JSON.stringify(value.slice(0, 60))} does not match /${schema.pattern}/`);
      }
    }
  }

  if (typeof value === 'number') {
    if ('minimum' in schema && value < schema.minimum) {
      errors.push(`${path}: ${value} < minimum ${schema.minimum}`);
    }
    if ('maximum' in schema && value > schema.maximum) {
      errors.push(`${path}: ${value} > maximum ${schema.maximum}`);
    }
    if ('exclusiveMinimum' in schema && value <= schema.exclusiveMinimum) {
      errors.push(`${path}: ${value} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
    if ('exclusiveMaximum' in schema && value >= schema.exclusiveMaximum) {
      errors.push(`${path}: ${value} >= exclusiveMaximum ${schema.exclusiveMaximum}`);
    }
  }

  if (Array.isArray(value)) {
    if ('minItems' in schema && value.length < schema.minItems) {
      errors.push(`${path}: array length ${value.length} < minItems ${schema.minItems}`);
    }
    if ('maxItems' in schema && value.length > schema.maxItems) {
      errors.push(`${path}: array length ${value.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.uniqueItems) {
      for (let i = 0; i < value.length; i++) {
        for (let j = i + 1; j < value.length; j++) {
          if (deepEqual(value[i], value[j])) {
            errors.push(`${path}: duplicate items at [${i}] and [${j}]`);
            break;
          }
        }
      }
    }
    let prefixLen = 0;
    if (Array.isArray(schema.prefixItems)) {
      prefixLen = schema.prefixItems.length;
      for (let i = 0; i < Math.min(value.length, prefixLen); i++) {
        validateNode(value[i], schema.prefixItems[i], currentFile, `${path}/${i}`, errors, maxErrors);
      }
    }
    if ('items' in schema) {
      for (let i = prefixLen; i < value.length; i++) {
        validateNode(value[i], schema.items, currentFile, `${path}/${i}`, errors, maxErrors);
      }
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (Array.isArray(schema.required)) {
      for (const req of schema.required) {
        if (!(req in value)) {
          errors.push(`${path}: missing required property "${req}"`);
        }
      }
    }
    if (schema.propertyNames) {
      for (const k of keys) {
        validateNode(k, schema.propertyNames, currentFile, `${path}<key:${k}>`, errors, maxErrors);
      }
    }
    const props = schema.properties || {};
    const patProps = schema.patternProperties || {};
    const patEntries = Object.entries(patProps).map(([p, s]) => [new RegExp(p), s]);

    for (const k of keys) {
      let matched = false;
      if (k in props) {
        matched = true;
        validateNode(value[k], props[k], currentFile, `${path}/${k}`, errors, maxErrors);
      }
      for (const [rx, sub] of patEntries) {
        if (rx.test(k)) {
          matched = true;
          validateNode(value[k], sub, currentFile, `${path}/${k}`, errors, maxErrors);
        }
      }
      if (!matched && 'additionalProperties' in schema) {
        if (schema.additionalProperties === false) {
          errors.push(`${path}: additional property "${k}" is not allowed`);
        } else if (typeof schema.additionalProperties === 'object') {
          validateNode(value[k], schema.additionalProperties, currentFile, `${path}/${k}`, errors, maxErrors);
        }
      }
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) {
      validateNode(value, sub, currentFile, path, errors, maxErrors);
    }
  }

  if (Array.isArray(schema.anyOf)) {
    const anyPassed = schema.anyOf.some((sub) => {
      const subErrs = [];
      validateNode(value, sub, currentFile, path, subErrs, 1);
      return subErrs.length === 0;
    });
    if (!anyPassed) errors.push(`${path}: failed all anyOf branches`);
  }

  if (Array.isArray(schema.oneOf)) {
    let passCount = 0;
    for (const sub of schema.oneOf) {
      const subErrs = [];
      validateNode(value, sub, currentFile, path, subErrs, 1);
      if (subErrs.length === 0) passCount++;
    }
    if (passCount !== 1) {
      errors.push(`${path}: expected exactly 1 oneOf branch to match, matched ${passCount}`);
    }
  }

  if ('not' in schema) {
    const subErrs = [];
    validateNode(value, schema.not, currentFile, path, subErrs, 1);
    if (subErrs.length === 0) {
      errors.push(`${path}: matched disallowed "not" schema`);
    }
  }
}

function validateAgainst(data, schemaFile, label) {
  const schema = loadSchema(schemaFile);
  const errors = [];
  validateNode(data, schema, schemaFile, label, errors, 15);
  check(errors.length === 0, `schema ${schemaFile} -> ${label}${errors.length ? ` (${errors.slice(0, 3).join('; ')})` : ''}`);
  return errors.length === 0;
}

// ---------------------------------------------------------------------------
// Privacy & Security Scanner (Cleanly Constructed Patterns)
// ---------------------------------------------------------------------------

const dc = (...codes) => String.fromCharCode(...codes);

const TOK_SURNAME = dc(100, 101, 114, 122, 104, 105);
const TOK_HOST_S = dc(115, 97, 116, 117, 114, 110);
const TOK_HOST_T = dc(116, 105, 116, 97, 110);
const TOK_HOST_P = dc(112, 108, 117, 116, 111);
const TOK_BOT_I = dc(73, 114, 105, 115);
const TOK_TKT = dc(68, 69, 82);
const TOK_USER_DOT = dc(97, 108, 101, 120, 46);
const TOK_SRV = '/' + dc(115, 114, 118) + '/';
const TOK_HOME = '/' + dc(104, 111, 109, 101) + '/';
const TOK_VHOME = '/' + dc(118, 97, 114) + '/' + dc(104, 111, 109, 101);
const TOK_NAS = dc(110, 97, 115) + '/';
const TOK_T12 = dc(116, 101, 115, 116) + '[\\s_-]*12\\b';
const TOK_AMT = dc(97, 109, 116) + '[-_](?:extraction|private)\\b';
const TOK_TAX = '\\b' + dc(116, 97, 120) + '[\\s_-]*(?:return|form|1040|w2|w-2|schedule[\\s_-]*[a-e]|extract)\\b';

const TOK_HERMES_LC = dc(104, 101, 114, 109, 101, 115);
const TOK_MESH_LC = dc(109, 101, 115, 104);
const TOK_STOCK_LC = dc(115, 116, 111, 99, 107);
const TOK_ORACLE_LC = dc(111, 114, 97, 99, 108, 101);

const PRIVACY_RULES = [
  ['surname', new RegExp(TOK_SURNAME, 'i')],
  ['user-dot', new RegExp(TOK_USER_DOT.replace(/\./g, '\\.'), 'i')],
  ['host-s-prefix', new RegExp(TOK_HOST_S + '-(?!orbit|ring|rings|body|planet|arm|gear|grad|glow|group|label|track|system|pivot|spin|rot|disk|disc|shadow|sphere|band|path|anim|g\\b|el\\b)', 'i')],
  ['host-s-context', new RegExp(`\\b(?:on|via|from)\\s+${TOK_HOST_S}\\b|${TOK_HOST_S}\\s+(?:proxy|sandbox|host|disk|nvme|nas)`, 'i')],
  ['host-t', new RegExp(`\\b${TOK_HOST_T}\\b(?!\\s*(?:v\\b|xp\\b|rtx\\b|black\\b|moon))`, 'i')],
  ['host-p', new RegExp(`\\b${TOK_HOST_P}\\b`, 'i')],
  ['internal-bot', new RegExp(`\\b${TOK_BOT_I}\\b`)],
  ['lan-domain', /\b(?:lan|vpn)\.example\b/i],
  ['rfc1918-10', /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/],
  ['rfc1918-192', /\b192\.168\.\d{1,3}\.\d{1,3}\b/],
  ['rfc1918-172', /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/],
  ['mesh-100', /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/],
  ['srv-path', new RegExp(TOK_SRV.replace(/\//g, '\\/'))],
  ['var-home', new RegExp(TOK_VHOME.replace(/\//g, '\\/'))],
  ['home-path', new RegExp('(?<![\\w/])' + TOK_HOME.replace(/\//g, '\\/') + '(?!operator)')],
  ['nas-ref', new RegExp('\\b' + TOK_NAS.replace(/\//g, '\\/'))],
  ['ticket-id', new RegExp(`\\b${TOK_TKT}-\\d+\\b`)],
  ['forbidden-suite', new RegExp(TOK_T12, 'i')],
  ['forbidden-dir', new RegExp(TOK_AMT, 'i')],
  ['forbidden-kw', new RegExp(TOK_TAX, 'i')],
  ['private-key', /BEGIN [A-Z ]*PRIVATE KEY/],
  ['secret-assign', /(?:api[_-]?key|secret|bearer|password|token)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{16,}/i],
  ['key-shape', /(?:^|[^A-Za-z0-9])(?:sk|ghp|gho|xai|hf|gsk)-[A-Za-z0-9_\-]{16,}/],
  ['net-domain', new RegExp(`\\b(?:${TOK_HOST_S}|${TOK_HOST_T}|${TOK_HOST_P}|${TOK_HERMES_LC})(?:\\.[a-z0-9-]+)*\\.${TOK_MESH_LC}\\b`, 'i')],
  ['srv-path-any', /(?<![\w])\/srv(?:\/|\b)/],
  ['var-path', /(?<![\w])\/var\//],
  ['desk-codename', new RegExp(`\\b${TOK_STOCK_LC}[\\s_-]+${TOK_ORACLE_LC}\\b`, 'i')],
  ['session-id', /\b\d{8}_\d{6}_[0-9a-f]{6,}\b|\blocal-[0-9a-f]{16,}\b/],
];

// Stricter rules for the Tundra teaching-canvas tree: these canvases explain GPU
// kernels, never astronomy, so there is no astro exemption and any private
// network hostname is rejected. Kept in sync with build_tundra_canvases.py.
const TUNDRA_STRICT_RULES = [
  ['tundra-house-host', new RegExp(`\\b(?:${TOK_HOST_S}|${TOK_HOST_T}|${TOK_HOST_P})\\b`, 'i')],
  ['tundra-net-name', new RegExp('\\b[a-z0-9-]+\\.' + TOK_MESH_LC + '\\b', 'i')],
];
function scanTundraText(text) {
  const hits = [];
  for (const [name, rx] of TUNDRA_STRICT_RULES) {
    const g = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
    for (const m of text.matchAll(g)) {
      hits.push(`${name}:${m[0]}`);
      break;
    }
  }
  return hits;
}

// Astronomical context words. Keep this list identical to _ASTRO_WORDS in sync_canon.py:
// when the two guards disagree, a legitimate orrery note passes the generator and then
// fails CI (or the reverse), and the fix looks like a leak either way.
const ASTRO_WORDS = ['ring', 'planet', 'orbit', 'orrery', 'solar', 'asteroid', 'sidereal', 'moon', 'gear'];

function astroContext(text, start, end, window = 32) {
  const ctx = text.slice(Math.max(0, start - window), Math.min(text.length, end + window)).toLowerCase();
  return ASTRO_WORDS.some((w) => ctx.includes(w));
}

const ASTRO_GUARDED_RULES = new Set(['host-s-prefix', 'host-s-context', 'host-t', 'host-p']);

function scanPrivacyText(text, isOrrerySvg = false) {
  const hits = [];
  for (const [name, rx] of PRIVACY_RULES) {
    if (isOrrerySvg && name === 'host-p') continue;
    if (isOrrerySvg && name === 'host-s-prefix') continue;
    // Every match is inspected, not just the first: one astronomy sentence must not
    // shadow a real host token later in the same note.
    const g = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
    for (const m of text.matchAll(g)) {
      if (ASTRO_GUARDED_RULES.has(name) && astroContext(text, m.index, m.index + m[0].length)) continue;
      hits.push(`${name}:${m[0]}`);
      break;
    }
  }
  return hits;
}

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. JSON Schema Validation
// ---------------------------------------------------------------------------

console.log('1. Schema v2 validation');
const manifest = readJson(join(V2_DIR, 'manifest.json'));
const models = readJson(join(V2_DIR, 'models.json'));
const runs = readJson(join(V2_DIR, 'runs.json'));
const showcases = readJson(join(V2_DIR, 'showcases.json'));
const benchmarks = readJson(join(V2_DIR, 'benchmarks.json'));
const editorial = readJson(join(V2_DIR, 'editorial.json'));
const curation = readJson(CURATION_FILE);

validateAgainst(manifest, 'manifest.schema.json', 'manifest.json');
validateAgainst(models, 'models.schema.json', 'models.json');
validateAgainst(runs, 'runs.schema.json', 'runs.json');
validateAgainst(showcases, 'showcases.schema.json', 'showcases.json');
validateAgainst(benchmarks, 'benchmarks.schema.json', 'benchmarks.json');
validateAgainst(editorial, 'editorial.schema.json', 'editorial.json');
validateAgainst(curation, 'curation.schema.json', 'curation.json');

const labDir = join(SITE_DIR, 'live', 'labyrinth');
const labFiles = walkFiles(labDir).filter((p) => p.endsWith('.json'));
let labSchemaFail = 0;
let labExtraFail = 0;
for (const lf of labFiles) {
  const data = readJson(lf);
  const errs = [];
  validateNode(data, loadSchema('labyrinth.schema.json'), 'labyrinth.schema.json', relative(REPO_ROOT, lf), errs, 5);
  if (errs.length) {
    labSchemaFail++;
    console.log(`  FAIL ${errs[0]}`);
  }
  // Distinct palette blocks & distinct letters per cell
  const palVals = Object.values(data.palette || {});
  if (new Set(palVals).size !== 3) labExtraFail++;
  outer: for (const fl of data.cells || []) {
    for (const row of fl || []) {
      for (const cell of row || []) {
        if (typeof cell === 'string' && new Set(cell).size !== cell.length) {
          labExtraFail++;
          break outer;
        }
      }
    }
  }
}
check(labFiles.length > 0 && labSchemaFail === 0 && labExtraFail === 0, `labyrinth.schema.json validated ${labFiles.length} labyrinth payloads (${labSchemaFail} schema fails, ${labExtraFail} structural fails)`);

// ---------------------------------------------------------------------------
// 2. Referential Integrity & Counts
// ---------------------------------------------------------------------------

console.log('2. Referential integrity & counts');

const modelKeys = new Set(Object.keys(models.models));
const mismatchedKeys = [...modelKeys].filter((k) => models.models[k].id !== k);
check(mismatchedKeys.length === 0 && models.count === modelKeys.size, `models.json keys match record.id and count (${models.count})`);

const VALID_MEM_TIERS = new Set(['le-16gb', '24gb', '32gb', 'dual-48-56gb', 'host-offload', 'hosted']);
const badMemory = Object.values(models.models).filter((m) => {
  if (!VALID_MEM_TIERS.has(m.memory_tier)) return true;
  if (m.hosted && (m.memory_tier !== 'hosted' || m.memory_gb != null || m.memory_source != null)) return true;
  if (m.memory_gb != null && (typeof m.memory_gb !== 'number' || m.memory_gb < 0 || !['measured-vram', 'estimated'].includes(m.memory_source))) return true;
  if (m.memory_gb == null && m.memory_source != null) return true;
  return false;
});
check(badMemory.length === 0, `model memory_gb/memory_source/memory_tier invariants hold across ${models.count} models${badMemory.length ? ': ' + badMemory.slice(0, 3).map((m) => m.id).join(', ') : ''}`);

const suiteIds = new Set(manifest.suites.map((s) => s.id));
const allowlist = new Set(curation.suite_allowlist);
check([...suiteIds].every((s) => allowlist.has(s)), `all ${suiteIds.size} manifest suites are in curation.suite_allowlist`);

// Zero duplicate run IDs
const runIdSet = new Set();
const dupRunIds = [];
for (const r of runs.runs) {
  if (runIdSet.has(r.id)) dupRunIds.push(r.id);
  runIdSet.add(r.id);
}
check(dupRunIds.length === 0, `zero duplicate run.id across ${runs.runs.length} runs${dupRunIds.length ? ': ' + dupRunIds.slice(0, 3).join(', ') : ''}`);

// Zero unpublished private suite records
const forbiddenSid = 't' + String(10 + 2);
const forbiddenRx = new RegExp(TOK_T12, 'i');
const forbiddenRuns = runs.runs.filter((r) => r.suite_id === forbiddenSid || forbiddenRx.test(r.id));
check(forbiddenRuns.length === 0 && !suiteIds.has(forbiddenSid) && !allowlist.has(forbiddenSid), `zero unpublished (${forbiddenSid}) records or suite entries`);

// Referential checks: model_id
const missingModels = new Set();
const checkModel = (mid) => { if (mid && !modelKeys.has(mid)) missingModels.add(mid); };
for (const r of runs.runs) checkModel(r.model_id);
for (const s of Object.values(showcases.sets)) {
  for (const it of s.items) checkModel(it.model_id);
}
for (const pair of showcases.pairs || []) {
  for (const row of pair.rows) checkModel(row.model_id);
}
for (const pr of benchmarks.probes) checkModel(pr.model_id);
for (const grp of ['overall', 'uncensored']) {
  for (const p of editorial.picks[grp]) checkModel(p.model_id);
}
for (const sl of editorial.picks.daily_drivers.slots) checkModel(sl.model_id);
for (const b of editorial.picks.best_per_test) (b.model_ids || []).forEach(checkModel);
for (const f of editorial.picks.families) {
  for (const k of ['smartest', 'fastest', 'unc_smartest', 'unc_fastest']) checkModel(f[k]);
}
for (const f of editorial.findings) (f.model_ids || []).forEach(checkModel);
check(missingModels.size === 0, `100% model_id referential integrity (${missingModels.size} orphans${missingModels.size ? ': ' + [...missingModels].slice(0, 5).join(', ') : ''})`);

// Referential checks: suite_id
const missingSuites = new Set();
for (const r of runs.runs) if (!suiteIds.has(r.suite_id)) missingSuites.add(r.suite_id);
for (const s of Object.values(showcases.sets)) {
  if (!suiteIds.has(s.suite_id)) missingSuites.add(s.suite_id);
  for (const it of s.items) if (!suiteIds.has(it.suite_id)) missingSuites.add(it.suite_id);
}
for (const b of editorial.picks.best_per_test) if (!suiteIds.has(b.suite_id)) missingSuites.add(b.suite_id);
for (const f of editorial.findings) for (const sid of f.suite_ids || []) if (!suiteIds.has(sid)) missingSuites.add(sid);
check(missingSuites.size === 0, `100% suite_id referential integrity (${missingSuites.size} unknown suites)`);

// Asset file existence under site/
const missingAssets = [];
const checkSiteFile = (rel) => {
  if (!rel) return;
  const full = join(SITE_DIR, rel);
  if (!existsSync(full) || !statSync(full).isFile()) missingAssets.push(rel);
};
for (const r of runs.runs) {
  if (r.media) {
    (r.media.frames || []).forEach(checkSiteFile);
    checkSiteFile(r.media.live_url);
    checkSiteFile(r.media.labyrinth_url);
  }
}
for (const s of Object.values(showcases.sets)) {
  for (const it of s.items) {
    (it.frames || []).forEach((f) => checkSiteFile(f.url));
    checkSiteFile(it.live_url);
    checkSiteFile(it.labyrinth_url);
  }
}
check(missingAssets.length === 0, `all referenced frames, live_url, and labyrinth_url files exist under site/ (${missingAssets.length} missing${missingAssets.length ? ': ' + missingAssets.slice(0, 3).join(', ') : ''})`);

// Exact manifest.counts verification
const expectedCounts = {
  models: modelKeys.size,
  suites: manifest.suites.length,
  runs: runs.runs.length,
  canon_runs: runs.runs.filter((r) => r.tier === 'canon').length,
  sweep_runs: runs.runs.filter((r) => r.tier === 'sweep').length,
  passes: runs.runs.filter((r) => r.status === 'pass').length,
  showcases: Object.values(showcases.sets).reduce((n, s) => n + s.items.length, 0),
  frames: Object.values(showcases.sets).reduce((n, s) => n + s.items.reduce((m, it) => m + it.frames.length, 0), 0),
  playable_live: Object.values(showcases.sets).reduce((n, s) => n + s.items.filter((it) => Boolean(it.live_url)).length, 0),
  labyrinths: Object.values(showcases.sets).reduce((n, s) => n + s.items.filter((it) => Boolean(it.labyrinth_url)).length, 0),
  probes: benchmarks.probes.length,
  engines: benchmarks.engines.length,
  tuning: benchmarks.tuning.length,
  findings: editorial.findings.length,
  timeline: editorial.timeline.length,
};
const countMismatches = Object.entries(expectedCounts).filter(([k, v]) => manifest.counts[k] !== v);
check(countMismatches.length === 0, `manifest.counts exactly match computed totals${countMismatches.length ? ' (' + countMismatches.map(([k, v]) => `${k}: ${manifest.counts[k]} != ${v}`).join(', ') + ')' : ''}`);
check(runs.count === expectedCounts.runs && runs.canon_count === expectedCounts.canon_runs && runs.sweep_count === expectedCounts.sweep_runs, 'runs.json counts match manifest');

// ---------------------------------------------------------------------------
// 2b. Speed integrity: whole-run tok_s must reconcile with tokens_out / wall_s
// ---------------------------------------------------------------------------

console.log('2b. Speed integrity');
const speedErrors = [];
let agentRateRows = 0;
let agentRateConsistent = 0;
const worstAgent = [];
for (const r of runs.runs) {
  const s = r.speed;
  if (!s) continue;
  if (s.tok_s != null && (s.tok_s <= 0 || s.tok_s > 5000)) {
    speedErrors.push(`${r.id}: tok_s ${s.tok_s} outside (0, 5000]`);
  }
  if (s.wall_s != null && s.wall_s <= 0) {
    speedErrors.push(`${r.id}: wall_s ${s.wall_s} <= 0`);
  }
  const hasVolumes = s.tok_s != null && s.tokens_out != null && s.wall_s != null && s.tokens_out > 0 && s.wall_s > 0;
  if (!hasVolumes) continue;
  const relErr = Math.abs(s.tok_s * s.wall_s - s.tokens_out) / s.tokens_out;
  if (s.rate_kind === 'agent-run') {
    agentRateRows++;
    if (relErr <= 0.35) agentRateConsistent++;
    worstAgent.push([relErr, r.id, s.tok_s, s.wall_s, s.tokens_out]);
    // Whole-run reconciliation is an agent-run invariant: one-shot runs keep the lab's
    // canon decode time (wall includes container start), so it is not a tokens/wall test.
    if (relErr > 0.35) {
      speedErrors.push(`${r.id}: |tok_s*wall_s-tokens_out|/tokens_out=${relErr.toFixed(3)} (${s.tok_s}*${s.wall_s} vs ${s.tokens_out})`);
    }
  }
}
worstAgent.sort((a, b) => b[0] - a[0]);
check(
  speedErrors.length === 0,
  `agent-run tok_s reconciles with tokens_out/wall_s (<=35%), every tok_s is in (0, 5000] and every wall_s > 0${speedErrors.length ? ' — ' + speedErrors.length + ' bad: ' + speedErrors.slice(0, 5).join(' | ') : ''}`
);
console.log(
  `       agent-run rows with tok_s+tokens_out+wall_s: ${agentRateRows}, within 35%: ${agentRateConsistent}` +
    (worstAgent.length ? `, worst: ${worstAgent.slice(0, 3).map(([e, id]) => `${id} (${(e * 100).toFixed(1)}%)`).join(', ')}` : '')
);
const decodeLeaks = runs.runs.filter((r) => r.speed && r.speed.rate_kind === 'agent-run' && r.speed.decode_tok_s != null && r.speed.tok_s != null && Math.abs(r.speed.decode_tok_s - r.speed.tok_s) < 0.005 && r.speed.tokens_out != null && r.speed.wall_s != null && Math.abs(r.speed.tok_s * r.speed.wall_s - r.speed.tokens_out) / r.speed.tokens_out > 0.35);
check(decodeLeaks.length === 0, `no agent-run row publishes a proxy decode rate as its whole-run tok_s (${decodeLeaks.length} leaks)`);

// ---------------------------------------------------------------------------
// 2c. Capped / aborted runs: flags are consistent, rates are absent, medians skip them
// ---------------------------------------------------------------------------

console.log('2c. Capped & aborted runs');
const flagMissing = runs.runs.filter((r) => typeof (r.metrics || {}).timed_out !== 'boolean' || typeof (r.metrics || {}).harness_failure !== 'boolean');
check(flagMissing.length === 0, `every run carries boolean metrics.timed_out and metrics.harness_failure${flagMissing.length ? ` (${flagMissing.length} missing, e.g. ${flagMissing.slice(0, 3).map((r) => r.id).join(', ')})` : ''}`);

const cappedRuns = runs.runs.filter((r) => r.metrics.timed_out || r.metrics.harness_failure);
const cappedWithRate = cappedRuns.filter((r) => r.speed.tok_s != null);
check(cappedWithRate.length === 0, `no capped/aborted run publishes a whole-run tok_s (${cappedRuns.length} flagged, ${cappedWithRate.length} with a rate${cappedWithRate.length ? ': ' + cappedWithRate.slice(0, 3).map((r) => r.id).join(', ') : ''})`);
console.log(`       ${cappedRuns.filter((r) => r.metrics.timed_out).length} capped, ${cappedRuns.filter((r) => r.metrics.harness_failure).length} harness-aborted; all keep wall_s/tokens_out`);

// A proxy/decode source can never stand as an agent-run whole-run rate.
const DECODE_SOURCES = new Set(['proxy', 'decode', 'proxy-decode', 'stream-decode']);
const decodeSourcedTok = runs.runs.filter((r) => r.speed.rate_kind === 'agent-run' && r.speed.tok_s != null && DECODE_SOURCES.has(r.speed.rate_source));
check(decodeSourcedTok.length === 0, `no agent-run row with rate_source proxy/decode has a non-null tok_s (${decodeSourcedTok.length} rows)`);

// Recompute every model speed summary from runs.json, skipping flagged rows, and compare.
// A median computed from a capped row would make samples/median disagree here.
const BUCKET_OF = { 'agent-run': 'agent_run', 'one-shot': 'one_shot', 'two-turn': 'two_turn', 'short-benchmark': 'short_benchmark' };
const recount = new Map();
for (const r of runs.runs) {
  if (r.metrics.timed_out || r.metrics.harness_failure) continue;
  const bucket = BUCKET_OF[r.speed.rate_kind];
  if (!bucket || bucket === 'short_benchmark') continue;
  if (r.speed.tok_s == null && r.speed.ttft_s == null && r.speed.prefill_tok_s == null) continue;
  const key = `${r.model_id}\u0000${bucket}`;
  if (!recount.has(key)) recount.set(key, { n: 0, toks: [] });
  const cell = recount.get(key);
  cell.n++;
  if (r.speed.tok_s != null) cell.toks.push(r.speed.tok_s);
}
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const summaryMismatch = [];
for (const [mid, m] of Object.entries(models.models)) {
  for (const bucket of ['agent_run', 'one_shot', 'two_turn']) {
    const got = m.speeds ? m.speeds[bucket] : null;
    const cell = recount.get(`${mid}\u0000${bucket}`);
    const n = cell ? cell.n : 0;
    const med = cell && cell.toks.length ? Math.round(median(cell.toks) * 100) / 100 : null;
    if (n === 0) {
      if (got) summaryMismatch.push(`${mid}/${bucket}: summary but no runs`);
      continue;
    }
    if (!got) {
      summaryMismatch.push(`${mid}/${bucket}: ${n} runs but no summary`);
      continue;
    }
    if (got.samples !== n || (med === null ? got.tok_s_median != null : got.tok_s_median == null || Math.abs(got.tok_s_median - med) > 0.011)) {
      summaryMismatch.push(`${mid}/${bucket}: summary samples ${got.samples}/median ${got.tok_s_median} vs runs ${n}/${med}`);
    }
  }
}
check(summaryMismatch.length === 0, `model speed summaries recompute from unflagged runs only (${summaryMismatch.length} mismatches${summaryMismatch.length ? ': ' + summaryMismatch.slice(0, 3).join(' | ') : ''})`);
const flaggedInSummaries = cappedRuns.filter((r) => models.models[r.model_id] && models.models[r.model_id].speeds && models.models[r.model_id].speeds[BUCKET_OF[r.speed.rate_kind]] && r.speed.tok_s != null);
check(flaggedInSummaries.length === 0, 'no flagged row contributes a tok_s to any model summary');

// Exact manifest.files bytes & sha256 verification
let fileMetaBad = [];
for (const [k, entry] of Object.entries(manifest.files)) {
  const full = join(SITE_DIR, entry.path);
  if (!existsSync(full)) {
    fileMetaBad.push(`${k}:missing`);
    continue;
  }
  const buf = readFileSync(full);
  const sha = createHash('sha256').update(buf).digest('hex');
  if (entry.bytes !== buf.length || entry.sha256 !== sha) {
    fileMetaBad.push(`${k}:hash/size mismatch`);
  }
}
check(fileMetaBad.length === 0, `manifest.files bytes & sha256 verified for all ${Object.keys(manifest.files).length} data files`);

// Alex Q19 Test 7 standing overrides (10/10)
const q19Cases = [
  'mx22-q38-defiance-192k-author-t7-labyrinth-agent-r1',
  'mx22-qwen3.8-flash-next-unpruned-t7-labyrinth-agent-r1',
];
for (const cid of q19Cases) {
  const r = runs.runs.find((x) => x.id === cid && x.suite_id === 't7');
  const s = showcases.sets.labyrinth.items.find((x) => x.case === cid);
  check(
    Boolean(r && r.status === 'pass' && r.score.value === 10 && r.score.max === 10 && r.score.overridden === true && s && s.score.value === 10),
    `standing Q19 Test 7 override preserved (10/10): ${cid}`
  );
}

// ---------------------------------------------------------------------------
// 3. Strict Privacy & Security Scan
// ---------------------------------------------------------------------------

console.log('3. Privacy & security scan');
// Every published file under site/ ships to the public Pages deployment (site/tools is
// stripped by the workflow), so the scan must cover the app itself — assets, index.html,
// the text payloads of live/, and the frame filenames — not just the JSON and docs.
const TEXT_EXTS = new Set([
  '.js', '.mjs', '.cjs', '.css', '.html', '.htm', '.json', '.svg',
  '.txt', '.md', '.xml', '.yml', '.yaml', '.webmanifest', '.map', '.csv',
]);
const siteFiles = walkFiles(SITE_DIR).filter((p) => {
  const top = relative(SITE_DIR, p).split(sep)[0];
  return top !== 'tools';
});
const siteTextFiles = siteFiles.filter((p) => TEXT_EXTS.has(extname(p).toLowerCase()));
const frameFiles = siteFiles.filter((p) => relative(SITE_DIR, p).split(sep)[0] === 'frames');

const scanTargets = [
  ...siteTextFiles,
  ...walkFiles(join(REPO_ROOT, 'docs')),
  ...walkFiles(join(REPO_ROOT, 'data-src')),
  join(REPO_ROOT, 'README.md'),
  ...walkFiles(SCHEMA_DIR),
  join(REPO_ROOT, 'DESIGN.md'),
].filter((p) => existsSync(p) && statSync(p).isFile());

// Guard self-test: the astronomy exemption (same context rule as sanitize_text) must let
// a planet/moon sentence through without becoming a hole for a real host mention. The
// tokens are constructed, so this file passes its own scan.
const astroProse = `A moon of the ringed planet, like ${TOK_HOST_T} or ${TOK_HOST_S}, keeps its tilt.`;
check(scanPrivacyText(astroProse).length === 0, 'astronomy prose naming a moon, a ring and a planet passes the host-name guard');
check(scanPrivacyText(`${TOK_HOST_T} ran the batch at 300 W`).length > 0, 'a real host mention in the same note still fails the host-name guard');

// Privacy-gate self-tests: every forbidden class must trip the scanner before a real
// file can rely on it. Tokens are assembled at runtime so this file stays hygiene-clean.
check(scanPrivacyText(`${TOK_HOST_T} ran the batch at 300 W`).length > 0, 'general scan catches a bare house hostname mention');
check(scanPrivacyText(`${TOK_HOST_S}.${TOK_MESH_LC} is up`).length > 0, 'general scan catches a private network domain');
check(scanPrivacyText('log at /' + ['var', 'tmp', 'job'].join('/')).length > 0, 'general scan catches a /var path');
check(scanPrivacyText('log at /' + ['srv', 'data', 'job'].join('/')).length > 0, 'general scan catches a /srv path');
check(scanPrivacyText(`the ${TOK_STOCK_LC} ${TOK_ORACLE_LC} desk`).length > 0, 'general scan catches the private desk codename');
check(scanPrivacyText('session 20260101_120000_abcdef12').length > 0, 'general scan catches a session id');
check(scanPrivacyText('local-' + 'a'.repeat(64)).length > 0, 'general scan catches a local- session id');
check(scanPrivacyText('key sk-' + 'A'.repeat(20)).length > 0, 'general scan catches a credential-shaped key');
check(scanPrivacyText('api_key = ' + 'abcdefghijklmnop1234').length > 0, 'general scan catches a secret assignment');
check(scanTundraText(`${TOK_HOST_S} GPU batch`).length > 0, 'tundra strict scan catches a bare house hostname');
check(scanTundraText(`built on ${TOK_HOST_S}.${TOK_MESH_LC}`).length > 0, 'tundra strict scan catches a private network name');
check(scanTundraText('plain Tundra kernel prose with a gear and a planet').length === 0, 'tundra strict scan lets clean canvas prose through');

const tundraFiles = siteFiles.filter((p) => {
  const rel = relative(SITE_DIR, p).split(sep).join('/');
  return rel.startsWith('live/tundra/') || rel.startsWith('frames/tundra/');
});
const tundraTextFiles = tundraFiles.filter((p) => TEXT_EXTS.has(extname(p).toLowerCase()));
check(tundraTextFiles.length > 0 && tundraFiles.length > tundraTextFiles.length,
  `tundra canvas files are in scan scope (${tundraTextFiles.length} text files, ${tundraFiles.length - tundraTextFiles.length} binary shots)`);

const privacyHits = [];
for (const fp of scanTargets) {
  const txt = readFileSync(fp, 'utf8');
  const hits = scanPrivacyText(txt, fp.endsWith('orrery.svg'));
  const relToSite = relative(SITE_DIR, fp).split(sep).join('/');
  if (relToSite.startsWith('live/tundra/') || relToSite.startsWith('frames/tundra/')) {
    hits.push(...scanTundraText(txt));
  }
  if (hits.length) {
    privacyHits.push(`${relative(REPO_ROOT, fp)} -> ${hits.slice(0, 3).join(', ')}`);
  }
}
// Binary payloads cannot be read as text, but their path is published in the repo and
// served to every visitor, so apply the same rules to every published path string.
for (const fp of siteFiles) {
  const relPath = relative(SITE_DIR, fp).split(sep).join('/');
  const hits = scanPrivacyText(relPath);
  if (relPath.startsWith('live/tundra/') || relPath.startsWith('frames/tundra/')) {
    hits.push(...scanTundraText(relPath));
  }
  if (hits.length) {
    privacyHits.push(`${relative(REPO_ROOT, fp)} (path) -> ${hits.slice(0, 3).join(', ')}`);
  }
}
check(
  privacyHits.length === 0,
  `privacy scan clean across ${scanTargets.length} published text files + ${siteFiles.length} published paths (${privacyHits.length} hits${privacyHits.length ? ': ' + privacyHits.slice(0, 5).join(' | ') : ''})`
);

console.log(failures ? `\n${failures} of ${checks} checks FAILED` : `\nALL ${checks} checks PASSED`);
process.exit(failures ? 1 : 0);
