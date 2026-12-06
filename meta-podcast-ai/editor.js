// META PODCAST AI — editor: cut silence / bad takes, pan to the speaker, Thai subtitles, merge into one file.
/* global MPP, MPE, MPAStore */
const P = MPP, E = MPE;
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = 1080, H = 1920, FPS = 30;

const EDEF = {
  cutSilence: true, tailCut: true, thr: -62, minSil: 0.35, pad: 0.12, slack: 1.35,
  camStyle: 'pan', zoom: null, leftX: 0.28, rightX: 0.72, faceY: 0.4, openWide: true,
  subs: true, subSize: 62, subY: 0.7,
  scenes: {} // id -> { cuts:[{s,e}], off, sub }
};
let S = null;          // side panel state (read only here)
let ED = JSON.parse(JSON.stringify(EDEF));
let SC = [];           // loaded scenes: { id, no, sp, text, url, video, duration, lv, speech }
let TL = null, SHOTS = [], CUES = [];
let ac = null, bus = null, monitor = null, dest = null;
let PLAYING = null;    // { stop:true }
const view = $('#view'), ctx = view.getContext('2d');
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;

function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast ' + type; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), type === 'err' ? 9000 : 4500);
}
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => chrome.storage.local.set({ mpaEdit: ED }), 250); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const per = id => (ED.scenes[id] = ED.scenes[id] || { cuts: [], off: false, sub: null });
const duo = () => S && S.mode === 'duo';
const zoom = () => ED.zoom || (duo() ? 1.6 : 1.15);

// ---------------- audio ----------------
function audio() {
  if (ac) return;
  ac = new AudioContext();
  bus = ac.createGain();
  monitor = ac.createGain();
  dest = ac.createMediaStreamDestination();
  bus.connect(monitor).connect(ac.destination);
  bus.connect(dest);
}
async function analyse(sc) {
  try {
    const buf = await (await fetch(sc.url)).arrayBuffer();
    const off = new OfflineAudioContext(1, 1, 16000);
    const ab = await off.decodeAudioData(buf);
    const mono = new Float32Array(ab.length);
    for (let c = 0; c < ab.numberOfChannels; c++) { const d = ab.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / ab.numberOfChannels; }
    sc.lv = E.levels(mono, ab.sampleRate);
    sc.autoThr = E.autoThreshold(sc.lv);
  } catch (e) {
    console.warn('no audio', e);
    sc.lv = null;
  }
}
function detect(sc) {
  if (!sc.lv) { sc.speech = null; return; }
  const thr = ED.thr <= -62 ? 'auto' : ED.thr;
  sc.speech = E.detectSpeech(sc.lv, { threshold: thr, minSilence: ED.minSil, pad: ED.pad, duration: sc.duration });
}

// ---------------- load ----------------
async function load() {
  const st = await chrome.storage.local.get(['mpa', 'mpaEdit']);
  S = st.mpa;
  if (st.mpaEdit) ED = Object.assign(JSON.parse(JSON.stringify(EDEF)), st.mpaEdit);
  SC.forEach(sc => { if (sc.video) { sc.video.pause(); sc.video.removeAttribute('src'); } });
  SC = [];
  if (!S || !S.scenes || !S.scenes.length) { $('#scenes').innerHTML = '<div class="empty">ยังไม่มีบท/วิดีโอ — ทำขั้นที่ 1-5 ในแผงด้านข้างก่อน</div>'; return; }
  $('#projTitle').textContent = S.title || 'META PODCAST AI';
  document.querySelectorAll('.duo').forEach(el => (el.hidden = !duo()));
  audio();
  for (const s of S.scenes) {
    const data = await MPAStore.get('v:' + s.id);
    if (!data) continue;
    const blob = await (await fetch(data)).blob();
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.src = url; v.preload = 'auto'; v.playsInline = true; v.crossOrigin = 'anonymous';
    await new Promise(res => { v.onloadedmetadata = res; v.onerror = res; });
    const sc = { id: s.id, no: s.no, sp: duo() ? s.sp : 'A', text: s.text, url, video: v, duration: v.duration || 0 };
    ac.createMediaElementSource(v).connect(bus);
    await analyse(sc);
    detect(sc);
    SC.push(sc);
  }
  if (!SC.length) { $('#scenes').innerHTML = '<div class="empty">ยังไม่มีวิดีโอฉากไหนเลย — กด ▶ เริ่มสร้างวิดีโอ ในแผงด้านข้าง หรือใส่ 🎞 วิดีโอของคุณ</div>'; return; }
  renderScenes();
  rebuild();
  await still(0, 0.5);
}

// ---------------- timeline ----------------
function keepOf(sc) {
  const p = per(sc.id);
  if (p.off) return [];
  return E.keepRanges({ duration: sc.duration, speech: sc.speech, cuts: p.cuts, text: sc.text }, { cutSilence: ED.cutSilence, tailCut: ED.tailCut, slack: ED.slack });
}
function rebuild() {
  TL = E.timeline(SC.map(sc => ({ keep: keepOf(sc), sp: sc.sp })));
  SHOTS = E.shots(TL, { mode: duo() ? 'duo' : 'solo', leftX: ED.leftX, rightX: ED.rightX, faceY: ED.faceY, zoom: zoom(), openWide: ED.openWide });
  CUES = [];
  SC.forEach((sc, k) => {
    const pieces = TL.pieces.filter(p => p.scene === k);
    const text = per(sc.id).sub != null ? per(sc.id).sub : sc.text;
    CUES.push(...E.sceneCues(text, pieces, 34, SEG));
  });
  $('#time').textContent = `0:00.0 / ${E.fmtTime(TL.total)}`;
  SC.forEach((sc, k) => drawWave(k));
}

// ---------------- drawing ----------------
function drawFrame(v, t) {
  if (!v || !v.videoWidth) return;
  const cam = E.cameraAt(SHOTS, t, { style: ED.camStyle, panTime: 0.6 });
  const r = E.cropRect(v.videoWidth, v.videoHeight, cam, W / H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(v, r.sx, r.sy, r.w, r.h, 0, 0, W, H);
  if (ED.subs) {
    const cue = CUES.find(c => t >= c.t0 && t < c.t1);
    if (cue) drawSub(cue.text);
  }
}
function drawSub(text) {
  const size = ED.subSize;
  ctx.font = `500 ${size}px Kanit, "Noto Sans Thai", "Leelawadee UI", Tahoma, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = E.wrapLines(text, W * 0.84, s => ctx.measureText(s).width, SEG);
  const lh = size * 1.32;
  let y = H * ED.subY - ((lines.length - 1) * lh) / 2;
  for (const line of lines) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = 'rgba(0,0,0,.85)';
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = size * 0.25; ctx.shadowOffsetY = size * 0.05;
    ctx.strokeText(line, W / 2, y);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#fff';
    ctx.fillText(line, W / 2, y);
    y += lh;
  }
}
function seek(v, t) {
  return new Promise(res => {
    if (Math.abs(v.currentTime - t) < 0.01 && v.readyState >= 2) return res();
    const done = () => { v.removeEventListener('seeked', done); res(); };
    v.addEventListener('seeked', done);
    v.currentTime = t;
    setTimeout(done, 3000);
  });
}
// Show one frame of scene k at source time s.
async function still(k, s) {
  const sc = SC[k];
  if (!sc || PLAYING) return;
  await seek(sc.video, s);
  const p = TL.pieces.find(x => x.scene === k && s >= x.s && s < x.e) || TL.pieces.find(x => x.scene === k);
  drawFrame(sc.video, p ? p.t0 + Math.max(0, s - p.s) : 0);
}

// ---------------- playback / recording ----------------
async function run(opts) {
  if (PLAYING) return null;
  const pieces = TL.pieces.filter(p => opts.scene == null || p.scene === opts.scene);
  if (!pieces.length) { toast('ไม่มีช่วงที่ใช้ได้ (ตัดหมดแล้ว?)', 'err'); return null; }
  await ac.resume();
  await document.fonts.load(`500 ${ED.subSize}px Kanit`);
  const me = (PLAYING = { stop: false });
  $('#stopPlay').hidden = false;
  let rec = null, chunks = [], mime = '';
  monitor.gain.value = opts.record ? 0 : 1;
  if (opts.record) {
    mime = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find(m => MediaRecorder.isTypeSupported(m)) || '';
    const stream = new MediaStream([...view.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10e6, audioBitsPerSecond: 192e3 });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  }
  const total = opts.scene == null ? TL.total : pieces.reduce((a, p) => a + p.t1 - p.t0, 0);
  let doneLen = 0;
  try {
    for (const p of pieces) {
      if (me.stop) break;
      const v = SC[p.scene].video;
      await seek(v, p.s);
      drawFrame(v, p.t0);
      if (rec) { if (rec.state === 'inactive') rec.start(1000); else rec.resume(); }
      await v.play().catch(() => {});
      await new Promise(res => {
        const tick = () => {
          if (me.stop || v.ended || v.currentTime >= p.e - 0.012) return res();
          const t = p.t0 + Math.max(0, v.currentTime - p.s);
          drawFrame(v, t);
          const shown = doneLen + (v.currentTime - p.s);
          $('#time').textContent = `${E.fmtTime(shown)} / ${E.fmtTime(total)}`;
          if (opts.onProgress) opts.onProgress(shown / total);
          requestAnimationFrame(tick);
        };
        tick();
      });
      v.pause();
      if (rec && rec.state === 'recording') rec.pause();
      doneLen += p.t1 - p.t0;
    }
  } finally {
    SC.forEach(sc => sc.video.pause());
    PLAYING = null;
    $('#stopPlay').hidden = true;
    monitor.gain.value = 1;
  }
  if (!rec) return null;
  if (rec.state === 'paused') rec.resume();
  const stopped = new Promise(res => (rec.onstop = res));
  rec.stop();
  await stopped;
  if (me.stop) return null;
  return new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
}

async function exportAll() {
  if (!TL || !TL.pieces.length) { toast('ยังไม่มีอะไรให้รวม', 'err'); return; }
  const btn = $('#export');
  btn.disabled = true;
  $('#progress').hidden = false;
  const bar = f => { $('#progress i').style.width = Math.round(f * 100) + '%'; $('#progress span').textContent = Math.round(f * 100) + '%'; };
  try {
    const blob = await run({ record: true, onProgress: bar });
    if (!blob) { $('#progress span').textContent = 'หยุดแล้ว'; return; }
    bar(1);
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(blob);
    const name = `${P.safeName((S.adv && S.adv.folder) || 'MetaPodcast')}/${P.safeName(S.title || 'podcast')}/podcast_final.${ext}`;
    try { await chrome.downloads.download({ url, filename: name, conflictAction: 'uniquify', saveAs: false }); } catch (e) {
      await chrome.downloads.download({ url, filename: `MetaPodcast/podcast_final.${ext}`, conflictAction: 'uniquify', saveAs: false });
    }
    const box = $('#result');
    box.hidden = false;
    box.innerHTML = `<video src="${url}" controls playsinline></video><div><b>รวมคลิปเสร็จแล้ว</b><div class="hint">ยาว ${E.fmtTime(TL.total)} · ${ext.toUpperCase()} · ${(blob.size / 1048576).toFixed(1)} MB<br>บันทึกไว้ใน Downloads/${esc(name)}</div><a href="${url}" download="podcast_final.${ext}">ดาวน์โหลดอีกครั้ง</a></div>`;
    toast('รวมคลิปเสร็จแล้ว', 'ok');
  } catch (e) {
    console.error(e);
    toast('รวมคลิปไม่สำเร็จ: ' + (e.message || e), 'err');
  } finally { btn.disabled = false; }
}

function srt() {
  const ts = t => { const ms = Math.round(t * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  const body = CUES.map((c, i) => `${i + 1}\n${ts(c.t0)} --> ${ts(c.t1)}\n${c.text}\n`).join('\n');
  const url = 'data:text/plain;charset=utf-8,' + encodeURIComponent('﻿' + body);
  chrome.downloads.download({ url, filename: `MetaPodcast/${P.safeName(S.title || 'podcast')}/podcast.srt`, conflictAction: 'uniquify', saveAs: false });
}

// ---------------- scene cards ----------------
function renderScenes() {
  const box = $('#scenes');
  box.innerHTML = '';
  SC.forEach((sc, k) => {
    const p = per(sc.id);
    const d = document.createElement('div');
    d.className = 'scn' + (p.off ? ' off' : '');
    d.dataset.k = k;
    const who = duo() ? `<span class="who ${sc.sp}">🎙 ${esc(P.hostName(S.hosts[sc.sp === 'B' ? 1 : 0], sc.sp === 'B' ? 1 : 0))}</span>` : '';
    d.innerHTML = `
      <div class="h"><b>ฉาก ${sc.no}</b>${who}<span class="hint kept"></span>
        <label class="check" style="margin:0"><input type="checkbox" class="use" ${p.off ? '' : 'checked'}> ใช้</label></div>
      <canvas class="wave" width="1200" height="152"></canvas>
      <textarea class="sub" rows="2" placeholder="ข้อความซับ">${esc(p.sub != null ? p.sub : sc.text)}</textarea>
      <div class="mini">
        <button class="ghost sm play">▶ ฟังฉากนี้ (หลังตัด)</button>
        <button class="ghost sm raw">▷ ฟังต้นฉบับ</button>
        <button class="ghost sm clr">ล้างจุดตัดเอง</button>
      </div>`;
    d.querySelector('.use').onchange = e => { p.off = !e.target.checked; d.classList.toggle('off', p.off); save(); rebuild(); };
    d.querySelector('.sub').oninput = e => { p.sub = e.target.value; save(); rebuild(); };
    d.querySelector('.play').onclick = () => run({ scene: k });
    d.querySelector('.raw').onclick = async () => {
      if (PLAYING) return;
      const v = sc.video; await ac.resume(); monitor.gain.value = 1;
      await seek(v, 0); v.play();
      const me = (PLAYING = { stop: false }); $('#stopPlay').hidden = false;
      const tick = () => {
        if (me.stop || v.paused || v.ended) { v.pause(); PLAYING = null; $('#stopPlay').hidden = true; drawWave(k); return; }
        ctx.drawImage(v, 0, 0, W, H); drawWave(k, v.currentTime); requestAnimationFrame(tick);
      };
      tick();
    };
    d.querySelector('.clr').onclick = () => { p.cuts = []; save(); rebuild(); };
    bindWave(d.querySelector('.wave'), k);
    box.appendChild(d);
  });
}
function drawWave(k, head) {
  const sc = SC[k];
  const cv = document.querySelector(`.scn[data-k="${k}"] .wave`);
  if (!sc || !cv) return;
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, d = sc.duration || 1;
  const X = t => (t / d) * w;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(58,65,80,.55)';
  g.fillRect(0, 0, w, h);
  for (const r of keepOf(sc)) { g.fillStyle = 'rgba(46,204,113,.22)'; g.fillRect(X(r.s), 0, X(r.e) - X(r.s), h); }
  for (const c of per(sc.id).cuts) { g.fillStyle = 'rgba(255,77,94,.45)'; g.fillRect(X(c.s), 0, X(c.e) - X(c.s), h); }
  if (sc.lv) {
    g.fillStyle = '#c4b5fd';
    const n = sc.lv.length;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, (sc.lv[i] + 60) / 60);
      const bh = a * h * 0.9;
      g.fillRect((i / n) * w, (h - bh) / 2, Math.max(1, w / n - 0.5), bh);
    }
    const thr = ED.thr <= -62 ? sc.autoThr : ED.thr;
    const ty = h / 2 - Math.max(0, (thr + 60) / 60) * h * 0.45;
    g.strokeStyle = 'rgba(245,176,65,.6)'; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(0, ty); g.lineTo(w, ty); g.stroke(); g.setLineDash([]);
  } else {
    g.fillStyle = '#9aa3b2'; g.font = '24px sans-serif'; g.fillText('ไม่มีเสียงในวิดีโอนี้', 12, 40);
  }
  if (head != null) { g.fillStyle = '#fff'; g.fillRect(X(head) - 1, 0, 3, h); }
  // time ticks
  g.fillStyle = '#9aa3b2'; g.font = '20px sans-serif';
  for (let t = 1; t < d; t++) g.fillRect(X(t), h - 10, 2, 10);
  const kept = keepOf(sc).reduce((a, r) => a + r.e - r.s, 0);
  const el = document.querySelector(`.scn[data-k="${k}"] .kept`);
  if (el) el.textContent = `${kept.toFixed(1)} / ${d.toFixed(1)} วิ`;
}
function bindWave(cv, k) {
  const sc = SC[k];
  const tAt = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(sc.duration, ((e.clientX - r.left) / r.width) * sc.duration)); };
  let a = null;
  cv.onpointerdown = e => { a = tAt(e); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => {
    if (a == null) return;
    const b = tAt(e);
    drawWave(k);
    const g = cv.getContext('2d'), X = t => (t / sc.duration) * cv.width;
    g.fillStyle = 'rgba(255,77,94,.35)';
    g.fillRect(X(Math.min(a, b)), 0, Math.abs(X(b) - X(a)), cv.height);
  };
  cv.onpointerup = e => {
    if (a == null) return;
    const b = tAt(e), p = per(sc.id);
    const s = Math.min(a, b), en = Math.max(a, b);
    a = null;
    if (en - s < 0.08) {
      // a click: remove a manual cut under the pointer, otherwise show that frame
      const i = p.cuts.findIndex(c => s >= c.s && s <= c.e);
      if (i >= 0) { p.cuts.splice(i, 1); save(); rebuild(); } else { drawWave(k, s); still(k, s); }
      return;
    }
    p.cuts.push({ s, e: en });
    p.cuts = E.union(p.cuts);
    save(); rebuild();
    toast(`ตัดช่วง ${s.toFixed(1)}–${en.toFixed(1)} วิ ของฉาก ${sc.no} ออกแล้ว`, 'ok');
  };
}

// ---------------- settings ----------------
const RANGES = { thr: v => (v <= -62 ? 'อัตโนมัติ' : v + ' dB'), minSil: v => v + ' วิ', pad: v => v + ' วิ', slack: v => '×' + v,
  zoom: v => '×' + v, leftX: v => Math.round(v * 100) + '%', rightX: v => Math.round(v * 100) + '%', faceY: v => Math.round(v * 100) + '%',
  subSize: v => v + 'px', subY: v => Math.round(v * 100) + '%' };
function bindSettings() {
  for (const [k, f] of Object.entries(RANGES)) {
    const el = $('#' + k), lab = $('#' + k + 'V');
    el.value = k === 'zoom' ? zoom() : ED[k];
    lab.textContent = f(Number(el.value));
    el.oninput = () => {
      ED[k] = Number(el.value);
      lab.textContent = f(ED[k]);
      if (['thr', 'minSil', 'pad'].includes(k)) SC.forEach(detect);
      save(); rebuild();
      if (k === 'leftX' || k === 'rightX') {
        const want = k === 'leftX' ? 'A' : 'B';
        const span = TL.spans.find(s => s.sp === want);
        if (span) { const p = TL.pieces.find(x => x.t0 >= span.t0); if (p) { const v = SC[p.scene].video; seek(v, p.s + 0.3).then(() => drawFrame(v, Math.min(span.t1 - 0.01, span.t0 + 1))); } }
      } else if (!PLAYING && TL.pieces.length) {
        const p = TL.pieces[0]; drawFrame(SC[p.scene].video, Math.min(p.t1, p.t0 + 1.5));
      }
    };
  }
  for (const k of ['cutSilence', 'tailCut', 'subs', 'openWide']) {
    const el = $('#' + k);
    el.checked = !!ED[k];
    el.onchange = () => { ED[k] = el.checked; save(); rebuild(); if (!PLAYING && TL.pieces.length) { const p = TL.pieces[0]; drawFrame(SC[p.scene].video, p.t0 + 0.5); } };
  }
  $('#camStyle').value = ED.camStyle;
  $('#camStyle').onchange = e => { ED.camStyle = e.target.value; save(); };
}

async function init() {
  await load();
  bindSettings();
  $('#playAll').onclick = () => run({});
  $('#stopPlay').onclick = () => { if (PLAYING) PLAYING.stop = true; };
  $('#export').onclick = exportAll;
  $('#srt').onclick = srt;
  $('#reload').onclick = async () => { await load(); bindSettings(); toast('โหลดวิดีโอล่าสุดแล้ว', 'ok'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && PLAYING) toast('อย่าสลับแท็บระหว่างเล่น/รวมคลิป ภาพอาจกระตุก', 'err'); });
}
init();
