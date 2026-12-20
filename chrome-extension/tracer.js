/* Guide de surlignage automatique — Extension Enquêtes (leclubdesenqueteurs.com) */
(() => {
  const isContextValid = () => {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (_) { return false; }
  };

  // Identifiant unique partagé via le DOM (marche même entre deux mondes isolés après rechargement de l'extension)
  const INST_ID = Date.now() + '_' + Math.random().toString(36).slice(2, 9);
  const KILL_EVENT = '__eq_tracer_kill__';

  // Tuer immédiatement toute instance précédente encore en vie
  if (typeof window.__EQ_TRACER_TEARDOWN__ === 'function') {
    try { window.__EQ_TRACER_TEARDOWN__(); } catch (_) { }
  }
  try {
    document.documentElement.dataset.eqTracerInst = INST_ID;
    document.dispatchEvent(new CustomEvent(KILL_EVENT, { detail: INST_ID }));
  } catch (_) { }
  document.querySelectorAll('#__eq_tracer, #__eq_trace_fab, #__eq_trace_ring').forEach(el => el.remove());

  let tornDown = false;
  const isAlive = () => !tornDown && isContextValid() && document.documentElement.dataset.eqTracerInst === INST_ID;
  window.__EQ_TRACER_CTX_OK__ = isAlive;

  const STORE_SESSIONS = 'eqTraceSessions';
  const STORE_ACTIVE = 'eqActiveTraceId';

  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const isOwnEl = el => !el || !!(el.closest && el.closest('#__eq_tracer, #__eq_trace_fab, #__eq_trace_ring, #__eq_panel, #__eq_fab'));

  /* ================= COULEURS (lecture seule de la pastille du SITE) ================= */
  function parseCssColor(str) {
    if (!str) return null;
    const s = String(str).trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'none' || s === 'inherit' || s === 'initial') return null;
    let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
    if (m) {
      let h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return a < 0.08 ? null : { r, g, b, a };
    }
    m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/);
    if (m) {
      const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
      if (a < 0.08) return null;
      return {
        r: Math.max(0, Math.min(255, Math.round(parseFloat(m[1])))),
        g: Math.max(0, Math.min(255, Math.round(parseFloat(m[2])))),
        b: Math.max(0, Math.min(255, Math.round(parseFloat(m[3])))),
        a
      };
    }
    return null;
  }

  function rgbToHex(c) {
    const h = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return '#' + h(c.r) + h(c.g) + h(c.b);
  }

  function rgbToHsl(c) {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function isNeutralColor(c) {
    if (!c) return true;
    const { s, l } = rgbToHsl(c);
    return s < 0.14 || l > 0.96 || l < 0.10;
  }

  function contrastTextOn(rgb) {
    if (!rgb) return '#12151c';
    const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return lum > 0.58 ? '#12151c' : '#ffffff';
  }

  function playChime() {
    if (!session || session.soundOn === false) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const now = ctx.currentTime;
      const playTone = (freq, start, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.075, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      playTone(659.25, 0, 0.13);
      playTone(880, 0.08, 0.17);
      setTimeout(() => { try { ctx.close(); } catch (_) { } }, 450);
    } catch (_) { }
  }

  /* ================= ÉTAT & STOCKAGE ================= */
  let session = null;
  let hudEl = null;
  let fabEl = null;
  let ringEl = null;
  let minimized = false;
  let hiddenToFab = false;
  let showList = false;
  let stage = 'waiting_entry'; // 'waiting_entry' | 'tracing' | 'done'
  let advancingTimer = null;
  let flashOk = false;
  let activeCardEl = null;
  let siteClues = new Map(); // clueNum -> { num, blockEl, selectEl, titleEl, isActive, siteColor, siteHex }
  let activeSiteClueNum = null;
  let lastClueScanAt = 0;
  let lastAutoSelectKey = '';
  let lastAutoSelectAt = 0;
  let autoSelectTries = 0;
  let mo = null;
  let pollTimer = null;
  let scrollRaf = 0;

  async function storageGet(keys) {
    if (!isAlive()) return {};
    try { return await chrome.storage.local.get(keys); } catch (_) { return {}; }
  }
  async function storageSet(obj) {
    if (!isAlive()) return;
    try { await chrome.storage.local.set(obj); } catch (_) { }
  }

  async function saveSession() {
    if (!session || !session.traceId) return;
    session.updatedAt = Date.now();
    const res = await storageGet([STORE_SESSIONS]);
    const map = (res && res[STORE_SESSIONS]) || {};
    map[session.traceId] = session;
    await storageSet({
      [STORE_SESSIONS]: map,
      [STORE_ACTIVE]: session.active ? session.traceId : null
    });
  }

  function doneSetOf() {
    return new Set((session && Array.isArray(session.doneIds)) ? session.doneIds : []);
  }

  function firstUndoneIdx(from = 0) {
    if (!session || !Array.isArray(session.items)) return -1;
    const done = doneSetOf();
    for (let i = from; i < session.items.length; i++) {
      if (!done.has(session.items[i].key)) return i;
    }
    for (let i = 0; i < from; i++) {
      if (!done.has(session.items[i].key)) return i;
    }
    return -1;
  }

  function countDone() {
    if (!session || !Array.isArray(session.items)) return 0;
    const done = doneSetOf();
    return session.items.filter(it => done.has(it.key)).length;
  }

  /* ================= LIAISON & SÉLECTION AUTO DES INDICES (SANS OUVRIR LA ROUE) ================= */
  function isColorWheelOrForbidden(el) {
    if (!el || isOwnEl(el)) return true;
    // Vérifier l'élément lui-même et ses ancêtres directs (boutons roue de couleur, coup de pouce, masquer, etc.)
    const checkOne = n => {
      if (!n || n === document.body) return false;
      const cls = typeof n.className === 'string' ? n.className : '';
      const act = (n.getAttribute && n.getAttribute('data-act')) || '';
      const aria = (n.getAttribute && (n.getAttribute('aria-label') || n.getAttribute('title'))) || '';
      if (/c2col|clueColor|picker|wheel|palette|swatch|color[-_]?btn|c2hb|help|pouce|hint|chkAsk/i.test(cls)) return true;
      if (/clueColor|color|picker|help|hint|chkAsk|toggle/i.test(act)) return true;
      if (/couleur|color|coup\s+de\s+pouce|masquer|fermer|réduire/i.test(aria)) return true;
      return false;
    };
    return checkOne(el) || (el.closest && !!el.closest('.c2col, [data-act="clueColor"], [data-act="help"], .c2hb, input[type="color"]'));
  }

  function readBlockSiteColor(block) {
    if (!block) return null;
    let best = null;
    let bestScore = 0;
    const consider = (raw, weight = 1) => {
      const c = parseCssColor(raw);
      if (!c) return;
      const { s, l } = rgbToHsl(c);
      // Ignorer blanc, noir, gris et fonds pastel très pâles
      if (s < 0.22 || l > 0.84 || l < 0.14) return;
      const score = s * (1 - Math.abs(l - 0.52)) * weight;
      if (score > bestScore) { bestScore = score; best = c; }
    };
    const inspect = (el, w) => {
      if (!el || isOwnEl(el)) return;
      const cs = getComputedStyle(el);
      consider(el.style && el.style.borderColor, w * 1.4);
      consider(cs.borderTopColor, w * 1.2);
      consider(el.style && el.style.backgroundColor, w * 1.1);
      consider(cs.backgroundColor, w);
      for (const v of ['--c', '--col', '--color', '--hl', '--bg']) {
        consider(cs.getPropertyValue(v), w * 1.3);
      }
    };
    inspect(block, 1);
    block.querySelectorAll('[class*="hd"], [class*="head"], [class*="c2h"], [class*="top"]').forEach(el => inspect(el, 1.5));
    block.querySelectorAll('[style*="background"], [style*="border"]').forEach(el => inspect(el, 1.2));
    return best;
  }

  function isClueBlockActive(block, selectEl) {
    if (!block) return false;
    const bt = (block.innerText || '');
    if (/✓?\s*surligneur\s+actif/i.test(bt)) return true;
    const check = n => {
      if (!n) return false;
      if (n.getAttribute && n.getAttribute('aria-pressed') === 'true') return true;
      if (n.getAttribute && n.getAttribute('data-active') === 'true') return true;
      const cls = typeof n.className === 'string' ? n.className : '';
      return /(^|\s)(active|on|selected|is-active|is-on|sel)(\s|$)/i.test(cls);
    };
    return check(selectEl) || check(block);
  }

  // Trouve l'élément cliquable qui SÉLECTIONNE l'indice (le texte/titre ou le libellé "CLIQUER POUR SURLIGNER"),
  // et JAMAIS la roue des couleurs (.c2col / clueColor) !
  function findSafeSelectTarget(block, hEl) {
    if (!block) return hEl || null;

    // 1. Attribut explicite data-act="clueSel" (ou similaire)
    const explicit = Array.from(block.querySelectorAll('[data-act="clueSel"], [data-act="selectClue"]'))
      .find(el => !isColorWheelOrForbidden(el));
    if (explicit) return explicit;

    // 2. Texte "CLIQUER POUR SURLIGNER" / "SURLIGNEUR ACTIF"
    const labelEl = Array.from(block.querySelectorAll('span, div, button, strong, b, p')).find(el => {
      if (isColorWheelOrForbidden(el)) return false;
      if (el.children.length > 2) return false;
      const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      return /^(?:✓?\s*surligneur\s+actif|cliquer\s+pour\s+surligner)$/i.test(t);
    });
    if (labelEl) return labelEl;

    // 3. Le titre "INDICE N" lui-même (en s'assurant qu'il n'englobe pas la roue)
    if (hEl && !isColorWheelOrForbidden(hEl)) return hEl;

    // 4. Un paragraphe de texte d'indice (hors coup de pouce / boutons)
    const paraEl = Array.from(block.querySelectorAll('p, div')).find(el => {
      if (isColorWheelOrForbidden(el)) return false;
      if (el.querySelector('button, input, [data-act="clueColor"], .c2col')) return false;
      const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      return t.length >= 12 && !/coup\s+de\s+pouce/i.test(t);
    });
    return paraEl || hEl || null;
  }

  function isInsideSuspectCard(el) {
    if (!el || !el.closest) return false;
    const sels = ['.guest', '.suspect', '.card-suspect', '[data-sid]'];
    if (session && session.cardSel) sels.push(session.cardSel);
    for (const s of sels) {
      try { if (el.closest(s)) return true; } catch (_) { }
    }
    return false;
  }

  function discoverSiteClues(force = false) {
    const now = Date.now();
    if (!force && now - lastClueScanAt < 400 && siteClues.size > 0) return siteClues;
    lastClueScanAt = now;

    const found = new Map(); // num -> { ..., score }
    const activeNums = new Set();

    const headingEls = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, strong, b, div, span, p, header')).filter(el => {
      if (!el || isOwnEl(el) || isInsideSuspectCard(el)) return false;
      if (el.children.length > 2) return false;
      const t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/^indice\s*(?:n°\s*)?\d+\b/i.test(t) || t.length > 42) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10) return false;
      return true;
    });

    for (const hEl of headingEls) {
      const hTxt = (hEl.innerText || hEl.textContent || '').replace(/\s+/g, ' ').trim();
      const m = hTxt.match(/^indice\s*(?:n°\s*)?(\d+)\b/i);
      if (!m) continue;
      const num = parseInt(m[1], 10);
      if (!num || num <= 0) continue;

      let block = hEl.parentElement;
      let chosenBlock = hEl.parentElement || hEl;
      for (let d = 0; block && block !== document.body && d < 7; d++, block = block.parentElement) {
        if (isOwnEl(block) || isInsideSuspectCard(block)) break;
        const bt = (block.innerText || '').replace(/\s+/g, ' ');
        const otherNums = new Set((bt.match(/indice\s*(?:n°\s*)?(\d+)\b/gi) || []).map(x => parseInt(x.replace(/\D+/g, ''), 10)).filter(Boolean));
        if (otherNums.size > 1) break;
        chosenBlock = block;
        if (/surligneur\s+actif|cliquer\s+pour\s+surligner/i.test(bt)) break;
      }
      if (!chosenBlock || isInsideSuspectCard(chosenBlock)) continue;

      // Évaluer si c'est bien un bloc d'indice du panneau (et pas une puce/bouton annexe)
      const bt = (chosenBlock.innerText || '').replace(/\s+/g, ' ').trim();
      const hasSurlignerLabel = /surligneur\s+actif|cliquer\s+pour\s+surligner/i.test(bt);
      const hasColorWheel = !!chosenBlock.querySelector('.c2col, [data-act="clueColor"]');
      const bRect = chosenBlock.getBoundingClientRect();
      let score = 0;
      if (hasSurlignerLabel) score += 100;
      if (hasColorWheel) score += 40;
      if (bRect.width >= 150) score += 20;
      if (bt.length >= 25) score += 10;

      const prev = found.get(num);
      if (prev && prev.score >= score) continue;

      const selectEl = findSafeSelectTarget(chosenBlock, hEl);
      const siteColor = readBlockSiteColor(chosenBlock);
      const active = isClueBlockActive(chosenBlock, selectEl);

      found.set(num, {
        num,
        score,
        blockEl: chosenBlock,
        titleEl: hEl,
        selectEl,
        isActive: active,
        siteColor,
        siteHex: siteColor ? rgbToHex(siteColor) : ''
      });
    }

    for (const [num, rec] of found.entries()) {
      if (rec.isActive) activeNums.add(num);
    }

    siteClues = found;
    activeSiteClueNum = activeNums.size ? [...activeNums][0] : null;
    return siteClues;
  }

  // Simule un clic sûr sur le texte/en-tête de l'indice (jamais sur la roue des couleurs) sans faire sauter le scroll
  function safeClickNoScroll(target) {
    if (!target || isColorWheelOrForbidden(target)) return false;
    const sx = window.scrollX;
    const sy = window.scrollY;
    const scrollables = [];
    let cur = activeCardEl && activeCardEl.parentElement;
    while (cur && cur !== document.documentElement) {
      if (cur.scrollHeight > cur.clientHeight + 2) {
        scrollables.push({ el: cur, top: cur.scrollTop, left: cur.scrollLeft });
      }
      cur = cur.parentElement;
    }

    try {
      target.click();
      if (typeof target.blur === 'function') target.blur();
    } catch (_) {
      return false;
    }

    requestAnimationFrame(() => {
      try {
        if (Math.abs(window.scrollX - sx) > 2 || Math.abs(window.scrollY - sy) > 2) {
          window.scrollTo(sx, sy);
        }
      } catch (_) { }
      for (const s of scrollables) {
        try {
          if (Math.abs(s.el.scrollTop - s.top) > 2) s.el.scrollTop = s.top;
          if (Math.abs(s.el.scrollLeft - s.left) > 2) s.el.scrollLeft = s.left;
        } catch (_) { }
      }
      updateRingPosition();
    });
    return true;
  }

  function autoSelectSiteClue(clueNum, force = false) {
    if (!clueNum || !session || stage !== 'tracing') return false;

    discoverSiteClues(true);
    if (activeSiteClueNum === clueNum) {
      lastAutoSelectKey = `${session.currentIdx}:${clueNum}`;
      return true;
    }

    const key = `${session.currentIdx}:${clueNum}`;
    const now = Date.now();
    if (lastAutoSelectKey !== key) {
      lastAutoSelectKey = key;
      autoSelectTries = 0;
      lastAutoSelectAt = 0;
    }
    if (!force && (autoSelectTries >= 3 || now - lastAutoSelectAt < 450)) {
      return false;
    }

    const sc = siteClues.get(clueNum);
    if (!sc) return false;

    autoSelectTries++;
    lastAutoSelectAt = now;

    // Liste ordonnée de cibles sûres (jamais la roue des couleurs .c2col)
    const targets = [];
    if (sc.selectEl && !isColorWheelOrForbidden(sc.selectEl)) targets.push(sc.selectEl);
    if (sc.titleEl && sc.titleEl !== sc.selectEl && !isColorWheelOrForbidden(sc.titleEl)) targets.push(sc.titleEl);
    if (sc.blockEl && sc.blockEl !== sc.selectEl && sc.blockEl !== sc.titleEl && !isColorWheelOrForbidden(sc.blockEl)) {
      targets.push(sc.blockEl);
    }

    const pickIdx = (autoSelectTries - 1) % Math.max(1, targets.length);
    const chosen = targets[pickIdx] || targets[0];
    if (!chosen || !safeClickNoScroll(chosen)) return false;

    setTimeout(() => {
      if (!isAlive()) return;
      discoverSiteClues(true);
      if (activeSiteClueNum === clueNum) {
        renderHud();
        return;
      }
      // Si la première cible n'a pas activé l'indice, essayer le titre ou le bloc juste après
      const nextTarget = targets.find(t => t !== chosen);
      if (nextTarget) {
        safeClickNoScroll(nextTarget);
        setTimeout(() => {
          if (!isAlive()) return;
          discoverSiteClues(true);
          renderHud();
        }, 90);
      } else {
        renderHud();
      }
    }, 90);

    return activeSiteClueNum === clueNum;
  }

  /* ================= DÉTECTION DES CARTES ================= */
  function queryCandidateCards() {
    const selectors = [];
    if (session && session.cardSel) selectors.push(session.cardSel);
    selectors.push('.guest', '.suspect', '.card-suspect', '[data-sid]', '[class*="guest"]', '[class*="suspect"]');
    const seen = new Set();
    for (const sel of selectors) {
      let list = [];
      try { list = Array.from(document.querySelectorAll(sel)); } catch (_) { continue; }
      list = list.filter(el => {
        if (!el || isOwnEl(el) || seen.has(el)) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 36 && r.height >= 28;
      });
      if (list.length >= 2) return list;
    }
    return [];
  }

  function matchScoreForCard(item, cardText) {
    const nom = fold(item.nom);
    if (!nom) return 0;
    let score = 0;
    if (cardText.includes(nom)) score += 100;
    const tokens = nom.split(' ').filter(w => w.length >= 2);
    if (tokens.length > 0) {
      let hit = 0;
      for (const tok of tokens) if (cardText.includes(tok)) hit++;
      if (hit === tokens.length) score += 60;
      else if (tokens.length >= 2 && hit >= tokens.length - 1) score += 20;
      else return 0;
    }
    if (score === 0) return 0;
    const extraTokens = fold(item.extra || '').split(' ').filter(w => w.length >= 3);
    for (const et of extraTokens) if (cardText.includes(et)) score += 8;
    return score;
  }

  function findCardForItem(item, cards) {
    if (!item || !cards.length) return null;
    let best = null, bestScore = 0;
    for (const el of cards) {
      const txt = fold(el.innerText || el.textContent || '');
      const sc = matchScoreForCard(item, txt);
      if (sc > bestScore) { bestScore = sc; best = el; }
    }
    return bestScore >= 60 ? best : null;
  }

  function looksInsideInvestigation(cards) {
    if (!session || !Array.isArray(session.items) || !session.items.length) return false;
    if (cards.length < 2) return false;
    const sample = session.items.slice(0, Math.min(8, session.items.length));
    let matched = 0;
    for (const it of sample) if (findCardForItem(it, cards)) matched++;
    return matched >= Math.min(2, sample.length);
  }

  /* ================= ANNEAU VISUEL ================= */
  let lastRingKey = '';
  function ensureRing() {
    if (!ringEl || !ringEl.isConnected) {
      ringEl = document.createElement('div');
      ringEl.id = '__eq_trace_ring';
      ringEl.dataset.eqInst = INST_ID;
      ringEl.style.display = 'none';
      document.body.appendChild(ringEl);
      lastRingKey = '';
    }
    return ringEl;
  }

  function updateRingPosition() {
    if (!isAlive() || !ringEl) return;
    if (stage !== 'tracing' || !activeCardEl || !activeCardEl.isConnected) {
      if (lastRingKey !== 'hide') { ringEl.style.display = 'none'; lastRingKey = 'hide'; }
      return;
    }
    const r = activeCardEl.getBoundingClientRect();
    if (r.width < 10 || r.height < 10 || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
      if (lastRingKey !== 'hide') { ringEl.style.display = 'none'; lastRingKey = 'hide'; }
      return;
    }
    const pad = 4;
    const lx = Math.round(r.left - pad);
    const ty = Math.round(r.top - pad);
    const wd = Math.round(r.width + pad * 2);
    const ht = Math.round(r.height + pad * 2);
    const key = `${lx},${ty},${wd},${ht},${flashOk ? 1 : 0}`;
    if (key === lastRingKey) return;
    lastRingKey = key;
    ringEl.style.display = 'block';
    ringEl.style.left = lx + 'px';
    ringEl.style.top = ty + 'px';
    ringEl.style.width = wd + 'px';
    ringEl.style.height = ht + 'px';
    ringEl.classList.toggle('is-ok', !!flashOk);
  }

  function scrollToActiveCard(onlyIfHidden = false) {
    if (!activeCardEl || !activeCardEl.isConnected) return;
    if (onlyIfHidden) {
      const r = activeCardEl.getBoundingClientRect();
      const visible = r.top >= 40 && r.bottom <= window.innerHeight - 40;
      if (visible) return;
    }
    try {
      activeCardEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      setTimeout(updateRingPosition, 300);
    } catch (_) { }
  }

  /* ================= PASSAGE AU SUIVANT IMMÉDIAT AU CLIC ================= */
  async function advanceCurrent() {
    if (!isAlive() || !session || !Array.isArray(session.items) || advancingTimer) return;
    const item = session.items[session.currentIdx];
    if (!item) return;

    const done = doneSetOf();
    if (!done.has(item.key)) {
      done.add(item.key);
      session.doneIds = [...done];
    }

    flashOk = true;
    playChime();
    updateRingPosition();
    if (hudEl) hudEl.classList.add('is-flash-ok');

    const nextIdx = firstUndoneIdx(session.currentIdx + 1);
    // Délai court (180ms) pour laisser le clic du site appliquer la couleur de l'indice actuel AVANT de passer au suivant
    advancingTimer = setTimeout(async () => {
      advancingTimer = null;
      if (!isAlive()) return;
      flashOk = false;
      if (nextIdx === -1) {
        stage = 'done';
        session.active = false;
        activeCardEl = null;
        lastAutoSelectKey = '';
      } else {
        session.currentIdx = nextIdx;
        lastAutoSelectKey = '';
      }
      await saveSession();
      scanTick();
      if (stage === 'tracing') scrollToActiveCard(true);
      renderHud();
    }, 180);
  }

  const onDocumentClick = e => {
    if (!isAlive() || !session || stage !== 'tracing' || advancingTimer) return;
    if (isOwnEl(e.target)) return;
    if (!activeCardEl || !activeCardEl.isConnected) return;
    if (activeCardEl === e.target || activeCardEl.contains(e.target)) {
      advanceCurrent();
    }
  };
  document.addEventListener('click', onDocumentClick, true);

  function scanTick() {
    if (!isAlive()) { teardown(); return; }
    if (!session || !session.items || !session.items.length || advancingTimer) return;

    discoverSiteClues(false);
    const cards = queryCandidateCards();

    if (stage === 'waiting_entry') {
      if (looksInsideInvestigation(cards)) {
        const next = firstUndoneIdx(session.currentIdx || 0);
        if (next === -1) stage = 'done';
        else { session.currentIdx = next; stage = 'tracing'; lastAutoSelectKey = ''; }
        saveSession();
        renderHud();
      } else {
        return;
      }
    }

    if (stage !== 'tracing') {
      activeCardEl = null;
      updateRingPosition();
      return;
    }

    const item = session.items[session.currentIdx];
    if (!item) return;

    if (item.clueNum != null && activeSiteClueNum !== item.clueNum) {
      autoSelectSiteClue(item.clueNum, false);
    }

    activeCardEl = findCardForItem(item, cards);
    ensureRing();
    updateRingPosition();
  }

  /* ================= INTERFACE FLOTTANTE ÉPURÉE ================= */
  function removeFab() {
    document.querySelectorAll('#__eq_trace_fab').forEach(el => el.remove());
    fabEl = null;
  }

  function ensureFab() {
    if (!session || !session.items || !session.items.length) return;
    const all = document.querySelectorAll('#__eq_trace_fab');
    for (let i = 1; i < all.length; i++) all[i].remove();
    if (!fabEl || !fabEl.isConnected) {
      fabEl = all[0] || document.createElement('button');
      fabEl.id = '__eq_trace_fab';
      fabEl.onclick = () => {
        hiddenToFab = false;
        minimized = false;
        renderHud();
      };
      if (!fabEl.isConnected) document.body.appendChild(fabEl);
    }
    const dc = countDone();
    const tot = session.items.length;
    fabEl.innerHTML = `🖍 <span>${dc}/${tot}</span>`;
    fabEl.title = `Reprendre le suivi (${session.title || 'Enquête'})`;
  }

  function makeDraggable(el, handle) {
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false;
    handle.onpointerdown = e => {
      if (e.target.closest('button')) return;
      dragging = true;
      const r = el.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY;
      ox = r.left; oy = r.top;
      try { handle.setPointerCapture(e.pointerId); } catch (_) { }
    };
    handle.onpointermove = e => {
      if (!dragging) return;
      const nx = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, ox + (e.clientX - sx)));
      const ny = Math.max(8, Math.min(window.innerHeight - 60, oy + (e.clientY - sy)));
      el.style.left = nx + 'px';
      el.style.top = ny + 'px';
      el.style.right = 'auto';
    };
    handle.onpointerup = () => { dragging = false; };
  }

  function ensureHud() {
    if (!hudEl || !hudEl.isConnected) {
      hudEl = document.createElement('div');
      hudEl.id = '__eq_tracer';
      hudEl.dataset.eqInst = INST_ID;
      document.body.appendChild(hudEl);
    }
    return hudEl;
  }

  function renderHud() {
    if (!isAlive()) { teardown(); return; }
    if (!session || !Array.isArray(session.items) || !session.items.length) {
      document.querySelectorAll('#__eq_tracer, #__eq_trace_fab, #__eq_trace_ring').forEach(el => el.remove());
      hudEl = null; fabEl = null; ringEl = null;
      return;
    }

    if (hiddenToFab) {
      document.querySelectorAll('#__eq_tracer').forEach(el => el.remove());
      hudEl = null;
      if (ringEl) ringEl.style.display = 'none';
      ensureFab();
      return;
    }
    removeFab();

    discoverSiteClues(false);
    const el = ensureHud();
    el.classList.toggle('is-min', minimized);
    el.classList.toggle('is-flash-ok', flashOk);

    const dc = countDone();
    const tot = session.items.length;
    const pct = tot > 0 ? Math.round((dc / tot) * 100) : 0;

    const hdHtml = `
      <div class="__eqt_hd">
        <div class="__eqt_logo">🖍</div>
        <div class="__eqt_title" title="${esc(session.title)}">${esc(session.title || 'Surlignages')}</div>
        <span class="__eqt_badge">${dc}/${tot}</span>
        <button class="__eqt_ibtn" id="__eqt_snd" title="Son">${session.soundOn === false ? '🔇' : '🔊'}</button>
        <button class="__eqt_ibtn" id="__eqt_min" title="${minimized ? 'Agrandir' : 'Réduire'}">${minimized ? '＋' : '−'}</button>
        <button class="__eqt_ibtn" id="__eqt_hide" title="Masquer (progression conservée)">✕</button>
      </div>
      <div class="__eqt_prog_wrap"><div class="__eqt_prog_bar" style="width:${pct}%"></div></div>
    `;

    let bodyHtml = '';
    if (stage === 'waiting_entry') {
      bodyHtml = `
        <h2 class="__eqt_h2">Entre dans l’enquête</h2>
        <p class="__eqt_p">Ouvre <b>« ${esc(session.title || 'l’enquête')} »</b> sur le site. L’extension sélectionnera automatiquement le bon indice à chaque suspect.</p>
        ${dc > 0 ? `<div class="__eqt_status is-found"><span>Reprise : ${dc} / ${tot} déjà fait${dc > 1 ? 's' : ''}.</span></div>` : ''}
        <div class="__eqt_btns">
          <button class="__eqt_btn pri" id="__eqt_enter">Je suis dans l’enquête</button>
        </div>
        <div class="__eqt_foot">
          <button class="__eqt_link" id="__eqt_list_btn">${showList ? 'Masquer la liste' : 'Liste'}</button>
          <button class="__eqt_link bad" id="__eqt_quit">Arrêter</button>
        </div>
      `;
    } else if (stage === 'done') {
      bodyHtml = `
        <h2 class="__eqt_h2">Terminé ! 🎉</h2>
        <div class="__eqt_status is-ok"><span>Les ${tot} surlignages sont reportés !</span></div>
        <div class="__eqt_btns">
          <button class="__eqt_btn" id="__eqt_list_btn">${showList ? 'Masquer' : 'Voir la liste'}</button>
          <button class="__eqt_btn pri" id="__eqt_close_done">Fermer</button>
        </div>
        <div class="__eqt_foot">
          <button class="__eqt_link" id="__eqt_reset">Recommencer</button>
        </div>
      `;
    } else {
      const idx = Math.max(0, Math.min(tot - 1, session.currentIdx || 0));
      session.currentIdx = idx;
      const item = session.items[idx];
      const sc = item.clueNum != null ? siteClues.get(item.clueNum) : null;
      const badgeBg = (sc && sc.siteHex) ? sc.siteHex : '#f5c542';
      const badgeFg = contrastTextOn(parseCssColor(badgeBg));
      const clueIsOn = item.clueNum != null && activeSiteClueNum === item.clueNum;

      let statusCls = 'is-found';
      let statusTxt = '';
      if (flashOk) {
        statusCls = 'is-ok';
        statusTxt = 'Fait ! Passage au suivant…';
      } else if (!activeCardEl) {
        statusCls = 'is-miss';
        statusTxt = item.page ? `Va page ${item.page} ou défile pour trouver ce suspect.` : 'Défile pour trouver ce suspect.';
      } else if (item.clueNum != null && clueIsOn) {
        statusCls = 'is-ok';
        statusTxt = `Indice ${item.clueNum} sélectionné — clique sur le suspect.`;
      } else if (item.clueNum != null) {
        statusCls = 'is-found';
        statusTxt = activeSiteClueNum != null
          ? `Actuel sur le site : Indice ${activeSiteClueNum} — active l’Indice ${item.clueNum}.`
          : `Active l’Indice ${item.clueNum} puis clique sur le suspect.`;
      } else {
        statusCls = 'is-found';
        statusTxt = 'Clique sur ce suspect pour passer au suivant.';
      }

      bodyHtml = `
        <div class="__eqt_card">
          <div class="__eqt_sus_top">
            <span class="__eqt_order">Suspect ${idx + 1} sur ${tot}</span>
            ${item.page ? `<span class="__eqt_page">Page ${esc(item.page)}</span>` : ''}
          </div>
          <div class="__eqt_sus_name">${esc(item.nom || ('Suspect #' + (idx + 1)))}</div>
          ${item.extra ? `<div class="__eqt_sus_extra">${esc(item.extra)}</div>` : ''}
          <div class="__eqt_color_box">
            <div class="__eqt_clue_num" style="background:${esc(badgeBg)};color:${esc(badgeFg)}">${item.clueNum != null ? `I${item.clueNum}` : '•'}</div>
            <div class="__eqt_color_meta">
              <div class="__eqt_color_name">${item.clueNum != null ? `Indice ${item.clueNum}` : 'Surlignage libre'}</div>
              ${item.clueText ? `<div class="__eqt_color_clue" title="${esc(item.clueText)}">${esc(item.clueText)}</div>` : ''}
            </div>
          </div>
          <div class="__eqt_status ${statusCls}">
            <span>${esc(statusTxt)}</span>
          </div>
        </div>
        <div class="__eqt_btns">
          <button class="__eqt_btn" id="__eqt_prev" ${idx <= 0 ? 'disabled' : ''}>◀</button>
          <button class="__eqt_btn" id="__eqt_focus">Centrer</button>
          <button class="__eqt_btn" id="__eqt_skip">Passer ▶</button>
        </div>
        <div class="__eqt_foot">
          <button class="__eqt_link" id="__eqt_copy">Copier</button>
          <button class="__eqt_link" id="__eqt_list_btn">${showList ? 'Fermer liste' : 'Liste'}</button>
          <button class="__eqt_link" id="__eqt_reset">Réinit.</button>
          <button class="__eqt_link bad" id="__eqt_quit">Arrêter</button>
        </div>
      `;
    }

    if (showList) {
      const done = doneSetOf();
      bodyHtml += `<div class="__eqt_list">${session.items.map((it, i) => {
        const sc = it.clueNum != null ? siteClues.get(it.clueNum) : null;
        const pBg = sc && sc.siteHex ? sc.siteHex : '';
        return `
        <div class="__eqt_row ${done.has(it.key) ? 'is-done' : ''}" data-idx="${i}">
          <span class="__eqt_clue_pill" ${pBg ? `style="background:${esc(pBg)};color:${contrastTextOn(parseCssColor(pBg))};border-color:rgba(255,255,255,0.45)"` : ''}>${it.clueNum != null ? `I${it.clueNum}` : '•'}</span>
          <span class="__eqt_row_name">${i + 1}. ${esc(it.nom || it.key)}</span>
          <span>${done.has(it.key) ? '✓' : (i === session.currentIdx && stage === 'tracing' ? '●' : '')}</span>
        </div>
      `;
      }).join('')}</div>`;
    }

    el.innerHTML = hdHtml + `<div class="__eqt_body">${bodyHtml}</div>`;
    const hd = el.querySelector('.__eqt_hd');
    if (hd) makeDraggable(el, hd);

    const sndBtn = el.querySelector('#__eqt_snd');
    if (sndBtn) sndBtn.onclick = () => { session.soundOn = session.soundOn === false; saveSession(); renderHud(); };
    const minBtn = el.querySelector('#__eqt_min');
    if (minBtn) minBtn.onclick = () => { minimized = !minimized; renderHud(); };
    const hideBtn = el.querySelector('#__eqt_hide');
    if (hideBtn) hideBtn.onclick = () => { hiddenToFab = true; renderHud(); };

    const enterBtn = el.querySelector('#__eqt_enter');
    if (enterBtn) enterBtn.onclick = () => {
      discoverSiteClues(true);
      const next = firstUndoneIdx(session.currentIdx || 0);
      if (next === -1) stage = 'done';
      else { session.currentIdx = next; stage = 'tracing'; lastAutoSelectKey = ''; }
      saveSession();
      scanTick();
      scrollToActiveCard(true);
      renderHud();
    };

    const prevBtn = el.querySelector('#__eqt_prev');
    if (prevBtn) prevBtn.onclick = () => {
      if (session.currentIdx > 0) {
        session.currentIdx--;
        lastAutoSelectKey = '';
        saveSession();
        scanTick();
        scrollToActiveCard(true);
        renderHud();
      }
    };

    const focusBtn = el.querySelector('#__eqt_focus');
    if (focusBtn) focusBtn.onclick = () => { scanTick(); scrollToActiveCard(false); renderHud(); };

    const skipBtn = el.querySelector('#__eqt_skip');
    if (skipBtn) skipBtn.onclick = () => {
      session.currentIdx = session.currentIdx + 1 < session.items.length ? session.currentIdx + 1 : 0;
      lastAutoSelectKey = '';
      saveSession();
      scanTick();
      scrollToActiveCard(true);
      renderHud();
    };

    const copyBtn = el.querySelector('#__eqt_copy');
    if (copyBtn) copyBtn.onclick = async () => {
      const it = session.items[session.currentIdx];
      if (!it || !it.nom) return;
      try { await navigator.clipboard.writeText(it.nom); } catch (_) { }
      copyBtn.textContent = 'Copié ✓';
      setTimeout(() => { if (copyBtn.isConnected) copyBtn.textContent = 'Copier'; }, 1000);
    };

    const listBtn = el.querySelector('#__eqt_list_btn');
    if (listBtn) listBtn.onclick = () => { showList = !showList; renderHud(); };

    const resetBtn = el.querySelector('#__eqt_reset');
    if (resetBtn) resetBtn.onclick = async () => {
      session.doneIds = [];
      session.currentIdx = 0;
      session.active = true;
      lastAutoSelectKey = '';
      stage = looksInsideInvestigation(queryCandidateCards()) ? 'tracing' : 'waiting_entry';
      await saveSession();
      scanTick();
      renderHud();
    };

    const closeAll = async () => {
      session.active = false;
      await saveSession();
      session = null;
      activeCardEl = null;
      document.querySelectorAll('#__eq_tracer, #__eq_trace_fab, #__eq_trace_ring').forEach(x => x.remove());
      hudEl = null; fabEl = null; ringEl = null;
    };
    const quitBtn = el.querySelector('#__eqt_quit');
    if (quitBtn) quitBtn.onclick = closeAll;
    const closeDoneBtn = el.querySelector('#__eqt_close_done');
    if (closeDoneBtn) closeDoneBtn.onclick = closeAll;

    el.querySelectorAll('.__eqt_row[data-idx]').forEach(row => {
      row.onclick = () => {
        const i = parseInt(row.dataset.idx, 10);
        if (!Number.isNaN(i) && i >= 0 && i < session.items.length) {
          session.currentIdx = i;
          lastAutoSelectKey = '';
          stage = 'tracing';
          showList = false;
          saveSession();
          scanTick();
          scrollToActiveCard(true);
          renderHud();
        }
      };
    });

    updateRingPosition();
  }

  /* ================= OBSERVATION LÉGÈRE ================= */
  function startWatching() {
    if (!mo) {
      let mutTimer = null;
      mo = new MutationObserver(muts => {
        if (!isAlive()) { teardown(); return; }
        if (!session || advancingTimer) return;
        if (!muts.some(m => !isOwnEl(m.target))) return;
        if (mutTimer) clearTimeout(mutTimer);
        mutTimer = setTimeout(() => { mutTimer = null; scanTick(); }, 280);
      });
      mo.observe(document.body, { subtree: true, childList: true });
    }
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (!isAlive()) { teardown(); return; }
        if (!session) return;
        scanTick();
      }, 950);
    }
  }

  const onScrollOrResize = () => {
    if (!isAlive()) { teardown(); return; }
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; updateRingPosition(); });
  };
  window.addEventListener('scroll', onScrollOrResize, true);
  window.addEventListener('resize', onScrollOrResize);

  async function loadAndStart(traceId = null) {
    if (!isAlive()) return false;
    const res = await storageGet([STORE_ACTIVE, STORE_SESSIONS]);
    const map = (res && res[STORE_SESSIONS]) || {};
    const id = traceId || (res && res[STORE_ACTIVE]);
    if (!id || !map[id]) return false;
    const s = map[id];
    if (!s || !s.active || !Array.isArray(s.items) || !s.items.length) return false;

    session = s;
    hiddenToFab = false;
    minimized = false;
    showList = false;
    lastAutoSelectKey = '';
    discoverSiteClues(true);
    const next = firstUndoneIdx(session.currentIdx || 0);
    if (next === -1) stage = 'done';
    else {
      session.currentIdx = next;
      stage = looksInsideInvestigation(queryCandidateCards()) ? 'tracing' : 'waiting_entry';
    }
    const scanPanel = document.getElementById('__eq_panel');
    if (scanPanel) scanPanel.style.display = 'none';
    const scanFab = document.getElementById('__eq_fab');
    if (scanFab) scanFab.style.display = 'none';

    startWatching();
    scanTick();
    renderHud();
    return true;
  }

  const onRuntimeMsg = (msg, _sender, sendResponse) => {
    if (!isAlive() || !msg) return;
    if (msg.type === 'START_TRACER') {
      loadAndStart(msg.traceId || null).then(ok => sendResponse({ ok }));
      return true;
    }
    if (msg.type === 'TOGGLE_TRACER') {
      if (!session) loadAndStart(null).then(ok => sendResponse({ ok }));
      else { hiddenToFab = !hiddenToFab; renderHud(); sendResponse({ ok: true }); }
      return true;
    }
  };
  try { chrome.runtime.onMessage.addListener(onRuntimeMsg); } catch (_) { }

  function teardown() {
    if (tornDown) return;
    tornDown = true;
    if (advancingTimer) { clearTimeout(advancingTimer); advancingTimer = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (mo) { try { mo.disconnect(); } catch (_) { } mo = null; }
    document.removeEventListener('click', onDocumentClick, true);
    document.removeEventListener(KILL_EVENT, onKillEvent);
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize);
    try { chrome.runtime.onMessage.removeListener(onRuntimeMsg); } catch (_) { }
    if (document.documentElement.dataset.eqTracerInst === INST_ID) {
      if (hudEl) { hudEl.remove(); hudEl = null; }
      if (fabEl) { fabEl.remove(); fabEl = null; }
      if (ringEl) { ringEl.remove(); ringEl = null; }
    }
  }

  const onKillEvent = e => {
    if (e && e.detail && e.detail !== INST_ID) teardown();
  };
  document.addEventListener(KILL_EVENT, onKillEvent);
  window.__EQ_TRACER_TEARDOWN__ = teardown;

  loadAndStart(null);
})();
