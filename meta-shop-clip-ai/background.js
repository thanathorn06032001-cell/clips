// META SHOP CLIP AI — service worker: side panel, product database writes, daily best-seller collection.
/* global MSCProductDB, MSCProducts */
importScripts('lib/products.js', 'lib/productdb.js');

const DEF_MARKET = 'https://affiliate.tiktok.com/product/marketplace?shop_region=TH';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function panelBehavior() { chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}); }
chrome.runtime.onInstalled.addListener(() => { panelBehavior(); setupAlarm(); });
chrome.runtime.onStartup.addListener(() => { panelBehavior(); setupAlarm(); });

async function stat(patch) {
  const { mscProdStat = {} } = await chrome.storage.local.get('mscProdStat');
  const s = Object.assign(mscProdStat, patch);
  await chrome.storage.local.set({ mscProdStat: s });
  return s;
}
function notifyPanel(msg) { chrome.runtime.sendMessage(Object.assign({ ns: 'msc-prod' }, msg)).catch(() => {}); }

async function saveProducts(products, source) {
  const r = await MSCProductDB.putMany(products, source);
  const day = MSCProducts.dayKey();
  const { mscProdStat = {} } = await chrome.storage.local.get('mscProdStat');
  const seen = mscProdStat.day === day ? mscProdStat.seenToday || 0 : 0;
  await stat({ day, lastAt: Date.now(), seenToday: seen + products.length });
  notifyPanel({ cmd: 'updated', added: r.added, updated: r.updated, n: products.length });
  return r;
}

// ---- collection run: open the marketplace page, scroll so it loads more products, also read cards from the DOM ----
function pageScroll() {
  const els = [document.scrollingElement, ...document.querySelectorAll('div,main,section')]
    .filter(e => e && e.scrollHeight > e.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(e).overflowY + (e === document.scrollingElement ? 'auto' : '')))
    .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)
    .slice(0, 3);
  for (const e of els) e.scrollTop = e.scrollHeight;
  window.scrollTo(0, document.body.scrollHeight);
  const more = [...document.querySelectorAll('button,[role="button"],a')].find(b => /^(ดูเพิ่มเติม|โหลดเพิ่ม|ดูเพิ่ม|Load more|View more|Show more|See more)$/i.test((b.innerText || '').trim()));
  if (more) more.click();
  return document.body.innerText.length;
}
let RUN = null;
async function collect({ url, scrolls = 12, active = true, source = 'market' } = {}) {
  if (RUN) return { ok: false, error: 'BUSY' };
  RUN = { stop: false };
  const before = (await MSCProductDB.all()).length;
  let tab;
  try {
    notifyPanel({ cmd: 'collect', state: 'open' });
    tab = await chrome.tabs.create({ url: url || DEF_MARKET, active });
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) { const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; await sleep(500); }
    const t = await chrome.tabs.get(tab.id);
    if (/login|signin|passport|verify/i.test(t.url || '')) {
      await stat({ lastError: 'LOGIN', lastErrorAt: Date.now() });
      notifyPanel({ cmd: 'collect', state: 'login' });
      RUN = null;
      return { ok: false, error: 'LOGIN', keepTab: true };
    }
    await chrome.tabs.sendMessage(tab.id, { ns: 'msc-cap', cmd: 'arm' }).catch(() => {});
    await sleep(3500);
    for (let k = 0; k < scrolls && !RUN.stop; k++) {
      notifyPanel({ cmd: 'collect', state: 'scroll', k: k + 1, of: scrolls });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageScroll }).catch(() => {});
      await sleep(2200);
      try {
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: MSCProducts.scrapeProductCards });
        const cards = MSCProducts.fromCards(r && r.result);
        if (cards.length) await saveProducts(cards, 'dom');
      } catch (e) { /* page navigated */ }
    }
    await sleep(1500);
    const after = (await MSCProductDB.all()).length;
    await stat({ lastRun: Date.now(), lastRunNew: after - before, lastError: '' });
    notifyPanel({ cmd: 'collect', state: 'done', added: after - before });
    return { ok: true, added: after - before };
  } catch (e) {
    notifyPanel({ cmd: 'collect', state: 'error', error: String(e.message || e) });
    return { ok: false, error: String(e.message || e) };
  } finally {
    if (tab && RUN && !RUN.keepTab) chrome.tabs.remove(tab.id).catch(() => {});
    RUN = null;
  }
}

// ---- daily alarm ----
async function setupAlarm() {
  const { msc } = await chrome.storage.local.get('msc');
  const auto = msc && msc.market && msc.market.auto;
  await chrome.alarms.clear('msc-daily');
  if (!auto) return;
  const [h, m] = String(msc.market.time || '09:00').split(':').map(Number);
  const next = new Date();
  next.setHours(h || 0, m || 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  chrome.alarms.create('msc-daily', { when: next.getTime(), periodInMinutes: 1440 });
}
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'msc-daily') return;
  const { msc } = await chrome.storage.local.get('msc');
  const mk = (msc && msc.market) || {};
  collect({ url: mk.url, scrolls: Number(mk.scrolls) || 12, active: false, source: 'auto' });
});

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (!msg || msg.ns !== 'msc-prod') return;
  if (msg.cmd === 'captured') {
    saveProducts(msg.products || [], sender.tab ? 'page' : 'panel').then(r => respond(Object.assign({ ok: true }, r)), e => respond({ ok: false, error: String(e) }));
    return true;
  }
  if (msg.cmd === 'runCollect') { collect(msg.opts || {}).then(respond); return true; }
  if (msg.cmd === 'stopCollect') { if (RUN) RUN.stop = true; respond({ ok: true }); return; }
  if (msg.cmd === 'alarm') { setupAlarm().then(() => respond({ ok: true })); return true; }
});
