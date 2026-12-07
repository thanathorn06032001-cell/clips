// META SHOP CLIP AI v2 — "สินค้าขายดีวันนี้": the daily best-seller list from the user's own TikTok Shop pages.
/* global S, DEF, IMAGES, MSCStore, MSCProducts, MSCProductDB, $, $$, log, toast, save, esc, withBusy, normalizeImage, blobToDataUrl,
   renderThumbs, renderProduct, setClips, analyze, writeScripts, runClips, download, MAX_IMAGES, hasResults */
const X = MSCProducts;
let MK_ALL = [];
let MK_SHOW = 30;

const MK_FILTERS = ['q', 'sort', 'minPrice', 'maxPrice', 'minRate'];
const MK_SETTINGS = ['url', 'scrolls', 'time'];

async function initMarket() {
  $('#mf_sort').innerHTML = Object.entries(X.SORTS).map(([k, v]) => `<option value="${k}">${v.th}</option>`).join('');
  MK_FILTERS.forEach(k => {
    const el = $('#mf_' + k);
    el.value = S.market[k];
    el.addEventListener(k === 'q' ? 'input' : 'change', e => { S.market[k] = e.target.value; MK_SHOW = 30; save(); renderMarket(); });
  });
  $('#mf_onlyDay').checked = !!S.market.onlyDay;
  $('#mf_onlyDay').onchange = e => { S.market.onlyDay = e.target.checked; save(); renderMarket(); };
  MK_SETTINGS.forEach(k => {
    const el = $('#ms_' + k);
    el.value = S.market[k];
    el.addEventListener('change', e => { S.market[k] = e.target.value; save(); syncAlarm(); });
  });
  $('#ms_auto').checked = !!S.market.auto;
  $('#ms_auto').onchange = e => { S.market.auto = e.target.checked; save(); syncAlarm(); };
  $('#mkCollect').onclick = collectNow;
  $('#mkStop').onclick = () => chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'stopCollect' });
  $('#mkOpen').onclick = () => chrome.tabs.create({ url: S.market.url || DEF.market.url, active: true });
  $('#mkTab').onclick = e => withBusy(e.target, grabFromTab);
  $('#mkCsv').onclick = exportCsv;
  $('#mkMore').onclick = () => { MK_SHOW += 30; renderMarket(); };
  $('#mkClear').onclick = async () => {
    if (!confirm('ล้างฐานข้อมูลสินค้าทั้งหมด (รวมประวัติยอดขายรายวัน)?')) return;
    await MSCProductDB.clear(); await reloadMarket();
  };
  let t = 0;
  chrome.runtime.onMessage.addListener(msg => {
    if (!msg || msg.ns !== 'msc-prod') return;
    if (msg.cmd === 'updated') { clearTimeout(t); t = setTimeout(reloadMarket, 800); }
    if (msg.cmd === 'collect') collectState(msg);
  });
  await reloadMarket();
}
function syncAlarm() { setTimeout(() => chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'alarm' }).catch(() => {}), 600); }

async function reloadMarket() {
  MK_ALL = await MSCProductDB.all();
  renderMarket();
  const { mscProdStat: st = {} } = await chrome.storage.local.get('mscProdStat');
  const today = X.dayKey();
  const seenToday = MK_ALL.filter(r => r.lastSeen === today).length;
  const last = st.lastAt ? new Date(st.lastAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '-';
  $('#mkStat').textContent = `ฐานข้อมูล ${MK_ALL.length} สินค้า • อัปเดตวันนี้ ${seenToday} • ล่าสุด ${last}`;
  $('#mkEmpty').hidden = MK_ALL.length > 0;
}

function renderMarket() {
  const m = S.market;
  const list = X.rank(MK_ALL, { day: X.dayKey(), sort: m.sort, q: m.q, minPrice: m.minPrice, maxPrice: m.maxPrice, minRate: m.minRate, onlyDay: m.onlyDay });
  const box = $('#mkList');
  box.innerHTML = '';
  if (m.sort === 'gain' && MK_ALL.length && !list.some(r => r.gain != null)) {
    box.insertAdjacentHTML('beforeend', '<div class="hint">ยอดขายเพิ่มรายวันต้องมีข้อมูลอย่างน้อย 2 วัน — กด "อัปเดตวันนี้" ทุกวัน หรือเปิดอัปเดตอัตโนมัติ ระหว่างนี้เรียงตามยอดขายรวมให้ก่อน</div>');
  }
  list.slice(0, MK_SHOW).forEach((r, k) => {
    const d = document.createElement('div');
    d.className = 'pcard' + (S.product.dbId === r.id ? ' picked' : '');
    const disc = X.discountPct(r);
    d.innerHTML = `
      <div class="pimg"><img src="${esc(r.images[0])}" loading="lazy" referrerpolicy="no-referrer" alt=""><span class="rk">${k + 1}</span></div>
      <div class="pinfo">
        <div class="pt" title="${esc(r.title)}">${esc(r.title)}</div>
        <div class="pm"><b class="pp">${r.price != null ? X.fmtPrice(r.price) : '-'}</b>${r.origPrice ? ` <s>${X.fmtPrice(r.origPrice)}</s>` : ''}${disc ? ` <span class="off">-${disc}%</span>` : ''}
          · 🔥 ${X.fmtCount(r.sold)}${r.gain != null ? ` <span class="up">+${X.fmtCount(r.gain)} วันนี้</span>` : ''}</div>
        <div class="pm">${r.commission != null ? `ค่าคอม <b>${r.commission}%</b>${r.earn != null ? ` ≈ ${X.fmtPrice(r.earn)}/ชิ้น` : ''}` : 'ค่าคอม -'}${r.rating ? ` · ⭐${r.rating}` : ''}${r.shop ? ` · ${esc(r.shop)}` : ''}</div>
        <div class="pa"><button class="primary sm make">🎬 ทำคลิปเลย</button><button class="ghost sm use">เลือกสินค้านี้</button><button class="ghost sm open" title="เปิดหน้าสินค้า">🔗</button></div>
      </div>`;
    d.querySelector('.make').onclick = e => withBusy(e.target, () => pickProduct(r, true));
    d.querySelector('.use').onclick = e => withBusy(e.target, () => pickProduct(r, false));
    d.querySelector('.open').onclick = () => chrome.tabs.create({ url: r.link, active: true });
    box.appendChild(d);
  });
  $('#mkMore').hidden = list.length <= MK_SHOW;
  $('#mkCount').textContent = list.length ? `แสดง ${Math.min(MK_SHOW, list.length)} จาก ${list.length}` : '';
}

function collectState(msg) {
  const el = $('#mkState');
  const busy = msg.state === 'open' || msg.state === 'scroll';
  $('#mkStop').hidden = !busy;
  $('#mkCollect').disabled = busy;
  el.textContent = {
    open: 'กำลังเปิดหน้าตลาดสินค้า…',
    scroll: `กำลังเลื่อนโหลดสินค้า ${msg.k}/${msg.of}…`,
    done: `อัปเดตเสร็จ เจอสินค้าใหม่ ${msg.added} รายการ`,
    login: 'ยังไม่ได้ล็อกอิน TikTok Shop — ล็อกอินในแท็บที่เปิดไว้ แล้วกดอัปเดตอีกครั้ง',
    error: 'ผิดพลาด: ' + (msg.error || '')
  }[msg.state] || '';
  if (msg.state === 'done' || msg.state === 'error' || msg.state === 'login') reloadMarket();
}
async function collectNow() {
  save();
  collectState({ state: 'open' });
  const r = await chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'runCollect', opts: { url: S.market.url || DEF.market.url, scrolls: Number(S.market.scrolls) || 12, active: true } });
  if (r && !r.ok && r.error === 'BUSY') toast('กำลังอัปเดตอยู่แล้ว', 'err');
  else if (r && r.ok && !r.added && !MK_ALL.length) toast('ยังไม่เจอสินค้า — ตรวจว่าลิงก์หน้าตลาดสินค้าในตั้งค่าถูกต้อง หรือเปิดหน้าสินค้าเองแล้วกด "เก็บจากแท็บนี้"', 'err');
}
// read products from whatever TikTok Shop page the user has open right now
async function grabFromTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) throw new Error('เปิดหน้า TikTok Shop ที่มีรายการสินค้าก่อน แล้วกดอีกครั้ง');
  await chrome.tabs.sendMessage(tab.id, { ns: 'msc-cap', cmd: 'arm' }).catch(() => {});
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: X.scrapeProductCards });
  const cards = X.fromCards(res && res.result);
  if (cards.length) await chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'captured', products: cards });
  await new Promise(r => setTimeout(r, 1500));
  await reloadMarket();
  toast(cards.length ? `เก็บจากหน้านี้ได้ ${cards.length} สินค้า (เลื่อนหน้าลงเพื่อโหลดเพิ่ม ระบบจะเก็บให้เอง)` : 'ไม่เจอการ์ดสินค้าในหน้านี้ — ถ้าหน้านี้โหลดรายการสินค้า ระบบจะเก็บจากข้อมูลเบื้องหลังให้เองเมื่อเลื่อนหน้า', cards.length ? 'ok' : '');
}
function exportCsv() {
  const m = S.market;
  const list = X.rank(MK_ALL, { day: X.dayKey(), sort: m.sort, q: m.q, minPrice: m.minPrice, maxPrice: m.maxPrice, minRate: m.minRate, onlyDay: m.onlyDay });
  const url = 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + X.toCsv(list));
  chrome.downloads.download({ url, filename: `MetaShopClip/bestsellers_${X.dayKey()}.csv`, conflictAction: 'uniquify' });
}

// ---- pick a product: fill steps 1-6 from the database record ----
// TikTok titles are long keyword lists; scripts need a name that can be said in a second or two
function shortName(title, max) {
  max = max || 24;
  const t = String(title || '').replace(/[【\[(].*?[】\])]/g, ' ').replace(/[|/,+]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp >= 8 ? cut.slice(0, sp) : t.slice(0, max)).trim();
}
async function loadRemoteImages(urls) {
  const out = [];
  for (const u of urls) {
    if (out.length >= Math.min(6, MAX_IMAGES)) break;
    try {
      const resp = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!resp.ok) continue;
      const b = await resp.blob();
      if (!b.type.startsWith('image/')) continue;
      out.push(await normalizeImage(await blobToDataUrl(b)));
    } catch (e) { log('โหลดรูปไม่ได้', u.slice(0, 80)); }
  }
  return out;
}
async function pickProduct(rec, auto) {
  if (hasResults() && !confirm('เปลี่ยนสินค้าจะล้างบทและคลิปที่ทำไว้ ต้องการต่อไหม?')) return;
  setOne('โหลดรูปและข้อมูลสินค้า…');
  const imgs = await loadRemoteImages(rec.images || []);
  if (!imgs.length) { setOne(''); throw new Error('โหลดรูปสินค้าไม่ได้ ลองกด 🔗 เปิดหน้าสินค้าแล้วใช้ปุ่มดึงรูปจากลิงก์ในขั้นที่ 1'); }
  const r = Object.assign({}, rec, { gain: X.dailyGain(rec, X.dayKey()) });
  S.product = Object.assign(JSON.parse(JSON.stringify(DEF.product)), {
    link: rec.link, name: shortName(rec.title),
    price: rec.origPrice ? `${rec.origPrice} บาท` : rec.price != null ? `${rec.price} บาท` : '',
    promoPrice: rec.origPrice && rec.price != null ? `${rec.price} บาท` : '',
    facts: X.factsFor(r), dbId: rec.id
  });
  S.tt.product = rec.id;
  $('#tt_product').value = rec.id;
  IMAGES.length = 0;
  IMAGES.push(...imgs);
  await MSCStore.set('images', IMAGES);
  await setClips([]);
  renderThumbs(); renderProduct(); renderMarket(); save();
  log('เลือกสินค้า:', rec.id, rec.title, imgs.length + ' รูป');
  if (!auto) { setOne(''); toast('ใส่ข้อมูลสินค้าแล้ว — ไปขั้นถัดไปได้เลย', 'ok'); $('#s1').scrollIntoView({ behavior: 'smooth' }); return; }
  await oneClick();
}
function setOne(msg) { const el = $('#oneStatus'); el.hidden = !msg; el.textContent = msg; }
// analyse → write scripts → make clips, in one go
async function oneClick() {
  STOP = false;
  const fast = !!S.make.fastScript;
  try {
    if (!fast) {
      setOne('1/3 Meta AI กำลังวิเคราะห์สินค้า…');
      try { await analyze(); } catch (e) { if (e.message === 'ABORTED') throw e; log('วิเคราะห์ไม่สำเร็จ ใช้ข้อมูลจากฐานข้อมูลแทน:', e.message); }
    }
    if (STOP) throw new Error('ABORTED');
    setOne(fast ? '1/2 เขียนบทสำเร็จรูป…' : '2/3 Meta AI กำลังเขียนบทและแคปชั่น…');
    await writeScripts(!fast);
    if (STOP) throw new Error('ABORTED');
    setOne((fast ? '2/2' : '3/3') + ' กำลังทำคลิป…');
    $('#s5').scrollIntoView({ behavior: 'smooth' });
    await runClips();
    setOne('');
    toast('เสร็จแล้ว! ตรวจคลิปในขั้นที่ 4 แล้วโพสต์ในขั้นที่ 6', 'ok');
  } catch (e) { setOne(''); throw e; }
}
