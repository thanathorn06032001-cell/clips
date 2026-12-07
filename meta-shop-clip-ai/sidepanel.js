// META SHOP CLIP AI — side panel controller
/* global MSP, MSCStore */
const P = MSP;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const META_URLS = ['https://www.meta.ai/*', 'https://meta.ai/*'];

const DEF = {
  product: { link: '', name: '', type: '', use: '', features: [], audience: '', scene: '', scene_en: '', product_en: '', price: '', promoPrice: '', promo: '', facts: null, dbId: '' },
  settings: { cats: ['review', 'promo'], count: 3, seconds: 10, gender: 'female', age: 'a25', look: 'cute', tone: 'fun', sameChar: true },
  adv: { videoMode: 'auto', attachScene: '1', tImg: 180, tVid: 480, autoDl: '1', folder: 'MetaShopClip',
    newChatUrl: 'https://www.meta.ai/', ttUrl: 'https://www.tiktok.com/tiktokstudio/upload?from=webapp', selJson: '',
    elevenKey: '', elevenVoice: '', elevenModel: 'eleven_v3' },
  market: { url: 'https://affiliate.tiktok.com/product/marketplace?shop_region=TH', scrolls: 12, auto: false, time: '09:00',
    sort: 'hot', q: '', minPrice: '', maxPrice: '', minRate: '', onlyDay: false },
  make: { mode: 'real', theme: 'auto', voice: 'none', music: true, musicVol: 0.5, overlay: true, fastScript: false },
  tt: { when: 'now', start: '', gap: 120, product: '', auto: true },
  clips: [],
  res: {} // per clip: { scene, char, video, tt } status strings
};
let S = JSON.parse(JSON.stringify(DEF));
let IMAGES = []; // product images (data URLs)
const MEDIA = {}; // i -> { scene, char, video } data URLs
let STOP = false;
let BUSY = false;
const MAX_IMAGES = 8;

// ---------------- utils ----------------
function log(...a) {
  const line = `[${new Date().toLocaleTimeString('th-TH')}] ` + a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  const el = $('#log');
  el.textContent = (line + '\n' + el.textContent).slice(0, 30000);
  console.log('[MSC]', ...a);
}
let toastT = 0;
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast ' + type;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), type === 'err' ? 9000 : 4500);
}
let saveT = 0;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => chrome.storage.local.set({ msc: S }), 300);
}
const nn = i => String(i + 1).padStart(2, '0');
const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
function errText(code) {
  const m = {
    NO_INPUT: 'หาช่องพิมพ์ใน meta.ai ไม่เจอ (ล็อกอิน meta.ai แล้วหรือยัง?)',
    TYPE_FAILED: 'พิมพ์ข้อความลง meta.ai ไม่สำเร็จ',
    TIMEOUT: 'รอนานเกินกำหนด Meta AI ยังไม่ส่งผลกลับ',
    ABORTED: 'หยุดแล้ว',
    NO_UPLOAD_INPUT: 'ไม่เจอช่องอัปโหลดของ TikTok (ล็อกอิน TikTok แล้วหรือยัง?)',
    UPLOAD_NOT_STARTED: 'TikTok ไม่เริ่มอัปโหลด',
    NO_CAPTION_BOX: 'ไม่เจอช่องแคปชั่นของ TikTok'
  };
  const k = String(code || '').split(':')[0];
  return m[k] || String(code || 'เกิดข้อผิดพลาด');
}
function selOverride() {
  if (!S.adv.selJson.trim()) return undefined;
  try { return JSON.parse(S.adv.selJson); } catch (e) { log('selector JSON ไม่ถูกต้อง — ใช้ค่าเริ่มต้น'); return undefined; }
}
async function withBusy(btn, fn) {
  if (BUSY) { toast('กำลังทำงานอื่นอยู่ รอสักครู่', 'err'); return; }
  BUSY = true;
  const old = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ ' + old.replace(/^\S+\s/, ''); }
  try { await fn(); } catch (e) {
    log('ERROR', e.message || String(e));
    if (e.message !== 'ABORTED' && e.message !== 'หยุดแล้ว') toast(e.message || String(e), 'err');
  } finally {
    BUSY = false;
    if (btn) { btn.disabled = false; btn.textContent = old; }
  }
}

// ---------------- tabs & content scripts ----------------
function sendTab(tabId, msg, frameId) {
  return new Promise(res => {
    const opt = frameId != null ? { frameId } : {};
    chrome.tabs.sendMessage(tabId, msg, opt, r => {
      const e = chrome.runtime.lastError;
      res(e ? { ok: false, error: 'NO_CS:' + e.message } : r || { ok: false, error: 'NO_RESPONSE' });
    });
  });
}
async function waitComplete(tabId, ms = 45000) {
  await sleep(800);
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await chrome.tabs.get(tabId);
    if (t.status === 'complete') return t;
    await sleep(500);
  }
  return chrome.tabs.get(tabId);
}
async function ensureCS(tabId, file, ns, allFrames) {
  const r = await sendTab(tabId, { ns, cmd: 'ping' }, allFrames ? undefined : 0);
  if (r.ok) return;
  await chrome.scripting.executeScript({ target: { tabId, allFrames: !!allFrames }, files: [file] });
  await sleep(300);
}
async function metaTab() {
  const tabs = await chrome.tabs.query({ url: META_URLS });
  return tabs[0] || null;
}
async function newMetaChat() {
  const url = S.adv.newChatUrl || DEF.adv.newChatUrl;
  let t = await metaTab();
  if (!t) t = await chrome.tabs.create({ url, active: true });
  else await chrome.tabs.update(t.id, { url, active: true });
  await waitComplete(t.id);
  await ensureCS(t.id, 'content/meta.js', 'msc-meta');
  const r = await sendTab(t.id, { ns: 'msc-meta', cmd: 'ready', timeoutMs: 25000, sel: selOverride() }, 0);
  if (!r.ok || !r.ready) throw new Error(errText('NO_INPUT'));
  setDot(true);
  return t.id;
}
async function metaGen(opts) {
  if (STOP) throw new Error('ABORTED');
  const tabId = await newMetaChat();
  log('→ meta.ai', opts.expect, (opts.prompt || '').slice(0, 90) + '…');
  const r = await sendTab(tabId, Object.assign({ ns: 'msc-meta', cmd: 'gen', sel: selOverride() }, opts), 0);
  if (!r.ok) { const e = new Error(r.error === 'ABORTED' ? 'ABORTED' : errText(r.error)); e.text = r.text; throw e; }
  if (opts.images && opts.images.length && r.attached < opts.images.length) log(`⚠ แนบรูปได้ ${r.attached}/${opts.images.length}`);
  if (opts.expect !== 'text' && (!r.media || !r.media.length)) throw new Error('Meta AI ไม่ได้ส่งภาพ/วิดีโอกลับมา');
  return Object.assign({ tabId }, r);
}
async function toDataUrl(src, tabId) {
  if (src.startsWith('data:')) return src;
  if (!src.startsWith('blob:')) {
    try {
      const resp = await fetch(src, { credentials: 'omit' });
      if (resp.ok) return blobToDataUrl(await resp.blob());
    } catch (e) { log('fetch ตรงไม่ได้ ลองผ่านหน้าเว็บ', String(e)); }
  }
  const r = await sendTab(tabId, { ns: 'msc-meta', cmd: 'fetchMedia', src }, 0);
  if (!r.ok) throw new Error('ดึงไฟล์จาก meta.ai ไม่ได้');
  return r.dataUrl;
}
function extOf(dataUrl, kind) {
  const m = /^data:([^;]+)/.exec(dataUrl || '');
  const t = (m && m[1]) || '';
  if (t.includes('mp4')) return 'mp4';
  if (t.includes('webm')) return 'webm';
  if (t.includes('png')) return 'png';
  if (t.includes('webp')) return 'webp';
  return kind === 'video' ? 'mp4' : 'jpg';
}
async function download(dataUrl, name) {
  const folder = P.safeName(S.adv.folder || 'MetaShopClip');
  const sub = P.safeName(S.product.name || 'product');
  const ascii = s => s.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'product';
  const tries = [`${folder}/${sub}/${name}`, `${ascii(folder)}/${ascii(sub) === 'product' ? 'product_' + new Date().toISOString().slice(0, 10) : ascii(sub)}/${name}`];
  for (const filename of tries) {
    try { await chrome.downloads.download({ url: dataUrl, filename, conflictAction: 'uniquify', saveAs: false }); return; } catch (e) { log('ดาวน์โหลดชื่อนี้ไม่ได้ ลองชื่อสำรอง', filename, String(e)); }
  }
}
function setDot(on) { $('#metaDot').classList.toggle('on', !!on); }

// ---------------- images (step 1) ----------------
function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function normalizeImage(src, crop) {
  const img = await loadImage(src);
  const c = crop || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const scale = Math.min(1, 1600 / Math.max(c.w, c.h));
  const cv = document.createElement('canvas');
  cv.width = Math.round(c.w * scale);
  cv.height = Math.round(c.h * scale);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.92);
}
async function addImage(dataUrl, crop) {
  if (IMAGES.length >= MAX_IMAGES) { toast(`ใส่ได้สูงสุด ${MAX_IMAGES} รูป`, 'err'); return; }
  IMAGES.push(await normalizeImage(dataUrl, crop));
  await MSCStore.set('images', IMAGES);
  renderThumbs();
}
async function addFiles(files) {
  for (const f of files) if (f.type.startsWith('image/')) await addImage(await blobToDataUrl(f));
}
function renderThumbs() {
  const box = $('#thumbs');
  box.innerHTML = '';
  IMAGES.forEach((src, i) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    d.innerHTML = `<img src="${src}">${i === 0 ? '<b>หลัก</b>' : ''}<button title="ลบ">×</button>`;
    d.querySelector('button').onclick = async () => { IMAGES.splice(i, 1); await MSCStore.set('images', IMAGES); renderThumbs(); };
    d.querySelector('img').onclick = async () => { if (i > 0) { IMAGES.unshift(IMAGES.splice(i, 1)[0]); await MSCStore.set('images', IMAGES); renderThumbs(); } };
    box.appendChild(d);
  });
}

// ---- product link: open the page in a background tab and collect its product photos ----
function scrapeProductPage() {
  // runs inside the product page
  const out = { title: '', price: '', images: [] };
  const add = u => { if (!u) return; try { u = new URL(u, location.href).href; } catch (e) { return; } if (!/^https?:/.test(u)) return; if (!out.images.includes(u)) out.images.push(u); };
  const meta = n => { const m = document.querySelector(`meta[property="${n}"],meta[name="${n}"]`); return m && m.content; };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const walk = o => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) return o.forEach(walk);
        if (/Product/i.test(o['@type'] || '')) {
          out.title = out.title || o.name || '';
          [].concat(o.image || []).forEach(im => add(typeof im === 'string' ? im : im && im.url));
          const of = [].concat(o.offers || [])[0];
          if (of && !out.price) out.price = String(of.price || of.lowPrice || '') + (of.priceCurrency ? ' ' + of.priceCurrency : '');
        }
        Object.values(o).forEach(v => typeof v === 'object' && walk(v));
      };
      walk(JSON.parse(s.textContent));
    } catch (e) { /* ignore broken JSON-LD */ }
  }
  out.title = out.title || meta('og:title') || document.title || '';
  out.price = out.price || meta('product:price:amount') || '';
  add(meta('og:image')); add(meta('twitter:image'));
  [...document.images]
    .filter(i => (i.naturalWidth || i.width) >= 300 && (i.naturalHeight || i.height) >= 300)
    .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight)
    .slice(0, 16).forEach(i => add(i.currentSrc || i.src));
  out.images = out.images.slice(0, 12);
  return out;
}
function productIdFromLink(url) {
  const m = /product\/(\d{6,})/.exec(url) || /[?&](?:product_id|itemId|id)=(\d{6,})/.exec(url) || /-i\.\d+\.(\d+)/.exec(url) || /(\d{10,})/.exec(url);
  return m ? m[1] : '';
}
async function fetchFromLink() {
  let url = ($('#p_link').value || '').trim();
  const m = /https?:\/\/\S+/.exec(url);
  if (!m) { toast('วางลิงก์สินค้าที่ขึ้นต้นด้วย https:// ก่อน', 'err'); return; }
  url = m[0];
  if (S.product.dbId && !url.includes(S.product.dbId)) { S.product.facts = null; S.product.dbId = ''; }
  S.product.link = url; save();
  const tab = await chrome.tabs.create({ url, active: false });
  let data = null;
  try {
    const t = await waitComplete(tab.id, 40000);
    if (/login|signin|captcha|verify/i.test(t.url || '')) log('⚠ หน้าลิงก์ขอให้ล็อกอิน/ยืนยันตัวตน:', t.url);
    for (let k = 0; k < 4; k++) {
      await sleep(2000);
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => window.scrollBy(0, 600) }).catch(() => {});
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrapeProductPage });
      data = r && r.result;
      if (data && data.images.length >= 3) break;
    }
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
  if (!data || !data.images.length) throw new Error('ดึงรูปจากลิงก์นี้ไม่ได้ (เว็บอาจต้องล็อกอินหรือกันบอท) ลองแคปหน้าจอแทน');
  if (data.title && !S.product.name) S.product.name = data.title.replace(/\s*[|\-–].*$/, '').slice(0, 80);
  if (data.price && !S.product.price) S.product.price = data.price.trim();
  const pid = productIdFromLink(url);
  if (pid && !S.tt.product) { S.tt.product = pid; $('#tt_product').value = pid; }
  renderProduct(); save();
  log('ดึงจากลิงก์:', data.title, data.images.length + ' รูป');
  // load candidates as data URLs
  const box = $('#linkImgs');
  box.innerHTML = '';
  const picks = [];
  for (const u of data.images) {
    try {
      const resp = await fetch(u);
      if (!resp.ok) continue;
      const b = await resp.blob();
      if (!b.type.startsWith('image/')) continue;
      const du = await blobToDataUrl(b);
      const d = document.createElement('div');
      d.className = 'thumb pick' + (picks.length < 2 ? ' on' : '');
      d.innerHTML = `<img src="${du}">`;
      d.onclick = () => d.classList.toggle('on');
      d._src = du;
      picks.push(d);
      box.appendChild(d);
    } catch (e) { /* skip image */ }
  }
  if (!picks.length) throw new Error('โหลดรูปจากลิงก์ไม่ได้ ลองแคปหน้าจอแทน');
  $('#linkPick').hidden = false;
  toast(`เจอ ${picks.length} รูป เลือกรูปสินค้าแล้วกด "ใช้รูปที่เลือก"`, 'ok');
}
async function useLinkPicks() {
  const chosen = $$('#linkImgs .thumb.on').map(d => d._src);
  if (!chosen.length) { toast('ยังไม่ได้เลือกรูป', 'err'); return; }
  for (const du of chosen) await addImage(du);
  $('#linkPick').hidden = true;
}

// crop modal for tab capture
let cropState = null;
function openCrop(dataUrl) {
  return new Promise(async resolve => {
    const img = await loadImage(dataUrl);
    const cv = $('#cropCanvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d');
    cropState = { img, rect: null, drag: null };
    const draw = () => {
      ctx.drawImage(img, 0, 0);
      const r = cropState.rect;
      if (r && r.w > 4 && r.h > 4) {
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
        ctx.strokeStyle = '#ff5a28';
        ctx.lineWidth = Math.max(2, cv.width / 400);
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }
    };
    const pos = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * cv.width / b.width, y: (e.clientY - b.top) * cv.height / b.height }; };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cropState.drag = pos(e); };
    cv.onpointermove = e => {
      if (!cropState.drag) return;
      const p = pos(e), d = cropState.drag;
      cropState.rect = { x: Math.min(p.x, d.x), y: Math.min(p.y, d.y), w: Math.abs(p.x - d.x), h: Math.abs(p.y - d.y) };
      draw();
    };
    cv.onpointerup = () => { cropState.drag = null; };
    draw();
    $('#cropModal').hidden = false;
    const done = v => { $('#cropModal').hidden = true; resolve(v); };
    $('#cropOk').onclick = () => {
      const r = cropState.rect;
      done(r && r.w > 20 && r.h > 20 ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) } : 'all');
    };
    $('#cropAll').onclick = () => done('all');
    $('#cropCancel').onclick = () => done(null);
  });
}
async function captureTab() {
  const win = await chrome.windows.getCurrent();
  let shot;
  try { shot = await chrome.tabs.captureVisibleTab(win.id, { format: 'png' }); } catch (e) {
    toast('แคปหน้าจอแท็บนี้ไม่ได้ (บางหน้าเช่น chrome:// แคปไม่ได้) ลองแคปเองแล้วกด Ctrl+V', 'err');
    return;
  }
  const crop = await openCrop(shot);
  if (!crop) return;
  await addImage(shot, crop === 'all' ? null : crop);
}

// ---------------- product (step 2) ----------------
const PF = ['link', 'name', 'type', 'use', 'audience', 'scene', 'scene_en', 'product_en', 'price', 'promoPrice', 'promo'];
function renderProduct() {
  PF.forEach(k => { $('#p_' + k).value = S.product[k] || ''; });
  $('#p_features').value = (S.product.features || []).join('\n');
}
function bindProduct() {
  PF.forEach(k => $('#p_' + k).addEventListener('input', e => { S.product[k] = e.target.value; save(); }));
  $('#p_features').addEventListener('input', e => { S.product.features = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); save(); });
}
async function analyze() {
  if (!IMAGES.length) { toast('ใส่รูปสินค้าก่อน', 'err'); return; }
  STOP = false;
  const r = await metaGen({ images: IMAGES.slice(0, 3), prompt: P.buildAnalyzePrompt(), expect: 'text', marker: P.ANALYZE_MARKER, timeoutMs: 150000 });
  const o = P.parseJsonFrom(r.text, P.ANALYZE_MARKER, 'object');
  if (!o) { log('คำตอบ meta.ai:', (r.text || '').slice(-1500)); throw new Error('อ่านผลวิเคราะห์ไม่ได้ ลองกดอีกครั้ง หรือกรอกข้อมูลเอง'); }
  const p = P.normalizeProduct(o);
  const keep = { price: S.product.price, promoPrice: S.product.promoPrice, promo: S.product.promo };
  S.product = Object.assign({}, S.product, p, { price: keep.price || p.price, promoPrice: keep.promoPrice, promo: keep.promo });
  renderProduct();
  save();
  toast(`วิเคราะห์เสร็จ: ${p.name || 'สินค้า'}`, 'ok');
}

// ---------------- settings (step 3) ----------------
function fillSelect(id, map) { $(id).innerHTML = Object.entries(map).map(([k, v]) => `<option value="${k}">${v.th}</option>`).join(''); }
function renderSettings() {
  $('#cats').innerHTML = '';
  P.CATEGORIES.forEach(c => {
    const el = document.createElement('span');
    el.className = 'chip' + (S.settings.cats.includes(c.id) ? ' on' : '');
    el.textContent = c.name;
    el.title = c.hint;
    el.onclick = () => {
      const on = S.settings.cats.includes(c.id);
      if (on && S.settings.cats.length === 1) return;
      S.settings.cats = on ? S.settings.cats.filter(x => x !== c.id) : [...S.settings.cats, c.id];
      el.classList.toggle('on', !on);
      save();
    };
    $('#cats').appendChild(el);
  });
  ['count', 'seconds', 'gender', 'age', 'look', 'tone'].forEach(k => { $('#' + k).value = S.settings[k]; });
  $('#sameChar').checked = !!S.settings.sameChar;
}
function bindSettings() {
  fillSelect('#age', P.AGES); fillSelect('#look', P.LOOKS); fillSelect('#tone', P.TONES);
  ['seconds', 'gender', 'age', 'look', 'tone'].forEach(k => $('#' + k).addEventListener('change', e => { S.settings[k] = e.target.value; save(); }));
  const clampCount = v => Math.max(1, Math.min(30, parseInt(v, 10) || 1));
  $('#count').addEventListener('change', e => { S.settings.count = clampCount(e.target.value); e.target.value = S.settings.count; save(); });
  $$('.stepper button').forEach(b => b.onclick = () => { S.settings.count = clampCount(S.settings.count + Number(b.dataset.d)); $('#count').value = S.settings.count; save(); });
  $('#sameChar').addEventListener('change', e => { S.settings.sameChar = e.target.checked; save(); });
}

// ---------------- clips (step 4) ----------------
async function clearMedia() {
  for (const k of Object.keys(MEDIA)) delete MEDIA[k];
  for (const k of Object.keys(VOICE_FILES)) delete VOICE_FILES[k];
  const imgs = IMAGES;
  await MSCStore.clear();
  await MSCStore.set('images', imgs);
  S.res = {};
}
async function setClips(list) {
  await clearMedia();
  S.clips = list;
  save();
  renderClips();
}
function hasResults() { return Object.values(MEDIA).some(m => m && (m.scene || m.char || m.video)); }
async function writeScripts(useAI) {
  if (!S.product.name) { toast('ใส่ชื่อสินค้าก่อน (หรือกดให้ AI วิเคราะห์)', 'err'); return; }
  if (hasResults() && !confirm('เขียนบทใหม่จะล้างภาพ/วิดีโอที่สร้างไว้ ต้องการต่อไหม?')) return;
  STOP = false;
  const st = S.settings, prod = S.product;
  if (!useAI) { await setClips(P.templateClips(prod, st)); toast('สร้างบทสำเร็จรูปแล้ว', 'ok'); return; }
  const n = st.count;
  const cats = P.distributeCategories(st.cats, n);
  const out = [];
  let fallback = 0;
  for (let s = 0; s < n; s += 5) {
    const part = cats.slice(s, s + 5);
    let arr = [];
    try {
      const r = await metaGen({ images: IMAGES.slice(0, 1), prompt: P.buildScriptPrompt(prod, st, part, s + 1, out.map(c => c.hook)), expect: 'text', marker: P.SCRIPT_MARKER, timeoutMs: 180000 });
      arr = P.parseJsonFrom(r.text, P.SCRIPT_MARKER, 'array') || [];
      if (!arr.length) log('อ่านบทจาก meta.ai ไม่ได้:', (r.text || '').slice(-1200));
    } catch (e) { if (e.message === 'ABORTED') throw e; log('เขียนบทชุดนี้ไม่สำเร็จ:', e.message); }
    part.forEach((cat, k) => {
      const raw = arr.find(a => Number(a && a.no) === s + k + 1) || arr[k];
      if (!raw) fallback++;
      out.push(P.normalizeClip(raw, s + k, cat, prod, st));
    });
  }
  await setClips(out);
  toast(fallback ? `เขียนบทเสร็จ (${fallback} คลิปใช้บทสำเร็จรูปแทน)` : `Meta AI เขียนบทเสร็จ ${out.length} คลิป`, fallback ? '' : 'ok');
}

const STEP_NAMES = { scene: 'ฉาก', char: 'ตัวละคร', video: 'คลิป', tt: 'TikTok' };
function pillClass(v) { return !v ? '' : v === 'done' || v === 'posted' ? 'done' : v === 'run' ? 'run' : 'err'; }
function pillText(k, v) {
  const map = { run: 'กำลังทำ', done: 'เสร็จ', posted: 'โพสต์แล้ว', err: 'ผิดพลาด', manual: 'รอคุณ', skip: 'ข้าม' };
  return `${STEP_NAMES[k]}${v ? ': ' + (map[v] || v) : ''}`;
}
function esc(s) { return String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function renderClip(i) {
  const c = S.clips[i];
  const el = document.querySelector(`.clip[data-i="${i}"]`);
  if (!c || !el) return;
  const r = S.res[i] || {};
  const m = MEDIA[i] || {};
  el.classList.toggle('off', !c.sel);
  el.querySelector('.steps').innerHTML = (S.make.mode === 'real' ? ['video', 'tt'] : ['scene', 'char', 'video', 'tt']).map(k => `<span class="pill ${pillClass(r[k])}">${pillText(k, r[k])}</span>`).join('');
  const media = el.querySelector('.media');
  media.innerHTML = '';
  if (m.scene) media.insertAdjacentHTML('beforeend', `<img src="${m.scene}" title="ฉาก">`);
  if (m.char) media.insertAdjacentHTML('beforeend', `<img src="${m.char}" title="ตัวละคร">`);
  if (m.video) media.insertAdjacentHTML('beforeend', `<video src="${m.video}" controls muted playsinline></video>`);
}
function renderClips() {
  const box = $('#clips');
  box.innerHTML = '';
  $('#clipTools').hidden = !S.clips.length;
  S.clips.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'clip';
    d.dataset.i = i;
    d.innerHTML = `
      <div class="ch"><input type="checkbox" ${c.sel ? 'checked' : ''} class="sel"><b>คลิป ${c.no}: <span class="ttl">${esc(c.title)}</span></b><span class="tag">${esc(P.CAT[c.cat].name)}</span></div>
      <textarea class="dlg" rows="3" placeholder="บทพูด">${esc(c.dialogue)}</textarea>
      <div class="hint lim"></div>
      <input class="cap" placeholder="แคปชั่น" value="${esc(c.caption)}">
      <input class="tags" placeholder="#แฮชแท็ก" value="${esc((c.hashtags || []).join(' '))}">
      <div class="steps"></div>
      <div class="media"></div>
      <div class="mini">
        <button class="ghost sm cpCap">📋 แคปชั่น</button>
        <button class="ghost sm redo">↻ ทำใหม่</button>
        <button class="ghost sm one">▶ ทำคลิปนี้</button>
        <button class="ghost sm own">🎞 ใช้วิดีโอของฉัน</button>
        <input type="file" accept="video/*" class="ownFile" hidden>
        <button class="ghost sm voiceBtn" ${S.make.voice === 'file' ? '' : 'hidden'}>🎙 ไฟล์เสียง${VOICE_FILES[i] ? ' ✓' : ''}</button>
        <input type="file" accept="audio/*" class="voiceFile" hidden>
      </div>
      <details class="prompts"><summary class="hint">ดูพรอมต์ (คัดลอกไปทำเองได้)</summary>
        <div class="hint">ฉาก</div><pre class="pScene"></pre>
        <div class="hint">ตัวละคร</div><pre class="pChar"></pre>
        <div class="hint">วิดีโอ</div><pre class="pVid"></pre>
      </details>`;
    const lim = () => {
      const max = P.dialogueLimit(S.settings.seconds);
      const len = c.dialogue.length;
      d.querySelector('.lim').textContent = `${len}/${max} ตัวอักษร${len > max ? ' — ยาวเกิน อาจพูดไม่จบใน ' + S.settings.seconds + ' วิ' : ''}`;
      d.querySelector('.lim').style.color = len > max ? 'var(--warn)' : '';
    };
    const prompts = () => {
      d.querySelector('.pScene').textContent = P.buildScenePrompt(c, S.product, S.settings);
      d.querySelector('.pChar').textContent = P.buildCharacterPrompt(c, S.product, S.settings, i, S.adv.attachScene === '1', false);
      d.querySelector('.pVid').textContent = P.buildVideoPrompt(c, S.product, S.settings, i);
    };
    d.querySelector('.sel').onchange = e => { c.sel = e.target.checked; save(); renderClip(i); renderTTPlan(); };
    d.querySelector('.dlg').oninput = e => { c.dialogue = e.target.value; lim(); save(); };
    d.querySelector('.cap').oninput = e => { c.caption = e.target.value; save(); };
    d.querySelector('.tags').oninput = e => { c.hashtags = e.target.value.split(/[\s,]+/).filter(Boolean).map(t => (t.startsWith('#') ? t : '#' + t)); save(); };
    d.querySelector('.prompts').ontoggle = prompts;
    d.querySelector('.cpCap').onclick = async () => { await navigator.clipboard.writeText(P.captionText(c)); toast('คัดลอกแคปชั่นแล้ว', 'ok'); };
    d.querySelector('.redo').onclick = async () => {
      if (!confirm(`ล้างภาพ/วิดีโอของคลิป ${c.no} เพื่อทำใหม่?`)) return;
      MEDIA[i] = {};
      S.res[i] = {};
      for (const k of ['scene', 'char', 'video']) await MSCStore.del(`m:${i}:${k}`);
      save(); renderClip(i); renderTTPlan();
    };
    d.querySelector('.one').onclick = e => withBusy(e.target, () => runClips([i]));
    d.querySelector('.own').onclick = () => d.querySelector('.ownFile').click();
    d.querySelector('.voiceBtn').onclick = () => d.querySelector('.voiceFile').click();
    d.querySelector('.voiceFile').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      VOICE_FILES[i] = await f.arrayBuffer();
      await MSCStore.set(`v:${i}`, VOICE_FILES[i]);
      d.querySelector('.voiceBtn').textContent = '🎙 ไฟล์เสียง ✓';
      toast(`ใส่เสียงพากย์คลิป ${c.no} แล้ว`, 'ok');
    };
    d.querySelector('.ownFile').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      await putMedia(i, 'video', await blobToDataUrl(f));
      setRes(i, 'video', 'done');
      toast(`ใช้วิดีโอของคุณกับคลิป ${c.no} แล้ว`, 'ok');
    };
    box.appendChild(d);
    lim();
    renderClip(i);
  });
  renderTTPlan();
}
function setRes(i, k, v) {
  S.res[i] = S.res[i] || {};
  S.res[i][k] = v;
  save();
  renderClip(i);
  renderTTPlan();
}
async function putMedia(i, kind, dataUrl) {
  MEDIA[i] = MEDIA[i] || {};
  MEDIA[i][kind] = dataUrl;
  await MSCStore.set(`m:${i}:${kind}`, dataUrl);
  renderClip(i);
}
function downloadScripts() {
  const txt = P.scriptsText(S.product, S.clips, S.settings);
  const url = 'data:text/plain;charset=utf-8,' + encodeURIComponent('﻿' + txt);
  download(url, 'scripts.txt');
}

// ---------------- generation (step 5) ----------------
function progress(done, total, label) {
  $('#progress').hidden = false;
  $('#progress i').style.width = (total ? (done / total) * 100 : 0) + '%';
  $('#progress span').textContent = label || `${done}/${total}`;
}
function firstSelected() { return S.clips.findIndex(c => c.sel); }

async function runClip(i) {
  const c = S.clips[i];
  const st = S.settings, prod = S.product, adv = S.adv;
  const m = (MEDIA[i] = MEDIA[i] || {});
  const tImg = (Number(adv.tImg) || 180) * 1000;
  const tVid = (Number(adv.tVid) || 480) * 1000;
  const dl = adv.autoDl === '1';
  if (!IMAGES.length) throw new Error('ไม่มีรูปสินค้า');
  if (S.make.mode === 'real') { if (!m.video) await renderReal(i); return; }

  if (!m.scene) {
    setRes(i, 'scene', 'run');
    try {
      const r = await metaGen({ prompt: P.buildScenePrompt(c, prod, st), expect: 'image', timeoutMs: tImg });
      await putMedia(i, 'scene', await toDataUrl(r.media[0].src, r.tabId));
      setRes(i, 'scene', 'done');
      if (dl) download(m.scene, `clip${nn(i)}_1_scene.${extOf(m.scene)}`);
    } catch (e) { setRes(i, 'scene', e.message === 'ABORTED' ? '' : 'err'); throw e; }
  }

  let charGen = null;
  if (!m.char) {
    setRes(i, 'char', 'run');
    try {
      const f = firstSelected();
      const faceRef = st.sameChar && f >= 0 && f !== i && MEDIA[f] && MEDIA[f].char ? MEDIA[f].char : null;
      const withScene = adv.attachScene === '1';
      const imgs = [IMAGES[0]];
      if (withScene) imgs.push(m.scene);
      if (faceRef) imgs.push(faceRef);
      const r = await metaGen({ images: imgs, prompt: P.buildCharacterPrompt(c, prod, st, i, withScene, !!faceRef), expect: 'image', timeoutMs: tImg });
      const top = r.media[0];
      await putMedia(i, 'char', await toDataUrl(top.src, r.tabId));
      charGen = { tabId: r.tabId, id: top.id, src: top.src };
      setRes(i, 'char', 'done');
      if (dl) download(m.char, `clip${nn(i)}_2_character.${extOf(m.char)}`);
    } catch (e) { setRes(i, 'char', e.message === 'ABORTED' ? '' : 'err'); throw e; }
  }

  if (!m.video) {
    setRes(i, 'video', 'run');
    try {
      const vp = P.buildVideoPrompt(c, prod, st, i);
      let media = null;
      if (charGen && adv.videoMode !== 'upload') {
        log('ลองกดปุ่ม Animate บนภาพตัวละคร');
        const r = await sendTab(charGen.tabId, { ns: 'msc-meta', cmd: 'animate', id: charGen.id, src: charGen.src, timeoutMs: tVid, sel: selOverride() }, 0);
        if (r.ok && r.media && r.media.length) media = Object.assign({ tabId: charGen.tabId }, r.media[0]);
        else if (r.error === 'ABORTED') throw new Error('ABORTED');
        else log('ปุ่ม Animate ใช้ไม่ได้:', r.reason || r.error || '');
      }
      if (!media) {
        const r = await metaGen({ images: [m.char], prompt: vp, expect: 'video', timeoutMs: tVid });
        media = Object.assign({ tabId: r.tabId }, r.media[0]);
      }
      await putMedia(i, 'video', await toDataUrl(media.src, media.tabId));
      if (dl) download(m.video, `clip${nn(i)}_3_video.${extOf(m.video, 'video')}`);
      if (S.make.overlay) {
        try { await renderOverlay(i); } catch (e) { if (e.message === 'ABORTED') throw e; log(`ใส่ข้อความลงวิดีโอคลิป ${i + 1} ไม่สำเร็จ:`, e.message); }
      }
      setRes(i, 'video', 'done');
    } catch (e) { setRes(i, 'video', e.message === 'ABORTED' ? '' : 'err'); throw e; }
  }
}

async function runClips(only) {
  if (!S.clips.length) { toast('เขียนบทก่อน (ขั้นที่ 4)', 'err'); return; }
  const list = only || S.clips.map((c, i) => (c.sel ? i : -1)).filter(i => i >= 0);
  if (!list.length) { toast('ยังไม่ได้เลือกคลิป', 'err'); return; }
  STOP = false;
  $('#stop').hidden = false;
  let ok = 0, fail = 0;
  try {
    for (let k = 0; k < list.length; k++) {
      if (STOP) break;
      const i = list[k];
      progress(k, list.length, `คลิป ${i + 1} (${k + 1}/${list.length})`);
      try { await runClip(i); ok++; } catch (e) {
        if (e.message === 'ABORTED') break;
        fail++;
        log(`คลิป ${i + 1} ผิดพลาด:`, e.message);
        toast(`คลิป ${i + 1}: ${e.message} — ข้ามไปคลิปถัดไป`, 'err');
      }
    }
  } finally {
    $('#stop').hidden = true;
    progress(list.length, list.length, STOP ? 'หยุดแล้ว' : `เสร็จ ${ok}/${list.length}`);
  }
  if (!STOP) toast(`สร้างเสร็จ ${ok} คลิป${fail ? `, ผิดพลาด ${fail}` : ''}`, fail ? 'err' : 'ok');
}
async function stopAll() {
  STOP = true;
  if (RENDER_SIGNAL) RENDER_SIGNAL.stop = true;
  chrome.runtime.sendMessage({ ns: 'msc-prod', cmd: 'stopCollect' }).catch(() => {});
  const t = await metaTab();
  if (t) sendTab(t.id, { ns: 'msc-meta', cmd: 'abort' }, 0);
  const tt = await ttTab();
  if (tt) sendTab(tt.id, { ns: 'msc-tt', cmd: 'abort' });
  if (USER_WAIT) USER_WAIT('stop');
  toast('กำลังหยุด…');
}

// ---------------- TikTok (step 6) ----------------
async function ttTab() {
  const tabs = await chrome.tabs.query({ url: ['https://www.tiktok.com/*'] });
  return tabs.find(t => /tiktokstudio|creator/.test(t.url || '')) || null;
}
function ttCandidates() { return S.clips.map((c, i) => (c.sel && MEDIA[i] && MEDIA[i].video ? i : -1)).filter(i => i >= 0); }
function ttTimes(n) {
  if (S.tt.when !== 'schedule') return null;
  const start = S.tt.start ? new Date(S.tt.start).getTime() : 0;
  return P.scheduleTimes(start, S.tt.gap, n);
}
function fmt(ms) { return new Date(ms).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }); }
function renderTTPlan() {
  const list = ttCandidates();
  const times = ttTimes(list.length);
  $$('.sched').forEach(e => (e.hidden = S.tt.when !== 'schedule'));
  $('#ttPlan').innerHTML = list.length ? list.map((i, k) => {
    const r = (S.res[i] || {}).tt;
    const when = times ? (times[k].ok ? fmt(times[k].ms) : 'เกิน 10 วัน!') : 'ทันที';
    return `<div class="ttrow"><span>คลิป ${i + 1} • ${esc(when)}</span><span class="st ${pillClass(r)}">${r ? pillText('tt', r).replace('TikTok: ', '') : 'รอโพสต์'}</span></div>`;
  }).join('') : '<div class="hint">ยังไม่มีคลิปวิดีโอที่พร้อมโพสต์</div>';
}
function bindTT() {
  const now = new Date(Date.now() + 30 * 60000);
  now.setMinutes(Math.ceil(now.getMinutes() / 5) * 5, 0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  if (!S.tt.start) S.tt.start = local;
  $('#tt_when').value = S.tt.when;
  $('#tt_start').value = S.tt.start;
  $('#tt_gap').value = S.tt.gap;
  $('#tt_product').value = S.tt.product;
  $('#tt_auto').checked = !!S.tt.auto;
  $('#tt_when').onchange = e => { S.tt.when = e.target.value; save(); renderTTPlan(); };
  $('#tt_start').onchange = e => { S.tt.start = e.target.value; save(); renderTTPlan(); };
  $('#tt_gap').onchange = e => { S.tt.gap = Math.max(0, Number(e.target.value) || 0); save(); renderTTPlan(); };
  $('#tt_product').oninput = e => { S.tt.product = e.target.value; save(); };
  $('#tt_auto').onchange = e => { S.tt.auto = e.target.checked; save(); };
}
let USER_WAIT = null;
function waitUser(msg) {
  toast(msg);
  const run = $('#ttRun');
  const old = run.textContent;
  run.disabled = false;
  run.textContent = '✅ ทำต่อ (เสร็จแล้ว ไปคลิปถัดไป)';
  return new Promise(res => {
    USER_WAIT = v => { USER_WAIT = null; run.textContent = old; run.onclick = ttRunClick; res(v); };
    run.onclick = () => USER_WAIT('done');
  });
}
async function uploadFrame(tabId) {
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    if (STOP) throw new Error('ABORTED');
    try {
      const rs = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: () => !!document.querySelector('input[type="file"]') });
      const hit = rs.find(r => r.result);
      if (hit) return hit.frameId;
    } catch (e) { /* frame still loading */ }
    const t = await chrome.tabs.get(tabId);
    if (/login/i.test(t.url || '')) throw new Error('ยังไม่ได้ล็อกอิน TikTok — ล็อกอินในแท็บนั้นก่อน แล้วกดโพสต์ใหม่');
    await sleep(1000);
  }
  throw new Error(errText('NO_UPLOAD_INPUT'));
}
async function ttPostOne(i, scheduleMs) {
  const c = S.clips[i];
  const url = S.adv.ttUrl || DEF.adv.ttUrl;
  let t = await ttTab();
  if (!t) t = await chrome.tabs.create({ url, active: true });
  else await chrome.tabs.update(t.id, { url, active: true });
  await waitComplete(t.id);
  await ensureCS(t.id, 'content/tiktok.js', 'msc-tt', true);
  const frameId = await uploadFrame(t.id);
  log(`→ TikTok คลิป ${i + 1}`, scheduleMs ? 'ตั้งเวลา ' + fmt(scheduleMs) : 'โพสต์ทันที');
  const r = await sendTab(t.id, {
    ns: 'msc-tt', cmd: 'post', video: MEDIA[i].video, filename: `clip${nn(i)}.${extOf(MEDIA[i].video, 'video')}`,
    caption: P.captionText(c), scheduleMs: scheduleMs || 0, productKeyword: (S.tt.product || '').trim(), autoPost: !!S.tt.auto
  }, frameId);
  if (!r.ok) throw new Error(r.error === 'ABORTED' ? 'ABORTED' : errText(r.error));
  log('ผล TikTok:', r.steps || {});
  return r;
}
async function ttRun() {
  const list = ttCandidates();
  if (!list.length) { toast('ยังไม่มีคลิปวิดีโอที่เลือกไว้ (สร้างคลิปก่อน หรือกด "ใช้วิดีโอของฉัน")', 'err'); return; }
  const times = ttTimes(list.length);
  if (times && times.some(x => !x.ok)) { toast('บางคลิปเวลาเกิน 10 วันข้างหน้า ลดระยะห่างหรือจำนวนคลิป', 'err'); return; }
  STOP = false;
  $('#ttStop').hidden = false;
  try {
    for (let k = 0; k < list.length; k++) {
      if (STOP) break;
      const i = list[k];
      if ((S.res[i] || {}).tt === 'posted') continue;
      setRes(i, 'tt', 'run');
      try {
        const r = await ttPostOne(i, times ? times[k].ms : 0);
        if (r.posted) { setRes(i, 'tt', 'posted'); await sleep(4000); continue; }
        const why = {
          schedule: 'ตั้งเวลาอัตโนมัติไม่สำเร็จ — ตั้งเวลาเองในแท็บ TikTok แล้วกดโพสต์',
          product: 'ปักตะกร้าอัตโนมัติไม่สำเร็จ — เพิ่มสินค้าเองในแท็บ TikTok แล้วกดโพสต์',
          upload: 'วิดีโออัปโหลดยังไม่เสร็จ — รอให้เสร็จแล้วกดโพสต์เอง',
          review: 'กรอกครบแล้ว — ตรวจแล้วกดโพสต์เองในแท็บ TikTok',
          confirm: 'กดโพสต์แล้วแต่ยังไม่เห็นยืนยัน — ตรวจในแท็บ TikTok'
        }[r.needManual] || 'ทำต่อเองในแท็บ TikTok';
        setRes(i, 'tt', 'manual');
        const v = await waitUser(`คลิป ${i + 1}: ${why} เสร็จแล้วกด "ทำต่อ"`);
        if (v === 'stop') break;
        setRes(i, 'tt', 'posted');
      } catch (e) {
        if (e.message === 'ABORTED') { setRes(i, 'tt', ''); break; }
        setRes(i, 'tt', 'err');
        log(`TikTok คลิป ${i + 1}:`, e.message);
        const v = await waitUser(`คลิป ${i + 1}: ${e.message} — แก้ในแท็บ TikTok แล้วกด "ทำต่อ"`);
        if (v === 'stop') break;
      }
    }
  } finally {
    $('#ttStop').hidden = true;
  }
  if (!STOP) toast('ส่งคลิปขึ้น TikTok ครบแล้ว', 'ok');
}
function ttRunClick(e) { withBusy(e.target, ttRun); }

// ---------------- advanced ----------------
const ADV = ['videoMode', 'attachScene', 'tImg', 'tVid', 'autoDl', 'folder', 'newChatUrl', 'ttUrl', 'selJson', 'elevenKey', 'elevenVoice', 'elevenModel'];
function bindAdv() {
  ADV.forEach(k => {
    const el = $('#' + k);
    el.value = S.adv[k];
    el.addEventListener('change', e => { S.adv[k] = e.target.value; save(); });
  });
  $('#reset').onclick = async () => {
    if (!confirm('ล้างรูป บท ภาพ และวิดีโอทั้งหมด?')) return;
    await MSCStore.clear();
    await chrome.storage.local.remove('msc');
    location.reload();
  };
}

// ---------------- init ----------------
async function init() {
  const st = await chrome.storage.local.get('msc');
  if (st.msc) {
    const o = st.msc;
    S = Object.assign(JSON.parse(JSON.stringify(DEF)), o, {
      product: Object.assign({}, DEF.product, o.product), settings: Object.assign({}, DEF.settings, o.settings),
      adv: Object.assign({}, DEF.adv, o.adv), tt: Object.assign({}, DEF.tt, o.tt),
      market: Object.assign({}, DEF.market, o.market), make: Object.assign({}, DEF.make, o.make)
    });
    for (const r of Object.values(S.res || {})) for (const k of Object.keys(r)) if (r[k] === 'run') r[k] = '';
  }
  IMAGES = (await MSCStore.get('images')) || [];
  for (let i = 0; i < S.clips.length; i++) {
    MEDIA[i] = {};
    for (const k of ['scene', 'char', 'video']) { const v = await MSCStore.get(`m:${i}:${k}`); if (v) MEDIA[i][k] = v; }
  }
  for (let i = 0; i < S.clips.length; i++) { const v = await MSCStore.get(`v:${i}`); if (v) VOICE_FILES[i] = v; }
  bindProduct(); bindSettings(); bindTT(); bindAdv(); bindMake(); await initMarket();
  renderThumbs(); renderProduct(); renderSettings(); renderClips();

  const drop = $('#drop');
  drop.onclick = () => $('#file').click();
  $('#file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); };
  document.addEventListener('paste', e => {
    if (e.target.matches && e.target.matches('input,textarea')) return;
    const files = [...(e.clipboardData || {}).items || []].filter(it => it.type.startsWith('image/')).map(it => it.getAsFile());
    if (files.length) { e.preventDefault(); addFiles(files); toast('วางรูปแล้ว', 'ok'); }
  });
  $('#capture').onclick = captureTab;
  $('#fetchLink').onclick = e => withBusy(e.target, fetchFromLink);
  $('#p_link').addEventListener('keydown', e => { if (e.key === 'Enter') $('#fetchLink').click(); });
  $('#linkUse').onclick = useLinkPicks;
  $('#linkCancel').onclick = () => ($('#linkPick').hidden = true);
  $('#openMeta').onclick = async () => { const t = await metaTab(); if (t) chrome.tabs.update(t.id, { active: true }); else chrome.tabs.create({ url: S.adv.newChatUrl }); };
  $('#analyze').onclick = e => withBusy(e.target, analyze);
  $('#writeAI').onclick = e => withBusy(e.target, () => writeScripts(true));
  $('#writeTpl').onclick = e => withBusy(e.target, () => writeScripts(false));
  $('#dlScripts').onclick = downloadScripts;
  $('#selAll').onclick = () => { const v = !S.clips.every(c => c.sel); S.clips.forEach(c => (c.sel = v)); save(); renderClips(); };
  $('#run').onclick = e => withBusy(e.target, () => runClips());
  $('#stop').onclick = stopAll;
  $('#ttRun').onclick = ttRunClick;
  $('#ttStop').onclick = stopAll;
  setDot(!!(await metaTab()));
  chrome.tabs.onUpdated.addListener(async () => setDot(!!(await metaTab())));
}
init();
