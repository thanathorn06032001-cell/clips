// META SHOP CLIP AI — runs in the TikTok Shop page's own JS world.
// Reads the JSON that the page itself loads (fetch / XHR) and hands any product objects
// to content/capture.js via window.postMessage. Nothing is sent anywhere else.
(() => {
  if (window.__MSC_CAP) return;
  window.__MSC_CAP = true;
  const X = window.MSCProducts;
  if (!X) return;
  const looksUseful = t => t && t.length > 200 && t.length < 8e6 && /"(product_?id|productId|item_id|title|product_name)"/.test(t);
  function handle(text, url) {
    if (!looksUseful(text)) return;
    let j;
    try { j = JSON.parse(text); } catch (e) { return; }
    let list;
    try { list = X.extractProducts(j); } catch (e) { return; }
    if (list.length) window.postMessage({ __msc: 'products', products: list, api: String(url || '').slice(0, 200) }, location.origin);
  }
  const ofetch = window.fetch;
  window.fetch = function (...args) {
    const p = ofetch.apply(this, args);
    p.then(r => {
      try {
        const ct = r.headers.get('content-type') || '';
        if (/json|text\/plain/.test(ct) || !ct) r.clone().text().then(t => handle(t, r.url)).catch(() => {});
      } catch (e) { /* ignore */ }
    }).catch(() => {});
    return p;
  };
  const oopen = XMLHttpRequest.prototype.open;
  const osend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u, ...rest) { this.__mscUrl = u; return oopen.call(this, m, u, ...rest); };
  XMLHttpRequest.prototype.send = function (...a) {
    this.addEventListener('load', () => {
      try {
        if (this.responseType === '' || this.responseType === 'text') handle(this.responseText, this.__mscUrl);
        else if (this.responseType === 'json' && this.response) handle(JSON.stringify(this.response), this.__mscUrl);
      } catch (e) { /* ignore */ }
    });
    return osend.apply(this, a);
  };
  // data embedded in the first HTML (SSR state)
  const scanInline = () => {
    for (const s of document.querySelectorAll('script[type="application/json"],script#__NEXT_DATA__,script#__UNIVERSAL_DATA_FOR_REHYDRATION__,script#RENDER_DATA')) {
      let t = s.textContent || '';
      if (s.id === 'RENDER_DATA') { try { t = decodeURIComponent(t); } catch (e) { /* keep */ } }
      handle(t, 'inline:' + (s.id || 'json'));
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scanInline);
  else scanInline();
})();
