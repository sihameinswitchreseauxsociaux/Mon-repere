/* Service Worker — Scanner Enquêtes */
const DEFAULT_SITE = 'https://leclubdesenqueteurs.com/n';
const CHUNK_LEN = 2 * 1024 * 1024; // 2 MiB max par message (loin sous la limite IPC Chrome)
const pendingTransfers = new Map();

async function injectSiteScanner(tabId) {
  try { await chrome.scripting.insertCSS({ target: { tabId }, files: ['scanner.css'] }); } catch (_) { }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['scanner.js'] });
}

async function injectSiteTracer(tabId) {
  try { await chrome.scripting.insertCSS({ target: { tabId }, files: ['tracer.css'] }); } catch (_) { }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['tracer.js'] });
}

async function reinjectOpenTabs() {
  try {
    const siteTabs = await chrome.tabs.query({ url: 'https://leclubdesenqueteurs.com/*' });
    for (const t of siteTabs) {
      if (t && t.id && !t.discarded) {
        injectSiteScanner(t.id).catch(() => {});
        injectSiteTracer(t.id).catch(() => {});
      }
    }
    const allTabs = await chrome.tabs.query({});
    for (const t of allTabs) {
      if (!t || !t.id || t.discarded) continue;
      const u = t.url || '';
      if (!/^https?:/i.test(u) || /^https:\/\/([^/]+\.)?leclubdesenqueteurs\.com\//i.test(u)) continue;
      chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ['app-bridge.js'] }).catch(() => {});
    }
  } catch (_) { }
}

chrome.runtime.onInstalled.addListener(() => {
  reinjectOpenTabs();
});

chrome.action.onClicked.addListener(async (tab) => {
  if (tab && tab.url && /^https:\/\/([^/]+\.)?leclubdesenqueteurs\.com\//i.test(tab.url)) {
    const tr = await chrome.storage.local.get(['eqActiveTraceId']).catch(() => ({}));
    if (tr && tr.eqActiveTraceId) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_TRACER' });
        return;
      } catch (_) {
        try {
          await injectSiteTracer(tab.id);
          await chrome.tabs.sendMessage(tab.id, { type: 'START_TRACER', traceId: tr.eqActiveTraceId });
          return;
        } catch (_2) { }
      }
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_SCANNER' });
    } catch (_) {
      try {
        await injectSiteScanner(tab.id);
        await chrome.tabs.sendMessage(tab.id, { type: 'START_SCANNER' });
      } catch (_2) {
        await chrome.storage.local.set({ pendingAutoStart: true });
        await chrome.tabs.reload(tab.id);
      }
    }
    return;
  }
  await chrome.storage.local.set({ pendingAutoStart: true });
  await chrome.tabs.create({ url: DEFAULT_SITE, active: true });
});

async function fetchAsDataUrl(url) {
  let resp = null;
  try {
    resp = await fetch(url, { credentials: 'include' });
  } catch (_) { resp = null; }
  if (!resp || !resp.ok) {
    resp = await fetch(url, { credentials: 'omit' });
  }
  if (!resp.ok) throw new Error('HTTP ' + resp.status);
  const blob = await resp.blob();
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const mime = blob.type || 'application/octet-stream';
  return `data:${mime};base64,${btoa(bin)}`;
}

async function clearStoredPendingImport() {
  try {
    const cur = await chrome.storage.local.get(['pendingImportMeta', 'pendingImportPayload']);
    const rm = ['pendingImportMeta', 'pendingImportPayload'];
    if (cur && cur.pendingImportMeta && cur.pendingImportMeta.total > 0) {
      for (let i = 0; i < cur.pendingImportMeta.total; i++) rm.push('pendingImportChunk_' + i);
    }
    await chrome.storage.local.remove(rm);
  } catch (_) { }
}

function pingAppTab(tabId, opts, timeoutMs = 450) {
  return new Promise(resolve => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) { done = true; resolve(null); }
    }, timeoutMs);
    const finish = res => {
      void chrome.runtime.lastError;
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(res && res.ok ? res : null);
    };
    try {
      if (opts && typeof opts.frameId === 'number') {
        chrome.tabs.sendMessage(tabId, { type: 'PING_APP_BRIDGE' }, { frameId: opts.frameId }, finish);
      } else {
        chrome.tabs.sendMessage(tabId, { type: 'PING_APP_BRIDGE' }, finish);
      }
    } catch (_) {
      finish(null);
    }
  });
}

async function findLiveAppTarget(stored) {
  const appUrl = stored.appUrl || '';
  const savedTabId = stored.appTabId;
  const savedFrameId = typeof stored.appFrameId === 'number' ? stored.appFrameId : null;
  const checkedTabIds = new Set();

  if (savedTabId) {
    checkedTabIds.add(savedTabId);
    try {
      const t = await chrome.tabs.get(savedTabId);
      if (t && t.id && !t.discarded) {
        if (savedFrameId !== null) {
          const r1 = await pingAppTab(t.id, { frameId: savedFrameId });
          if (r1) return { tab: t, sendOpts: { frameId: savedFrameId }, appUrl: r1.appUrl || appUrl };
        }
        const r2 = await pingAppTab(t.id, undefined);
        if (r2) return { tab: t, sendOpts: undefined, appUrl: r2.appUrl || appUrl };
      }
    } catch (_) { }
  }

  if (appUrl) {
    try {
      const originPrefix = new URL(appUrl).origin + '/*';
      const originTabs = await chrome.tabs.query({ url: originPrefix });
      for (const t of originTabs) {
        if (!t || !t.id || t.discarded || checkedTabIds.has(t.id)) continue;
        checkedTabIds.add(t.id);
        const r = await pingAppTab(t.id, undefined);
        if (r) return { tab: t, sendOpts: undefined, appUrl: r.appUrl || appUrl };
      }
    } catch (_) { }
  }

  try {
    const allTabs = await chrome.tabs.query({});
    const candidates = allTabs.filter(t =>
      t && t.id && !t.discarded && !checkedTabIds.has(t.id) &&
      /^https?:/i.test(t.url || '') &&
      !/^https:\/\/([^/]+\.)?leclubdesenqueteurs\.com\//i.test(t.url || '')
    );
    if (candidates.length) {
      const results = await Promise.all(candidates.map(async t => ({ tab: t, res: await pingAppTab(t.id, undefined, 500) })));
      const hit = results.find(x => x.res);
      if (hit) return { tab: hit.tab, sendOpts: undefined, appUrl: hit.res.appUrl || appUrl };
    }
  } catch (_) { }

  return null;
}

async function deliverJsonToApp(jsonStr) {
  const stored = await chrome.storage.local.get(['appUrl', 'appTabId', 'appFrameId']);
  const total = Math.max(1, Math.ceil(jsonStr.length / CHUNK_LEN));
  const target = await findLiveAppTarget(stored);
  const targetAppUrl = (target && target.appUrl) || stored.appUrl || '';

  if (target && target.tab) {
    try {
      const sendOpts = target.sendOpts;
      const transferId = 'dlv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const startRes = await chrome.tabs.sendMessage(target.tab.id, { type: 'DELIVER_SCAN_START', transferId, total }, sendOpts);
      if (!startRes || !startRes.ok) throw new Error('DELIVER_SCAN_START failed');
      for (let i = 0; i < total; i++) {
        const chunk = jsonStr.slice(i * CHUNK_LEN, (i + 1) * CHUNK_LEN);
        const cRes = await chrome.tabs.sendMessage(target.tab.id, { type: 'DELIVER_SCAN_CHUNK', transferId, index: i, chunk }, sendOpts);
        if (!cRes || !cRes.ok) throw new Error('DELIVER_SCAN_CHUNK failed');
      }
      const res = await chrome.tabs.sendMessage(target.tab.id, { type: 'DELIVER_SCAN_END', transferId }, sendOpts);
      if (res && res.ok) {
        await chrome.storage.local.set({ appTabId: target.tab.id, appUrl: targetAppUrl }).catch(() => {});
        await chrome.tabs.update(target.tab.id, { active: true }).catch(() => {});
        if (target.tab.windowId != null) {
          await chrome.windows.update(target.tab.windowId, { focused: true }).catch(() => {});
        }
        return { ok: true, mode: 'tab' };
      }
    } catch (_) { }
  }

  if (targetAppUrl) {
    await clearStoredPendingImport();
    const id = 'sto_' + Date.now();
    for (let i = 0; i < total; i++) {
      await chrome.storage.local.set({ ['pendingImportChunk_' + i]: jsonStr.slice(i * CHUNK_LEN, (i + 1) * CHUNK_LEN) });
    }
    await chrome.storage.local.set({ pendingImportMeta: { id, total } });
    await chrome.tabs.create({ url: targetAppUrl, active: true });
    return { ok: true, mode: 'new_tab' };
  }
  return { ok: false, error: 'URL de l’application inconnue : ouvre l’application Enquêtes ou télécharge le fichier HTML/JSON ci-dessous.' };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'SET_APP_ORIGIN') {
    const patch = { appUrl: msg.appUrl || '' };
    if (sender.tab && sender.tab.id) patch.appTabId = sender.tab.id;
    if (typeof sender.frameId === 'number') patch.appFrameId = sender.frameId;
    chrome.storage.local.set(patch).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'OPEN_SITE_AND_SCAN') {
    const patch = { pendingAutoStart: true };
    if (msg.appUrl) patch.appUrl = msg.appUrl;
    if (sender.tab && sender.tab.id) patch.appTabId = sender.tab.id;
    if (typeof sender.frameId === 'number') patch.appFrameId = sender.frameId;
    chrome.storage.local.set(patch).then(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://leclubdesenqueteurs.com/*' });
      if (tabs.length) {
        const t = tabs[0];
        await chrome.tabs.update(t.id, { active: true });
        if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
        try {
          await chrome.tabs.sendMessage(t.id, { type: 'START_SCANNER' });
        } catch (_) {
          try {
            await injectSiteScanner(t.id);
            await chrome.tabs.sendMessage(t.id, { type: 'START_SCANNER' });
          } catch (_2) {
            await chrome.tabs.reload(t.id);
          }
        }
      } else {
        await chrome.tabs.create({ url: DEFAULT_SITE, active: true });
      }
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === 'START_HIGHLIGHT_TRACE') {
    const p = msg.payload || {};
    const traceId = String(p.traceId || '');
    const items = Array.isArray(p.items) ? p.items : [];
    if (!traceId || !items.length) {
      sendResponse({ ok: false, error: 'Aucun suspect surligné à reporter.' });
      return true;
    }
    const patch = {};
    if (msg.appUrl) patch.appUrl = msg.appUrl;
    if (sender.tab && sender.tab.id) patch.appTabId = sender.tab.id;
    if (typeof sender.frameId === 'number') patch.appFrameId = sender.frameId;

    chrome.storage.local.get(['eqTraceSessions']).then(async res => {
      const sessions = (res && res.eqTraceSessions) || {};
      const prev = sessions[traceId] || {};
      const validKeys = new Set(items.map(it => it.key));
      const keptDone = Array.isArray(prev.doneIds) ? prev.doneIds.filter(k => validKeys.has(k)) : [];
      const doneSet = new Set(keptDone);
      let startIdx = 0;
      if (typeof prev.currentIdx === 'number' && prev.currentIdx >= 0 && prev.currentIdx < items.length && !doneSet.has(items[prev.currentIdx].key)) {
        startIdx = prev.currentIdx;
      } else {
        const firstUndone = items.findIndex(it => !doneSet.has(it.key));
        startIdx = firstUndone >= 0 ? firstUndone : 0;
      }
      const nextSession = {
        traceId,
        title: p.title || prev.title || 'Enquête',
        officialUrl: p.officialUrl || prev.officialUrl || DEFAULT_SITE,
        cardSel: p.cardSel || prev.cardSel || '.guest',
        clues: Array.isArray(p.clues) ? p.clues : (prev.clues || []),
        items,
        doneIds: keptDone,
        currentIdx: startIdx,
        learnedClues: prev.learnedClues || {},
        learnedColors: prev.learnedColors || {},
        soundOn: prev.soundOn !== false,
        active: true,
        updatedAt: Date.now()
      };
      sessions[traceId] = nextSession;
      patch.eqTraceSessions = sessions;
      patch.eqActiveTraceId = traceId;
      await chrome.storage.local.set(patch);

      let targetUrl = DEFAULT_SITE;
      if (nextSession.officialUrl && /^https?:\/\//i.test(nextSession.officialUrl)) {
        targetUrl = nextSession.officialUrl;
      }
      const isClubUrl = /^https:\/\/([^/]+\.)?leclubdesenqueteurs\.com\//i.test(targetUrl);
      const queryUrl = isClubUrl ? 'https://leclubdesenqueteurs.com/*' : (new URL(targetUrl).origin + '/*');
      let tabs = [];
      try { tabs = await chrome.tabs.query({ url: queryUrl }); } catch (_) { }
      if (tabs.length) {
        const t = tabs[0];
        await chrome.tabs.update(t.id, { active: true });
        if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
        try {
          await chrome.tabs.sendMessage(t.id, { type: 'START_TRACER', traceId });
        } catch (_) {
          try {
            await injectSiteTracer(t.id);
            await chrome.tabs.sendMessage(t.id, { type: 'START_TRACER', traceId });
          } catch (_2) {
            await chrome.tabs.reload(t.id);
          }
        }
      } else {
        const created = await chrome.tabs.create({ url: targetUrl, active: true });
        if (created && created.id && !isClubUrl) {
          const onUpd = (tid, info) => {
            if (tid === created.id && info.status === 'complete') {
              chrome.tabs.onUpdated.removeListener(onUpd);
              injectSiteTracer(tid).catch(() => {});
            }
          };
          chrome.tabs.onUpdated.addListener(onUpd);
        }
      }
      sendResponse({ ok: true, resumedCount: keptDone.length });
    }).catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  let lastCaptureTs = 0;
  let captureQueue = Promise.resolve();
  function queuedCaptureVisibleTab(winId) {
    const run = async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const waitMs = Math.max(0, 600 - (Date.now() - lastCaptureTs));
        if (waitMs > 0) await new Promise(r => setTimeout(r, waitMs));
        try {
          lastCaptureTs = Date.now();
          return await chrome.tabs.captureVisibleTab(winId, { format: 'png' });
        } catch (err) {
          const em = String(err || '');
          if (/MAX_CAPTURE|quota|exceed/i.test(em) && attempt < 4) {
            await new Promise(r => setTimeout(r, 650 + attempt * 250));
            continue;
          }
          throw err;
        }
      }
    };
    const next = captureQueue.then(run, run);
    captureQueue = next.catch(() => {});
    return next;
  }

  if (msg.type === 'CAPTURE_VISIBLE_TAB') {
    const winId = sender.tab ? sender.tab.windowId : undefined;
    queuedCaptureVisibleTab(winId)
      .then(dataUrl => sendResponse({ ok: true, dataUrl }))
      .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === 'FETCH_DATA_URL') {
    fetchAsDataUrl(msg.url)
      .then(dataUrl => sendResponse({ ok: true, dataUrl }))
      .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === 'SCAN_CHUNK') {
    let rec = pendingTransfers.get(msg.transferId);
    if (!rec) {
      rec = { parts: new Array(msg.total || 1), received: 0, total: msg.total || 1 };
      pendingTransfers.set(msg.transferId, rec);
    }
    rec.parts[msg.index] = msg.chunk || '';
    rec.received++;
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'SCAN_COMMIT') {
    const rec = pendingTransfers.get(msg.transferId);
    pendingTransfers.delete(msg.transferId);
    if (!rec) {
      sendResponse({ ok: false, error: 'Transfert incomplet ou expiré.' });
      return true;
    }
    const fullJson = rec.parts.join('');
    deliverJsonToApp(fullJson)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg.type === 'SCAN_FINISHED') {
    const jsonStr = typeof msg.payloadJson === 'string'
      ? msg.payloadJson
      : JSON.stringify(msg.payload || {});
    deliverJsonToApp(jsonStr)
      .then(res => sendResponse(res))
      .catch(err => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});
