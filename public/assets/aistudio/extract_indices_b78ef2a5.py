import asyncio
import base64
import json
import os
import re
from collections import OrderedDict
from datetime import datetime
from html import escape
from io import BytesIO
from urllib.parse import urljoin, unquote

from playwright.async_api import async_playwright
from PIL import Image

# ==========================================
# ⚙️  CONFIGURATION
# ==========================================
LIMITE_SUSPECTS = None
URL_DEPART = "https://leclubdesenqueteurs.com/n"
BASE_URL = "https://leclubdesenqueteurs.com/"

# Le script est rangé dans le dossier « pdf » : tout ce qu'il produit est écrit À CÔTÉ DU SCRIPT.
DOSSIER_SCRIPT = os.path.dirname(os.path.abspath(__file__))
DOSSIER_SORTIE = os.path.join(DOSSIER_SCRIPT, "enquete_site")
# Session du navigateur (connexion déjà faite) : on réutilise celle du dossier Script
DOSSIER_SESSION = r"C:\Users\siham\Documents\Application_enquete\Script\session_navigateur"
if not os.path.isdir(DOSSIER_SESSION):
    DOSSIER_SESSION = os.path.join(DOSSIER_SCRIPT, "session_navigateur")
NB_PHOTOS = 2                 # nombre de photos à sélectionner à la main
NOMS_AUTO = ["nom", "atelier", "poste", "anciennete", "code"]


def assurer_dossiers_sortie():
    os.makedirs(DOSSIER_SESSION, exist_ok=True)
    for d in ("", "images_indices", "photos_a_remplacer"):
        os.makedirs(os.path.join(DOSSIER_SORTIE, d), exist_ok=True)


# ==========================================
# CAPTURE MANUELLE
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


async def capturer_elements(page, nb_elements, titre_etape, labels=None):
    labels_list = labels or [f"Élément {i + 1}" for i in range(nb_elements)]
    await page.evaluate(JS_CAPTURE, {"nb_elements": nb_elements, "titre_etape": titre_etape, "labels": labels_list})
    await page.wait_for_function("window.__pick_state && window.__pick_state.done === true", timeout=0)
    selecteurs = await page.evaluate("window.__pick_state.captured")
    await page.evaluate("() => ['__pick_banner', '__pick_overlay'].forEach(id => document.getElementById(id)?.remove())")
    await page.wait_for_timeout(300)
    print(f"\n   ✅ {len(selecteurs)} éléments capturés.")
    return selecteurs


# ==========================================
# CARTE + SÉLECTEURS RELATIFS
# ==========================================
def convertir_en_relatif(selecteur, selecteur_carte):
    if not selecteur or not selecteur_carte or selecteur_carte not in selecteur:
        return selecteur
    reste = selecteur[selecteur.find(selecteur_carte) + len(selecteur_carte):].strip()
    reste = re.sub(r'^(?::nth-(?:of-type|child)\(\d+\))+', '', reste).strip()
    return reste[1:].strip() if reste.startswith('>') else (reste or selecteur)


async def detecter_selecteur_carte(page, selecteurs):
    if not selecteurs:
        return ".guest"
    result = await page.evaluate(r"""
    (selecteurs) => {
        const getAnc = (el) => {
            const anc = []; let cur = el.parentElement, d = 0;
            while (cur && cur !== document.body && d < 8) {
                const cls = typeof cur.className === 'string'
                    ? cur.className.trim().split(/\s+/).filter(c => /^[a-zA-Z_][\w-]*$/.test(c)) : [];
                const sel = cur.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : '');
                let count = 0; try { count = document.querySelectorAll(sel).length; } catch (_) {}
                anc.push({ sel, count }); cur = cur.parentElement; d++;
            }
            return anc;
        };
        const all = selecteurs.map(s => { const el = document.querySelector(s); return el ? getAnc(el) : []; });
        if (!all.length) return null;
        for (const cand of all[0]) {
            if (cand.count >= 20 && all.slice(1).every(a => a.some(x => x.sel === cand.sel))) return cand.sel;
        }
        return null;
    }
    """, selecteurs)
    return result or ".guest"


async def optimiser_groupe(page, selecteur_relatif):
    try:
        info = await page.evaluate(r"""
        (sel) => {
            const el = document.querySelector(sel);
            if (!el || el.tagName.toLowerCase() !== 'img') return null;
            const p = el.parentElement;
            if (!p || p.querySelectorAll('img').length < 2) return null;
            return { group_selector: sel.split(' > ').slice(0, -1).join(' > ') };
        }
        """, selecteur_relatif)
        if info and info["group_selector"]:
            return {"selector": info["group_selector"], "type": "group"}
    except Exception:
        pass
    return None


async def selecteur_generique(page, selecteur):
    return await page.evaluate(r"""
    (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const k = [...el.classList].filter(c => /^[a-zA-Z_][\w-]*$/.test(c));
        const s = el.tagName.toLowerCase() + k.map(c => '.' + c).join('');
        return { sel: s, count: document.querySelectorAll(s).length };
    }
    """, selecteur)


# ==========================================
# LECTURE DES SUSPECTS
# ==========================================
JS_LIRE_CARTES = r"""
({ cardSel, champs, pages, avecImages, garderLignes, fallbackText }) => {
    const urlBg = (cs) => {
        const m = (cs.backgroundImage || '').match(/url\(["']?(.*?)["']?\)/);
        return (!m || !m[1] || m[1] === 'none' || m[1].startsWith('about:')) ? null : m[1];
    };
    const pseudoTxt = (el, pseudo) => {
        try {
            const c = getComputedStyle(el, pseudo).content;
            if (!c || c === 'none' || c === 'normal' || /counter\(/i.test(c)) return '';
            return c.replace(/^["']|["']$/g, '').trim();
        } catch (_) { return ''; }
    };
    const estVisibleCss = (node) => {
        if (!node || node === document) return true;
        try { const cs = getComputedStyle(node); return cs.display !== 'none' && cs.visibility !== 'hidden'; }
        catch (_) { return true; }
    };
    const lireTexte = (node, allowFb) => {
        if (!node) return '';
        let t = node.innerText || '';
        if (!t.trim() && allowFb && estVisibleCss(node)) t = node.textContent || '';
        return t;
    };
    const lireLabelPage = (root, titreCands) => {
        if (!root) return { label: '', num: null };
        let el = null;
        if (titreCands?.length) {
            for (const c of titreCands) { try { const e = root.querySelector(c); if (e) { el = e; break; } } catch (_) {} }
        } else if (root !== document) el = root;
        const ext = (n) => n ? [pseudoTxt(n, '::before'), lireTexte(n, true).trim(), pseudoTxt(n, '::after')].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() : '';
        let label = el ? ext(el) : '';
        if (el && !/\d/.test(label)) {
            const par = el.parentElement;
            if (par && par !== root && par !== document.body && !par.querySelector(cardSel)) {
                const pt = ext(par);
                if (pt && pt.length <= 80 && /\d/.test(pt)) label = pt;
            }
        }
        let num = null;
        const m = label.match(/\d+/);
        if (m) num = parseInt(m[0], 10);
        if (num === null) {
            for (const n of [el, root !== document ? root : null]) {
                if (!n) continue;
                const ds = n.dataset?.page || n.dataset?.pageNum || n.dataset?.num || n.dataset?.p;
                if (ds && /^\d+$/.test(String(ds).trim())) { num = parseInt(String(ds).trim(), 10); break; }
                const am = (n.getAttribute?.('aria-label') || '').match(/\d+/);
                if (am) { num = parseInt(am[0], 10); break; }
            }
        }
        return { label: label.slice(0, 80), num };
    };
    const lireCarte = (card, allowFb) => {
        let photo = null;
        const out = champs.map((f, i) => {
            let el = f.selector === ':self' ? card : null;
            if (!el) { try { el = card.querySelector(f.selector); } catch (_) {} }
            if (!el) return { type: f.type === 'group' ? 'group' : 'text', value: '', images: [] };
            const imgs = el.tagName === 'IMG' ? [el] : Array.from(el.querySelectorAll('img'));
            const raw = lireTexte(el, allowFb);
            const txt = garderLignes ? raw.trim() : raw.replace(/\s+/g, ' ').trim();
            if (avecImages && i === 0 && !photo && !txt) {
                if (imgs.length === 1) {
                    const src = imgs[0].currentSrc || imgs[0].src || imgs[0].getAttribute('src');
                    if (src && !src.startsWith('data:image/gif;base64,R0lGOD')) photo = { url: src, pos: null, size: null };
                    return { type: 'photo' };
                }
                const cs = getComputedStyle(el), u = urlBg(cs);
                if (imgs.length === 0) { if (u) photo = { url: u, pos: cs.backgroundPosition, size: cs.backgroundSize }; return { type: 'photo' }; }
            }
            if (f.type === 'group' || imgs.length > 1) return { type: 'group', images: imgs.map(x => x.getAttribute('src')).filter(Boolean) };
            if (imgs.length === 1 && !txt) return { type: 'image', value: imgs[0].getAttribute('src') };
            return { type: 'text', value: txt };
        });
        if (avecImages && (!photo || !photo.url)) {
            const ph = card.querySelector('.ph');
            if (ph) {
                const imgPh = ph.querySelector('img');
                if (imgPh && (imgPh.currentSrc || imgPh.src)) photo = { url: imgPh.currentSrc || imgPh.src, pos: null, size: null };
                else { const cs = getComputedStyle(ph), u = urlBg(cs); if (u) photo = { url: u, pos: cs.backgroundPosition, size: cs.backgroundSize }; }
            }
        }
        return { champs: out, photo };
    };

    const cardIndexMap = new Map();
    const allCards = Array.from(document.querySelectorAll(cardSel));
    allCards.forEach((c, idx) => cardIndexMap.set(c, idx));
    const res = [];
    const pushCard = (card, label, num, pidx, k, prevTop, allowFb) => {
        const r = lireCarte(card, allowFb);
        if (garderLignes) {
            const rc = card.getBoundingClientRect();
            r.debut_ligne = rc.height > 0 ? (prevTop === null || Math.abs(rc.top - prevTop) > Math.max(rc.height, 1) * 0.5) : (k === 0);
            if (rc.height > 0) prevTop = rc.top;
        } else r.debut_ligne = false;
        r.page = label; r.pageDataNum = num; r.pageIdx = pidx; r.pos = k;
        r.cardIndex = cardIndexMap.has(card) ? cardIndexMap.get(card) : -1;
        res.push(r);
        return prevTop;
    };

    if (pages && pages.mode === 'separator' && pages.sepSel) {
        const cont = pages.selector ? (document.querySelector(pages.selector) || document) : document;
        const contOk = estVisibleCss(cont);
        let curIdx = -1, curLabel = '', curNum = null, k = 0, prevTop = null;
        for (const node of cont.querySelectorAll(`${pages.sepSel}, ${cardSel}`)) {
            if (node.matches(pages.sepSel)) {
                curIdx++; const info = lireLabelPage(node, null);
                curLabel = info.label; curNum = info.num; k = 0; prevTop = null;
            } else if (node.matches(cardSel)) {
                if (curIdx < 0) curIdx = 0;
                prevTop = pushCard(node, curLabel, curNum, curIdx, k++, prevTop, Boolean(fallbackText && contOk));
            }
        }
        return { items: res, totalDom: allCards.length };
    }

    const blocs = (pages && pages.selector)
        ? Array.from(document.querySelectorAll(pages.selector)).map((b, i) => {
            const info = lireLabelPage(b, pages.titres || []);
            return { root: b, label: info.label, num: info.num, idx: i, visibleCss: estVisibleCss(b) };
        })
        : [{ root: document, label: null, num: null, idx: 0, visibleCss: true }];

    blocs.forEach(b => {
        let k = 0, prevTop = null;
        const allowFb = Boolean(fallbackText && b.visibleCss);
        b.root.querySelectorAll(cardSel).forEach(card => {
            prevTop = pushCard(card, b.label, b.num, b.idx, k++, prevTop, allowFb);
        });
    });
    return { items: res, totalDom: allCards.length };
}
"""


async def lire_cartes(page, selecteur_carte, champs, pages=None, avec_images=True, garder_lignes=True,
                      fallback_text=False, return_total=False):
    data = await page.evaluate(JS_LIRE_CARTES, {
        "cardSel": selecteur_carte, "champs": champs, "avecImages": avec_images,
        "garderLignes": garder_lignes, "pages": pages, "fallbackText": fallback_text,
    })
    return (data.get("items", []), data.get("totalDom", 0)) if return_total else data.get("items", [])


def cle_texte(champs_lus):
    return " | ".join(c["value"] for c in champs_lus if c["type"] == "text" and c.get("value"))


def attribuer_labels(champs_lus):
    labels, n_text, n_grp = [], 0, 0
    for i, c in enumerate(champs_lus):
        if c["type"] == "photo":
            labels.append("photo")
        elif c["type"] == "group":
            n_grp += 1
            labels.append("badges" if n_grp == 1 else f"badges_{n_grp}")
        elif c["type"] == "image":
            labels.append(f"image_{i + 1}")
        else:
            labels.append(NOMS_AUTO[n_text] if n_text < len(NOMS_AUTO) else f"champ_{i + 1}")
            n_text += 1
    return labels


# ==========================================
# TÉLÉCHARGEMENTS & IMAGES
# ==========================================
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


_sprites = OrderedDict()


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


async def sauver_photo(context, photo, chemin):
    if not photo or not photo.get("url"):
        return None
    url = urljoin(BASE_URL, photo["url"])
    if url not in _sprites:
        data = await telecharger(context, url)
        if not data:
            return None
        _sprites[url] = Image.open(BytesIO(data)).convert("RGB")
        while len(_sprites) > 4:
            _sprites.popitem(last=False)
    img = _sprites[url]
    pos, size = photo.get("pos") or "", photo.get("size") or ""
    if ("%" in size and "%" in pos) or ("px" in pos):
        img = decouper(img, pos, size)
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    img.save(chemin, "JPEG", quality=92)
    return chemin


async def scroll_vers_carte(page, selecteur_carte, card_index):
    if card_index is None or card_index < 0:
        return
    await page.evaluate("([s, i]) => document.querySelectorAll(s)[i]?.scrollIntoView({block:'center',inline:'nearest'})",
                        [selecteur_carte, card_index])


async def revenir_haut_suspects(page, selecteur_carte):
    await page.evaluate(r"""
    (cardSel) => {
        const firstCard = document.querySelector(cardSel);
        let cur = firstCard;
        while (cur && cur !== document.documentElement) { if (cur.scrollTop > 0) cur.scrollTop = 0; cur = cur.parentElement; }
        for (const s of [document.scrollingElement, document.documentElement, document.body,
                         document.querySelector('.screen'), document.querySelector('main')]) {
            if (s && s.scrollTop > 0) s.scrollTop = 0;
        }
        window.scrollTo(0, 0);
        firstCard?.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
    """, selecteur_carte)
    await page.wait_for_timeout(350)


async def scroll_robuste(page, selecteur_carte, no_new=0, last_card_idx=-1):
    info = await page.evaluate(r"""
    ([cardSel, noNew, lastCardIdx]) => {
        const cards = document.querySelectorAll(cardSel);
        const totalCards = cards.length;
        if (lastCardIdx >= 0 && lastCardIdx + 1 < totalCards) {
            const targetIdx = noNew === 0 ? Math.max(0, lastCardIdx - 12) : Math.min(totalCards - 1, lastCardIdx + 1);
            const target = cards[targetIdx];
            if (target) {
                target.scrollIntoView({ block: noNew >= 2 ? 'center' : 'start', inline: 'nearest' });
                return { step: 0, mode: 'dom-target' };
            }
        }
        const lastCard = cards.length ? cards[cards.length - 1] : null;
        const seen = new Set(), scrollables = [];
        const add = (el) => { if (el && !seen.has(el) && (el.scrollHeight || 0) > (el.clientHeight || 0) + 2) { seen.add(el); scrollables.push(el); } };
        let cur = lastCard;
        while (cur && cur !== document.documentElement) {
            const cs = getComputedStyle(cur);
            if (/(auto|scroll|overlay)/i.test(cs.overflowY || '') || cur.scrollHeight > cur.clientHeight + 5) add(cur);
            cur = cur.parentElement;
        }
        [document.scrollingElement, document.documentElement, document.body,
         document.querySelector('.screen'), document.querySelector('main')].forEach(add);

        let step = 500;
        for (const el of scrollables) {
            const ch = el.clientHeight || window.innerHeight || 800;
            step = Math.max(350, Math.floor(ch * 0.65));
            if (noNew >= 2) { el.scrollTop = Math.max(0, el.scrollHeight - ch - 250); el.scrollTop = el.scrollHeight; }
            else if (noNew >= 1) el.scrollTop = el.scrollHeight;
            else el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + step);
        }
        if (noNew >= 1 && lastCard) lastCard.scrollIntoView({ block: 'end' });
        window.scrollBy(0, step);

        if (noNew >= 4) {
            const more = Array.from(document.querySelectorAll('button, [role="button"], a')).find(b =>
                !b.matches(cardSel) && !b.closest(cardSel) &&
                /^(charger plus|voir plus|afficher plus|plus de suspects|load more|suite)$/i.test((b.innerText || '').trim())
            );
            if (more) more.click();
        }
        return { step, mode: 'scroll' };
    }
    """, [selecteur_carte, no_new, last_card_idx])

    if isinstance(info, dict) and info.get("mode") == "dom-target":
        return "dom-target"
    try:
        await page.mouse.move(640, 400)
        await page.mouse.wheel(0, info.get("step", 500) if isinstance(info, dict) else 500)
    except Exception:
        pass
    return "scroll"


# ==========================================
# EXTRACTION SUSPECTS
# ==========================================
def aligner(ordre, visibles):
    n, k = len(ordre), len(visibles)
    if k == 0 or not n:
        return 0
    first = visibles[0]
    for i in range(n - k + 1):
        if ordre[i] == first and ordre[i:i + k] == visibles:
            return k
    for m in range(min(n, k), 0, -1):
        if ordre[n - m:] == visibles[:m]:
            return m
    return 0


def construire_meta_pages(items_valides, pages):
    if not pages:
        return False
    page_nums_dom = {}
    for it in items_valides:
        if it["pageIdx"] not in page_nums_dom:
            page_nums_dom[it["pageIdx"]] = it.get("pageDataNum")
    vals = [v for v in page_nums_dom.values() if v is not None]
    return bool(vals) and (len(vals) == len(page_nums_dom)) and (len(set(vals)) == len(vals))


async def extraire_suspects(page, context, config, selecteur_carte, champs, pages=None):
    suspects, ordre, tentatives, photos_manquantes = [], [], {}, []
    labels, last_count, no_new, last_card_idx, MAX_STAGNATION = None, 0, 0, -1, 15
    avec_images, mode_noms, garder = config["avec_images"], config["mode_noms"], config.get("garder_lignes", True)
    print(f"\n👥 Extraction des suspects (objectif : {config['nb_attendu']})...")

    while True:
        lus, _ = await lire_cartes(page, selecteur_carte, champs, pages, avec_images, garder,
                                   fallback_text=(no_new >= 3), return_total=True)
        items_valides = []
        for item in lus:
            texte_cle = cle_texte(item["champs"])
            if texte_cle:
                item["_texte"] = texte_cle
                items_valides.append(item)

        explicit_nums = construire_meta_pages(items_valides, pages)
        vus = [((f"p{it['pageDataNum']}#{it['pos']}|{it['_texte']}" if explicit_nums else f"#{it['pos']}|{it['_texte']}")
                if pages else it["_texte"], it) for it in items_valides]

        debut = aligner(ordre, [k for k, _ in vus])
        for idx_v in range(debut, len(vus)):
            cle, item = vus[idx_v]
            texte_cle = item["_texte"]
            if labels is None:
                labels = attribuer_labels(item["champs"])

            if pages:
                raw_label = (item.get("page") or "").strip()
                if explicit_nums:
                    page_num = item["pageDataNum"]
                    page_label = raw_label if re.search(r'\d', raw_label) else (f"{raw_label} {page_num}" if raw_label else f"Page {page_num}")
                else:
                    if not suspects:
                        page_num = item["pageIdx"] + 1
                    elif idx_v > 0:
                        page_num = suspects[-1]["page_num"] + max(0, item["pageIdx"] - vus[idx_v - 1][1]["pageIdx"])
                    else:
                        page_num = suspects[-1]["page_num"] + 1 + item["pageIdx"]
                    page_label = f"{raw_label} {page_num}" if (raw_label and not re.search(r'\d', raw_label)) else f"Page {page_num}"
                ordre_page = suspects[-1]["ordre_page"] + 1 if (suspects and suspects[-1].get("page_num") == page_num) else 1
            else:
                page_num = page_label = ordre_page = None

            idx_global = len(suspects) + 1
            suspect_id = f"p{page_num}_{ordre_page}" if pages else idx_global
            image_locale = None
            if avec_images:
                pos_cur = len(ordre)
                if not (item.get("photo") and item["photo"].get("url")):
                    await scroll_vers_carte(page, selecteur_carte, item.get("cardIndex", -1))
                    await page.wait_for_timeout(450)
                    tentatives[pos_cur] = tentatives.get(pos_cur, 0) + 1
                    if tentatives[pos_cur] < 4:
                        break
                    print(f"   ⚠️  Photo introuvable dans le DOM pour #{idx_global} « {texte_cle[:35]} »")
                    photos_manquantes.append((idx_global, texte_cle[:35]))
                else:
                    chemin = os.path.join(DOSSIER_SORTIE, "images_suspects", f"suspect_{len(suspects)}.jpg")
                    try:
                        image_locale = await sauver_photo(context, item["photo"], chemin)
                    except Exception as e:
                        print(f"   ⚠️  Erreur photo #{idx_global} « {texte_cle[:30]} » : {e}")
                    if not image_locale:
                        tentatives[pos_cur] = tentatives.get(pos_cur, 0) + 1
                        if tentatives[pos_cur] < 4:
                            await scroll_vers_carte(page, selecteur_carte, item.get("cardIndex", -1))
                            await page.wait_for_timeout(450)
                            break
                        print(f"   ⚠️  Échec sauvegarde photo pour #{idx_global} « {texte_cle[:35]} »")
                        photos_manquantes.append((idx_global, texte_cle[:35]))

            entree = {"id": suspect_id, "index": idx_global,
                      "champs": {lab: dict(c) for lab, c in zip(labels, item["champs"])},
                      "image_locale": image_locale}
            if mode_noms and garder:
                entree["nouvelle_ligne"] = bool(item.get("debut_ligne"))
            if pages:
                entree = {"id": suspect_id, "index": idx_global, "page": page_label, "page_num": page_num,
                          "ordre_page": ordre_page, "champs": entree["champs"], "image_locale": image_locale,
                          **({"nouvelle_ligne": entree["nouvelle_ligne"]} if "nouvelle_ligne" in entree else {})}
            suspects.append(entree)
            ordre.append(cle)
            if isinstance(item.get("cardIndex"), int) and item["cardIndex"] >= 0:
                last_card_idx = max(last_card_idx, item["cardIndex"])
            if LIMITE_SUSPECTS and len(suspects) >= LIMITE_SUSPECTS:
                break

        current = len(suspects)
        if current > last_count:
            print(f"   📥 {current}/{config['nb_attendu']}")
            last_count, no_new = current, 0
            os.makedirs(DOSSIER_SORTIE, exist_ok=True)
            with open(os.path.join(DOSSIER_SORTIE, "suspects_partial.json"), "w", encoding="utf-8") as f:
                json.dump(suspects, f, ensure_ascii=False, indent=2)
        else:
            no_new += 1

        if LIMITE_SUSPECTS and current >= LIMITE_SUSPECTS:
            print(f"   🛑 Limite de {LIMITE_SUSPECTS} atteinte.")
            break
        if current >= config["nb_attendu"]:
            print("   🎯 Objectif atteint !")
            break
        if no_new >= MAX_STAGNATION:
            print("   ⚠️  Stagnation. Fin.")
            break
        mode_scroll = await scroll_robuste(page, selecteur_carte, no_new=no_new, last_card_idx=last_card_idx)
        await page.wait_for_timeout(700 if mode_scroll == "dom-target" else 1200)

    if current != config["nb_attendu"] and not (LIMITE_SUSPECTS and current >= LIMITE_SUSPECTS):
        print(f"   ⚠️  {current} suspects lus pour {config['nb_attendu']} attendus : vérifie l'écart.")
    if pages and suspects:
        nb_pages = len({(s["page_num"], s["page"]) for s in suspects})
        print(f"   📄 Pages extraites : {nb_pages} ({suspects[0]['page']} → {suspects[-1]['page']})")
    if avec_images:
        print(f"   📷 Photos : {sum(1 for s in suspects if s.get('image_locale'))}/{len(suspects)} récupérées")
        if photos_manquantes:
            print(f"   ⚠️  {len(photos_manquantes)} photo(s) manquante(s)")
    return suspects


async def telecharger_badges(context, suspects):
    srcs = []
    for s in suspects:
        for c in s["champs"].values():
            if c["type"] == "group":
                srcs += c.get("images", [])
            elif c["type"] == "image" and c.get("value"):
                srcs.append(c["value"])
    cache, dossier = {}, os.path.join(DOSSIER_SORTIE, "images_badges")
    os.makedirs(dossier, exist_ok=True)
    for src in dict.fromkeys(srcs):
        data = await telecharger(context, src)
        if data:
            os.makedirs(dossier, exist_ok=True)
            with open(os.path.join(dossier, os.path.basename(src)), "wb") as f:
                f.write(data)
            cache[src] = "data:image/png;base64," + base64.b64encode(data).decode()
    return cache


# ==========================================
# BLOCS RÉPÉTÉS (indices, pages)
# ==========================================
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

JS_PAGE_INFO = r"""
([selT, selC, cardSel]) => {
    const t = document.querySelector(selT), c = document.querySelector(selC);
    if (!t || !c) return null;
    const ok = n => /^[a-zA-Z_][\w-]*$/.test(n);
    const genSel = (el) => el.tagName.toLowerCase() + [...el.classList].filter(ok).map(x => '.' + x).join('');
    const anc = new Set(); let cur = t;
    while (cur && cur !== document.body) { anc.add(cur); cur = cur.parentElement; }
    let commun = null; cur = c;
    while (cur && cur !== document.body) { if (anc.has(cur)) { commun = cur; break; } cur = cur.parentElement; }
    if (!commun) return null;

    const tag = commun.tagName.toLowerCase(), cls = [...commun.classList].filter(ok);
    const blocs = [], seenSel = new Set();
    const push = s => { if (s && !seenSel.has(s)) { seenSel.add(s); try { blocs.push({ sel: s, count: document.querySelectorAll(s).length }); } catch (_) {} } };
    push(tag + cls.map(x => '.' + x).join(''));
    cls.forEach(x => push(tag + '.' + x));

    let tEff = t;
    if (!/\d/.test(t.innerText || '') && t.parentElement && t.parentElement !== commun && t.parentElement !== document.body) {
        const par = t.parentElement;
        if (!par.querySelector(cardSel) && (par.innerText || '').trim().length <= 80 && /\d/.test(par.innerText || '')) tEff = par;
    }
    const rel = (el, root) => {
        if (!el || el === root) return [];
        const pieces = (full) => {
            const out = []; let n = el;
            while (n && n !== root && n !== document.body) {
                const k = [...n.classList].filter(ok);
                out.unshift(n.tagName.toLowerCase() + (k.length ? '.' + (full ? k.join('.') : k[0]) : ''));
                n = n.parentElement;
            }
            return out;
        };
        const cands = [];
        for (const full of [true, false]) {
            const p = pieces(full);
            if (p.length) cands.push(p.join(' > '), p.join(' '), p[p.length - 1]);
        }
        return [...new Set(cands)].filter(s => { try { return root.querySelector(s) === el; } catch (_) { return false; } });
    };

    const validBlocs = blocs.filter(b => {
        if (b.count < 2) return false;
        try {
            const els = Array.from(document.querySelectorAll(b.sel));
            return els.every(el => el.querySelector(cardSel)) && !els.some((a, i) => els.some((x, j) => i !== j && a.contains(x)));
        } catch (_) { return false; }
    });
    const multi = validBlocs.sort((a, b) => b.count - a.count)[0] || blocs.find(b => b.count >= 2);
    if (multi) return { mode: 'wrapper', selector: multi.sel, count: multi.count, titres: [...new Set([...rel(tEff, commun), ...rel(t, commun)])], sepSel: null };

    for (const sc of [genSel(tEff), genSel(t)]) {
        if (!sc) continue;
        try { const nSep = commun.querySelectorAll(sc).length; if (nSep >= 2) return { mode: 'separator', selector: blocs[0].sel, count: nSep, titres: [], sepSel: sc }; } catch (_) {}
    }
    const totalCards = commun.querySelectorAll(cardSel).length, ancC = [];
    let p = c.parentElement;
    while (p && p !== commun && p !== document.body) {
        const s = genSel(p); let cnt = 0, perBlock = 0;
        try { cnt = document.querySelectorAll(s).length; perBlock = p.querySelectorAll(cardSel).length; } catch (_) {}
        if (cnt >= 2 && perBlock >= 2 && perBlock < totalCards) ancC.push({ el: p, sel: s, count: cnt });
        p = p.parentElement;
    }
    if (ancC.length) {
        const ch = ancC[ancC.length - 1];
        return { mode: 'wrapper', selector: ch.sel, count: ch.count, titres: tEff && ch.el.contains(tEff) ? rel(tEff, ch.el) : [], sepSel: null };
    }
    return { mode: 'wrapper', selector: blocs[0].sel, count: blocs[0].count, titres: [...new Set([...rel(tEff, commun), ...rel(t, commun)])], sepSel: null };
}
"""


async def capturer_pages(page, selecteur_carte):
    print("\n📄 PAGES : reste sur UNE page, puis clique sur :")
    print("   1) son TITRE / numéro (ou, s'il n'y en a pas, un espace vide de la page)")
    print("   2) UN suspect de cette même page")
    sel = await capturer_elements(page, 2, "PAGES", labels=[
        "le TITRE / numéro d'une PAGE (ou un espace vide de la page)", "UN suspect de cette même page"])
    info = await page.evaluate(JS_PAGE_INFO, [sel[0], sel[1], selecteur_carte])
    if not info or not info.get("selector"):
        print("   ⚠️  Bloc « page » introuvable : extraction SANS pages.")
        return None
    if info["mode"] == "separator":
        print(f"   📄 Pages détectées (séparateur) : {info['sepSel']} dans {info['selector']} ({info['count']} pages visibles)")
    else:
        print(f"   📄 Pages détectées (conteneur) : {info['selector']} ({info['count']} page(s) visible(s))")
    return {"mode": info["mode"], "selector": info["selector"], "titres": info["titres"], "sepSel": info["sepSel"]}


# ==========================================
# INDICES & COUPS DE POUCE
# ==========================================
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
             coup_de_pouce: coupDePouce, debug: bi < 2 ? bloc.outerHTML : null };
}
"""

JUNK_LIGNE = re.compile(r'^(cliquer pour surligner|✓?\s*surligneur actif|coup de pouce|masquer|afficher|\W*\d+)$', re.I)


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
    chemin = os.path.join(DOSSIER_SORTIE, "images_indices", nom_fichier)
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
    dossier = os.path.join(DOSSIER_SORTIE, "images_indices")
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
            os.makedirs(dossier, exist_ok=True)
            with open(os.path.join(dossier, nom), "wb") as f:
                f.write(data)
            fichier = f"images_indices/{nom}"
        src = im["src"]
        if src.startswith(BASE_URL):
            src = src[len(BASE_URL):]
        if src.startswith("data:"):
            src = "(inline)"
        images.append({"src": src, "fichier": fichier, "label": im["label"], "actif": im["actif"],
                       "opacite": round(im["op"], 2), "filtre": im["filtre"] or None})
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


async def extraire_indices_depuis(page, context, sel_titre, sel_contenu, nb_attendu, garder_lignes=True):
    info = await page.evaluate(JS_BLOC_INFO, [sel_titre, sel_contenu])
    if not info or not info["blocs"]:
        print("   ⚠️  Impossible de trouver le bloc commun. Abandon.")
        return []
    choix = (next((b for b in info["blocs"] if b["count"] == nb_attendu), None)
             or next((b for b in info["blocs"] if b["count"] >= 2), None) or info["blocs"][0])
    print(f"\n   📦 Bloc détecté : {choix['sel']} ({choix['count']} blocs)")

    indices, debug_doms = [], []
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
                    arg=[choix["sel"], bi], timeout=3000)
            except Exception:
                pass

        if await page.evaluate(JS_MARQUER_CDP_BLOC, {"blocSel": choix["sel"], "bi": bi, "titreCands": info["titre"], "contenuCands": info["contenu"]}):
            nb_detectes += 1

        b = await page.evaluate(JS_LIRE_INDICE_BLOC, {"blocSel": choix["sel"], "bi": bi, "titreCands": info["titre"], "contenuCands": info["contenu"]})
        if not b:
            continue
        if b.get("debug"):
            debug_doms.append(b["debug"])

        m = re.search(r'(\d+)', b["titre"] or '')
        numero = int(m.group(1)) if m else bi + 1
        images = await sauver_images_indice(context, b["images"], f"indice_{numero}")

        visuel_complet = None
        if len(images) >= 2 or b.get("visuel_elargi") or any(im.get("kind") in ("bg", "svg", "canvas") for im in b["images"]):
            visuel_complet = await capturer_visuel_bloc(page, "data-extract-ind-visuel", "data-extract-ind-item",
                                                        b.get("visuel_attr"), f"indice_{numero}_visuel.png")

        labels_norm = set()
        for im, raw_im in zip(images, b["images"]):
            if im["label"]:
                labels_norm.add(re.sub(r'\s+', ' ', im["label"]).strip().lower())
            for ln in raw_im.get("label_lines", []):
                labels_norm.add(re.sub(r'\s+', ' ', ln).strip().lower())
        paras_norm = {re.sub(r'\s+', ' ', p).strip().lower() for p in b["paragraphes"]}
        brutes = [re.sub(r'(?i)coup de pouce\s*\d*', '', l).strip() for l in b["lignes_brutes"].splitlines()]
        notes = [l for l in brutes if l and not JUNK_LIGNE.match(l)
                 and re.sub(r'\s+', ' ', l).strip().lower() not in paras_norm
                 and re.sub(r'\s+', ' ', l).strip().lower() not in labels_norm]
        paras = b["paragraphes"] if garder_lignes else [re.sub(r'\s+', ' ', p).strip() for p in b["paragraphes"]]

        coup_de_pouce, raw_cdp = None, b.get("coup_de_pouce")
        if raw_cdp:
            cdp_images = await sauver_images_indice(context, raw_cdp["images"], f"indice_{numero}_cdp")
            cdp_visuel = None
            if (len(cdp_images) >= 2 or raw_cdp.get("visuel_elargi")
                    or any(im.get("kind") in ("bg", "svg", "canvas") for im in raw_cdp["images"])
                    or raw_cdp.get("a_cartes_html")):
                cdp_visuel = await capturer_visuel_bloc(page, "data-extract-cdp-visuel", "data-extract-cdp-item",
                                                        raw_cdp.get("visuel_attr"), f"indice_{numero}_cdp_visuel.png")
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

        indices.append({"id": numero, "titre": b["titre"] or f"INDICE {numero}", "texte": "\n".join(paras),
                        "notes": notes, "visuel": visuel_complet, "images": images, "coup_de_pouce": coup_de_pouce})

    if nb_deplies or nb_deja_ouverts or nb_detectes:
        print(f"   🤝 Coups de pouce : {nb_deplies} déplié(s), {nb_deja_ouverts} déjà ouvert(s) ({nb_detectes} détecté(s))")
    os.makedirs(DOSSIER_SORTIE, exist_ok=True)
    with open(os.path.join(DOSSIER_SORTIE, "debug_indices_dom.html"), "w", encoding="utf-8") as f:
        f.write("\n\n<!-- ======= -->\n\n".join(debug_doms))
    await page.evaluate("() => document.querySelectorAll('[data-extract-ind-visuel],[data-extract-ind-item],[data-extract-cdp-box],[data-extract-cdp-part],[data-extract-cdp-visuel],[data-extract-cdp-item]').forEach(el => { el.removeAttribute('data-extract-ind-visuel'); el.removeAttribute('data-extract-ind-item'); el.removeAttribute('data-extract-cdp-box'); el.removeAttribute('data-extract-cdp-part'); el.removeAttribute('data-extract-cdp-visuel'); el.removeAttribute('data-extract-cdp-item'); })")

    indices.sort(key=lambda x: x["id"])
    print(f"\n   ✅ {len(indices)} indices extraits (sur {nb_attendu} attendus)")
    if len(indices) != nb_attendu:
        print(f"   ⚠️  Écart de {abs(nb_attendu - len(indices))} indice(s) !")
    print(f"   🖼️  {sum(1 for i in indices if i['images'] or i['visuel'])} indices ont des images")
    nb_cdp = sum(1 for i in indices if i.get("coup_de_pouce"))
    if nb_cdp:
        nb_cdp_vis = sum(1 for i in indices if (i.get("coup_de_pouce") or {}).get("images") or (i.get("coup_de_pouce") or {}).get("visuel"))
        print(f"   🤝 {nb_cdp} coup(s) de pouce extraits ({nb_cdp_vis} avec image/visuel)")
    return indices


async def extraire_indices(page, context, nb_attendu, garder_lignes=True):
    print("\n" + "=" * 55 + "\n  💡 CAPTURE DES INDICES\n" + "=" * 55)
    print("\n📋 Capture de 2 éléments : le TITRE et le TEXTE d'un même indice.")
    print("   (ex: cliquer sur 'INDICE 1' puis sur 'Le coupable ne travaille pas...')\n")
    sel = await capturer_elements(page, 2, "INDICES", labels=[
        "le TITRE d'un indice (ex: 'INDICE 1')", "le TEXTE de ce même indice"])
    if len(sel) < 2:
        print("   ⚠️  Capture incomplète.")
        return []
    return await extraire_indices_depuis(page, context, sel[0], sel[1], nb_attendu, garder_lignes)


# ==========================================
# EXPORT JSON COMPACT
# ==========================================
def _chemin_relatif_sortie(chemin):
    if not chemin:
        return None
    try:
        return os.path.relpath(chemin, DOSSIER_SORTIE).replace("\\", "/")
    except ValueError:
        return chemin.replace("\\", "/")


def simplifier_suspect_pour_json(s):
    out = OrderedDict()
    if "id" in s:
        out["id"] = s["id"]
    if s.get("page_num") is not None:
        out["page_num"] = s["page_num"]
    if s.get("ordre_page") is not None:
        out["ordre_page"] = s["ordre_page"]
    if "nouvelle_ligne" in s:
        out["nouvelle_ligne"] = bool(s["nouvelle_ligne"])
    for lab, c in s.get("champs", {}).items():
        ct = c.get("type")
        if ct == "photo":
            continue
        if ct == "group":
            out[lab] = [os.path.basename(u) for u in c.get("images", []) if u]
        elif ct == "image":
            out[lab] = os.path.basename(c["value"]) if c.get("value") else None
        else:
            val = c.get("value", "")
            if lab == "anciennete":
                m = re.search(r'\d+', val or '')
                out[lab] = int(m.group(0)) if m else val
            elif lab == "code":
                out[lab] = re.sub(r'(?i)^\s*code\s*:\s*', '', val or '').strip()
            else:
                out[lab] = val
    if s.get("image_locale"):
        out["img"] = _chemin_relatif_sortie(s["image_locale"])
    return out


def simplifier_indice_pour_json(ind):
    def sim_im(im):
        return {"fichier": im.get("fichier"), "label": im.get("label", ""), "actif": bool(im.get("actif"))}
    cdp = ind.get("coup_de_pouce")
    return {
        "id": ind["id"], "titre": ind["titre"], "texte": ind["texte"], "visuel": ind.get("visuel"),
        "images": [sim_im(im) for im in ind.get("images", [])],
        "coup_de_pouce": {"texte": cdp.get("texte", ""), "visuel": cdp.get("visuel"),
                          "images": [sim_im(im) for im in cdp.get("images", [])]} if cdp else None,
    }


# ==========================================
# GÉNÉRATION HTML DE VÉRIFICATION
# ==========================================
CSS = """
body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #12100c; color: #f4ede0; padding: 20px; }
h1, h2 { color: #d49824; } h3 { color: #d49824; margin: 0 0 10px; }
.page-bloc { background: #17120b; border: 1px solid #372f26; border-radius: 14px; padding: 14px 16px; margin-bottom: 18px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; margin-bottom: 8px; }
.card { background: #1d150d; border: 2px solid #372f26; border-radius: 16px; padding: 15px; display: flex; flex-direction: column; align-items: center; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,.5); }
.card .photo { width: 140px; height: 140px; object-fit: cover; border-radius: 12px; border: 3px solid #d49824; margin-bottom: 12px; background: #fff; }
.card .no-img { width: 140px; height: 140px; background: #333; border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; }
.card-id { font-family: monospace; font-size: .78em; color: #8c8273; margin-bottom: 6px; }
.nom { font-weight: bold; font-size: 1.3em; color: #d49824; margin-bottom: 5px; text-transform: uppercase; }
.atelier { font-weight: bold; color: #fff; background: #9e2327; padding: 2px 10px; border-radius: 8px; margin-bottom: 8px; }
.info { font-size: .95em; color: #cbc3b6; margin-bottom: 4px; }
.code { font-family: monospace; font-size: 1.05em; color: #fff; margin-top: 4px; }
.badges { margin-top: 12px; display: flex; flex-direction: row; flex-wrap: nowrap; gap: 6px; justify-content: center; }
.card .badges img { width: 26px; height: 26px; max-height: none; object-fit: contain; border: none; border-radius: 0; margin: 0; flex: none; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; } .br { flex-basis: 100%; height: 0; }
.chip { background: #1d150d; border: 1px solid #372f26; border-radius: 999px; padding: 4px 12px; font-size: .95em; }
.chip .pos { font-family: monospace; font-size: .8em; color: #d49824; margin-right: 4px; }
.indices { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; align-items: start; }
.indice { background: #1d150d; border: 2px solid #372f26; border-radius: 14px; padding: 14px 16px; }
.indice h4 { margin: 0 0 8px; color: #d49824; text-transform: uppercase; letter-spacing: .05em; }
.indice p { margin: 6px 0; } .indice .note { color: #cbc3b6; font-size: .95em; }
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


def generer_html(titre, suspects, indices, badges, photos=()):
    def carte(s):
        if s.get("image_locale") and os.path.exists(s["image_locale"]):
            with open(s["image_locale"], "rb") as f:
                img = f'<img class="photo" src="data:image/jpeg;base64,{base64.b64encode(f.read()).decode()}">'
        else:
            img = '<div class="no-img">Pas d\'image</div>' if any(c["type"] == "photo" for c in s["champs"].values()) else ""
        textes, groupes = [], []
        for c in s["champs"].values():
            if c["type"] == "text" and c.get("value"):
                textes.append(c["value"])
            elif c["type"] == "group":
                groupes.append("".join(f'<img src="{badges.get(u, urljoin(BASE_URL, u))}">' for u in c.get("images", [])))
        sid = s.get("id", "")
        corps = f'<div class="card-id">{escape(str(sid))}</div>' if sid != "" else ""
        for k, t in enumerate(textes):
            corps += f'<div class="nom">{escape(t)}</div>' if k == 0 else (
                f'<div class="atelier">{escape(t)}</div>' if k == 1 else
                f'<div class="{"code" if re.match(r"(?i)code", t) else "info"}">{escape(t)}</div>')
        corps += "".join(f'<div class="badges">{g}</div>' for g in groupes)
        return f'<div class="card" id="{escape(str(sid))}">{img}{corps}</div>\n'

    def simple(s):
        return all(c["type"] == "text" for c in s["champs"].values()) and len(s["champs"]) == 1

    sections, courant, buf = [], object(), []
    for s in suspects:
        cle_sec = (s.get("page_num"), s.get("page"))
        if cle_sec != courant:
            if buf:
                sections.append((courant, buf))
            courant, buf = cle_sec, []
        buf.append(s)
    if buf:
        sections.append((courant, buf))

    html_s = ""
    for (_, p_label), liste in sections:
        tp = f"<h3>📄 {escape(str(p_label))} <small>({len(liste)})</small></h3>" if p_label is not None else ""
        if all(simple(s) for s in liste):
            chips = "".join(('<span class="br"></span>' if (k and s.get("nouvelle_ligne")) else "")
                            + f'<span class="chip" id="{escape(str(s.get("id", k + 1)))}">'
                            + f'<span class="pos">{escape(str(s.get("ordre_page") or (k + 1)))}.</span>'
                            + f'{escape(next(iter(s["champs"].values()))["value"])}</span>' for k, s in enumerate(liste))
            contenu = f'{tp}<div class="chips">{chips}</div>'
        else:
            contenu = f'{tp}<div class="grid">{"".join(carte(s) for s in liste)}</div>'
        html_s += f'<div class="page-bloc">{contenu}</div>' if p_label is not None else contenu

    def src_fichier(rel):
        chemin = os.path.join(DOSSIER_SORTIE, rel) if rel else None
        if chemin and os.path.exists(chemin):
            with open(chemin, "rb") as f:
                mime = "image/svg+xml" if chemin.endswith(".svg") else "image/png"
                return f"data:{mime};base64,{base64.b64encode(f.read()).decode()}"
        return None

    def render_ims(lst, cls_wrap, cls_item):
        ims = "".join(
            f'<div class="{cls_item}{" actif" if im["actif"] else ""}" style="opacity:{im.get("opacite", 1)}">'
            f'<img src="{src_fichier(im.get("fichier")) or urljoin(BASE_URL, im["src"])}"'
            + (f' style="filter:{escape(im["filtre"])}"' if im.get("filtre") else '') + f'>{escape(im["label"])}</div>'
            for im in lst)
        return ims, cls_wrap

    blocs = ""
    for ind in indices:
        vis_html = ""
        if ind.get("visuel") and (vsrc := src_fichier(ind["visuel"])):
            vis_html = f'<div class="visuel-complet"><img src="{vsrc}" alt="{escape(ind["titre"])}"></div>'
        ims, _ = render_ims(ind["images"], "ims", "im")
        ims_block = (f'<details class="detail-ims"><summary>Détail des {len(ind["images"])} éléments</summary><div class="ims">{ims}</div></details>'
                     if (vis_html and ims) else (f'<div class="ims">{ims}</div>' if ims else ""))
        cdp_html = ""
        if cdp := ind.get("coup_de_pouce"):
            cvis = f'<div class="visuel-complet"><img src="{src_fichier(cdp["visuel"])}" alt="Coup de pouce"></div>' if cdp.get("visuel") and src_fichier(cdp["visuel"]) else ""
            cims, _ = render_ims(cdp.get("images", []), "cdp-ims", "cdp-im")
            cims_block = (f'<details class="detail-ims"><summary>Détail des {len(cdp["images"])} éléments</summary><div class="cdp-ims">{cims}</div></details>'
                          if (cvis and cims) else (f'<div class="cdp-ims">{cims}</div>' if cims else ""))
            cdp_html = ('<div class="coup-de-pouce"><div class="cdp-titre">💡 Coup de pouce</div>'
                        + "".join(f"<p>{escape(l)}</p>" for l in (cdp.get("texte") or "").split("\n") if l)
                        + cvis + cims_block + "</div>")
        blocs += (f'<div class="indice"><h4>{escape(ind["titre"])}</h4>'
                  + "".join(f"<p>{escape(l)}</p>" for l in ind["texte"].split("\n") if l)
                  + "".join(f'<p class="note">{escape(n)}</p>' for n in ind["notes"])
                  + vis_html + ims_block + cdp_html + "</div>\n")

    photos_html = "".join(
        '<div class="card"><img class="photo" src="' + (src_fichier(p["photo"]) or "") + '"><div class="nom">photo '
        + str(p["numero"]) + "</div></div>" for p in photos)
    os.makedirs(DOSSIER_SORTIE, exist_ok=True)
    chemin = os.path.join(DOSSIER_SORTIE, "verification.html")
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Vérification — {escape(titre)}</title>'
                f'<style>{CSS}</style></head><body><h1>🕵️ {escape(titre)}</h1>'
                + (f'<h2>👥 Suspects ({len(suspects)})</h2>{html_s}' if suspects else '')
                + (f'<h2>📷 Photos à remplacer</h2><div class="grid">{photos_html}</div>' if photos else '')
                + f'<h2>💡 Indices ({len(indices)})</h2><div class="indices">{blocs}</div></body></html>')
    print(f"\n🌐 HTML généré : {chemin}")


# ==========================================
# MAIN
# ==========================================
def demander_int(msg):
    while True:
        try:
            n = int(input(msg))
            if n > 0:
                return n
        except ValueError:
            pass
        print("   ⚠️  Nombre invalide.")


def demander_oui_non(msg, defaut):
    rep = input(msg).strip().lower()
    return defaut if not rep else rep.startswith("o")


JS_INFO_PHOTO = r"""
(sel) => {
    let el = document.querySelector(sel);
    if (!el) return null;
    if (el.tagName !== 'IMG') {                      // un conteneur : on prend l'image qu'il contient, s'il y en a une grande
        const r0 = el.getBoundingClientRect();
        const big = Array.from(el.querySelectorAll('img')).find(i => { const r = i.getBoundingClientRect(); return r.width * r.height >= 0.6 * r0.width * r0.height; });
        if (big) el = big;
    }
    const m = (el.currentSrc || '').length ? el.currentSrc : '';
    el.setAttribute('data-photo', '1');
    return { tag: el.tagName, src: m };
}
"""


async def sauver_photo_cliquee(page, context, selecteur, chemin_sans_ext):
    """Enregistre l'élément cliqué : le fichier d'origine si c'est une <img>, sinon une capture de l'élément
    (image de fond, planche de photos découpée, etc.)."""
    info = await page.evaluate(JS_INFO_PHOTO, selecteur)
    if not info:
        print(f"   ⚠️  Élément introuvable ({selecteur}).")
        return None
    try:
        if info["tag"] == "IMG" and info["src"] and not info["src"].startswith("data:"):
            data = await telecharger(context, info["src"])
            if data:
                ext = "png" if data[:4] == b"\x89PNG" else ("webp" if data[:4] == b"RIFF" else "jpg")
                chemin = f"{chemin_sans_ext}.{ext}"
                with open(chemin, "wb") as f:
                    f.write(data)
                return chemin
        chemin = f"{chemin_sans_ext}.png"
        await page.locator('[data-photo="1"]').first.screenshot(path=chemin, timeout=8000)
        return chemin
    except Exception as e:
        print(f"   ⚠️  Photo non enregistrée : {str(e)[:100]}")
        return None
    finally:
        await page.evaluate("document.querySelectorAll('[data-photo]').forEach(e => e.removeAttribute('data-photo'))")


async def photos_a_part(page, context, nb):
    """Tu cliques toi-même sur les photos voulues ; elles sont rangées dans un dossier à part."""
    print("\n" + "=" * 55 + f"\n  📷 {nb} PHOTO(S) À RÉCUPÉRER\n" + "=" * 55)
    print(f"\n📋 Clique sur chacune des {nb} photos voulues (tu peux faire défiler la page entre deux clics).")
    sels = await capturer_elements(page, nb, "PHOTOS", labels=[f"la photo n°{i + 1} sur {nb}" for i in range(nb)])
    dossier = os.path.join(DOSSIER_SORTIE, "photos_a_remplacer")
    os.makedirs(dossier, exist_ok=True)
    res = []
    for i, sel in enumerate(sels, 1):
        chemin = await sauver_photo_cliquee(page, context, sel, os.path.join(dossier, f"photo_{i}"))
        if chemin:
            res.append({"numero": i, "photo": "photos_a_remplacer/" + os.path.basename(chemin), "champs": {}})
            print(f"   ✅ Photo {i} : photos_a_remplacer/{os.path.basename(chemin)}")
    return res


async def main():
    assurer_dossiers_sortie()
    print(f"📁 Les résultats seront dans : {DOSSIER_SORTIE}")
    async with async_playwright() as p:
        print("\n🚀 Ouverture du navigateur...")
        context = await p.chromium.launch_persistent_context(
            user_data_dir=DOSSIER_SESSION, headless=False, viewport={"width": 1280, "height": 800})
        page = await context.new_page()
        await page.goto(URL_DEPART)

        print("\n🛑 ACTION MANUELLE :\n   1. Connecte-toi.\n   2. Va sur la page de l'enquête.")
        input("\n👉 Appuie sur ENTRÉE quand tu es prêt...\n")

        titre = input("📝 Titre de l'enquête : ").strip() or "enquete"
        garder_lignes = demander_oui_non("↵ Les retours à la ligne sont-ils importants ? (o/n) [o] : ", True)

        photos = []

        indices, nb_indices = [], 0
        if demander_oui_non("\n💡 Récupérer les indices ? (o/n) [o] : ", True):
            nb_indices = demander_int("   Nombre d'indices attendus : ")
            print("\n🛑 ACTION MANUELLE :\n   Affiche les indices dans le navigateur.")
            input("👉 Appuie sur ENTRÉE quand tu les vois...\n")
            indices = await extraire_indices(page, context, nb_indices, garder_lignes)
        await context.close()

    assurer_dossiers_sortie()
    resultat = {
        "meta": {"titre": titre, "retours_ligne": garder_lignes,
                 "nb_indices_attendu": nb_indices, "nb_indices_extrait": len(indices),
                 "nb_coups_de_pouce": sum(1 for i in indices if i.get("coup_de_pouce")),
                 "date_extraction": datetime.now().isoformat()},
        "indices": [simplifier_indice_pour_json(ind) for ind in indices],
        "photos_a_remplacer": photos,
    }
    fichier = os.path.join(DOSSIER_SORTIE, f"indices_{titre.replace(' ', '_')}.json")
    with open(fichier, "w", encoding="utf-8") as f:
        json.dump(resultat, f, ensure_ascii=False, indent=2)
    # données complètes, pour pouvoir régénérer la page de vérification plus tard (--html)
    with open(os.path.join(DOSSIER_SORTIE, "indices_complet.json"), "w", encoding="utf-8") as f:
        json.dump({"titre": titre, "indices": indices, "photos": photos}, f, ensure_ascii=False)

    generer_html(titre, [], indices, {}, photos)
    print(f"\n💾 Fichier final : {fichier}")
    print(f"💡 Indices : {len(indices)} / {nb_indices}")
    print("\n✨ Terminé !")


def actualiser_html():
    """python extract_indices.py --html : régénère verification.html sans retourner sur le site."""
    chemin = os.path.join(DOSSIER_SORTIE, "indices_complet.json")
    if not os.path.exists(chemin):
        raise SystemExit("Fichier introuvable : " + chemin)
    d = json.load(open(chemin, encoding="utf-8"))
    generer_html(d["titre"], [], d["indices"], {}, d.get("photos", []))


if __name__ == "__main__":
    import sys
    if "--html" in sys.argv:
        actualiser_html()
    else:
        asyncio.run(main())
