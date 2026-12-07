// META SHOP CLIP AI — relays products found on TikTok Shop pages to the extension's database.
(() => {
  if (window.__MSC_CAPI) return;
  window.__MSC_CAPI = true;
  // Only shop pages count, so ordinary video feeds do not fill the database with random items.
  const SHOP_PAGE = () => /^(affiliate|shop|seller|partner|creator)[\w-]*\./i.test(location.hostname) ||
    /tiktokstudio|\/shop|\/product|showcase|affiliate|marketplace|creator-center/i.test(location.pathname + location.search) ||
    !!window.__MSC_ARMED;
  let buf = [];
  let t = 0;
  const flush = () => {
    t = 0;
    if (!buf.length) return;
    const products = buf; buf = [];
    try { chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'captured', products, url: location.href }); } catch (e) { /* extension reloaded */ }
  };
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__msc !== 'products') return;
    if (!SHOP_PAGE()) return;
    buf.push(...e.data.products);
    if (!t) t = setTimeout(flush, 1200);
  });
  chrome.runtime.onMessage.addListener((msg, s, respond) => {
    if (!msg || msg.ns !== 'msc-cap') return;
    if (msg.cmd === 'arm') { window.__MSC_ARMED = true; respond({ ok: true }); }
    if (msg.cmd === 'ping') respond({ ok: true, shop: SHOP_PAGE() });
  });
})();
