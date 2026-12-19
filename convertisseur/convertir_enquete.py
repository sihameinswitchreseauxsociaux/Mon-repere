#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script tout-en-un :
  1) Extrait les suspects du PDF (méthode exacte pdf_vers_enquete : cadres vectoriels,
     photos nettes sans bordure parchemin, icônes de table/animaux avec transparence,
     champs lus par leur forme) + remplace auto suspect_0012.jpg / suspect_0014.jpg.
  2) Extrait les indices ET leurs coups de pouce depuis https://leclubdesenqueteurs.com/n
     (méthode exacte extract_indices : capture manuelle en 2 clics — TITRE puis TEXTE —
     dépliage automatique des coups de pouce, capture de TOUTES les images/SVG/sprites).
  3) Assemble les deux dans un seul fichier .html 100 % compatible avec l'application
     « Enquêtes – carnet d'indices » (sans afficher l'ID des suspects).

Le script agit directement dans son propre dossier :
  • Placez le PDF à côté de convertir_enquete.py
  • (Optionnel) Placez suspect_0012.jpg, suspect_0014.jpg à côté (ou dans le dossier Téléchargements connu)
  • Le fichier final <titre>.html est créé directement dans ce même dossier.

Installation (PowerShell, une seule fois) :
  pip install pymupdf pillow playwright
  python -m playwright install chromium

Lancement :
  python convertir_enquete.py
  Option pour régénérer le HTML sans retourner sur le site :
  python convertir_enquete.py --html
"""

import argparse
import asyncio
import base64
import json
import os
import re
import sys
from collections import OrderedDict
from datetime import datetime
from html import escape
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin, unquote

try:
    import pymupdf
except ImportError:
    try:
        import fitz as pymupdf
    except ImportError:
        sys.exit("❌ PyMuPDF manquant. Lancez : pip install pymupdf")

from PIL import Image

# ==========================================
# ⚙️  CONFIGURATION
# ==========================================
URL_DEPART = "https://leclubdesenqueteurs.com/n"
BASE_URL = "https://leclubdesenqueteurs.com/"
DPI_PHOTO = 200

DOSSIER_SCRIPT = os.path.dirname(os.path.abspath(__file__))
DOSSIER_CACHE = os.path.join(DOSSIER_SCRIPT, "_cache_enquete")
DOSSIER_SESSION = r"C:\Users\siham\Documents\Application_enquete\Script\session_navigateur"
if not os.path.isdir(DOSSIER_SESSION):
    DOSSIER_SESSION = os.path.join(DOSSIER_SCRIPT, "session_navigateur")

DOSSIERS_PHOTOS_LOCALES = [
    DOSSIER_SCRIPT,
    r"C:\Users\siham\Downloads\convertir_enquete\convertisseur_enquete",
]

NOMS_ICONES = {}
JUNK_LIGNE = re.compile(
    r'^(cliquer pour surligner|✓?\s*surligneur actif|coup de pouce|masquer|afficher|\W*\d+)$',
    re.I,
)


def assurer_dossiers():
    for d in ("", "photos", "icones", "images_indices"):
        os.makedirs(os.path.join(DOSSIER_CACHE, d), exist_ok=True)


def demander_int(msg):
    while True:
        try:
            n = int(input(msg))
            if n > 0:
                return n
        except ValueError:
            pass
        print("   ⚠️  Nombre invalide.")


def demander_oui_non(msg, defaut=True):
    rep = input(msg).strip().lower()
    return defaut if not rep else rep.startswith("o")


def choisir_pdf():
    pdfs = sorted(Path(DOSSIER_SCRIPT).glob("*.pdf"))
    if not pdfs:
        return None
    if len(pdfs) == 1:
        return str(pdfs[0])
    print("\nPlusieurs PDF trouvés dans le dossier du script :")
    for i, p in enumerate(pdfs, 1):
        print(f"  [{i}] {p.name}")
    ch = input(f"Choisissez le numéro (1-{len(pdfs)}, Entrée = 1) : ").strip()
    try:
        idx = int(ch) - 1 if ch else 0
        if 0 <= idx < len(pdfs):
            return str(pdfs[idx])
    except ValueError:
        pass
    return str(pdfs[0])


# ==========================================
# ÉTAPE 1 : EXTRACTION PDF (méthode pdf_vers_enquete)
# ==========================================
def trouver_fiches(page):
    """Une fiche = un cadre (contour) de texte + le rectangle de photo juste au-dessus."""
    pleins, cadres = [], []
    for d in page.get_drawings():
        r = d["rect"]
        if r.width < 60 or r.height < 20 or r.width > 300:
            continue
        if d["type"] == "f":
            pleins.append(r)
        elif d["type"] in ("s", "fs"):
            cadres.append(r)
    fiches = []
    for c in cadres:
        photo = None
        for p in pleins:
            if abs(p.x0 - c.x0) < 2 and abs(p.x1 - c.x1) < 2 and abs(p.y1 - c.y0) < 3:
                photo = p
                break
        if photo is None and c.height < c.width:
            photo = pymupdf.Rect(c.x0, c.y0 - c.width * 0.94, c.x1, c.y0)
        if photo is None:
            continue
        fiches.append((photo, c))
    fiches.sort(key=lambda f: (round(f[1].y0 / 20), f[1].x0))
    return fiches


def lignes_cadre(page, cadre):
    d = page.get_text("dict", clip=cadre)
    lignes = []
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            t = "".join(s["text"] for s in l["spans"]).strip()
            if t:
                lignes.append((l["bbox"][1], l["bbox"][0], t))
    lignes.sort()
    return [t for _, _, t in lignes]


def est_majuscule(mot):
    lettres = [c for c in mot if c.isalpha()]
    return bool(lettres) and all(c.isupper() for c in lettres)


def separer_nom(ligne):
    mots = ligne.split()
    i = len(mots)
    while i > 1 and est_majuscule(mots[i - 1]):
        i -= 1
    if i == len(mots):
        return ligne, ""
    return " ".join(mots[:i]), " ".join(mots[i:])


def ligne_nom(l):
    if len(l) > 45 or re.search(r"[\d©@:]", l) or not l[:1].isupper():
        return None
    prenom, nom = separer_nom(l)
    return (prenom, nom) if nom and prenom else None


def lire_champs(lignes):
    out = {
        "prenom": "", "nom": "", "vestiaire": None, "heure_arrivee": "", "heure_hhmm": "",
        "lieu": "", "lien": "", "salle_cocktail": "", "brut": list(lignes),
    }
    for l in lignes:
        if re.search(r"(?i)^vestiaire", l):
            if out["vestiaire"] is None:
                m = re.search(r"(\d+)", l)
                out["vestiaire"] = int(m.group(1)) if m else None
                h = re.search(r"(\d{1,2})\s*h\s*(\d{2})", l)
                if h:
                    out["heure_arrivee"] = f"{h.group(1)} h {h.group(2)}"
                    out["heure_hhmm"] = f"{int(h.group(1)):02d}:{h.group(2)}"
        elif re.search(r"(?i)^cocktail", l):
            if not out["salle_cocktail"]:
                m = re.search(r"(?i)salle\s*(\S+)", l)
                out["salle_cocktail"] = f"Salle {m.group(1).strip('-')}" if m else l.strip(" -")
        elif " - " in l and not re.search(r"\d", l) and len(l) < 60:
            if not out["lieu"]:
                out["lieu"], out["lien"] = [x.strip() for x in l.rsplit(" - ", 1)]
        elif not out["prenom"]:
            r = ligne_nom(l)
            if r:
                out["prenom"], out["nom"] = r
    return out


class Icones:
    SEUIL = 14.0

    def __init__(self, dossier):
        self.dossier, self.reps, self.cache = dossier, [], {}
        os.makedirs(dossier, exist_ok=True)

    @staticmethod
    def _pixmap(doc, xref):
        base = pymupdf.Pixmap(doc, xref)
        if base.colorspace is None or base.colorspace.n != 3:
            base = pymupdf.Pixmap(pymupdf.csRGB, base)
        base = pymupdf.Pixmap(base, 0) if base.alpha else base
        sm = doc.extract_image(xref).get("smask", 0)
        return pymupdf.Pixmap(base, pymupdf.Pixmap(doc, sm)) if sm else base

    @staticmethod
    def _empreinte(pix, g=16):
        w, h, n, a = pix.width, pix.height, pix.n, pix.alpha
        sp = pix.samples
        vec = []
        for gy in range(g):
            for gx in range(g):
                tot = cnt = 0
                for y in range(gy * h // g, max((gy + 1) * h // g, gy * h // g + 1)):
                    for x in range(gx * w // g, max((gx + 1) * w // g, gx * w // g + 1)):
                        i = (y * w + x) * n
                        al = sp[i + 3] / 255 if a else 1
                        v = (0.299 * sp[i] + 0.587 * sp[i + 1] + 0.114 * sp[i + 2]) * al + 255 * (1 - al)
                        tot += v
                        cnt += 1
                vec.append(tot / cnt)
        return vec

    def identifier(self, doc, xref):
        if xref in self.cache:
            return self.cache[xref]
        pix = self._pixmap(doc, xref)
        vec = self._empreinte(pix)
        best, dmin = None, 1e9
        for r in self.reps:
            d = sum(abs(x - y) for x, y in zip(vec, r["vec"])) / len(vec)
            if d < dmin:
                best, dmin = r, d
        if best is None or dmin > self.SEUIL:
            ident = f"table_{len(self.reps) + 1}"
            fichier = f"icones/{ident}.png"
            pix.save(os.path.join(DOSSIER_CACHE, fichier))
            best = {"id": ident, "fichier": fichier, "vec": vec}
            self.reps.append(best)
        self.cache[xref] = best
        return best


def icone_dans(page, doc, cadre, icones):
    """Petite image située dans le cadre (en bas à droite) = table du banquet."""
    for im in page.get_image_info(xrefs=True):
        b = pymupdf.Rect(im["bbox"])
        center = b.tl + (b.br - b.tl) * 0.5
        if im["xref"] and b.width < 45 and b.height < 45 and cadre.contains(center):
            try:
                return icones.identifier(doc, im["xref"])
            except Exception:
                pass
    return None


def parse_pages(txt, n):
    if not txt:
        return list(range(n))
    res = []
    for part in txt.split(","):
        part = part.strip()
        m = re.match(r"^(\d+)\s*-\s*(\d+)$", part)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            res.extend(i - 1 for i in range(a, b + 1) if 1 <= i <= n)
        elif part.isdigit() and 1 <= int(part) <= n:
            res.append(int(part) - 1)
    return res or list(range(n))


def extraire_suspects_pdf(pdf_path, pages_spec=""):
    doc = pymupdf.open(pdf_path)
    pages = parse_pages(pages_spec, len(doc))
    icones = Icones(os.path.join(DOSSIER_CACHE, "icones"))

    suspects, sans_table = [], 0
    print(f"📖 {len(doc)} page(s) dans « {os.path.basename(pdf_path)} », {len(pages)} à traiter.")
    for k, pi in enumerate(pages):
        page = doc[pi]
        fiches = trouver_fiches(page)
        if not fiches:
            continue
        ordre_page = 0
        for photo_r, cadre in fiches:
            n = len(suspects) + 1
            ordre_page += 1
            champs = lire_champs(lignes_cadre(page, cadre))
            chemin_rel = f"photos/suspect_{n:04d}.jpg"
            clip_photo = photo_r + (1.2, 1.2, -1.2, -1.2)
            clip_photo = clip_photo & page.rect
            page.get_pixmap(clip=clip_photo, dpi=DPI_PHOTO).save(
                os.path.join(DOSSIER_CACHE, chemin_rel), jpg_quality=90
            )
            ic = icone_dans(page, doc, cadre, icones)
            if not ic:
                sans_table += 1
            suspects.append({
                "id": n,
                "sid": f"p{pi + 1}_{ordre_page}",
                "page_pdf": pi + 1,
                "ordre_page": ordre_page,
                "prenom": champs["prenom"],
                "nom": champs["nom"],
                "vestiaire": champs["vestiaire"],
                "heure_arrivee": champs["heure_arrivee"],
                "heure_hhmm": champs["heure_hhmm"],
                "lieu": champs["lieu"],
                "lien": champs["lien"],
                "salle_cocktail": champs["salle_cocktail"],
                "table": ic["id"] if ic else None,
                "photo": chemin_rel,
                "brut": champs["brut"],
            })
        if (k + 1) % 10 == 0 or k == len(pages) - 1:
            print(f"   📥 page {pi + 1} : {len(suspects)} suspects")

    liste_icones = [{"id": v["id"], "fichier": v["fichier"], "nom": NOMS_ICONES.get(v["id"], "")} for v in icones.reps]
    doc.close()

    # Remplacement automatique des photos locales (suspect_0012.jpg, suspect_0014.jpg, etc.)
    remplaces = set()
    for dossier in DOSSIERS_PHOTOS_LOCALES:
        if not os.path.isdir(dossier):
            continue
        for fname in sorted(os.listdir(dossier)):
            m = re.fullmatch(r"suspect_(\d+)\.(jpg|jpeg|png|webp)", fname, re.I)
            if not m:
                continue
            num = int(m.group(1))
            if num in remplaces or num < 1 or num > len(suspects):
                continue
            src = os.path.join(dossier, fname)
            dst = os.path.join(DOSSIER_CACHE, suspects[num - 1]["photo"])
            try:
                im = Image.open(src).convert("RGB")
                im.save(dst, "JPEG", quality=92)
                remplaces.add(num)
                s = suspects[num - 1]
                print(f"   🔄 Photo remplacée : suspect #{num} ({s['prenom']} {s['nom']}) ← {fname}")
            except Exception as err:
                print(f"   ⚠️  Erreur remplacement {fname} : {err}")

    print(f"\n✅ {len(suspects)} suspects extraits ({len(liste_icones)} icônes de table uniques)")
    if sans_table:
        print(f"   ⚠️  {sans_table} suspect(s) sans icône de table détectée")
    return suspects, liste_icones


# ==========================================
# ÉTAPE 2 : EXTRACTION INDICES & COUPS DE POUCE (méthode exacte extract_indices)
# ==========================================
JS_CAPTURE = r"""
(params) => {
    ['__pick_banner', '__pick_overlay'].forEach(id => document.getElementById(id)?.remove());
    window.__pick_state = { target: params.nb_elements, current: 0, captured: [], labels: params.labels, done: false };
    const updateBanner = () => {
        const s = window.__pick_state, b = document.getElementById('__pick_banner');
        if (!b) return;
        if (s.current >= s.target) {
            b.innerHTML = '<div style="font-size:22px;">✅ Tous les éléments capturés...</div>';
            b.style.background = '#22c55e';
        } else {
            const label = s.labels[s.current] || ('Élément ' + (s.current + 1));
            b.innerHTML = `<div style="font-size:14px;opacity:0.9;margin-bottom:6px;">${params.titre_etape} — ${s.current + 1}/${s.target}</div><div style="font-size:22px;font-weight:bold;">👉 ${label}</div>`;
        }
    };
    const banner = document.createElement('div');
    banner.id = '__pick_banner';
    banner.style.cssText = 'position:fixed !important;top:0;left:0;right:0;background:#ff3b3b;color:white;padding:16px;text-align:center;font-family:sans-serif;z-index:2147483647;pointer-events:none;box-shadow:0 4px 20px rgba(0,0,0,0.5);';
    document.body.appendChild(banner);
    updateBanner();

    const overlay = document.createElement('div');
    overlay.id = '__pick_overlay';
    overlay.style.cssText = 'position:fixed !important;inset:0;z-index:2147483646;background:rgba(255,59,59,0.05);cursor:crosshair;';
    overlay.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        const s = window.__pick_state;
        if (s.current >= s.target) return;
        overlay.style.display = 'none';
        const el = document.elementFromPoint(e.clientX, e.clientY);
        overlay.style.display = '';
        if (!el || el === overlay || el === banner) return;
        function getUniqueSelector(node) {
            if (node.id) return '#' + CSS.escape(node.id);
            const path = []; let cur = node;
            while (cur && cur.nodeType === Node.ELEMENT_NODE) {
                let sel = cur.nodeName.toLowerCase();
                if (cur.className && typeof cur.className === 'string') {
                    const cls = cur.className.trim().split(/\s+/).filter(c => /^[a-zA-Z_][\w-]*$/.test(c));
                    if (cls.length) sel += '.' + cls.join('.');
                }
                const p = cur.parentNode;
                if (p) {
                    const sibs = [...p.children].filter(c => c.nodeName === cur.nodeName);
                    if (sibs.length > 1) sel += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
                }
                path.unshift(sel);
                const test = path.join(' > ');
                try { if (document.querySelectorAll(test).length === 1) return test; } catch (_) {}
                cur = cur.parentNode;
            }
            return path.join(' > ');
        }
        s.captured.push(getUniqueSelector(el));
        s.current++;
        el.style.outline = '4px solid #22c55e';
        setTimeout(() => el.style.outline = '', 1000);
        updateBanner();
        if (s.current >= s.target) s.done = true;
    }, true);
    document.body.appendChild(overlay);
}
"""

JS_BLOC_INFO = r"""
([selT, selC]) => {
    const t = document.querySelector(selT), c = document.querySelector(selC);
    if (!t || !c) return null;
    const anc = new Set(); let cur = t;
    while (cur && cur !== document.body) { anc.add(cur); cur = cur.parentElement; }
    let commun = null; cur = c;
    while (cur && cur !== document.body) { if (anc.has(cur)) { commun = cur; break; } cur = cur.parentElement; }
    if (!commun) return null;
    const ok = n => /^[a-zA-Z_][\w-]*$/.test(n);
    const tag = commun.tagName.toLowerCase(), cls = [...commun.classList].filter(ok), blocs = [];
    const push = s => { try { blocs.push({ sel: s, count: document.querySelectorAll(s).length }); } catch (_) {} };
    push(tag + cls.map(x => '.' + x).join(''));
    cls.forEach(x => push(tag + '.' + x));
    const rel = (el) => {
        if (el === commun) return [];
        const pieces = (full) => {
            const out = []; let n = el;
            while (n && n !== commun) {
                const k = [...n.classList].filter(ok);
                out.unshift(n.tagName.toLowerCase() + (k.length ? '.' + (full ? k.join('.') : k[0]) : ''));
                n = n.parentElement;
            }
            return out;
        };
        const cands = [];
        for (const full of [true, false]) { const p = pieces(full); cands.push(p.join(' > '), p.join(' '), p[p.length - 1]); }
        return [...new Set(cands)].filter(s => { try { return commun.querySelector(s) === el; } catch (_) { return false; } });
    };
    return { blocs, titre: rel(t), contenu: rel(c) };
}
"""

JS_PREPARER_CDP_BLOC = r"""
({ blocSel, bi, titreCands }) => {
    const norm = s => (s || '').replace(/\s+/g, ' ').trim();
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) {} } return null; };
    const isVisible = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
        const rc = el.getBoundingClientRect();
        return rc.width > 0 && rc.height > 0;
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return { status: 'missing' };

    for (const el of [bloc, ...Array.from(bloc.querySelectorAll('*'))]) {
        el.removeAttribute('data-extract-cdp-btn'); el.removeAttribute('data-extract-pre-cdp');
        el.removeAttribute('data-extract-cdp-box'); el.removeAttribute('data-extract-cdp-part');
    }
    const titleEl = firstEl(bloc, titreCands);
    let headerChild = null;
    if (titleEl) { let c = titleEl; while (c.parentElement && c.parentElement !== bloc) c = c.parentElement; if (c.parentElement === bloc) headerChild = c; }

    const clickables = Array.from(bloc.querySelectorAll('button, [role="button"], summary, a'));
    const hasHideBtn = clickables.some(b =>
        b !== bloc && !(headerChild && headerChild.contains(b)) && isVisible(b) &&
        /^(masquer|cacher|fermer|réduire)(?:\s+le\s+coup\s+de\s+pouce)?$/i.test(norm(b.innerText || b.textContent))
    );
    const hasOpenLabel = Array.from(bloc.querySelectorAll('*')).some(el => {
        if ((headerChild && headerChild.contains(el)) || !isVisible(el)) return false;
        const cb = el.closest('button, [role="button"], summary, a');
        if (cb && cb !== bloc) return false;
        if (el.querySelector('button, [role="button"], summary, a')) return false;
        const t = norm(el.innerText || el.textContent);
        if (!/^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t)) return false;
        return !Array.from(el.children).some(ch => /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(norm(ch.innerText || ch.textContent)));
    });
    if (hasHideBtn || hasOpenLabel) return { status: 'already_open' };

    const btn = clickables.find(b => {
        if (b === bloc || (headerChild && headerChild.contains(b)) || !isVisible(b)) return false;
        if (b.getAttribute('aria-expanded') === 'true') return false;
        const cls = typeof b.className === 'string' ? b.className : '';
        const act = b.getAttribute('data-act') || '';
        if (/c2col|clueColor|c2vb|chkAsk/i.test(cls) || /clueColor|clueSel|chkAsk/i.test(act)) return false;
        const t = norm(b.innerText || b.textContent);
        const aria = norm(b.getAttribute('aria-label') || b.getAttribute('title') || '');
        if (/^(masquer|cacher|fermer|réduire|hide|cliquer pour surligner|✓?\s*surligneur actif|\d+)$/i.test(t)) return false;
        if (/^(?:voir\s+(?:le\s+)?|afficher\s+(?:le\s+)?|ouvrir\s+(?:le\s+)?)?coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t)) return true;
        if (/coup\s+de\s+pouce/i.test(t) && t.length <= 45 && !/masquer|cacher|fermer/i.test(t)) return true;
        if (/coup\s+de\s+pouce/i.test(aria) && !/masquer|cacher|fermer/i.test(aria)) return true;
        return /^help$/i.test(act) || (/c2hb|help|pouce|hint/i.test(cls) && !/\d/.test(t) && (t === '' || /coup|pouce|aide|hint|help|\?/i.test(t)));
    });
    if (!btn) return { status: 'none' };

    btn.setAttribute('data-extract-cdp-btn', String(bi));
    for (const node of bloc.querySelectorAll('*')) {
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) node.setAttribute('data-extract-pre-cdp', String(bi));
    }
    return { status: 'to_click' };
}
"""

JS_MARQUER_CDP_BLOC = r"""
({ blocSel, bi, titreCands, contenuCands }) => {
    const norm = s => (s || '').replace(/\s+/g, ' ').trim();
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) {} } return null; };
    const allEl = (r, cands) => { for (const c of cands) { try { const l = r.querySelectorAll(c); if (l.length) return Array.from(l); } catch (_) {} } return []; };
    const isVisible = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0) return false;
        const rc = el.getBoundingClientRect();
        return rc.width > 0 && rc.height > 0;
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return false;

    const titleEl = firstEl(bloc, titreCands);
    let headerChild = null;
    if (titleEl) { let c = titleEl; while (c.parentElement && c.parentElement !== bloc) c = c.parentElement; if (c.parentElement === bloc) headerChild = c; }
    const allParas = allEl(bloc, contenuCands);
    const preParas = allParas.filter(p => p.hasAttribute('data-extract-pre-cdp'));
    const mainParas = preParas.length ? preParas : (allParas.length ? [allParas[0]] : []);

    const isSafe = (cand) => {
        if (!cand || cand === bloc || !bloc.contains(cand)) return false;
        if (headerChild && (cand === headerChild || headerChild.contains(cand) || cand.contains(headerChild))) return false;
        if (titleEl && (cand === titleEl || cand.contains(titleEl))) return false;
        if (mainParas.some(p => cand === p || cand.contains(p))) return false;
        const btns = Array.from(cand.querySelectorAll('button, [role="button"]'));
        return !btns.some(b => /c2col|clueColor|c2vb|chkAsk/i.test(b.className || '') || /clueColor|chkAsk/i.test(b.getAttribute('data-act') || '') || /^\s*\d+\s*$/.test(b.innerText || ''));
    };

    let cdpBox = null;
    const cdpHeading = Array.from(bloc.querySelectorAll('*')).find(el => {
        if ((headerChild && headerChild.contains(el)) || !isVisible(el)) return false;
        const cb = el.closest('button, [role="button"], summary, a');
        if (cb && cb !== bloc) return false;
        if (el.querySelector('button, [role="button"], summary, a')) return false;
        const t = norm(el.innerText || el.textContent);
        if (!/^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t)) return false;
        return !Array.from(el.children).some(ch => /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(norm(ch.innerText || ch.textContent)));
    });
    const hideBtn = Array.from(bloc.querySelectorAll('button, [role="button"], summary, a')).find(b =>
        b !== bloc && !(headerChild && headerChild.contains(b)) && isVisible(b) &&
        /^(masquer|cacher|fermer|réduire)(?:\s+le\s+coup\s+de\s+pouce)?$/i.test(norm(b.innerText || b.textContent))
    );

    if (cdpHeading && hideBtn) {
        let cur = cdpHeading;
        while (cur && cur !== bloc) { if (cur.contains(hideBtn) && isSafe(cur)) { cdpBox = cur; break; } cur = cur.parentElement; }
    }
    if (!cdpBox && cdpHeading) {
        let cur = cdpHeading;
        while (cur?.parentElement && cur.parentElement !== bloc && isSafe(cur.parentElement)) cur = cur.parentElement;
        if (isSafe(cur) && cur !== cdpHeading) cdpBox = cur;
    }
    if (!cdpBox && hideBtn) {
        let cur = hideBtn;
        while (cur?.parentElement && cur.parentElement !== bloc && isSafe(cur.parentElement)) cur = cur.parentElement;
        if (isSafe(cur) && cur !== hideBtn) cdpBox = cur;
    }

    let found = false;
    if (!cdpBox && bloc.querySelector(`[data-extract-pre-cdp="${bi}"]`)) {
        const topNew = Array.from(bloc.querySelectorAll('*')).filter(el =>
            !el.hasAttribute('data-extract-pre-cdp') && isVisible(el) && !(headerChild && headerChild.contains(el)) &&
            (el.parentElement === bloc || el.parentElement?.hasAttribute('data-extract-pre-cdp'))
        ).filter(isSafe);
        if (topNew.length === 1) cdpBox = topNew[0];
        else if (topNew.length > 1) {
            const p0 = topNew[0].parentElement;
            if (p0 && topNew.every(el => el.parentElement === p0) && isSafe(p0)) cdpBox = p0;
            else { topNew.forEach(el => el.setAttribute('data-extract-cdp-part', String(bi))); found = true; }
        }
    }
    if (cdpBox) { cdpBox.setAttribute('data-extract-cdp-box', String(bi)); found = true; }
    bloc.querySelectorAll('[data-extract-cdp-btn],[data-extract-pre-cdp]').forEach(el => {
        el.removeAttribute('data-extract-cdp-btn'); el.removeAttribute('data-extract-pre-cdp');
    });
    return found;
}
"""

JS_LIRE_INDICE_BLOC = r"""
async ({ blocSel, bi, titreCands, contenuCands }) => {
    const norm = s => (s || '').replace(/\s+/g, ' ').trim();
    const firstEl = (r, cands) => { for (const c of cands) { try { const e = r.querySelector(c); if (e) return e; } catch (_) {} } return null; };
    const allEl = (r, cands) => { for (const c of cands) { try { const l = r.querySelectorAll(c); if (l.length) return Array.from(l); } catch (_) {} } return []; };
    const urlBg = (cs) => {
        const m = (cs.backgroundImage || '').match(/url\(["']?(.*?)["']?\)/);
        return (!m || !m[1] || m[1] === 'none' || m[1].startsWith('about:')) ? null : m[1];
    };
    const toData = async (url) => {
        if (!url) return null;
        if (url.startsWith('data:')) return url;
        try {
            const r = await fetch(url, { credentials: 'include' }), b = await r.blob();
            return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
        } catch (_) { return null; }
    };
    const bloc = document.querySelectorAll(blocSel)[bi];
    if (!bloc) return null;

    for (const el of [bloc, ...Array.from(bloc.querySelectorAll('*'))]) {
        el.removeAttribute('data-extract-ind-visuel'); el.removeAttribute('data-extract-ind-item');
        el.removeAttribute('data-extract-cdp-visuel'); el.removeAttribute('data-extract-cdp-item');
    }
    const titleEl = firstEl(bloc, titreCands);
    const cdpBox = bloc.querySelector('[data-extract-cdp-box]');
    const cdpParts = cdpBox ? [] : Array.from(bloc.querySelectorAll('[data-extract-cdp-part]'));
    const cdpRoots = cdpBox ? [cdpBox] : cdpParts;
    const dansCdp = (el) => Boolean(el && ((cdpBox && (el === cdpBox || cdpBox.contains(el))) || cdpParts.some(p => el === p || p.contains(el))));

    const mainParas = allEl(bloc, contenuCands).filter(p => !dansCdp(p));
    const paras = mainParas.map(p => (p.innerText || '').trim()).filter(Boolean);
    let titre = titleEl ? norm(titleEl.innerText) : '';
    if (!titre) { const m = (bloc.innerText || '').match(/INDICE\s*\d+/i); titre = m ? m[0] : ''; }

    let headerChild = null;
    if (titleEl) { let c = titleEl; while (c.parentElement && c.parentElement !== bloc) c = c.parentElement; if (c.parentElement === bloc) headerChild = c; }

    const estCache = (el) => {
        if (!el || el === document.body) return false;
        const cs = getComputedStyle(el);
        return cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') === 0;
    };
    const extraireLignesLive = (root, { skipSelector, skipSet } = {}) => {
        const isIgn = (el) => {
            let cur = el;
            while (cur && cur !== root && cur !== document.body) {
                if ((skipSet && skipSet.has(cur)) || (skipSelector && cur.matches?.(skipSelector)) || estCache(cur)) return true;
                cur = cur.parentElement;
            }
            return false;
        };
        const lines = []; let buf = '';
        const flush = () => { const s = buf.replace(/\s+/g, ' ').trim(); if (s) lines.push(s); buf = ''; };
        const walk = (n) => {
            if (!n) return;
            if (n.nodeType === Node.TEXT_NODE) { if (!isIgn(n.parentElement)) buf += n.nodeValue || ''; return; }
            if (n.nodeType !== Node.ELEMENT_NODE) return;
            if (n !== root && ((skipSet && skipSet.has(n)) || (skipSelector && n.matches(skipSelector)) || estCache(n))) return;
            if (n.tagName === 'BR') { flush(); return; }
            const blk = n !== root && (/^(P|DIV|LI|TR|H[1-6]|SECTION|ARTICLE|HEADER|FOOTER|BLOCKQUOTE|DT|DD|FIGCAPTION)$/.test(n.tagName)
                || /^(block|flex|grid|table|list-item)/.test(getComputedStyle(n).display || ''));
            if (blk) flush();
            for (const ch of n.childNodes) walk(ch);
            if (blk) flush();
        };
        walk(root); flush(); return lines;
    };
    const estBoiteDistincte = (el, ref1, ref2) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const hb = ['Top','Right','Bottom','Left'].some(s => (parseFloat(cs[`border${s}Width`] || '0') || 0) >= 1 && cs[`border${s}Style`] !== 'none');
        const bg = cs.backgroundColor;
        return hb || (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && bg !== ref1 && bg !== ref2);
    };

    const collecterVisuels = async (roots, stopRoot, ignorerFn, visAttr, itemAttr, tagName, interditsArr, estCdp) => {
        const visuals = [], seen = new Set(), interditsSet = new Set((interditsArr || []).filter(Boolean));
        const blocBg = getComputedStyle(bloc).backgroundColor, stopBg = stopRoot ? getComputedStyle(stopRoot).backgroundColor : '';
        for (const root of roots) {
            for (const img of (root.tagName === 'IMG' ? [root] : Array.from(root.querySelectorAll('img')))) {
                if (ignorerFn(img) || seen.has(img)) continue;
                const url = img.currentSrc || img.src;
                if (url) { seen.add(img); visuals.push({ node: img, kind: 'img', url, pos: null, size: null }); }
            }
            for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
                if (ignorerFn(el) || seen.has(el)) continue;
                if (el.tagName === 'SVG' || el.tagName === 'svg') {
                    const rc = el.getBoundingClientRect(), btn = el.closest('button,[role=button]');
                    if (rc.width >= 16 && rc.height >= 16 && (!btn || btn === bloc)) {
                        seen.add(el);
                        visuals.push({ node: el, kind: 'svg', url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el)), pos: null, size: null });
                    }
                    continue;
                }
                if (el.tagName === 'CANVAS') {
                    const rc = el.getBoundingClientRect();
                    if (rc.width >= 16 && rc.height >= 16) { try { seen.add(el); visuals.push({ node: el, kind: 'canvas', url: el.toDataURL('image/png'), pos: null, size: null }); } catch (_) {} }
                    continue;
                }
                for (const ps of [null, '::before', '::after']) {
                    const cs = ps ? getComputedStyle(el, ps) : getComputedStyle(el), u = urlBg(cs);
                    if (u) {
                        const rc = el.getBoundingClientRect();
                        if (rc.width >= 14 && rc.height >= 14) { seen.add(el); visuals.push({ node: el, kind: 'bg', url: u, pos: cs.backgroundPosition, size: cs.backgroundSize }); break; }
                    }
                }
            }
        }
        const images = [], itemBoxes = [];
        for (const v of visuals) {
            let op = 1, bw = 0, el = v.node, filtre = [], classes = [];
            while (el && el !== stopRoot) {
                const cs = getComputedStyle(el); op *= parseFloat(cs.opacity || '1');
                if (cs.filter && cs.filter !== 'none') filtre.push(cs.filter);
                if (typeof el.className === 'string') classes.push(el.className);
                bw = Math.max(bw, parseFloat(cs.borderTopWidth || '0') || 0); el = el.parentElement;
            }
            let label = '', labelLines = [], chosenBox = v.node, a = v.node.parentElement;
            for (let k = 0; a && a !== stopRoot && !interditsSet.has(a) && k < 4; k++, a = a.parentElement) {
                if (Array.from(interditsSet).some(f => a.contains(f))) break;
                const rawT = (a.innerText || a.textContent || '').trim(), t = norm(rawT);
                if (t && t.length <= 60) { label = t; labelLines = rawT.split(/\n+/).map(norm).filter(Boolean); chosenBox = a; break; }
            }
            itemBoxes.push(chosenBox);
            images.push({ src: v.url, data: await toData(v.url), kind: v.kind, pos: v.pos, size: v.size, label, label_lines: labelLines, op, bw, filtre: filtre.join(' '), classes: classes.join(' ') });
        }
        let visuelAttr = null, visuelElargi = false;
        if (images.length > 0 && itemBoxes.length > 0) {
            itemBoxes.forEach(bx => bx.setAttribute(itemAttr, tagName));
            let baseVis = null;
            if (itemBoxes.length >= 2) {
                const base = []; let p = itemBoxes[0];
                while (p && p !== stopRoot && p !== document.body) { base.push(p); p = p.parentElement; }
                baseVis = base.find(cand => itemBoxes.every(it => cand === it || cand.contains(it))) || null;
            } else if (itemBoxes[0] !== stopRoot) baseVis = itemBoxes[0];

            if (baseVis && baseVis !== stopRoot) {
                let visEl = baseVis;
                const contientInt = (cand) => {
                    if (!cand || cand === stopRoot || cand === bloc || cand === document.body || interditsSet.has(cand)) return true;
                    for (const f of interditsSet) if (cand.contains(f) || f.contains(cand)) return true;
                    return Array.from(cand.querySelectorAll('button, [role="button"]')).some(b => !itemBoxes.some(bx => bx === b || bx.contains(b)));
                };
                while (visEl.parentElement && visEl.parentElement !== stopRoot && visEl.parentElement !== bloc) {
                    const par = visEl.parentElement;
                    if (contientInt(par)) break;
                    const extraLen = Math.max(0, norm(par.innerText || '').length - norm(visEl.innerText || '').length);
                    const distinct = estBoiteDistincte(par, stopBg, blocBg);
                    if (estCdp) { if (extraLen === 0 || (distinct && extraLen <= 250)) visEl = par; else break; }
                    else { if ((distinct && extraLen <= 250) || (extraLen === 0 && par.parentElement !== stopRoot)) visEl = par; else break; }
                }
                if (visEl !== baseVis) visuelElargi = true;
                visEl.setAttribute(visAttr, tagName);
            }
            visuelAttr = tagName;
        }
        return { images, visuelAttr, visuelElargi };
    };

    const estIgnore = (el) => {
        if (dansCdp(el) || (headerChild && headerChild.contains(el))) return true;
        const btn = el.closest('button,[role=button]');
        if (btn && btn !== bloc && (!btn.querySelector('img,svg,canvas') || /c2hb|c2col|help|clueColor|c2vb|chkAsk/i.test(btn.className || ''))) return true;
        return false;
    };
    const vis = await collecterVisuels([bloc], bloc, estIgnore, 'data-extract-ind-visuel', 'data-extract-ind-item',
        `indice_${bi}`, [headerChild, titleEl, ...mainParas, ...cdpRoots], false);
    const lignes = extraireLignesLive(bloc, {
        skipSelector: 'button, [role="button"], [data-extract-cdp-box], [data-extract-cdp-part], [data-extract-ind-visuel], [data-extract-ind-item], [data-extract-cdp-visuel], [data-extract-cdp-item]',
        skipSet: new Set([headerChild, titleEl, ...mainParas, ...cdpRoots].filter(Boolean)),
    });

    let coupDePouce = null;
    if (cdpRoots.length > 0) {
        const cdpHeading = Array.from(bloc.querySelectorAll('*')).find(el => {
            if (!dansCdp(el) || estCache(el)) return false;
            const cb = el.closest('button, [role="button"], summary, a');
            if (cb && cb !== bloc) return false;
            if (el.querySelector('button, [role="button"], summary, a')) return false;
            const t = norm(el.innerText || el.textContent);
            return /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t) && !Array.from(el.children).some(ch => /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(norm(ch.innerText || ch.textContent)));
        });
        const cdpIgnore = (el) => {
            const btn = el.closest('button,[role=button]');
            if (btn && btn !== bloc && !cdpRoots.includes(btn) && (!btn.querySelector('img,svg,canvas') || /c2hb|c2col|help|clueColor|c2vb|chkAsk/i.test(btn.className || ''))) return true;
            return /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(norm(el.innerText || el.textContent)) && !el.querySelector('img,svg,canvas');
        };
        const cdpStop = cdpBox || bloc;
        const cdpVis = await collecterVisuels(cdpRoots, cdpStop, cdpIgnore, 'data-extract-cdp-visuel', 'data-extract-cdp-item', `indice_${bi}_cdp`, [cdpHeading], true);

        let cdpCardVisAttr = null;
        if (!cdpVis.visuelAttr) {
            const rootBg = cdpBox ? getComputedStyle(cdpBox).backgroundColor : '', blocBg = getComputedStyle(bloc).backgroundColor, cands = [];
            for (const root of cdpRoots) {
                for (const el of Array.from(root.querySelectorAll('*'))) {
                    if (el === cdpBox) continue;
                    const cb = el.closest('button, [role="button"]');
                    if (cb && cb !== bloc) continue;
                    const t = norm(el.innerText || el.textContent);
                    if (!t || /^coup\s+de\s+pouce(?:\s*\d*)?$/i.test(t) || (cdpBox && t === norm(cdpBox.innerText || cdpBox.textContent))) continue;
                    const rc = el.getBoundingClientRect();
                    if (rc.width >= 40 && rc.height >= 28 && estBoiteDistincte(el, rootBg, blocBg)) cands.push(el);
                }
            }
            const top = cands.filter(el => !cands.some(o => o !== el && o.contains(el)));
            if (top.length >= 1) {
                const tag = `indice_${bi}_cdp`;
                top.forEach(bx => bx.setAttribute('data-extract-cdp-item', tag));
                if (top.length >= 2) {
                    const base = []; let p = top[0];
                    while (p && p !== cdpStop && p !== document.body) { base.push(p); p = p.parentElement; }
                    const cv = base.find(cand => top.every(it => cand === it || cand.contains(it)));
                    if (cv && cv !== cdpStop && !cv.querySelector('button, [role="button"]')) cv.setAttribute('data-extract-cdp-visuel', tag);
                } else if (top[0] !== cdpStop) top[0].setAttribute('data-extract-cdp-visuel', tag);
                cdpCardVisAttr = tag;
            }
        }
        let cdpBoxVisAttr = null;
        if (!cdpVis.visuelAttr && !cdpCardVisAttr && cdpBox) {
            cdpBoxVisAttr = `indice_${bi}_cdp`;
            cdpBox.setAttribute('data-extract-cdp-visuel', cdpBoxVisAttr);
        }
        const cdpLignes = [], cdpSkip = new Set(cdpHeading ? [cdpHeading] : []);
        for (const root of cdpRoots) cdpLignes.push(...extraireLignesLive(root, { skipSelector: 'button, [role="button"], [data-extract-cdp-visuel], [data-extract-cdp-item]', skipSet: cdpSkip }));
        coupDePouce = {
            lignes_brutes: cdpLignes.join('\n'), images: cdpVis.images,
            visuel_attr: cdpVis.visuelAttr || cdpCardVisAttr || cdpBoxVisAttr,
            visuel_elargi: Boolean(cdpVis.visuelElargi), a_cartes_html: Boolean(cdpCardVisAttr || cdpBoxVisAttr),
        };
    }
    return { titre, paragraphes: paras, lignes_brutes: lignes.join('\n'), images: vis.images,
             visuel_attr: vis.visuelAttr, visuel_elargi: Boolean(vis.visuelElargi),
             coup_de_pouce: coupDePouce };
}
"""


def _pct(s, defaut):
    m = re.findall(r'(-?[\d.]+)%', s or '')
    return [float(x) for x in m[:2]] if len(m) >= 2 else defaut


def _px(s):
    m = re.findall(r'(-?[\d.]+)px', s or '')
    return [float(x) for x in m[:2]] if len(m) >= 2 else None


def decouper(img, pos, size):
    if "%" in (size or "") and "%" in (pos or ""):
        px, py = _pct(pos, [0.0, 0.0])
        sx, sy = _pct(size, [400.0, 300.0])
        cols, rows = max(1, round(sx / 100)), max(1, round(sy / 100))
        col = max(0, min(cols - 1, round(px / 100 * (cols - 1)) if cols > 1 else 0))
        row = max(0, min(rows - 1, round(py / 100 * (rows - 1)) if rows > 1 else 0))
        cw, ch = img.width / cols, img.height / rows
        return img.crop((int(col * cw), int(row * ch), int((col + 1) * cw), int((row + 1) * ch)))
    p_px = _px(pos)
    if p_px:
        x, y = abs(p_px[0]), abs(p_px[1])
        s_px = _px(size)
        if s_px and s_px[0] > 0 and s_px[1] > 0:
            x *= img.width / s_px[0]
            y *= img.height / s_px[1]
        cols = max(1, round(img.width / max(1, x))) if x > 0 else 1
        cw = min(img.width, max(40, int(round(img.width / max(4, cols))))) if img.width > 120 else img.width
        ch = min(img.height, cw)
        left, top = max(0, min(img.width - 1, int(round(x)))), max(0, min(img.height - 1, int(round(y))))
        right, bottom = min(img.width, left + cw), min(img.height, top + ch)
        if right > left and bottom > top:
            return img.crop((left, top, right, bottom))
    return img


async def telecharger(context, url, essais=3):
    url = urljoin(BASE_URL, url)
    derniere = None
    for _ in range(essais):
        try:
            r = await context.request.get(url, timeout=20000)
            if r.ok:
                return await r.body()
            derniere = f"HTTP {r.status}"
        except Exception as e:
            derniere = str(e)
        await asyncio.sleep(1)
    print(f"   ⚠️  Téléchargement impossible ({derniere}) : {url}")
    return None


def marquer_actifs(images):
    for im in images:
        im["actif"] = False
    if len(images) < 2:
        return
    ops, bws = [i["op"] for i in images], [i["bw"] for i in images]
    if max(ops) - min(ops) > 0.05:
        for im in images:
            im["actif"] = im["op"] == max(ops)
    elif max(bws) - min(bws) > 0.5:
        for im in images:
            im["actif"] = im["bw"] == max(bws)


async def _clip_selector_screenshot(page, selector, chemin):
    rect = await page.evaluate(r"""
    (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 40 || r.height < 30) return null;
        const x = Math.max(0, r.left), y = Math.max(0, r.top);
        const w = Math.min(window.innerWidth - x, r.right - x), h = Math.min(window.innerHeight - y, r.bottom - y);
        return (w >= 40 && h >= 30) ? { x, y, width: w, height: h } : null;
    }
    """, selector)
    if not rect:
        return False
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    await page.screenshot(path=chemin, clip=rect)
    return True


async def capturer_visuel_bloc(page, attr_visuel, attr_item, tag_val, nom_fichier):
    if not tag_val:
        return None
    chemin = os.path.join(DOSSIER_CACHE, "images_indices", nom_fichier)
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    sel_vis = f'[{attr_visuel}="{tag_val}"]'
    try:
        loc_vis = page.locator(sel_vis).first
        if await page.locator(sel_vis).count() >= 1:
            await loc_vis.scroll_into_view_if_needed(timeout=5000)
            await page.wait_for_timeout(150)
            box = await loc_vis.bounding_box()
            if box and box["width"] >= 40 and box["height"] >= 30:
                try:
                    await loc_vis.screenshot(path=chemin, timeout=6000)
                    return f"images_indices/{nom_fichier}"
                except Exception:
                    if await _clip_selector_screenshot(page, sel_vis, chemin):
                        return f"images_indices/{nom_fichier}"
        items_loc = page.locator(f'[{attr_item}="{tag_val}"]')
        if await items_loc.count() >= 1:
            await items_loc.first.scroll_into_view_if_needed(timeout=5000)
            await page.wait_for_timeout(150)
            rect = await page.evaluate(r"""
            ([attrItem, tag]) => {
                const els = Array.from(document.querySelectorAll(`[${attrItem}="${tag}"]`));
                let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                for (const el of els) {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0) { x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); }
                }
                if (!isFinite(x0)) return null;
                const x = Math.max(0, x0 - 8), y = Math.max(0, y0 - 8);
                const w = Math.min(window.innerWidth - x, (x1 - x0) + 16), h = Math.min(window.innerHeight - y, (y1 - y0) + 16);
                return (w >= 40 && h >= 30) ? { x, y, width: w, height: h } : null;
            }
            """, [attr_item, tag_val])
            if rect:
                os.makedirs(os.path.dirname(chemin), exist_ok=True)
                await page.screenshot(path=chemin, clip=rect)
                return f"images_indices/{nom_fichier}"
    except Exception:
        pass
    return None


async def sauver_images_indice(context, raw_images, prefixe_nom):
    marquer_actifs(raw_images)
    dossier = os.path.join(DOSSIER_CACHE, "images_indices")
    os.makedirs(dossier, exist_ok=True)
    images = []
    for j, im in enumerate(raw_images):
        fichier, data, ext = None, None, "png"
        if im.get("data") and "," in im["data"]:
            raw_data = im["data"].split(",", 1)[1]
            if im["data"].startswith("data:image/svg+xml"):
                data, ext = unquote(raw_data).encode("utf-8"), "svg"
            else:
                data = base64.b64decode(raw_data)
        elif im.get("src"):
            data = await telecharger(context, im["src"])
        if data:
            if ext == "png" and (("%" in (im.get("size") or "") and "%" in (im.get("pos") or "")) or "px" in (im.get("pos") or "")):
                try:
                    buf = BytesIO()
                    decouper(Image.open(BytesIO(data)).convert("RGBA"), im.get("pos"), im.get("size")).save(buf, "PNG")
                    data = buf.getvalue()
                except Exception:
                    pass
            nom = f"{prefixe_nom}_{j}.{ext}"
            with open(os.path.join(dossier, nom), "wb") as f:
                f.write(data)
            fichier = f"images_indices/{nom}"
        src = im["src"]
        if src.startswith(BASE_URL):
            src = src[len(BASE_URL):]
        if src.startswith("data:"):
            src = "(inline)"
        images.append({
            "src": src, "fichier": fichier, "label": im["label"], "actif": im["actif"],
            "opacite": round(im["op"], 2), "filtre": im["filtre"] or None,
        })
    return images


def _nettoyer_lignes_cdp(lignes_brutes, labels_norm):
    propres = []
    for l in (lignes_brutes or "").splitlines():
        lt = re.sub(r'\s+', ' ', l).strip()
        if not lt or re.match(r'^(?:💡\s*)?(?:coup\s+de\s+pouce(?:\s*\d*)?|masquer(?:\s+le\s+coup\s+de\s+pouce)?|afficher)$', lt, re.I):
            continue
        lt = re.sub(r'^(?:💡\s*)?coup\s+de\s+pouce(?:\s*\d*)?(?:\s*[:\-–—]|\s+(?=[A-ZÀ-Ÿ0-9«"\'(]))?\s*', '', lt, flags=re.I).strip()
        if lt and lt.lower() not in labels_norm:
            propres.append(lt)
    return propres


async def capturer_elements(page, nb_elements, titre_etape, labels=None):
    labels_list = labels or [f"Élément {i + 1}" for i in range(nb_elements)]
    await page.evaluate(JS_CAPTURE, {"nb_elements": nb_elements, "titre_etape": titre_etape, "labels": labels_list})
    await page.wait_for_function("window.__pick_state && window.__pick_state.done === true", timeout=0)
    selecteurs = await page.evaluate("window.__pick_state.captured")
    await page.evaluate("() => ['__pick_banner', '__pick_overlay'].forEach(id => document.getElementById(id)?.remove())")
    await page.wait_for_timeout(300)
    print(f"\n   ✅ {len(selecteurs)} éléments capturés.")
    return selecteurs


async def extraire_indices_depuis(page, context, sel_titre, sel_contenu, nb_attendu, garder_lignes=True):
    info = await page.evaluate(JS_BLOC_INFO, [sel_titre, sel_contenu])
    if not info or not info["blocs"]:
        print("   ⚠️  Impossible de trouver le bloc commun. Abandon.")
        return []
    choix = (
        next((b for b in info["blocs"] if b["count"] == nb_attendu), None)
        or next((b for b in info["blocs"] if b["count"] >= 2), None)
        or info["blocs"][0]
    )
    print(f"\n   📦 Bloc détecté : {choix['sel']} ({choix['count']} blocs)")

    indices = []
    nb_deplies = nb_deja_ouverts = nb_detectes = 0
    for bi in range(choix["count"]):
        try:
            await page.locator(choix["sel"]).nth(bi).scroll_into_view_if_needed(timeout=3000)
        except Exception:
            pass
        prep = await page.evaluate(JS_PREPARER_CDP_BLOC, {"blocSel": choix["sel"], "bi": bi, "titreCands": info["titre"]})
        status = prep.get("status") if isinstance(prep, dict) else None
        if status == "already_open":
            nb_deja_ouverts += 1
        elif status == "to_click":
            nb_deplies += 1
            try:
                btn = page.locator(f'[data-extract-cdp-btn="{bi}"]').first
                if await btn.count():
                    await btn.scroll_into_view_if_needed(timeout=3000)
                    await btn.click(timeout=3000)
                    await page.wait_for_timeout(150)
            except Exception:
                try:
                    await page.evaluate("(i) => document.querySelector(`[data-extract-cdp-btn='${i}']`)?.click()", bi)
                except Exception:
                    pass
            await page.wait_for_timeout(250)
            try:
                await page.wait_for_function(
                    "([s, i]) => { const b = document.querySelectorAll(s)[i]; return !b || Array.from(b.querySelectorAll('img')).every(im => im.complete); }",
                    arg=[choix["sel"], bi],
                    timeout=3000,
                )
            except Exception:
                pass

        if await page.evaluate(JS_MARQUER_CDP_BLOC, {"blocSel": choix["sel"], "bi": bi, "titreCands": info["titre"], "contenuCands": info["contenu"]}):
            nb_detectes += 1

        b = await page.evaluate(JS_LIRE_INDICE_BLOC, {"blocSel": choix["sel"], "bi": bi, "titreCands": info["titre"], "contenuCands": info["contenu"]})
        if not b:
            continue

        m = re.search(r'(\d+)', b["titre"] or '')
        numero = int(m.group(1)) if m else bi + 1
        images = await sauver_images_indice(context, b["images"], f"indice_{numero}")

        visuel_complet = None
        if len(images) >= 2 or b.get("visuel_elargi") or any(im.get("kind") in ("bg", "svg", "canvas") for im in b["images"]):
            visuel_complet = await capturer_visuel_bloc(
                page, "data-extract-ind-visuel", "data-extract-ind-item",
                b.get("visuel_attr"), f"indice_{numero}_visuel.png",
            )

        labels_norm = set()
        for im, raw_im in zip(images, b["images"]):
            if im["label"]:
                labels_norm.add(re.sub(r'\s+', ' ', im["label"]).strip().lower())
            for ln in raw_im.get("label_lines", []):
                labels_norm.add(re.sub(r'\s+', ' ', ln).strip().lower())
        paras_norm = {re.sub(r'\s+', ' ', p).strip().lower() for p in b["paragraphes"]}
        brutes = [re.sub(r'(?i)coup de pouce\s*\d*', '', l).strip() for l in b["lignes_brutes"].splitlines()]
        notes = [
            l for l in brutes
            if l and not JUNK_LIGNE.match(l)
            and re.sub(r'\s+', ' ', l).strip().lower() not in paras_norm
            and re.sub(r'\s+', ' ', l).strip().lower() not in labels_norm
        ]
        paras = b["paragraphes"] if garder_lignes else [re.sub(r'\s+', ' ', p).strip() for p in b["paragraphes"]]

        coup_de_pouce, raw_cdp = None, b.get("coup_de_pouce")
        if raw_cdp:
            cdp_images = await sauver_images_indice(context, raw_cdp["images"], f"indice_{numero}_cdp")
            cdp_visuel = None
            if (len(cdp_images) >= 2 or raw_cdp.get("visuel_elargi")
                    or any(im.get("kind") in ("bg", "svg", "canvas") for im in raw_cdp["images"])
                    or raw_cdp.get("a_cartes_html")):
                cdp_visuel = await capturer_visuel_bloc(
                    page, "data-extract-cdp-visuel", "data-extract-cdp-item",
                    raw_cdp.get("visuel_attr"), f"indice_{numero}_cdp_visuel.png",
                )
            cdp_labels = set()
            for im, raw_im in zip(cdp_images, raw_cdp["images"]):
                if im["label"]:
                    cdp_labels.add(re.sub(r'\s+', ' ', im["label"]).strip().lower())
                for ln in raw_im.get("label_lines", []):
                    cdp_labels.add(re.sub(r'\s+', ' ', ln).strip().lower())
            cdp_lignes = _nettoyer_lignes_cdp(raw_cdp.get("lignes_brutes", ""), cdp_labels)
            cdp_texte = "\n".join(cdp_lignes) if garder_lignes else " ".join(cdp_lignes)
            if cdp_texte or cdp_images or cdp_visuel:
                coup_de_pouce = {"texte": cdp_texte, "visuel": cdp_visuel, "images": cdp_images}

        indices.append({
            "id": numero,
            "titre": b["titre"] or f"INDICE {numero}",
            "texte": "\n".join(paras),
            "notes": notes,
            "visuel": visuel_complet,
            "images": images,
            "coup_de_pouce": coup_de_pouce,
        })

    if nb_deplies or nb_deja_ouverts or nb_detectes:
        print(f"   🤝 Coups de pouce : {nb_deplies} déplié(s), {nb_deja_ouverts} déjà ouvert(s) ({nb_detectes} détecté(s))")
    await page.evaluate("() => document.querySelectorAll('[data-extract-ind-visuel],[data-extract-ind-item],[data-extract-cdp-box],[data-extract-cdp-part],[data-extract-cdp-visuel],[data-extract-cdp-item]').forEach(el => { el.removeAttribute('data-extract-ind-visuel'); el.removeAttribute('data-extract-ind-item'); el.removeAttribute('data-extract-cdp-box'); el.removeAttribute('data-extract-cdp-part'); el.removeAttribute('data-extract-cdp-visuel'); el.removeAttribute('data-extract-cdp-item'); })")

    indices.sort(key=lambda x: x["id"])
    print(f"\n   ✅ {len(indices)} indices extraits (sur {nb_attendu} attendus)")
    nb_cdp = sum(1 for i in indices if i.get("coup_de_pouce"))
    print(f"   🖼️  {sum(1 for i in indices if i['images'] or i['visuel'])} indices avec images · {nb_cdp} coup(s) de pouce")
    return indices


async def recuperer_indices_site(url_depart=URL_DEPART, garder_lignes=True):
    from playwright.async_api import async_playwright

    os.makedirs(DOSSIER_SESSION, exist_ok=True)
    async with async_playwright() as p:
        print(f"\n🚀 Ouverture du navigateur (session : {DOSSIER_SESSION})...")
        context = await p.chromium.launch_persistent_context(
            user_data_dir=DOSSIER_SESSION,
            headless=False,
            viewport={"width": 1280, "height": 820},
        )
        page = context.pages[0] if context.pages else await context.new_page()
        await page.goto(url_depart)

        print("\n🛑 ACTION MANUELLE :\n   1. Connecte-toi si besoin.\n   2. Va sur la page de l'enquête et affiche les indices.")
        input("\n👉 Appuie sur ENTRÉE quand tu vois les indices...\n")

        nb_indices = demander_int("   Nombre d'indices attendus : ")
        print("\n📋 Capture de 2 éléments : le TITRE puis le TEXTE d'un même indice.")
        print("   (ex: clique sur « INDICE 1 », puis sur le texte juste en dessous)\n")
        sel = await capturer_elements(
            page, 2, "INDICES",
            labels=["le TITRE d'un indice (ex: 'INDICE 1')", "le TEXTE de ce même indice"],
        )
        indices = []
        if len(sel) >= 2:
            indices = await extraire_indices_depuis(page, context, sel[0], sel[1], nb_indices, garder_lignes)
        page_url = page.url or url_depart
        await context.close()
    return indices, page_url


# ==========================================
# ÉTAPE 3 : ASSEMBLAGE HTML 100 % COMPATIBLE AVEC L'APP (SANS ID AFFICHÉ)
# ==========================================
APP_CSS = """
body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #12100c; color: #f4ede0; padding: 20px; }
h1, h2 { color: #d49824; } h3 { color: #d49824; margin: 0 0 10px; }
.page-bloc { background: #17120b; border: 1px solid #372f26; border-radius: 14px; padding: 14px 16px; margin-bottom: 18px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.card { background: #e7d6b7; color: #2b1a0e; border: 2px solid #b99c6b; border-radius: 12px; padding: 10px; display: flex; flex-direction: column; gap: 3px; }
.card img.photo { width: 100%; aspect-ratio: 1/1; object-fit: cover; border-radius: 8px; background: #fff; margin-bottom: 4px; }
.card-id { display: none; }
.nom { font-weight: bold; font-size: 1.05em; color: #1b1209; }
.info { font-size: .86em; color: #3a2a1a; }
.badges { margin-top: 4px; display: flex; flex-direction: row; flex-wrap: nowrap; gap: 6px; align-items: center; }
.card .badges img { width: 26px; height: 26px; object-fit: contain; border: none; border-radius: 0; margin: 0; flex: none; }
.indices { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; align-items: start; }
.indice { background: #1d150d; border: 2px solid #372f26; border-radius: 14px; padding: 14px 16px; }
.indice h4 { margin: 0 0 8px; color: #d49824; text-transform: uppercase; letter-spacing: .05em; }
.indice p { margin: 6px 0; } .indice .note { color: #cbc3b6; font-size: .92em; }
.visuel-complet { margin-top: 10px; } .visuel-complet img { width: 100%; height: auto; border-radius: 10px; display: block; }
details.detail-ims { margin-top: 8px; font-size: .85em; color: #cbc3b6; } details.detail-ims summary { cursor: pointer; }
.ims, .cdp-ims { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
.im, .cdp-im { display: flex; flex-direction: column; align-items: center; font-size: .8em; padding: 6px; border: 2px solid transparent; border-radius: 10px; }
.im.actif, .cdp-im.actif { border-color: #d49824; background: #2b2012; }
.im img { width: 44px; height: 44px; object-fit: contain; }
.cdp-im img { max-width: 100%; max-height: 240px; width: auto; height: auto; object-fit: contain; border-radius: 8px; }
.coup-de-pouce { margin-top: 12px; padding: 10px 12px; border: 1px dashed #8c6d3b; border-radius: 10px; background: #241b11; }
.coup-de-pouce .cdp-titre { font-size: .78em; font-weight: bold; color: #d49824; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 6px; }
.coup-de-pouce p { margin: 4px 0; font-size: .95em; color: #f4ede0; }
"""


def _src_b64(rel_path, default_mime="image/png"):
    if not rel_path:
        return None
    full = os.path.join(DOSSIER_CACHE, rel_path)
    if not os.path.exists(full):
        return None
    ext = os.path.splitext(full)[1].lower()
    mime = (
        "image/svg+xml" if ext == ".svg"
        else "image/jpeg" if ext in (".jpg", ".jpeg")
        else "image/webp" if ext == ".webp"
        else default_mime
    )
    with open(full, "rb") as f:
        return f"data:{mime};base64,{base64.b64encode(f.read()).decode()}"


def assembler_html_compatible(titre, suspects, liste_icones, indices, url_reponse=URL_DEPART):
    ic_map = {ic["id"]: _src_b64(ic["fichier"], "image/png") for ic in liste_icones}

    pages = OrderedDict()
    for s in suspects:
        p = int(s.get("page_pdf") or 1)
        pages.setdefault(p, []).append(s)

    html_suspects = ""
    for p_num, lst in pages.items():
        cartes = []
        for s in lst:
            sid = s.get("sid") or f"p{p_num}_{s['ordre_page']}"
            photo_b64 = _src_b64(s.get("photo"), "image/jpeg")
            img_html = f'<img class="photo" src="{photo_b64}" alt="{escape(s["prenom"] + " " + s["nom"])}">' if photo_b64 else ""
            full_name = f"{s.get('prenom', '')} {s.get('nom', '')}".strip() or f"Suspect {s['id']}"
            infos = []
            if s.get("vestiaire") is not None or s.get("heure_arrivee"):
                v_txt = f"Vestiaire n°{s['vestiaire']}" if s.get("vestiaire") is not None else "Vestiaire"
                if s.get("heure_arrivee"):
                    v_txt += f" · {s['heure_arrivee']}"
                infos.append(v_txt)
            if s.get("lieu") or s.get("lien"):
                infos.append(" - ".join(x for x in (s.get("lieu"), s.get("lien")) if x))
            if s.get("salle_cocktail"):
                infos.append(f"Cocktail {s['salle_cocktail']}")
            infos_html = "".join(f'<div class="info">{escape(t)}</div>' for t in infos)
            ic_src = ic_map.get(s.get("table"))
            badges_html = f'<div class="badges"><img src="{ic_src}" alt="{escape(s.get("table") or "")}"></div>' if ic_src else ""
            # L'attribut HTML id="..." reste présent pour l'application, sans afficher l'ID sur la carte.
            cartes.append(f'<div class="card" id="{escape(sid)}">{img_html}<div class="nom">{escape(full_name)}</div>{infos_html}{badges_html}</div>')
        html_suspects += f'<div class="page-bloc"><h3>Page {p_num}</h3><div class="grid">{"".join(cartes)}</div></div>'

    def render_ims(lst, cls_item):
        out = ""
        for im in lst or []:
            src = _src_b64(im.get("fichier")) or (urljoin(BASE_URL, im["src"]) if im.get("src") and im["src"] != "(inline)" else "")
            if not src:
                continue
            actif = " actif" if im.get("actif") else ""
            op = im.get("opacite", 1)
            filt = f' style="filter:{escape(im["filtre"])}"' if im.get("filtre") else ""
            out += f'<div class="{cls_item}{actif}" style="opacity:{op}"><img src="{src}"{filt}>{escape(im.get("label", ""))}</div>'
        return out

    html_indices = ""
    for ind in indices:
        vis_html = ""
        if ind.get("visuel") and (vsrc := _src_b64(ind["visuel"])):
            vis_html = f'<div class="visuel-complet"><img src="{vsrc}" alt="{escape(ind["titre"])}"></div>'
        ims = render_ims(ind.get("images"), "im")
        ims_block = (
            f'<details class="detail-ims"><summary>Détail des {len(ind["images"])} éléments</summary><div class="ims">{ims}</div></details>'
            if (vis_html and ims)
            else (f'<div class="ims">{ims}</div>' if ims else "")
        )
        cdp_html = ""
        if cdp := ind.get("coup_de_pouce"):
            cvis_src = _src_b64(cdp.get("visuel")) if cdp.get("visuel") else None
            cvis = f'<div class="visuel-complet"><img src="{cvis_src}" alt="Coup de pouce"></div>' if cvis_src else ""
            cims = render_ims(cdp.get("images"), "cdp-im")
            cims_block = (
                f'<details class="detail-ims"><summary>Détail des {len(cdp["images"])} éléments</summary><div class="cdp-ims">{cims}</div></details>'
                if (cvis and cims)
                else (f'<div class="cdp-ims">{cims}</div>' if cims else "")
            )
            cp = "".join(f"<p>{escape(l)}</p>" for l in (cdp.get("texte") or "").split("\n") if l)
            cdp_html = f'<div class="coup-de-pouce"><div class="cdp-titre">💡 Coup de pouce</div>{cp}{cvis}{cims_block}</div>'

        paras = "".join(f"<p>{escape(l)}</p>" for l in (ind.get("texte") or "").split("\n") if l)
        notes = "".join(f'<p class="note">{escape(n)}</p>' for n in (ind.get("notes") or []))
        html_indices += f'<div class="indice"><h4>{escape(ind["titre"])}</h4>{paras}{notes}{vis_html}{ims_block}{cdp_html}</div>\n'

    eq_meta = json.dumps({
        "titre": titre,
        "nb_attendu": len(suspects),
        "avec_images": True,
        "avec_pages": len(pages) > 0,
        "url_reponse": url_reponse or URL_DEPART,
    }, ensure_ascii=False)

    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", titre).strip("_").lower() or "enquete"
    out_path = os.path.join(DOSSIER_SCRIPT, f"{slug}.html")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(
            f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">'
            f'<meta name="eq-meta" content="{escape(eq_meta, quote=True)}">'
            f'<title>Vérification — {escape(titre)}</title>'
            f'<style>{APP_CSS}</style></head><body>'
            f'<h1>🕵️ {escape(titre)}</h1>'
            f'<h2>👥 Suspects ({len(suspects)})</h2>{html_suspects}'
            f'<h2>💡 Indices ({len(indices)})</h2><div class="indices">{html_indices}</div>'
            f'</body></html>'
        )
    return out_path


def sauvegarder_cache(titre, suspects, liste_icones, indices, url_reponse):
    with open(os.path.join(DOSSIER_CACHE, "enquete_cache.json"), "w", encoding="utf-8") as f:
        json.dump(
            {"titre": titre, "suspects": suspects, "icones": liste_icones, "indices": indices, "url_reponse": url_reponse},
            f, ensure_ascii=False,
        )


def regenerer_html_depuis_cache():
    cache_file = os.path.join(DOSSIER_CACHE, "enquete_cache.json")
    if not os.path.exists(cache_file):
        sys.exit("❌ Aucune extraction précédente trouvée dans _cache_enquete.")
    d = json.load(open(cache_file, encoding="utf-8"))
    out = assembler_html_compatible(d["titre"], d["suspects"], d["icones"], d["indices"], d.get("url_reponse", URL_DEPART))
    print(f"\n✅ HTML régénéré : {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default="", help="Chemin du PDF (défaut : PDF présent dans le dossier du script)")
    ap.add_argument("--pages", default="", help="Ex : 3-20 (optionnel)")
    ap.add_argument("--url", default=URL_DEPART, help="URL du site (défaut : https://leclubdesenqueteurs.com/n)")
    ap.add_argument("--titre", default="", help="Titre de l'enquête")
    ap.add_argument("--html", action="store_true", help="Régénère le HTML depuis le cache sans re-scanner")
    args = ap.parse_args()

    if args.html:
        regenerer_html_depuis_cache()
        return

    assurer_dossiers()
    pdf_path = args.pdf or choisir_pdf()
    if not pdf_path or not os.path.exists(pdf_path):
        sys.exit(f"❌ Aucun PDF trouvé dans : {DOSSIER_SCRIPT}\nPlacez votre PDF à côté de convertir_enquete.py puis relancez.")

    # ÉTAPE 1 : PDF
    print("\n=== ÉTAPE 1/3 : Extraction des suspects + badges depuis le PDF ===")
    suspects, liste_icones = extraire_suspects_pdf(pdf_path, args.pages)

    # ÉTAPE 2 : Site (méthode exacte extract_indices)
    print("\n=== ÉTAPE 2/3 : Extraction des indices et coups de pouce ===")
    titre = args.titre.strip() or input("\n📝 Titre de l'enquête : ").strip() or Path(pdf_path).stem.replace("_", " ").strip()
    garder_lignes = demander_oui_non("↵ Garder les retours à la ligne dans les indices ? (o/n) [o] : ", True)
    indices, url_finale = [], args.url
    if demander_oui_non("💡 Récupérer les indices sur le site maintenant ? (o/n) [o] : ", True):
        indices, url_finale = asyncio.run(recuperer_indices_site(args.url, garder_lignes))

    # ÉTAPE 3 : Assemblage compatible avec l'application
    print("\n=== ÉTAPE 3/3 : Assemblage du HTML compatible avec l'application ===")
    sauvegarder_cache(titre, suspects, liste_icones, indices, url_finale)
    out_path = assembler_html_compatible(titre, suspects, liste_icones, indices, url_finale)
    print(f"\n✅ Terminé ! Importez ce fichier directement dans l'application :\n   {out_path}")
    print(f"   ({len(suspects)} suspects · {len(liste_icones)} icônes de table · {len(indices)} indices)")


if __name__ == "__main__":
    main()
