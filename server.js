import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(dirPath, rootFolderName = 'scanner-enquetes-extension') {
  const entries = [];
  const walk = (curDir, relPrefix) => {
    for (const ent of fs.readdirSync(curDir, { withFileTypes: true })) {
      const full = path.join(curDir, ent.name);
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) walk(full, rel);
      else if (ent.isFile()) entries.push({ name: `${rootFolderName}/${rel}`, data: fs.readFileSync(full) });
    }
  };
  walk(dirPath, '');

  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const comp = zlib.deflateRawSync(e.data);

    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    nameBuf.copy(lh, 30);

    locals.push(lh, comp);

    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);

    centrals.push(ch);
    offset += lh.length + comp.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

app.get('/api/extension.zip', (_req, res) => {
  const extDir = path.join(__dirname, 'chrome-extension');
  if (!fs.existsSync(extDir)) return res.status(404).end();
  const zip = buildZipBuffer(extDir);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="scanner-enquetes-extension.zip"');
  res.setHeader('Cache-Control', 'no-store');
  res.send(zip);
});

app.get('/api/convertir_enquete.py', (_req, res) => {
  const filePath = path.join(__dirname, 'convertisseur', 'convertir_enquete.py');
  if (!fs.existsSync(filePath)) return res.status(404).end();
  res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="convertir_enquete.py"');
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(filePath);
});

app.get('/api/convertir_enquete.zip', (_req, res) => {
  const convDir = path.join(__dirname, 'convertisseur');
  if (!fs.existsSync(convDir)) return res.status(404).end();
  const zip = buildZipBuffer(convDir, 'convertisseur_enquete');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="convertir_enquete.zip"');
  res.setHeader('Cache-Control', 'no-store');
  res.send(zip);
});

const foldStr = s => String(s || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

function parseDataUrlBlock(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!m) return null;
  let mime = m[1].toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mime)) return null;
  return { type: 'image', mime_type: mime, data: m[2] };
}

function buildSuspectRecords(rawSuspects, portraitSet = new Set()) {
  const lineByPage = new Map();
  return (Array.isArray(rawSuspects) ? rawSuspects : []).map((s, idx) => {
    const pNum = Number.isFinite(Number(s.page_num)) ? Number(s.page_num) : 1;
    let ln = lineByPage.get(pNum) || 1;
    if (s.nouvelle_ligne && lineByPage.has(pNum)) ln += 1;
    lineByPage.set(pNum, ln);

    const sid = String(s.sid != null ? s.sid : idx + 1);
    const nom = String(s.nom || '').trim();
    const nomNorm = foldStr(nom);
    const letters = nomNorm.replace(/[^a-z]/g, '');
    const spelling = letters.toUpperCase().split('').join('-');
    const uniqueLettersList = [...new Set(letters.split(''))].sort();
    const vowels = (letters.match(/[aeiouy]/g) || []).length;
    const consonants = letters.length - vowels;
    const uniqueLetters = uniqueLettersList.length;
    const hasDouble = /(.)\1/.test(letters);
    const fields = (s.fields && typeof s.fields === 'object') ? s.fields : {};
    const rawCodeVal = fields.code ?? Object.entries(fields).find(([fk]) => /code/i.test(foldStr(fk)))?.[1] ?? '';
    const codeLetters = [...new Set(foldStr(String(rawCodeVal)).replace(/[^a-z]/g, '').split('').filter(Boolean))].sort();
    const codeLettersInName = codeLetters.filter(ch => letters.includes(ch));
    const badges = Array.isArray(s.badges) ? s.badges.map(String) : [];

    return {
      sid,
      index: idx + 1,
      nom,
      nomNorm,
      letters,
      spelling,
      uniqueLettersList,
      codeLetters,
      codeLettersInName,
      length: letters.length,
      vowels,
      consonants,
      uniqueLetters,
      hasDouble,
      page_num: pNum,
      ordre_page: Number.isFinite(Number(s.ordre_page)) ? Number(s.ordre_page) : (idx + 1),
      line_num: ln,
      hasImage: !!(s.hasImage || portraitSet.has(sid)),
      fields,
      badges
    };
  });
}

function formatSuspectCompact(r) {
  const fParts = [];
  if (r.spelling) fParts.push(`ep=${r.spelling}`);
  if (r.codeLetters && r.codeLetters.length) {
    fParts.push(`code_dans_prenom=${r.codeLettersInName && r.codeLettersInName.length ? `OUI(${r.codeLettersInName.map(x => x.toUpperCase()).join(',')})` : 'NON'}`);
  }
  for (const [k, v] of Object.entries(r.fields || {})) {
    if (v != null && String(v).trim() !== '') fParts.push(`${k}=${v}`);
  }
  if (r.badges.length) fParts.push(`badges=[${r.badges.join(',')}]`);
  if (r.hasImage) fParts.push('portrait=dispo');
  const extra = fParts.length ? ' | ' + fParts.join(' | ') : '';
  return `[sid:${r.sid}|p${r.page_num}|L${r.line_num}|#${r.ordre_page}] ${r.nom}${extra}`;
}

function runSuspectTool(name, args, records) {
  const a = (args && typeof args === 'object') ? args : {};
  if (name === 'suspect_stats') {
    const pages = new Map();
    const fieldVals = new Map();
    const badgeSet = new Set();
    for (const r of records) {
      pages.set(r.page_num, (pages.get(r.page_num) || 0) + 1);
      for (const [k, v] of Object.entries(r.fields || {})) {
        if (!fieldVals.has(k)) fieldVals.set(k, new Set());
        const set = fieldVals.get(k);
        if (set.size <= 80) set.add(String(v));
      }
      for (const b of r.badges) if (badgeSet.size <= 80) badgeSet.add(b);
    }
    const fieldsSummary = {};
    for (const [k, set] of fieldVals.entries()) {
      fieldsSummary[k] = set.size <= 50 ? [...set] : `${set.size}+ valeurs distinctes`;
    }
    return {
      totalSuspects: records.length,
      pageCounts: Object.fromEntries([...pages.entries()].sort((x, y) => x[0] - y[0])),
      fieldsSummary,
      badgesSample: [...badgeSet].slice(0, 60),
      sample: records.slice(0, 12).map(formatSuspectCompact)
    };
  }

  if (name === 'get_page_slice') {
    const pNum = a.page_num != null ? Number(a.page_num) : 1;
    let list = records.filter(r => r.page_num === pNum);
    if (a.start_line != null) list = list.filter(r => r.line_num >= Number(a.start_line));
    if (a.end_line != null) list = list.filter(r => r.line_num <= Number(a.end_line));
    const start = Math.max(0, Number(a.start_pos) || 0);
    const count = Math.min(120, Math.max(1, Number(a.count) || 60));
    return {
      page_num: pNum,
      totalOnPage: records.filter(r => r.page_num === pNum).length,
      items: list.slice(start, start + count).map(formatSuspectCompact)
    };
  }

  if (name === 'filter_suspects') {
    let rx = null;
    if (a.regex) {
      try {
        rx = new RegExp(String(a.regex), a.case_sensitive ? '' : 'i');
      } catch (e) {
        return { error: `Regex invalide: ${e.message}` };
      }
    }
    let fieldRx = null;
    if (a.field_regex) {
      try {
        fieldRx = new RegExp(String(a.field_regex), 'i');
      } catch (e) {
        return { error: `field_regex invalide: ${e.message}` };
      }
    }
    const sidSet = Array.isArray(a.sids) && a.sids.length ? new Set(a.sids.map(String)) : null;
    const pageSet = Array.isArray(a.page_nums) && a.page_nums.length ? new Set(a.page_nums.map(Number)) : null;
    const starts = a.starts_with ? foldStr(a.starts_with) : '';
    const ends = a.ends_with ? foldStr(a.ends_with) : '';
    const cont = a.contains ? foldStr(a.contains) : '';
    const badgeWant = a.has_badge ? foldStr(a.has_badge) : '';
    const badgeNo = a.exclude_badge ? foldStr(a.exclude_badge) : '';
    const fKey = a.field_name ? String(a.field_name) : '';
    const fCont = a.field_contains != null ? foldStr(a.field_contains) : '';
    const fEq = a.field_equals != null ? foldStr(a.field_equals) : '';

    const matched = records.filter(r => {
      if (sidSet && !sidSet.has(r.sid)) return false;
      if (a.page_num != null && r.page_num !== Number(a.page_num)) return false;
      if (pageSet && !pageSet.has(r.page_num)) return false;
      if (a.line_num != null && r.line_num !== Number(a.line_num)) return false;
      if (a.min_ordre != null && r.ordre_page < Number(a.min_ordre)) return false;
      if (a.max_ordre != null && r.ordre_page > Number(a.max_ordre)) return false;
      if (starts && !r.nomNorm.startsWith(starts)) return false;
      if (ends && !r.nomNorm.endsWith(ends)) return false;
      if (cont && !r.nomNorm.includes(cont)) return false;
      if (rx && !(rx.test(r.nom) || rx.test(r.nomNorm))) return false;
      if (a.exact_length != null && r.length !== Number(a.exact_length)) return false;
      if (a.min_length != null && r.length < Number(a.min_length)) return false;
      if (a.max_length != null && r.length > Number(a.max_length)) return false;
      if (a.vowel_count != null && r.vowels !== Number(a.vowel_count)) return false;
      if (a.consonant_count != null && r.consonants !== Number(a.consonant_count)) return false;
      if (a.unique_letter_count != null && r.uniqueLetters !== Number(a.unique_letter_count)) return false;
      if (a.has_double_letter === true && !r.hasDouble) return false;
      if (a.no_repeated_letters === true && r.uniqueLetters !== r.length) return false;
      if (badgeWant && !r.badges.some(b => foldStr(b).includes(badgeWant))) return false;
      if (badgeNo && r.badges.some(b => foldStr(b).includes(badgeNo))) return false;
      if (fKey || fCont || fEq || fieldRx || a.min_number != null || a.max_number != null) {
        const val = fKey
          ? (r.fields[fKey] ?? Object.entries(r.fields).find(([k]) => foldStr(k) === foldStr(fKey))?.[1])
          : Object.values(r.fields).join(' ');
        const vStr = val == null ? '' : String(val);
        const vFold = foldStr(vStr);
        if (fEq && vFold !== fEq) return false;
        if (fCont && !vFold.includes(fCont)) return false;
        if (fieldRx && !(fieldRx.test(vStr) || fieldRx.test(vFold))) return false;
        if (a.min_number != null || a.max_number != null) {
          const numMatch = vStr.match(/-?\d+(?:[.,]\d+)?/);
          if (!numMatch) return false;
          const n = parseFloat(numMatch[0].replace(',', '.'));
          if (a.min_number != null && n < Number(a.min_number)) return false;
          if (a.max_number != null && n > Number(a.max_number)) return false;
        }
      }
      return true;
    });

    const offset = Math.max(0, Number(a.offset) || 0);
    const limit = Math.min(100, Math.max(1, Number(a.limit) || 50));
    return {
      totalMatched: matched.length,
      offset,
      items: matched.slice(offset, offset + limit).map(formatSuspectCompact)
    };
  }

  return { error: `Outil inconnu: ${name}` };
}

function extractJsonObject(text) {
  if (!text) return null;
  const cleaned = text.trim();
  try { return JSON.parse(cleaned); } catch (_) { }
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try { return JSON.parse(fence[1].trim()); } catch (_) { }
  }
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try { return JSON.parse(cleaned.slice(first, last + 1)); } catch (_) { }
  }
  return null;
}

function runToolResult(name, args, records, portraitMap) {
  if (name === 'inspect_suspect_images') {
    const reqSids = Array.isArray(args?.sids) ? args.sids.map(String).slice(0, 16) : [];
    if (!reqSids.length) {
      return JSON.stringify({ error: 'Indique au moins un sid dans sids (max 16).' });
    }
    const blocks = [{
      type: 'text',
      text: `Portraits des ${reqSids.length} suspect(s) demandé(s) pour vérification visuelle finale :`
    }];
    let foundCount = 0;
    for (const sid of reqSids) {
      const r = records.find(x => x.sid === sid);
      const imgBlock = portraitMap.get(sid);
      const label = r ? `[sid:${r.sid}] ${r.nom}` : `[sid:${sid}]`;
      if (imgBlock) {
        blocks.push({ type: 'text', text: label });
        blocks.push(imgBlock);
        foundCount++;
      } else {
        blocks.push({ type: 'text', text: `${label} : aucune image disponible.` });
      }
    }
    if (!foundCount) {
      return JSON.stringify({ error: 'Aucun portrait disponible pour les sids demandés.' });
    }
    return blocks;
  }
  return JSON.stringify(runSuspectTool(name, args, records));
}

const SOLVER_TOOLS = [
  {
    type: 'function',
    name: 'suspect_stats',
    description: 'Retourne le résumé des suspects (total, pages, valeurs possibles des champs, badges, exemples).',
    parameters: { type: 'object', properties: {} }
  },
  {
    type: 'function',
    name: 'get_page_slice',
    description: 'Lit les suspects dans l’ordre sur une page donnée (avec numéro de ligne et ordre sur la page).',
    parameters: {
      type: 'object',
      properties: {
        page_num: { type: 'integer', description: 'Numéro de page (1 par défaut).' },
        start_line: { type: 'integer', description: 'Ligne de départ (optionnel).' },
        end_line: { type: 'integer', description: 'Ligne de fin (optionnel).' },
        start_pos: { type: 'integer', description: 'Décalage dans la page (0 par défaut).' },
        count: { type: 'integer', description: 'Nombre de suspects à lire (max 120).' }
      }
    }
  },
  {
    type: 'function',
    name: 'filter_suspects',
    description: 'Filtre avec exactitude les suspects selon le prénom, sa longueur, voyelles/consonnes, regex, page, ligne, position, champs ou badges.',
    parameters: {
      type: 'object',
      properties: {
        page_num: { type: 'integer' },
        page_nums: { type: 'array', items: { type: 'integer' } },
        line_num: { type: 'integer' },
        min_ordre: { type: 'integer' },
        max_ordre: { type: 'integer' },
        starts_with: { type: 'string' },
        ends_with: { type: 'string' },
        contains: { type: 'string' },
        regex: { type: 'string', description: 'Regex JS sans accents sur nomNorm (ex: "^[a-z]{5}$").' },
        case_sensitive: { type: 'boolean' },
        exact_length: { type: 'integer' },
        min_length: { type: 'integer' },
        max_length: { type: 'integer' },
        vowel_count: { type: 'integer' },
        consonant_count: { type: 'integer' },
        unique_letter_count: { type: 'integer' },
        has_double_letter: { type: 'boolean' },
        no_repeated_letters: { type: 'boolean' },
        field_name: { type: 'string' },
        field_equals: { type: 'string' },
        field_contains: { type: 'string' },
        field_regex: { type: 'string' },
        min_number: { type: 'number' },
        max_number: { type: 'number' },
        has_badge: { type: 'string' },
        exclude_badge: { type: 'string' },
        sids: { type: 'array', items: { type: 'string' } },
        offset: { type: 'integer' },
        limit: { type: 'integer' }
      }
    }
  },
  {
    type: 'function',
    name: 'inspect_suspect_images',
    description: 'Charge les portraits/images d’un petit groupe de suspects (max 16 sids par appel). À UTILISER UNIQUEMENT EN FIN D’ANALYSE sur les candidats restants après avoir exploité tous les indices textuels/champs/badges, pour économiser les tokens.',
    parameters: {
      type: 'object',
      properties: {
        sids: {
          type: 'array',
          items: { type: 'string' },
          description: 'Liste exacte des sid des candidats encore en lice à observer visuellement (max 16).'
        }
      },
      required: ['sids']
    }
  }
];

const SOLVER_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
const MODEL_COOLDOWN_UNTIL = new Map();

function isRateLimitError(err) {
  const status = Number(err?.status || err?.statusCode || err?.data$?.httpMeta?.response?.status || err?.response?.status || 0);
  if (status === 429) return true;
  const code = String(err?.data$?.error?.code || err?.code || '').toLowerCase();
  if (code === 'too_many_requests' || code === 'resource_exhausted' || code === 'rate_limit_exceeded') return true;
  const txt = `${err?.message || ''} ${err?.body || ''} ${err?.data$?.error?.message || ''}`.toLowerCase();
  return txt.includes('rate limit') || txt.includes('429') || txt.includes('quota') || txt.includes('too_many_requests') || txt.includes('resource_exhausted');
}

function parseRetryDelayMs(err) {
  const txt = `${err?.message || ''} ${err?.body || ''} ${err?.data$?.error?.message || ''}`;
  const m = txt.match(/retry in\s*(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (m && (m[1] || m[2] || m[3])) {
    const h = Number(m[1] || 0);
    const min = Number(m[2] || 0);
    const sec = Number(m[3] || 0);
    const total = (h * 3600 + min * 60 + sec) * 1000;
    if (total > 0) return Math.min(total, 24 * 3600 * 1000);
  }
  return 10 * 60 * 1000;
}

function formatRetryDelayFr(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  if (ms < 60000) return `${Math.max(1, Math.ceil(ms / 1000))} s`;
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  return min ? `${h} h ${min} min` : `${h} h`;
}

function formatSolveError(err) {
  if (isRateLimitError(err)) {
    const wait = formatRetryDelayFr(parseRetryDelayMs(err));
    const txt = `${err?.message || ''} ${err?.body || ''}`;
    const modelMatch = txt.match(/model\s+(gemini-[a-z0-9.\-]+)/i);
    const modelName = modelMatch ? modelMatch[1] : '';
    const extra = modelName === 'gemini-4-hydrogen'
      ? ' Sélectionnez « Gemini 3.5 Flash-Lite (rapide) » dans Aides d’enquête ou Paramètres pour continuer immédiatement.'
      : '';
    return {
      status: 429,
      code: 'rate_limit',
      message: `Limite de requêtes atteinte${modelName ? ` sur ${modelName}` : ''} (réessayez dans ${wait}).${extra}`
    };
  }
  const msg = String(err?.message || '');
  if (/api[_\s-]?key|unauthorized|invalid[_\s-]?key|401|403/i.test(msg)) {
    return {
      status: 401,
      code: 'auth',
      message: 'Clé API Gemini invalide ou accès refusé. Vérifiez la variable GEMINI_API_KEY.'
    };
  }
  return {
    status: 500,
    code: 'error',
    message: msg || 'Erreur serveur lors de la résolution.'
  };
}

function resolveModelList(preferred) {
  const pref = String(preferred || 'auto').trim().toLowerCase();
  if (pref === 'gemini-3.5-flash-lite') return ['gemini-3.5-flash-lite'];
  const base = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  if (pref === 'gemini-4-hydrogen') return base;
  const now = Date.now();
  const ready = base.filter(m => (MODEL_COOLDOWN_UNTIL.get(m) || 0) <= now);
  const cooling = base.filter(m => (MODEL_COOLDOWN_UNTIL.get(m) || 0) > now);
  return [...ready, ...cooling];
}

async function createInteractionWithFallback(ai, baseOpts, jobState, thinkingLevel = 'medium') {
  const now = Date.now();
  const ordered = jobState.modelUsed
    ? [jobState.modelUsed, ...jobState.models.filter(m => m !== jobState.modelUsed)]
    : [...jobState.models];
  const ready = ordered.filter(m => (MODEL_COOLDOWN_UNTIL.get(m) || 0) <= now);
  const candidates = ready.length ? ready : ordered;

  let lastErr = null;
  for (const model of candidates) {
    try {
      const effectiveThinking = (model === 'gemini-3.5-flash-lite' && thinkingLevel === 'medium')
        ? 'low'
        : thinkingLevel;
      jobState.onStatus?.({ model });
      const res = await ai.interactions.create({
        ...baseOpts,
        model,
        generation_config: { thinking_level: effectiveThinking }
      });
      jobState.modelUsed = model;
      return res;
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) {
        const delayMs = parseRetryDelayMs(err);
        MODEL_COOLDOWN_UNTIL.set(model, Date.now() + delayMs);
        console.warn(`Solver model ${model} rate-limited (cooldown ${formatRetryDelayFr(delayMs)}).`);
        if (jobState.modelUsed === model) jobState.modelUsed = null;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Aucun modèle Gemini disponible pour résoudre cette enquête.');
}

async function executeSolveJob(ai, body, onStatus) {
  const titre = String(body.titre || 'Enquête').slice(0, 200);
  const reponseChamps = Array.isArray(body.reponse_champs) ? body.reponse_champs.map(String) : [];
  const indices = Array.isArray(body.indices) ? body.indices : [];
  const jobState = {
    models: resolveModelList(body.model),
    modelUsed: null,
    onStatus
  };

  onStatus?.({ phase: 'Lecture des indices et des suspects…', model: jobState.models[0] || '' });

  const portraitMap = new Map();
  if (body.portraits && typeof body.portraits === 'object') {
    for (const [sid, dataUrl] of Object.entries(body.portraits)) {
      const blk = parseDataUrlBlock(dataUrl);
      if (blk) portraitMap.set(String(sid), blk);
    }
  }

  const records = buildSuspectRecords(body.suspects, new Set(portraitMap.keys()));
  const hasPortraits = portraitMap.size > 0;

  const userBlocks = [];
  userBlocks.push({
    type: 'text',
    text:
      `ENQUÊTE : "${titre}"\n` +
      `Suspects : ${records.length}${hasPortraits ? ` (${portraitMap.size} portraits disponibles sur demande via inspect_suspect_images)` : ''}\n` +
      `Champs attendus pour valider le coupable : ${reponseChamps.length ? reponseChamps.join(' | ') : 'Prénom (et Numéro de page ou Code si présent)'}\n\n` +
      `=== INDICES (${indices.length}) ===`
  });

  for (let i = 0; i < indices.length; i++) {
    const ind = indices[i] || {};
    const lines = [`\n--- ${ind.titre || `Indice ${i + 1}`} ---`];
    if (ind.texte) lines.push(String(ind.texte));
    if (Array.isArray(ind.notes) && ind.notes.length) lines.push('Notes: ' + ind.notes.join(' | '));
    const unnamedImgs = [];
    if (Array.isArray(ind.items) && ind.items.length) {
      lines.push('Éléments visuels: ' + ind.items.map(it => `${it.label || '?'}${it.actif ? ' [ACTIF/VALIDE]' : ''}`).join(', '));
      for (const it of ind.items) {
        if (it && it.srcDataUrl) {
          const blk = parseDataUrlBlock(it.srcDataUrl);
          if (blk) unnamedImgs.push({ blk, actif: !!it.actif });
        }
      }
    }
    userBlocks.push({ type: 'text', text: lines.join('\n') });

    const visBlock = parseDataUrlBlock(ind.visuelDataUrl);
    if (visBlock) userBlocks.push(visBlock);
    for (const u of unnamedImgs) {
      if (u.actif) userBlocks.push({ type: 'text', text: '[Élément visuel ACTIF]' });
      userBlocks.push(u.blk);
    }

    if (ind.cdp) {
      const cdpLines = ['[Coup de pouce]'];
      if (ind.cdp.texte) cdpLines.push(String(ind.cdp.texte));
      if (Array.isArray(ind.cdp.images) && ind.cdp.images.length) {
        cdpLines.push('Éléments coup de pouce: ' + ind.cdp.images.map(it => `${it.label || '?'}${it.actif ? ' [ACTIF]' : ''}`).join(', '));
      }
      userBlocks.push({ type: 'text', text: cdpLines.join('\n') });
      const cdpVis = parseDataUrlBlock(ind.cdp.visuelDataUrl);
      if (cdpVis) userBlocks.push(cdpVis);
    }
  }

  const inlineThreshold = 400;
  if (records.length <= inlineThreshold) {
    userBlocks.push({
      type: 'text',
      text: `\n=== LISTE COMPLÈTE DES SUSPECTS (${records.length}) ===\n` + records.map(formatSuspectCompact).join('\n')
    });
  } else {
    const stats = runSuspectTool('suspect_stats', {}, records);
    userBlocks.push({
      type: 'text',
      text:
        `\n=== RÉSUMÉ DES ${records.length} SUSPECTS (utilise filter_suspects / get_page_slice pour filtrer exactement) ===\n` +
        JSON.stringify(stats, null, 2)
    });
  }

  const activeTools = (records.length <= inlineThreshold)
    ? (hasPortraits ? SOLVER_TOOLS.filter(t => t.name === 'inspect_suspect_images') : [])
    : (hasPortraits ? SOLVER_TOOLS : SOLVER_TOOLS.filter(t => t.name !== 'inspect_suspect_images'));

  const strategyHint = (records.length <= inlineThreshold)
    ? (hasPortraits
      ? `La liste complète des suspects est déjà fournie ci-dessus.\n` +
        `1) Filtre mentalement D'ABORD selon tous les indices textuels/champs/badges.\n` +
        `2) S'il faut vérifier l'apparence physique pour départager les rares finalistes, appelle \`inspect_suspect_images\` en UNE SEULE fois sur ces finalistes (max 16).`
      : `La liste complète des suspects est déjà fournie ci-dessus : identifie l'UNIQUE coupable en vérifiant tous les indices.`)
    : `1) Exploite D'ABORD tous les indices textuels, numériques, positionnels, champs et badges via \`filter_suspects\` / \`get_page_slice\` (regroupe plusieurs appels d'outils en parallèle dès que possible pour limiter le nombre de requêtes).\n` +
      (hasPortraits
        ? `2) Réserve les indices portant sur l'apparence visuelle des suspects POUR LA FIN : n'appelle \`inspect_suspect_images\` qu'en DERNIER RECOURS sur les rares candidats encore en lice (max 16 par appel) après le filtrage texte/champs/badges.`
        : `2) Croise soigneusement tous les résultats avant de conclure.`);

  const sysInstruction =
    `Tu es un détective logicien expert chargé de résoudre une enquête du Club des Enquêteurs.\n` +
    `Analyse TOUS les indices (textes, images jointes, coups de pouce, énigmes, chiffres, positions, lettres, badges, apparence) pour identifier l'UNIQUE suspect coupable.\n` +
    `STRATÉGIE ÉCONOME EN TOKENS :\n` +
    strategyHint + `\n` +
    `Ne devine pas au hasard : vérifie que le suspect choisi satisfait TOUS les indices.\n` +
    `Quand tu as terminé, réponds UNIQUEMENT par un objet JSON valide (sans texte autour) de la forme :\n` +
    `{\n` +
    `  "solved": true,\n` +
    `  "confidence": "high" | "medium" | "low",\n` +
    `  "culpritSid": "sid exact du suspect",\n` +
    `  "culpritName": "nom exact",\n` +
    `  "culpritValues": ["valeur 1", "valeur 2"],\n` +
    `  "reason": "explication courte et précise"\n` +
    `}\n` +
    `Si un indice crucial reste réellement impossible à résoudre, mets "solved": false et explique pourquoi dans "reason".`;

  const jsonSchemaFormat = {
    type: 'text',
    mime_type: 'application/json',
    schema: {
      type: 'object',
      properties: {
        solved: { type: 'boolean' },
        confidence: { type: 'string' },
        culpritSid: { type: 'string' },
        culpritName: { type: 'string' },
        culpritValues: { type: 'array', items: { type: 'string' } },
        reason: { type: 'string' }
      },
      required: ['solved', 'confidence', 'culpritSid', 'culpritName', 'reason']
    }
  };

  const history = [{ type: 'user_input', content: userBlocks }];
  let lastInteraction = null;
  let hadPendingCalls = false;
  const MAX_TURNS = activeTools.length ? 6 : 1;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    onStatus?.({
      phase: turn === 0 ? 'Analyse des indices…' : `Vérification des suspects (étape ${turn + 1}/${MAX_TURNS})…`
    });
    const reqOpts = {
      input: turn === 0 ? userBlocks : history,
      system_instruction: sysInstruction,
      store: false
    };
    if (activeTools.length) reqOpts.tools = activeTools;
    else reqOpts.response_format = jsonSchemaFormat;

    const interaction = await createInteractionWithFallback(ai, reqOpts, jobState, 'medium');
    lastInteraction = interaction;
    const steps = interaction.steps || [];
    const calls = steps.filter(s => s.type === 'function_call');
    if (!calls.length) {
      hadPendingCalls = false;
      break;
    }
    hadPendingCalls = true;
    const resultSteps = calls.map(call => ({
      type: 'function_result',
      call_id: call.id,
      name: call.name,
      result: runToolResult(call.name, call.arguments, records, portraitMap)
    }));
    history.push(...steps, ...resultSteps);
  }

  let parsed = hadPendingCalls ? null : extractJsonObject(lastInteraction?.output_text || '');
  if (!parsed) {
    onStatus?.({ phase: 'Finalisation de la solution…' });
    const tailSteps = hadPendingCalls ? [] : (lastInteraction?.steps || []);
    const fmtInteraction = await createInteractionWithFallback(ai, {
      input: [...history, ...tailSteps, {
        type: 'user_input',
        content: [{ type: 'text', text: 'Résume ta conclusion finale uniquement sous forme d’objet JSON.' }]
      }],
      system_instruction: sysInstruction,
      store: false,
      response_format: jsonSchemaFormat
    }, jobState, 'low');
    parsed = extractJsonObject(fmtInteraction?.output_text || '');
  }

  if (!parsed || !parsed.solved) {
    return {
      solved: false,
      confidence: parsed?.confidence || 'low',
      reason: parsed?.reason || 'Impossible de conclure avec certitude.',
      modelUsed: jobState.modelUsed || ''
    };
  }

  const matchBySid = records.find(r => r.sid === String(parsed.culpritSid || '').trim());
  const matchByName = !matchBySid && parsed.culpritName
    ? records.find(r => r.nomNorm === foldStr(parsed.culpritName))
    : null;
  const rec = matchBySid || matchByName || null;

  if (!rec) {
    return {
      solved: false,
      confidence: 'low',
      reason: 'Le suspect trouvé ne correspond pas exactement à la liste.',
      modelUsed: jobState.modelUsed || ''
    };
  }

  const buildExpectedValues = () => {
    if (!reponseChamps.length) {
      if (Array.isArray(parsed.culpritValues) && parsed.culpritValues.length) {
        return parsed.culpritValues.map(String);
      }
      return [rec.nom, rec.fields.code || (rec.page_num > 1 ? String(rec.page_num) : '')].filter(Boolean);
    }
    return reponseChamps.map((ch, idx) => {
      const fc = foldStr(ch);
      if (idx === 0 || /prenom|nom/.test(fc)) return rec.nom;
      if (/page/.test(fc)) return String(rec.page_num);
      for (const [k, v] of Object.entries(rec.fields || {})) {
        if (foldStr(k) === fc || foldStr(k).includes(fc) || fc.includes(foldStr(k))) {
          return String(v);
        }
      }
      if (Array.isArray(parsed.culpritValues) && parsed.culpritValues[idx]) {
        return String(parsed.culpritValues[idx]);
      }
      return '';
    });
  };

  return {
    solved: true,
    confidence: parsed.confidence || 'medium',
    sid: rec.sid,
    name: rec.nom,
    pageNum: rec.page_num,
    ordrePage: rec.ordre_page,
    values: buildExpectedValues(),
    fields: rec.fields,
    reason: String(parsed.reason || ''),
    modelUsed: jobState.modelUsed || '',
    solvedAt: Date.now()
  };
}

const SOLVE_JOBS = new Map();
function pruneSolveJobs() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, job] of SOLVE_JOBS.entries()) {
    if (job.createdAt < cutoff) SOLVE_JOBS.delete(id);
  }
}

app.get('/api/solve-status/:jobId', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  pruneSolveJobs();
  const job = SOLVE_JOBS.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ ok: false, status: 'error', error: 'Analyse expirée ou introuvable.' });
  }
  if (job.status === 'running') {
    return res.json({ ok: true, status: 'running', phase: job.phase || 'Analyse en cours…', model: job.model || '' });
  }
  if (job.status === 'error') {
    const info = job.errorInfo || { status: 500, code: 'error', message: job.error || 'Erreur serveur lors de la résolution.' };
    return res.status(info.status).json({ ok: false, status: 'error', code: info.code, error: info.message });
  }
  return res.json({ ok: true, status: 'done', solution: job.solution });
});

app.post('/api/solve-investigation', express.json({ limit: '25mb' }), async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({ ok: false, error: 'Clé API Gemini non configurée côté serveur.' });
  }
  try {
    const body = req.body || {};
    const indices = Array.isArray(body.indices) ? body.indices : [];
    const suspects = Array.isArray(body.suspects) ? body.suspects : [];
    if (!suspects.length || !indices.length) {
      return res.status(400).json({ ok: false, error: 'Indices ou suspects manquants pour résoudre l’enquête.' });
    }
    if (req.query.async === '1') {
      pruneSolveJobs();
      const jobId = crypto.randomUUID();
      const job = {
        status: 'running',
        phase: 'Démarrage de l’analyse…',
        model: resolveModelList(body.model)[0] || '',
        createdAt: Date.now(),
        solution: null,
        error: null,
        errorInfo: null
      };
      SOLVE_JOBS.set(jobId, job);
      executeSolveJob(ai, body, patch => {
        if (patch && patch.phase) job.phase = patch.phase;
        if (patch && patch.model) job.model = patch.model;
      })
        .then(solution => {
          job.status = 'done';
          job.solution = solution;
        })
        .catch(err => {
          console.error('Async solve error:', err);
          const info = formatSolveError(err);
          job.status = 'error';
          job.error = info.message;
          job.errorInfo = info;
        });
      return res.status(202).json({ ok: true, jobId, status: 'running', phase: job.phase, model: job.model });
    }
    const solution = await executeSolveJob(ai, body);
    return res.json({ ok: true, solution });
  } catch (err) {
    console.error('Solve error:', err);
    const info = formatSolveError(err);
    return res.status(info.status).json({ ok: false, code: info.code, error: info.message });
  }
});

app.use((req, res, next) => {
  if (
    req.path === '/server.js' ||
    req.path === '/package.json' ||
    req.path === '/package-lock.json' ||
    req.path === '/metadata.json' ||
    req.path === '/firebase-blueprint.json' ||
    req.path === '/firestore.rules' ||
    req.path === '/DRAFT_firestore.rules' ||
    req.path === '/security_spec.md' ||
    req.path === '/firestore.rules.test.ts' ||
    req.path === '/eslint.config.js' ||
    req.path.startsWith('/chrome-extension') ||
    req.path.startsWith('/convertisseur') ||
    req.path.startsWith('/node_modules')
  ) {
    return res.status(404).end();
  }
  next();
});

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    index: 'index.html',
    setHeaders: (res, filePath) => {
      if (/\.(html|js|css|json)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    },
  })
);

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
