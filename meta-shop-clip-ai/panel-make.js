// META SHOP CLIP AI v2 — clip making with real product photos (lib/render.js) and the text overlay for Meta AI videos.
/* global S, DEF, IMAGES, MEDIA, MSCStore, MSCRender, P, $, $$, log, toast, save, nn, putMedia, setRes, download, renderClips, renderTTPlan, blobToDataUrl */
const VOICE_FILES = {}; // clip index -> ArrayBuffer (user's own voice file)
let RENDER_SIGNAL = null;

const MAKE_FIELDS = ['mode', 'theme', 'voice', 'musicVol'];
function bindMake() {
  const th = $('#mk_theme');
  th.innerHTML = '<option value="auto">สลับธีมทุกคลิป</option>' + Object.entries(MSCRender.THEMES).map(([k, v]) => `<option value="${k}">${v.th}</option>`).join('');
  MAKE_FIELDS.forEach(k => {
    const el = $('#mk_' + k);
    el.value = S.make[k];
    el.addEventListener('change', e => { S.make[k] = k === 'musicVol' ? Number(e.target.value) : e.target.value; save(); syncMake(); });
  });
  ['music', 'overlay', 'fastScript'].forEach(k => {
    const el = $('#mk_' + k);
    el.checked = !!S.make[k];
    el.addEventListener('change', e => { S.make[k] = e.target.checked; save(); syncMake(); });
  });
  $('#previewFrame').onclick = () => previewStill();
  syncMake();
}
function syncMake() {
  const real = S.make.mode === 'real';
  $$('.mk-real').forEach(e => (e.hidden = !real));
  $$('.mk-meta').forEach(e => (e.hidden = real));
  $('#s5title').textContent = real ? 'สร้างคลิปจากรูปสินค้าจริง' : 'สร้างคลิปด้วย Meta AI';
  $('#s5hint').textContent = real
    ? 'ทำในเครื่องทันที ใช้รูปสินค้าจริง ใส่ราคา ยอดขาย ซับไทย เพลง และปุ่มกดตะกร้า ใช้เวลาเท่าความยาวคลิป'
    : 'ทำทีละคลิป: ภาพฉาก → ภาพตัวละครถือสินค้า → วิดีโอ ระหว่างทำงานอย่าปิดแผงนี้และแท็บ meta.ai';
  $$('.voiceBtn').forEach(b => (b.hidden = S.make.voice !== 'file'));
  $('#elevenBox').hidden = S.make.voice !== 'eleven';
  if (S.clips.length) S.clips.forEach((c, i) => typeof renderClip === 'function' && renderClip(i));
}
function themeFor(i) { return S.make.theme === 'auto' ? MSCRender.THEME_IDS[i % MSCRender.THEME_IDS.length] : S.make.theme; }

async function voiceFor(i) {
  const c = S.clips[i];
  const v = S.make.voice;
  if (v === 'file') { if (!VOICE_FILES[i]) log(`คลิป ${i + 1}: ยังไม่ได้ใส่ไฟล์เสียง — ทำแบบไม่มีเสียงพากย์`); return VOICE_FILES[i] ? [VOICE_FILES[i]] : null; }
  if (!c.dialogue) return null;
  try {
    if (v === 'google') return await MSCRender.ttsGoogle(c.dialogue);
    if (v === 'eleven') return await MSCRender.ttsEleven(c.dialogue, S.adv.elevenKey, S.adv.elevenVoice, S.adv.elevenModel);
  } catch (e) {
    log(`เสียงพากย์คลิป ${i + 1} ไม่สำเร็จ:`, e.message);
    toast(`เสียงพากย์ไม่สำเร็จ (${e.message}) — ทำคลิปแบบไม่มีเสียงพากย์`, 'err');
  }
  return null;
}

function renderOpts(i, extra) {
  return Object.assign({
    canvas: $('#renderCanvas'), fontBase: chrome.runtime.getURL('fonts/'),
    product: S.product, clip: S.clips[i], facts: S.product.facts || {},
    theme: themeFor(i), variant: i, seconds: S.settings.seconds,
    music: S.make.music, musicVol: S.make.musicVol,
    onWarn: m => log(m),
    onProgress: (t, T) => { $('#renderBar i').style.width = Math.min(100, (t / T) * 100) + '%'; }
  }, extra || {});
}
async function runRender(i, opts, name) {
  $('#renderBox').hidden = false;
  RENDER_SIGNAL = { stop: false };
  try {
    const r = await MSCRender.render(Object.assign(opts, { signal: RENDER_SIGNAL }));
    const du = await blobToDataUrl(r.blob);
    log(`คลิป ${i + 1}: ทำเสร็จ ${r.seconds.toFixed(1)} วิ (${(r.blob.size / 1048576).toFixed(1)} MB, ${r.ext})`);
    await putMedia(i, 'video', du);
    if (S.adv.autoDl === '1') download(du, `clip${nn(i)}_${name}.${r.ext}`);
    return du;
  } finally {
    RENDER_SIGNAL = null;
    $('#renderBox').hidden = true;
  }
}
async function renderReal(i) {
  setRes(i, 'video', 'run');
  try {
    const voice = await voiceFor(i);
    await runRender(i, renderOpts(i, { images: IMAGES.slice(0, MAX_IMAGES), voice }), 'final');
    setRes(i, 'video', 'done');
  } catch (e) { setRes(i, 'video', e.message === 'ABORTED' ? '' : 'err'); throw e; }
}
async function renderOverlay(i) {
  const m = MEDIA[i];
  if (!m || !m.video) return;
  log(`คลิป ${i + 1}: ใส่หัวข้อ ราคา ซับ และปุ่มตะกร้าลงวิดีโอ Meta AI`);
  await runRender(i, renderOpts(i, { video: m.video, music: S.make.music && S.make.musicVol > 0, musicVol: S.make.musicVol * 0.5 }), '4_final');
}
async function previewStill() {
  if (!IMAGES.length) { toast('ใส่รูปสินค้าก่อน', 'err'); return; }
  const i = Math.max(0, S.clips.findIndex(c => c.sel));
  const clip = S.clips[i] || P.normalizeClip({}, 0, (S.settings.cats || ['review'])[0], S.product, S.settings);
  $('#renderBox').hidden = false;
  const t = [0.9, (Number(S.settings.seconds) || 10) * 0.55, (Number(S.settings.seconds) || 10) - 0.8];
  const k = (previewStill.k = ((previewStill.k || 0) + 1) % 3);
  await MSCRender.still(Object.assign(renderOpts(i, { images: IMAGES.slice(0, MAX_IMAGES) }), { clip }), t[k]);
  toast(['ภาพตัวอย่าง: ช่วงเปิดคลิป', 'ภาพตัวอย่าง: กลางคลิป', 'ภาพตัวอย่าง: ช่วงปิด (กดตะกร้า)'][k] + ' — กดอีกครั้งดูช่วงถัดไป');
}
