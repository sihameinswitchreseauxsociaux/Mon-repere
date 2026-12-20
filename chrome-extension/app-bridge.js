/* Pont entre l'application Enquêtes et l'extension Chrome */
(() => {
  const looksLikeApp = () => Boolean(document.getElementById('home') && document.getElementById('reader'));
  if (!looksLikeApp()) return;

  const isCtxOk = () => {
    try { return !!(chrome.runtime && chrome.runtime.id); } catch (_) { return false; }
  };

  if (window.__EQ_APP_BRIDGE_CTX_OK__ && window.__EQ_APP_BRIDGE_CTX_OK__()) return;
  if (typeof window.__EQ_APP_BRIDGE_TEARDOWN__ === 'function') {
    try { window.__EQ_APP_BRIDGE_TEARDOWN__(); } catch (_) { }
  }

  let tornDown = false;
  const extVer = (isCtxOk() && chrome.runtime.getManifest && chrome.runtime.getManifest().version) || '';
  document.documentElement.dataset.enqueteScanner = '1';
  if (extVer) document.documentElement.dataset.enqueteScannerVer = extVer;

  const sendOrigin = () => {
    if (tornDown || !isCtxOk()) return;
    try {
      chrome.runtime.sendMessage({ type: 'SET_APP_ORIGIN', appUrl: location.origin + location.pathname }).catch(() => {});
    } catch (_) { }
  };
  sendOrigin();
  const onFocus = () => sendOrigin();
  const onVis = () => { if (!document.hidden) sendOrigin(); };
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVis);

  function forwardImport(payload, timeoutMs = 8000) {
    if (!payload) return Promise.resolve(false);
    return new Promise(resolve => {
      const importId = 'imp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      let done = false;
      let retryT = null;
      let endT = null;

      const finish = ok => {
        if (done) return;
        done = true;
        if (retryT) clearInterval(retryT);
        if (endT) clearTimeout(endT);
        window.removeEventListener('message', onMsg);
        resolve(ok);
      };

      const sendNow = () => {
        if (done || tornDown) return;
        window.postMessage({ type: 'ENQUETE_SCAN_IMPORT', importId, payload }, '*');
      };

      const onMsg = ev => {
        if (ev.source !== window || !ev.data) return;
        if (ev.data.type === 'ENQUETE_SCAN_IMPORT_ACK' && ev.data.importId === importId) {
          finish(true);
        } else if (ev.data.type === 'ENQUETE_APP_READY') {
          sendNow();
        }
      };

      window.addEventListener('message', onMsg);
      sendNow();
      retryT = setInterval(sendNow, 250);
      endT = setTimeout(() => finish(false), timeoutMs);
    });
  }

  if (isCtxOk()) {
    chrome.storage.local.get(['pendingImportMeta', 'pendingImportPayload'], async res => {
      if (tornDown || !isCtxOk()) return;
      if (res && res.pendingImportMeta && res.pendingImportMeta.total > 0) {
        const total = res.pendingImportMeta.total;
        const keys = [];
        for (let i = 0; i < total; i++) keys.push('pendingImportChunk_' + i);
        const chunks = await chrome.storage.local.get(keys);
        let full = '';
        for (let i = 0; i < total; i++) full += (chunks['pendingImportChunk_' + i] || '');
        await chrome.storage.local.remove(['pendingImportMeta', ...keys]);
        try {
          const payload = JSON.parse(full);
          await forwardImport(payload, 10000);
        } catch (err) { console.error(err); }
        return;
      }
      if (res && res.pendingImportPayload) {
        const p = res.pendingImportPayload;
        chrome.storage.local.remove(['pendingImportPayload']);
        await forwardImport(p, 10000);
      }
    });
  }

  const onWindowMsg = ev => {
    if (tornDown || ev.source !== window || !ev.data) return;
    if (ev.data.type === 'ENQUETE_SCANNER_OPEN_SITE') {
      if (!isCtxOk()) return;
      try {
        chrome.runtime.sendMessage({
          type: 'OPEN_SITE_AND_SCAN',
          appUrl: location.origin + location.pathname
        }).catch(() => {});
      } catch (_) { }
    } else if (ev.data.type === 'ENQUETE_START_HIGHLIGHT_TRACE' && ev.data.payload) {
      if (!isCtxOk()) return;
      try {
        chrome.runtime.sendMessage({
          type: 'START_HIGHLIGHT_TRACE',
          appUrl: location.origin + location.pathname,
          payload: ev.data.payload
        }).catch(() => {});
      } catch (_) { }
    }
  };
  window.addEventListener('message', onWindowMsg);

  const incomingTransfers = new Map();

  const onRuntimeMsg = (msg, _sender, sendResponse) => {
    if (tornDown || !msg || !msg.type) return;
    if (msg.type === 'PING_APP_BRIDGE') {
      sendResponse({ ok: true, appUrl: location.origin + location.pathname });
      return true;
    }
    if (msg.type === 'DELIVER_SCAN_START') {
      incomingTransfers.set(msg.transferId, new Array(msg.total || 1));
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === 'DELIVER_SCAN_CHUNK') {
      const arr = incomingTransfers.get(msg.transferId);
      if (arr) arr[msg.index] = msg.chunk || '';
      sendResponse({ ok: true });
      return true;
    }
    if (msg.type === 'DELIVER_SCAN_END') {
      const arr = incomingTransfers.get(msg.transferId);
      incomingTransfers.delete(msg.transferId);
      if (!arr) { sendResponse({ ok: false }); return true; }
      try {
        const payload = JSON.parse(arr.join(''));
        forwardImport(payload, 8000).then(ok => sendResponse({ ok }));
      } catch (err) {
        console.error(err);
        sendResponse({ ok: false });
      }
      return true;
    }
    if (msg.type === 'DELIVER_SCAN_TO_APP') {
      forwardImport(msg.payload, 8000).then(ok => sendResponse({ ok }));
      return true;
    }
  };
  chrome.runtime.onMessage.addListener(onRuntimeMsg);

  window.__EQ_APP_BRIDGE_CTX_OK__ = () => !tornDown && isCtxOk();
  window.__EQ_APP_BRIDGE_TEARDOWN__ = () => {
    tornDown = true;
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('message', onWindowMsg);
    try { chrome.runtime.onMessage.removeListener(onRuntimeMsg); } catch (_) { }
  };

  window.postMessage({ type: 'ENQUETE_EXT_READY', version: extVer }, '*');
})();
