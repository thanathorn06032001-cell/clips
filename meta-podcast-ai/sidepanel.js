// META PODCAST AI — side panel controller
/* global MPP, MPAStore */
const P = MPP;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const META_URLS = ['https://www.meta.ai/*', 'https://meta.ai/*'];

const DEF = {
  mode: 'solo',
  hosts: [
    { name: '', gender: 'female', age: 'a25', look: 'elegant' },
    { name: '', gender: 'male', age: 'a25', look: 'smart' }
  ],
  faceFrom: ['', ''], // 'own' | 'ai'
  studio: 'cozy',
  frameFrom: '', // 'own' | 'ai'
  src: 'ai', cat: 'life', keyword: '', topics: [], topicPick: -1, customTopic: '', bankOffset: 0,
  ownText: '',
  settings: { scenes: 6, seconds: 10, tone: 'chill' },
  title: '', caption: '', hashtags: [],
  scenes: [],
  res: {}, // scene id -> status
  adv: { tImg: 180, tVid: 480, autoDl: '1', folder: 'MetaPodcast', newChatUrl: 'https://www.meta.ai/', selJson: '' }
};
let S = JSON.parse(JSON.stringify(DEF));
const FACES = [null, null];
let FRAME = null;
const VIDEOS = {}; // scene id -> data URL
const PICKS = { face0: [], face1: [], frame: [] };
let STOP = false;
let BUSY = false;

// ---------------- utils ----------------
function log(...a) {
  const line = `[${new Date().toLocaleTimeString('th-TH')}] ` + a.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  const el = $('#log');
  el.textContent = (line + '\n' + el.textContent).slice(0, 30000);
  console.log('[MPA]', ...a);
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
  saveT = setTimeout(() => chrome.storage.local.set({ mpa: S }), 250);
}
const nn = i => String(i + 1).padStart(2, '0');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
function errText(code) {
  const m = {
    NO_INPUT: 'หาช่องพิมพ์ใน meta.ai ไม่เจอ (ล็อกอิน meta.ai แล้วหรือยัง?)',
    TYPE_FAILED: 'พิมพ์ข้อความลง meta.ai ไม่สำเร็จ',
    TIMEOUT: 'รอนานเกินกำหนด Meta AI ยังไม่ส่งผลกลับ',
    ABORTED: 'หยุดแล้ว'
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
  STOP = false;
  const old = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ ' + old.replace(/^\S+\s/, ''); }
  try { await fn(); } catch (e) {
    log('ERROR', e.message || String(e));
    if (e.message !== 'ABORTED') toast(e.message || String(e), 'err');
  } finally {
    BUSY = false;
    if (btn) { btn.disabled = false; btn.textContent = old; }
  }
}
const nHosts = () => (S.mode === 'duo' ? 2 : 1);

// ---------------- meta.ai tab ----------------
function sendTab(tabId, msg) {
  return new Promise(res => {
    chrome.tabs.sendMessage(tabId, msg, { frameId: 0 }, r => {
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
  const ping = await sendTab(t.id, { ns: 'mpa-meta', cmd: 'ping' });
  if (!ping.ok) { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['content/meta.js'] }); await sleep(300); }
  const r = await sendTab(t.id, { ns: 'mpa-meta', cmd: 'ready', timeoutMs: 25000, sel: selOverride() });
  if (!r.ok || !r.ready) throw new Error(errText('NO_INPUT'));
  setDot(true);
  return t.id;
}
async function metaGen(opts) {
  if (STOP) throw new Error('ABORTED');
  const tabId = await newMetaChat();
  log('→ meta.ai', opts.expect, (opts.prompt || '').slice(0, 90) + '…');
  const r = await sendTab(tabId, Object.assign({ ns: 'mpa-meta', cmd: 'gen', sel: selOverride() }, opts));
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
  const r = await sendTab(tabId, { ns: 'mpa-meta', cmd: 'fetchMedia', src });
  if (!r.ok) throw new Error('ดึงไฟล์จาก meta.ai ไม่ได้');
  return r.dataUrl;
}
function extOf(dataUrl, kind) {
  const t = (/^data:([^;]+)/.exec(dataUrl || '') || [])[1] || '';
  if (t.includes('mp4')) return 'mp4';
  if (t.includes('webm')) return 'webm';
  if (t.includes('png')) return 'png';
  if (t.includes('webp')) return 'webp';
  return kind === 'video' ? 'mp4' : 'jpg';
}
function projectName() { return P.safeName(S.title || (currentTopic() || {}).title || 'podcast'); }
async function download(dataUrl, name) {
  if (S.adv.autoDl !== '1') return;
  const folder = P.safeName(S.adv.folder || 'MetaPodcast');
  const sub = projectName();
  const ascii = s => s.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'podcast';
  const tries = [`${folder}/${sub}/${name}`, `${ascii(folder)}/podcast_${new Date().toISOString().slice(0, 10)}/${name}`];
  for (const filename of tries) {
    try { await chrome.downloads.download({ url: dataUrl, filename, conflictAction: 'uniquify', saveAs: false }); return; } catch (e) { log('ดาวน์โหลดชื่อนี้ไม่ได้ ลองชื่อสำรอง', filename, String(e)); }
  }
}
function setDot(on) { $('#metaDot').classList.toggle('on', !!on); }

// ---------------- images ----------------
function loadImage(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function normalizeImage(src, max = 1600) {
  const img = await loadImage(src);
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * scale);
  cv.height = Math.round(img.naturalHeight * scale);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', 0.92);
}
async function setFace(k, dataUrl, from) {
  FACES[k] = dataUrl;
  S.faceFrom[k] = dataUrl ? from : '';
  if (dataUrl) await MPAStore.set('face:' + k, dataUrl); else await MPAStore.del('face:' + k);
  save();
  renderHosts();
}
async function setFrame(dataUrl, from) {
  FRAME = dataUrl;
  S.frameFrom = dataUrl ? from : '';
  if (dataUrl) await MPAStore.set('frame', dataUrl); else await MPAStore.del('frame');
  save();
  renderFrame();
}

// ---------------- 1. hosts ----------------
function opts(map, v) { return Object.entries(map).map(([k, o]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${o.th}</option>`).join(''); }
function renderMode() {
  $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === S.mode));
  renderHosts();
  renderScenes();
}
function renderHosts() {
  const box = $('#hosts');
  box.className = 'hosts' + (S.mode === 'duo' ? '' : ' one');
  box.innerHTML = '';
  for (let k = 0; k < nHosts(); k++) {
    const h = S.hosts[k];
    const d = document.createElement('div');
    d.className = 'host';
    d.dataset.k = k;
    const face = FACES[k];
    const badge = S.faceFrom[k] === 'ai' ? 'AI สร้าง' : 'รูปของคุณ';
    d.innerHTML = `
      <h3>${S.mode === 'duo' ? `คนที่ ${k + 1} <span class="side">(นั่ง${k ? 'ขวา' : 'ซ้าย'})</span>` : 'คนพูด'}</h3>
      <div class="face" tabindex="0" title="คลิก ลากรูปมาวาง หรือ Ctrl+V">
        ${face ? `<img src="${face}" alt=""><span class="badge">${badge}</span><button class="x sm" title="ลบรูป">×</button>` : '＋ แนบรูปคนพูด<br><small>คลิก / ลากมาวาง / Ctrl+V</small>'}
      </div>
      <input type="file" accept="image/*" hidden class="ff">
      <input class="hn" placeholder="ชื่อ เช่น ${k ? 'ต้น' : 'เมย์'}" value="${esc(h.name)}">
      <div class="grid" style="margin-top:0">
        <label>เพศ<select class="hg">${opts(P.GENDERS, h.gender)}</select></label>
        <label>อายุ<select class="ha">${opts(P.AGES, h.age)}</select></label>
        <label class="full">ลุค<select class="hl">${opts(P.LOOKS, h.look)}</select></label>
      </div>
      <button class="ghost sm gen">✨ ให้ AI สร้างหน้า${h.gender === 'male' ? 'หล่อ' : 'สวย'}</button>
      <div class="thumbs picks"></div>`;
    const fbox = d.querySelector('.face');
    const ff = d.querySelector('.ff');
    fbox.onclick = e => { if (e.target.closest('.x')) return; ff.click(); };
    ff.onchange = async e => { const f = e.target.files[0]; if (f) await setFace(k, await normalizeImage(await blobToDataUrl(f)), 'own'); };
    fbox.ondragover = e => { e.preventDefault(); fbox.classList.add('over'); };
    fbox.ondragleave = () => fbox.classList.remove('over');
    fbox.ondrop = async e => {
      e.preventDefault(); fbox.classList.remove('over');
      const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/'));
      if (f) await setFace(k, await normalizeImage(await blobToDataUrl(f)), 'own');
    };
    const x = d.querySelector('.x');
    if (x) x.onclick = () => setFace(k, null);
    d.querySelector('.hn').oninput = e => { h.name = e.target.value; save(); };
    d.querySelector('.hg').onchange = e => { h.gender = e.target.value; save(); renderHosts(); };
    d.querySelector('.ha').onchange = e => { h.age = e.target.value; save(); };
    d.querySelector('.hl').onchange = e => { h.look = e.target.value; save(); };
    d.querySelector('.gen').onclick = e => withBusy(e.target, () => genFace(k));
    renderPicks(d.querySelector('.picks'), PICKS['face' + k], FACES[k], v => setFace(k, v, 'ai'));
    box.appendChild(d);
  }
}
function renderPicks(box, list, cur, onPick) {
  box.innerHTML = '';
  if (!list || list.length < 2) return;
  list.forEach(src => {
    const t = document.createElement('div');
    t.className = 'thumb pick' + (src === cur ? ' on' : '');
    t.innerHTML = `<img src="${src}" alt="">`;
    t.title = 'เลือกภาพนี้';
    t.onclick = () => onPick(src);
    box.appendChild(t);
  });
}
async function collect(r, max = 4) {
  const out = [];
  for (const m of r.media.slice(0, max)) {
    try { out.push(await toDataUrl(m.src, r.tabId)); } catch (e) { log('ดึงภาพไม่ได้', e.message); }
  }
  if (!out.length) throw new Error('ดึงภาพจาก meta.ai ไม่ได้');
  return out;
}
async function genFace(k) {
  const r = await metaGen({ prompt: P.buildHostPrompt(S.hosts[k]), expect: 'image', timeoutMs: S.adv.tImg * 1000 });
  PICKS['face' + k] = await collect(r);
  await setFace(k, PICKS['face' + k][0], 'ai');
  download(FACES[k], `host${k + 1}.${extOf(FACES[k])}`);
  toast(PICKS['face' + k].length > 1 ? 'ได้หน้าตัวละครแล้ว กดเลือกภาพที่ชอบด้านล่างได้' : 'ได้หน้าตัวละครแล้ว', 'ok');
}

// ---------------- 2. studio frame ----------------
function renderStudios() {
  $('#studios').innerHTML = Object.entries(P.STUDIOS).map(([k, v]) => `<span class="chip ${k === S.studio ? 'on' : ''}" data-v="${k}">${v.th}</span>`).join('');
  $$('#studios .chip').forEach(c => (c.onclick = () => { S.studio = c.dataset.v; save(); renderStudios(); }));
}
function renderFrame() {
  const img = $('#frameImg');
  img.hidden = !FRAME;
  if (FRAME) img.src = FRAME;
  $('#clearFrame').hidden = !FRAME;
  $('#frameHint').textContent = FRAME
    ? (S.frameFrom === 'own' ? 'ใช้ภาพฉากของคุณ' : 'ภาพฉากนิ่งพร้อมแล้ว ทุกฉากจะใช้ภาพนี้สร้างวิดีโอ') + (S.mode === 'duo' ? ' (คนที่ 1 ต้องอยู่ซ้าย คนที่ 2 อยู่ขวา)' : '')
    : 'ยังไม่มีภาพฉาก ระบบจะนำรูปคนพูดไปวางในสตูดิโอพอดแคสต์ให้ หรือจะใช้ภาพของคุณเองก็ได้';
  renderPicks($('#framePicks'), PICKS.frame, FRAME, v => setFrame(v, 'ai'));
}
async function makeFrame() {
  const faces = [];
  const imgs = [];
  for (let k = 0; k < nHosts(); k++) { faces[k] = !!FACES[k]; if (FACES[k]) imgs.push(FACES[k]); }
  const r = await metaGen({ images: imgs, prompt: P.buildFramePrompt(S.mode, S.hosts, S.studio, faces), expect: 'image', timeoutMs: S.adv.tImg * 1000 });
  PICKS.frame = await collect(r);
  await setFrame(PICKS.frame[0], 'ai');
  download(FRAME, `frame.${extOf(FRAME)}`);
  toast(PICKS.frame.length > 1 ? 'ได้ภาพฉากแล้ว เลือกภาพที่ชอบได้ด้านล่าง' : 'ได้ภาพฉากแล้ว', 'ok');
}

// ---------------- 3. topics ----------------
function renderSrc() {
  $$('#srcSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === S.src));
  $('#srcAI').hidden = S.src !== 'ai';
  $('#srcOwn').hidden = S.src !== 'own';
  $('#writeRow').hidden = S.src !== 'ai';
}
function renderCats() {
  $('#cats').innerHTML = P.CATEGORIES.map(c => `<span class="chip ${c.id === S.cat ? 'on' : ''}" data-v="${c.id}" title="${esc(c.hint)}">${c.name}</span>`).join('');
  $$('#cats .chip').forEach(c => (c.onclick = () => { S.cat = c.dataset.v; S.bankOffset = 0; save(); renderCats(); }));
}
function renderTopics() {
  const box = $('#topics');
  box.innerHTML = S.topics.map((t, i) => `<div class="topic ${i === S.topicPick && !S.customTopic ? 'on' : ''}" data-i="${i}">
    <b>${i + 1}. ${esc(t.title)}</b>${t.angle ? `<small>${esc(t.angle)}</small>` : ''}${t.hook ? `<div class="hint">“${esc(t.hook)}”</div>` : ''}</div>`).join('');
  $$('#topics .topic').forEach(el => (el.onclick = () => {
    S.topicPick = Number(el.dataset.i);
    S.customTopic = '';
    $('#customTopic').value = '';
    save(); renderTopics();
  }));
}
function currentTopic() {
  if (S.src === 'own') return S.title ? { title: S.title } : null;
  if (S.customTopic.trim()) return { title: S.customTopic.trim() };
  return S.topics[S.topicPick] || null;
}
async function askTopics() {
  const avoid = S.topics.map(t => t.title);
  const r = await metaGen({ prompt: P.buildTopicsPrompt(S.cat, S.keyword, avoid), expect: 'text', marker: P.TOPICS_MARKER, timeoutMs: 150000 });
  const list = P.normalizeTopics(P.parseJsonFrom(r.text, P.TOPICS_MARKER, 'array'));
  if (!list.length) { log('อ่านหัวข้อไม่ได้:', (r.text || '').slice(-800)); throw new Error('อ่านหัวข้อจาก Meta AI ไม่ได้ ลองกดใหม่ หรือกด 📚 ใช้หัวข้อสำเร็จรูป'); }
  S.topics = list;
  S.topicPick = 0;
  S.customTopic = '';
  save(); renderTopics();
  toast(`Meta AI เสนอมา ${list.length} เรื่อง เลือกเรื่องที่อยากพูดได้เลย`, 'ok');
}
function useBank() {
  S.topics = P.bankTopics(S.cat, S.bankOffset);
  S.bankOffset = (S.bankOffset + 1) % 5;
  S.topicPick = 0;
  save(); renderTopics();
}

// ---------------- 4. scenes ----------------
function hasVideos() { return S.scenes.some(s => VIDEOS[s.id]); }
async function setScenes(list, meta) {
  if (hasVideos() && !confirm('บทใหม่จะล้างวิดีโอที่สร้างไว้ทั้งหมด ต้องการต่อไหม?')) return false;
  for (const s of S.scenes) { delete VIDEOS[s.id]; await MPAStore.del('v:' + s.id); }
  S.res = {};
  S.scenes = list.map((s, i) => Object.assign({}, s, { id: uid(), no: i + 1, sel: s.sel !== false }));
  if (meta) {
    if (meta.title) S.title = meta.title;
    if (meta.caption != null) S.caption = meta.caption;
    if (meta.hashtags) S.hashtags = meta.hashtags;
  }
  save();
  renderScenes();
  return true;
}
async function writeScript() {
  const topic = currentTopic();
  if (!topic) { toast('เลือกเรื่องจากที่ AI เสนอ หรือพิมพ์หัวข้อเองก่อน', 'err'); return; }
  const r = await metaGen({ prompt: P.buildScriptPrompt(topic, S.mode, S.hosts, S.settings), expect: 'text', marker: P.SCRIPT_MARKER, timeoutMs: 200000 });
  const sc = P.normalizeScript(P.parseJsonFrom(r.text, P.SCRIPT_MARKER, 'object'), S.mode);
  if (!sc.scenes.length) { log('อ่านบทไม่ได้:', (r.text || '').slice(-1200)); throw new Error('อ่านบทจาก Meta AI ไม่ได้ ลองกดเขียนบทใหม่อีกครั้ง'); }
  const n = Number(S.settings.scenes) || sc.scenes.length;
  if (sc.scenes.length > n) sc.scenes = sc.scenes.slice(0, n);
  if (await setScenes(sc.scenes, { title: sc.title || topic.title, caption: sc.caption, hashtags: sc.hashtags })) {
    toast(`เขียนบทเสร็จ ${sc.scenes.length} ฉาก${sc.scenes.length !== n ? ` (ขอ ${n})` : ''} แก้ไขบทได้ก่อนสร้างวิดีโอ`, 'ok');
  }
}
async function splitOwn() {
  const txt = S.ownText.trim();
  if (!txt) { toast('พิมพ์บทก่อน', 'err'); return; }
  const list = P.splitOwnScript(txt, S.mode, S.hosts, S.settings.seconds);
  if (S.mode === 'duo' && !list.some(s => s.sp === 'B')) toast('ไม่พบบทของคนที่ 2 — ขึ้นต้นบรรทัดด้วย B: หรือชื่อคนพูด', 'err');
  if (!S.title) S.title = txt.split('\n')[0].replace(/^[^:：]{1,20}[:：]/, '').trim().slice(0, 40);
  if (await setScenes(list)) toast(`แบ่งได้ ${list.length} ฉาก`, 'ok');
}
async function arrangeOwn() {
  const txt = S.ownText.trim();
  if (!txt) { toast('พิมพ์บทก่อน', 'err'); return; }
  const r = await metaGen({ prompt: P.buildArrangePrompt(txt, S.mode, S.hosts, S.settings), expect: 'text', marker: P.SCRIPT_MARKER, timeoutMs: 200000 });
  const sc = P.normalizeScript(P.parseJsonFrom(r.text, P.SCRIPT_MARKER, 'object'), S.mode);
  if (!sc.scenes.length) { log('อ่านบทไม่ได้:', (r.text || '').slice(-1200)); throw new Error('Meta AI จัดบทไม่สำเร็จ ลองใช้ ✂️ แบ่งเป็นฉากอัตโนมัติแทน'); }
  if (await setScenes(sc.scenes, sc)) toast(`AI จัดบทได้ ${sc.scenes.length} ฉาก`, 'ok');
}

function pill(v) {
  const map = { run: ['run', 'กำลังสร้าง'], done: ['done', 'มีวิดีโอแล้ว'], err: ['err', 'ผิดพลาด'] };
  const [c, t] = map[v] || ['', 'ยังไม่มีวิดีโอ'];
  return `<span class="pill ${c}">${t}</span>`;
}
function whoLabel(sp) { const k = sp === 'B' ? 1 : 0; return P.hostName(S.hosts[k], k); }
function renderScene(i) {
  const s = S.scenes[i];
  const el = document.querySelector(`.clip[data-i="${i}"]`);
  if (!s || !el) return;
  el.classList.toggle('off', !s.sel);
  el.querySelector('.steps').innerHTML = pill(S.res[s.id]);
  const media = el.querySelector('.media');
  media.innerHTML = VIDEOS[s.id] ? `<video src="${VIDEOS[s.id]}" controls playsinline></video>` : '';
}
function renderScenes() {
  const box = $('#scenes');
  box.innerHTML = '';
  $('#sceneTools').hidden = !S.scenes.length;
  $('#scriptMeta').hidden = !S.scenes.length;
  $('#title').value = S.title;
  $('#caption').value = [S.caption, (S.hashtags || []).join(' ')].filter(Boolean).join(' ');
  const max = P.dialogueLimit(S.settings.seconds);
  S.scenes.forEach((s, i) => {
    s.no = i + 1;
    const d = document.createElement('div');
    d.className = 'clip';
    d.dataset.i = i;
    d.innerHTML = `
      <div class="ch"><input type="checkbox" class="sel" ${s.sel ? 'checked' : ''}><b>ฉาก ${s.no}</b>
        ${S.mode === 'duo' ? `<span class="who ${s.sp}" title="คลิกเพื่อสลับคนพูด">🎙 ${esc(whoLabel(s.sp))}</span>` : ''}</div>
      <textarea class="dlg" rows="2">${esc(s.text)}</textarea>
      <div class="hint lim"></div>
      <div class="steps"></div>
      <div class="media"></div>
      <div class="mini">
        <button class="ghost sm one">▶ ทำฉากนี้</button>
        <button class="ghost sm redo">↻ ล้างวิดีโอ</button>
        <button class="ghost sm own">🎞 ใช้วิดีโอของฉัน</button>
        <button class="ghost sm up" title="เลื่อนขึ้น">↑</button>
        <button class="ghost sm del" title="ลบฉาก">✕</button>
        <input type="file" accept="video/*" class="ownFile" hidden>
      </div>
      <details class="prompts"><summary class="hint">ดูพรอมต์วิดีโอ (คัดลอกไปทำเองได้)</summary><pre class="pVid"></pre></details>`;
    const lim = () => {
      const len = s.text.length;
      const el = d.querySelector('.lim');
      el.textContent = `${len}/${max} ตัวอักษร${len > max ? ` — ยาวเกิน อาจพูดไม่จบใน ${S.settings.seconds} วิ` : ''}`;
      el.style.color = len > max ? 'var(--warn)' : '';
    };
    d.querySelector('.sel').onchange = e => { s.sel = e.target.checked; save(); renderScene(i); };
    d.querySelector('.dlg').oninput = e => { s.text = e.target.value; lim(); save(); };
    const who = d.querySelector('.who');
    if (who) who.onclick = () => { s.sp = s.sp === 'A' ? 'B' : 'A'; save(); renderScenes(); };
    d.querySelector('.prompts').ontoggle = () => { d.querySelector('.pVid').textContent = P.buildVideoPrompt(s, S.mode, S.hosts, S.settings); };
    d.querySelector('.one').onclick = e => withBusy(e.target, () => runScenes([i]));
    d.querySelector('.redo').onclick = async () => { delete VIDEOS[s.id]; delete S.res[s.id]; await MPAStore.del('v:' + s.id); save(); renderScene(i); };
    d.querySelector('.own').onclick = () => d.querySelector('.ownFile').click();
    d.querySelector('.ownFile').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      await putVideo(s, await blobToDataUrl(f));
      toast(`ใช้วิดีโอของคุณกับฉาก ${s.no} แล้ว`, 'ok');
    };
    d.querySelector('.up').onclick = () => { if (i > 0) { S.scenes.splice(i - 1, 0, S.scenes.splice(i, 1)[0]); save(); renderScenes(); } };
    d.querySelector('.del').onclick = async () => {
      if (!confirm(`ลบฉาก ${s.no}?`)) return;
      S.scenes.splice(i, 1); delete VIDEOS[s.id]; await MPAStore.del('v:' + s.id); save(); renderScenes();
    };
    box.appendChild(d);
    lim();
    renderScene(i);
  });
  const done = S.scenes.filter(s => VIDEOS[s.id]).length;
  $('#sceneSum').textContent = S.scenes.length ? `${S.scenes.length} ฉาก ≈ ${S.scenes.length * S.settings.seconds} วิ (ก่อนตัดต่อ) · มีวิดีโอ ${done}` : '';
}
async function putVideo(s, dataUrl) {
  VIDEOS[s.id] = dataUrl;
  S.res[s.id] = 'done';
  await MPAStore.set('v:' + s.id, dataUrl);
  save();
  const i = S.scenes.indexOf(s);
  renderScene(i);
  $('#sceneSum').textContent = `${S.scenes.length} ฉาก · มีวิดีโอ ${S.scenes.filter(x => VIDEOS[x.id]).length}`;
}
function downloadScript() {
  const txt = P.scriptText(S);
  download('data:text/plain;charset=utf-8,' + encodeURIComponent('﻿' + txt), 'script.txt');
  if (S.adv.autoDl !== '1') navigator.clipboard.writeText(txt).then(() => toast('คัดลอกบทแล้ว', 'ok'));
}

// ---------------- 5. generate ----------------
function progress(done, total, label) {
  $('#progress').hidden = false;
  $('#progress i').style.width = (total ? (done / total) * 100 : 0) + '%';
  $('#progress span').textContent = label || `${done}/${total}`;
}
async function runScene(s) {
  S.res[s.id] = 'run'; save(); renderScene(S.scenes.indexOf(s));
  try {
    const r = await metaGen({ images: [FRAME], prompt: P.buildVideoPrompt(s, S.mode, S.hosts, S.settings), expect: 'video', timeoutMs: S.adv.tVid * 1000 });
    const v = await toDataUrl(r.media[0].src, r.tabId);
    await putVideo(s, v);
    download(v, `scene${nn(S.scenes.indexOf(s))}_${s.sp}.${extOf(v, 'video')}`);
  } catch (e) {
    S.res[s.id] = e.message === 'ABORTED' ? '' : 'err';
    save(); renderScene(S.scenes.indexOf(s));
    throw e;
  }
}
async function runScenes(only) {
  if (!FRAME) { toast('สร้างหรือใส่ภาพฉากนิ่งก่อน (ขั้นที่ 2)', 'err'); return; }
  if (!S.scenes.length) { toast('เตรียมบทก่อน (ขั้นที่ 3-4)', 'err'); return; }
  const list = only || S.scenes.map((s, i) => (s.sel && !VIDEOS[s.id] ? i : -1)).filter(i => i >= 0);
  if (!list.length) { toast(S.scenes.some(s => s.sel) ? 'ทุกฉากที่เลือกมีวิดีโอแล้ว ไปขั้นตัดต่อได้เลย' : 'ยังไม่ได้เลือกฉาก', 'ok'); return; }
  $('#stop').hidden = false;
  let ok = 0, fail = 0;
  try {
    for (let k = 0; k < list.length; k++) {
      if (STOP) break;
      const s = S.scenes[list[k]];
      progress(k, list.length, `ฉาก ${s.no} (${k + 1}/${list.length})`);
      try { await runScene(s); ok++; } catch (e) {
        if (e.message === 'ABORTED') break;
        fail++;
        log(`ฉาก ${s.no} ผิดพลาด:`, e.message);
        toast(`ฉาก ${s.no}: ${e.message} — ข้ามไปฉากถัดไป`, 'err');
      }
    }
  } finally {
    $('#stop').hidden = true;
    progress(list.length, list.length, STOP ? 'หยุดแล้ว' : `เสร็จ ${ok}/${list.length}`);
  }
  if (!STOP) toast(`สร้างวิดีโอเสร็จ ${ok} ฉาก${fail ? `, ผิดพลาด ${fail}` : ' — ไปขั้นที่ 6 ตัดต่อได้เลย'}`, fail ? 'err' : 'ok');
}
async function stopAll() {
  STOP = true;
  const t = await metaTab();
  if (t) sendTab(t.id, { ns: 'mpa-meta', cmd: 'abort' });
  toast('กำลังหยุด…');
}

// ---------------- settings / advanced ----------------
function renderSettings() {
  $('#scenesN').value = S.settings.scenes;
  $('#seconds').value = String(S.settings.seconds);
  $('#tone').innerHTML = opts(P.TONES, S.settings.tone);
}
function bindSettings() {
  const setN = v => { S.settings.scenes = Math.max(1, Math.min(30, Number(v) || 1)); $('#scenesN').value = S.settings.scenes; save(); };
  $('#scenesN').onchange = e => setN(e.target.value);
  $$('[data-step]').forEach(b => (b.onclick = () => setN(S.settings.scenes + Number(b.dataset.step))));
  $('#seconds').onchange = e => { S.settings.seconds = Number(e.target.value); save(); renderScenes(); };
  $('#tone').onchange = e => { S.settings.tone = e.target.value; save(); };
  $('#title').oninput = e => { S.title = e.target.value; save(); };
  $('#caption').oninput = e => {
    const v = e.target.value;
    S.hashtags = (v.match(/#[^\s#]+/g) || []);
    S.caption = v.replace(/#[^\s#]+/g, '').replace(/\s{2,}/g, ' ').trim();
    save();
  };
}
const ADV = ['tImg', 'tVid', 'autoDl', 'folder', 'newChatUrl', 'selJson'];
function bindAdv() {
  ADV.forEach(k => {
    const el = $('#' + k);
    el.value = S.adv[k];
    el.addEventListener('change', e => { S.adv[k] = el.type === 'number' ? Number(e.target.value) : e.target.value; save(); });
  });
  $('#reset').onclick = async () => {
    if (!confirm('ล้างรูป บท ภาพฉาก และวิดีโอทั้งหมด?')) return;
    await MPAStore.clear();
    await chrome.storage.local.remove(['mpa', 'mpaEdit']);
    location.reload();
  };
}

// ---------------- init ----------------
async function init() {
  const st = await chrome.storage.local.get('mpa');
  if (st.mpa) {
    const o = st.mpa;
    S = Object.assign(JSON.parse(JSON.stringify(DEF)), o, {
      settings: Object.assign({}, DEF.settings, o.settings),
      adv: Object.assign({}, DEF.adv, o.adv),
      hosts: [0, 1].map(k => Object.assign({}, DEF.hosts[k], (o.hosts || [])[k]))
    });
    for (const k of Object.keys(S.res || {})) if (S.res[k] === 'run') delete S.res[k];
  }
  FACES[0] = (await MPAStore.get('face:0')) || null;
  FACES[1] = (await MPAStore.get('face:1')) || null;
  FRAME = (await MPAStore.get('frame')) || null;
  for (const s of S.scenes) { const v = await MPAStore.get('v:' + s.id); if (v) VIDEOS[s.id] = v; }

  $$('#modeSeg button').forEach(b => (b.onclick = () => {
    if (S.mode === b.dataset.v) return;
    S.mode = b.dataset.v;
    if (S.mode === 'solo') S.scenes.forEach(s => (s.sp = 'A'));
    if (FRAME) toast('เปลี่ยนจำนวนคนพูดแล้ว อย่าลืมสร้างภาพฉากนิ่งใหม่', '');
    save(); renderMode(); renderFrame();
  }));
  $$('#srcSeg button').forEach(b => (b.onclick = () => { S.src = b.dataset.v; save(); renderSrc(); }));
  $('#keyword').value = S.keyword;
  $('#keyword').oninput = e => { S.keyword = e.target.value; save(); };
  $('#customTopic').value = S.customTopic;
  $('#customTopic').oninput = e => { S.customTopic = e.target.value; save(); renderTopics(); };
  $('#ownText').value = S.ownText;
  $('#ownText').oninput = e => { S.ownText = e.target.value; save(); };

  bindSettings(); bindAdv();
  renderMode(); renderStudios(); renderFrame(); renderSrc(); renderCats(); renderTopics(); renderSettings(); renderScenes();

  document.addEventListener('paste', async e => {
    if (e.target.matches && e.target.matches('input,textarea')) return;
    const f = [...((e.clipboardData || {}).items || [])].filter(it => it.type.startsWith('image/')).map(it => it.getAsFile())[0];
    if (!f) return;
    e.preventDefault();
    const focusK = document.activeElement && document.activeElement.closest && document.activeElement.closest('.host');
    let k = focusK ? Number(focusK.dataset.k) : FACES.slice(0, nHosts()).findIndex(x => !x);
    if (k < 0) k = 0;
    await setFace(k, await normalizeImage(await blobToDataUrl(f)), 'own');
    toast(`วางรูปให้คนที่ ${k + 1} แล้ว`, 'ok');
  });

  $('#makeFrame').onclick = e => withBusy(e.target, makeFrame);
  $('#ownFrame').onclick = () => $('#ownFrameFile').click();
  $('#ownFrameFile').onchange = async e => { const f = e.target.files[0]; if (f) { PICKS.frame = []; await setFrame(await normalizeImage(await blobToDataUrl(f), 1920), 'own'); } e.target.value = ''; };
  $('#clearFrame').onclick = () => { PICKS.frame = []; setFrame(null); };
  $('#askTopics').onclick = e => withBusy(e.target, askTopics);
  $('#bankTopics').onclick = useBank;
  $('#writeAI').onclick = e => withBusy(e.target, writeScript);
  $('#splitOwn').onclick = e => withBusy(e.target, splitOwn);
  $('#arrangeOwn').onclick = e => withBusy(e.target, arrangeOwn);
  $('#addScene').onclick = () => {
    const last = S.scenes[S.scenes.length - 1];
    S.scenes.push({ id: uid(), no: S.scenes.length + 1, sp: S.mode === 'duo' && last && last.sp === 'A' ? 'B' : 'A', text: '', emo: '', sel: true });
    save(); renderScenes();
  };
  $('#dlScript').onclick = downloadScript;
  $('#run').onclick = e => withBusy(e.target, () => runScenes());
  $('#stop').onclick = stopAll;
  $('#openEditor').onclick = async () => {
    await chrome.storage.local.set({ mpa: S });
    if (!S.scenes.some(s => VIDEOS[s.id])) toast('ยังไม่มีวิดีโอ — หน้าตัดต่อจะว่าง (ใส่วิดีโอของคุณเองในแต่ละฉากได้)', 'err');
    chrome.tabs.create({ url: chrome.runtime.getURL('editor.html') });
  };
  $('#openMeta').onclick = async () => { const t = await metaTab(); if (t) chrome.tabs.update(t.id, { active: true }); else chrome.tabs.create({ url: S.adv.newChatUrl }); };
  setDot(!!(await metaTab()));
  chrome.tabs.onUpdated.addListener(async () => setDot(!!(await metaTab())));
}
init();
