// META SHOP CLIP AI — in-browser clip renderer (no AI video needed).
// Makes a vertical 1080×1920 clip from the real product photos: Ken Burns slides, hook headline,
// real price / sales badges, feature points, word-pop Thai subtitles, "กดตะกร้า" end card,
// generated background music and an optional voice-over. It can also lay the same text over a
// Meta AI video. Recording uses canvas.captureStream + MediaRecorder (MP4 when Chrome supports it, else WebM).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MSCRender = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = 1080, H = 1920, FPS = 30;
  const FONT = 'Kanit, "Leelawadee UI", "Noto Sans Thai", Tahoma, sans-serif';
  const THEMES = {
    orange: { th: 'ส้มสดใส', a: '#ff5a28', b: '#ffa63d', badge: '#ffe14d', badgeText: '#2a1200', sub: '#ffe14d', bg: '#1d0c05', sticker: '#ff2d45' },
    pink: { th: 'ชมพูน่ารัก', a: '#ff3d8b', b: '#ff9ac6', badge: '#fff27a', badgeText: '#3d0a22', sub: '#ffd1e6', bg: '#22070f', sticker: '#ff2d6f' },
    gold: { th: 'ดำทองพรีเมียม', a: '#b8860b', b: '#f5d76e', badge: '#f5d76e', badgeText: '#141006', sub: '#f5d76e', bg: '#0b0a08', sticker: '#c0392b' },
    mint: { th: 'เขียวมินิมอล', a: '#0fa37f', b: '#7be0c3', badge: '#ffffff', badgeText: '#073d2f', sub: '#b9ffe9', bg: '#03140f', sticker: '#ff4757' },
    blue: { th: 'ฟ้าสดชื่น', a: '#1e6bff', b: '#5fd3ff', badge: '#ffe14d', badgeText: '#08183d', sub: '#bfe9ff', bg: '#040b1d', sticker: '#ff3b30' }
  };
  const THEME_IDS = Object.keys(THEMES);

  // ---------- pure helpers (tested in Node) ----------
  function words(text) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return [];
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      return [...new Intl.Segmenter('th', { granularity: 'word' }).segment(s)].map(x => x.segment);
    }
    return s.split(/(\s+)/);
  }
  // split dialogue into short subtitle chunks (≈ max visible characters each)
  function chunkThai(text, max) {
    max = max || 14;
    const out = [];
    let cur = '';
    for (const w of words(text)) {
      if (/^\s+$/.test(w)) { if (cur.length >= max * 0.6) { out.push(cur.trim()); cur = ''; } else cur += ' '; continue; }
      if ((cur + w).trim().length > max && cur.trim()) { out.push(cur.trim()); cur = ''; }
      cur += w;
      if (/[!?。…]$/.test(w) && cur.trim().length >= 4) { out.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  // give each chunk a time slot proportional to its length
  function timeline(chunks, t0, t1) {
    const total = chunks.reduce((a, c) => a + Math.max(2, c.length), 0) || 1;
    let t = t0;
    return chunks.map(c => {
      const d = (t1 - t0) * Math.max(2, c.length) / total;
      const r = { text: c, t0: t, t1: t + d };
      t += d;
      return r;
    });
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeBack = x => { x = clamp(x, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  function priceText(n) { return n == null || n === '' ? '' : '฿' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function numFrom(s) { const m = /(\d[\d,]*(?:\.\d+)?)/.exec(String(s || '')); return m ? parseFloat(m[1].replace(/,/g, '')) : null; }
  // what to show on screen, from the product form + database facts
  function overlayData(product, clip, facts) {
    product = product || {}; clip = clip || {}; facts = facts || {};
    const sale = numFrom(product.promoPrice) || numFrom(product.price);
    let orig = numFrom(product.promoPrice) ? numFrom(product.price) : null;
    if (orig != null && sale != null && orig <= sale) orig = null;
    const disc = facts.discount || (orig && sale ? Math.round((1 - sale / orig) * 100) : null);
    const chips = [];
    if (facts.soldText) chips.push(`🔥 ขายแล้ว ${facts.soldText} ชิ้น`);
    if (facts.rating) chips.push(`⭐ ${facts.rating}`);
    return {
      headline: clip.headline || clip.hook || product.name || '',
      points: (clip.points && clip.points.length ? clip.points : (product.features || []).slice(0, 3)).slice(0, 3),
      price: priceText(sale), orig: priceText(orig), discount: disc && disc >= 5 ? `-${disc}%` : '',
      promo: product.promo || '', chips, dialogue: clip.dialogue || '', name: product.name || ''
    };
  }

  // ---------- browser-only ----------
  function pickMime() {
    // H.264 MP4 is what TikTok and phones like best; otherwise WebM (TikTok accepts it). A bare 'video/mp4'
    // can mean VP9/Opus inside MP4, which some uploaders reject, so it is the last resort.
    const list = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=avc1,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    return list.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || 'video/webm';
  }
  // MediaRecorder WebM files have no Duration, so players cannot seek. Insert one into the Segment Info.
  function readVint(b, i) {
    const first = b[i];
    let len = 1, mask = 0x80;
    while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 8) return null;
    let v = first & (mask - 1);
    for (let k = 1; k < len; k++) v = v * 256 + b[i + k];
    return { len, v };
  }
  function fixWebmDuration(buf, ms) {
    const b = new Uint8Array(buf);
    for (let i = 0; i < Math.min(b.length - 4, 4096); i++) {
      if (b[i] !== 0x15 || b[i + 1] !== 0x49 || b[i + 2] !== 0xA9 || b[i + 3] !== 0x66) continue;
      const sz = readVint(b, i + 4);
      if (!sz) return buf;
      const start = i + 4 + sz.len, end = start + sz.v;
      const body = b.subarray(start, end);
      for (let k = 0; k < body.length - 1; k++) if (body[k] === 0x44 && body[k + 1] === 0x89) return buf; // already has Duration
      const dur = new Uint8Array(11);
      dur.set([0x44, 0x89, 0x88]);
      new DataView(dur.buffer).setFloat64(3, ms);
      const n = body.length + dur.length;
      const size = new Uint8Array(8);
      size[0] = 0x01;
      for (let k = 7, v = n; k >= 1; k--, v = Math.floor(v / 256)) size[k] = v & 0xff;
      const out = new Uint8Array(start - sz.len + 8 + n + (b.length - end));
      out.set(b.subarray(0, i + 4), 0);
      out.set(size, i + 4);
      out.set(body, i + 12);
      out.set(dur, i + 12 + body.length);
      out.set(b.subarray(end), i + 12 + n);
      return out.buffer;
    }
    return buf;
  }

  let fontsReady = null;
  function loadFonts(base) {
    if (fontsReady) return fontsReady;
    const faces = [
      ['kanit-thai-800-normal.woff2', '800', 'U+0E01-0E5B,U+200C-200D,U+25CC'], ['kanit-latin-800-normal.woff2', '800', 'U+0000-00FF,U+2000-206F,U+20AC,U+0E3F'],
      ['kanit-thai-700-normal.woff2', '700', 'U+0E01-0E5B,U+200C-200D,U+25CC'], ['kanit-latin-700-normal.woff2', '700', 'U+0000-00FF,U+2000-206F,U+20AC,U+0E3F']
    ];
    fontsReady = Promise.all(faces.map(([f, w, range]) => {
      const ff = new FontFace('Kanit', `url(${base}${f})`, { weight: w, unicodeRange: range });
      return ff.load().then(x => document.fonts.add(x)).catch(() => null);
    }));
    return fontsReady;
  }
  const font = (size, weight) => `${weight || 800} ${Math.round(size)}px ${FONT}`;
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('IMG')); i.src = src; }); }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function wrap(ctx, text, maxW, maxLines) {
    const lines = [];
    let cur = '';
    for (const w of words(text)) {
      const test = cur + w;
      if (ctx.measureText(test.trim()).width > maxW && cur.trim()) { lines.push(cur.trim()); cur = w.trimStart(); }
      else cur = test;
    }
    if (cur.trim()) lines.push(cur.trim());
    if (maxLines && lines.length > maxLines) {
      const keep = lines.slice(0, maxLines);
      keep[maxLines - 1] = keep[maxLines - 1].replace(/.$/, '…');
      return keep;
    }
    return lines;
  }
  function outlined(ctx, text, x, y, fill, stroke, lw) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeText(text, x, y); }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }
  function fitFont(ctx, text, maxW, size, minSize, weight) {
    let s = size;
    ctx.font = font(s, weight);
    while (s > minSize && ctx.measureText(text).width > maxW) { s -= 4; ctx.font = font(s, weight); }
    return s;
  }
  function blurred(img) {
    const c = document.createElement('canvas');
    c.width = 270; c.height = 480;
    const x = c.getContext('2d');
    const s = Math.max(c.width / img.width, c.height / img.height);
    x.filter = 'blur(10px) saturate(1.3)';
    x.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
    return c;
  }

  // ---------- music: a short upbeat loop made with WebAudio ----------
  function noiseBuf(actx) {
    const b = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function scheduleMusic(actx, out, t0, T, seed) {
    const rnd = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(Math.abs(seed | 0) + 7);
    const bpm = 108 + Math.floor(rnd() * 18);
    const beat = 60 / bpm;
    const roots = [48, 50, 53, 55, 45, 52];
    const root = roots[Math.floor(rnd() * roots.length)];
    const progs = [[0, 7, 9, 5], [0, 5, 7, 5], [9, 5, 0, 7], [0, 9, 5, 7]];
    const prog = progs[Math.floor(rnd() * progs.length)];
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const nb = noiseBuf(actx);
    const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const nBeats = Math.ceil(T / beat) + 1;
    for (let k = 0; k < nBeats; k++) {
      const t = t0 + k * beat;
      if (t > t0 + T) break;
      const bar = Math.floor(k / 4), inBar = k % 4;
      const chordRoot = root + prog[bar % 4];
      // kick
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      env(g, t, 0.004, 0.9, 0.24); o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
      // hat on the off-beat
      const h = actx.createBufferSource(), hf = actx.createBiquadFilter(), hg = actx.createGain();
      h.buffer = nb; hf.type = 'highpass'; hf.frequency.value = 7500;
      env(hg, t + beat / 2, 0.002, 0.22, 0.05); h.connect(hf).connect(hg).connect(out); h.start(t + beat / 2); h.stop(t + beat / 2 + 0.08);
      // clap on 2 and 4
      if (inBar === 1 || inBar === 3) {
        const c = actx.createBufferSource(), cf = actx.createBiquadFilter(), cg = actx.createGain();
        c.buffer = nb; cf.type = 'bandpass'; cf.frequency.value = 1700; cf.Q.value = 0.8;
        env(cg, t, 0.003, 0.32, 0.13); c.connect(cf).connect(cg).connect(out); c.start(t); c.stop(t + 0.2);
      }
      // bass eighths
      for (const off of [0, 0.5]) {
        const b = actx.createOscillator(), bf = actx.createBiquadFilter(), bg = actx.createGain();
        b.type = 'sawtooth'; b.frequency.value = hz(chordRoot - 12 + (off && inBar === 3 ? 7 : 0));
        bf.type = 'lowpass'; bf.frequency.value = 420;
        env(bg, t + off * beat, 0.01, 0.2, beat * 0.4); b.connect(bf).connect(bg).connect(out); b.start(t + off * beat); b.stop(t + off * beat + beat * 0.5);
      }
      // chord stab on the "and" of 2 and 4
      if (inBar === 1 || inBar === 3) {
        for (const iv of [12, 16 + (prog[bar % 4] === 9 ? -1 : 0), 19]) {
          const p = actx.createOscillator(), pg = actx.createGain();
          p.type = 'triangle'; p.frequency.value = hz(chordRoot + iv);
          env(pg, t + beat / 2, 0.005, 0.06, 0.28); p.connect(pg).connect(out); p.start(t + beat / 2); p.stop(t + beat / 2 + 0.35);
        }
      }
    }
  }

  // ---------- voice ----------
  async function decodeAll(actx, bufs) {
    const list = [];
    for (const b of bufs || []) { if (b) list.push(await actx.decodeAudioData(b.slice(0))); }
    if (!list.length) return null;
    const gap = Math.round(actx.sampleRate * 0.08);
    const len = list.reduce((a, b) => a + b.length + gap, 0);
    const out = actx.createBuffer(1, len, actx.sampleRate);
    const d = out.getChannelData(0);
    let o = 0;
    for (const b of list) {
      const src = b.getChannelData(0);
      if (b.sampleRate === actx.sampleRate) d.set(src, o);
      else for (let i = 0; i < b.duration * actx.sampleRate && o + i < len; i++) d[o + i] = src[Math.floor(i * b.sampleRate / actx.sampleRate)] || 0;
      o += Math.round(b.duration * actx.sampleRate) + gap;
    }
    return out;
  }
  // Google Translate voice (free, unofficial — may stop working); max ~180 chars per request
  async function ttsGoogle(text) {
    const parts = [];
    let cur = '';
    for (const w of words(text)) { if ((cur + w).length > 170) { parts.push(cur); cur = ''; } cur += w; }
    if (cur.trim()) parts.push(cur);
    const out = [];
    for (const p of parts) {
      const u = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=th&client=tw-ob&q=' + encodeURIComponent(p.trim());
      const r = await fetch(u, { credentials: 'omit' });
      if (!r.ok) throw new Error('เสียง Google ใช้ไม่ได้ตอนนี้ (' + r.status + ')');
      out.push(await r.arrayBuffer());
    }
    return out;
  }
  async function ttsEleven(text, key, voiceId, model) {
    if (!key) throw new Error('ยังไม่ได้ใส่ ElevenLabs API key');
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId || 'pNInz6obpgDQGcFmaJgB')}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: model || 'eleven_v3' })
    });
    if (!r.ok) throw new Error('ElevenLabs ตอบกลับ ' + r.status + ' ' + (await r.text()).slice(0, 120));
    return [await r.arrayBuffer()];
  }

  // ---------- frame drawing ----------
  function drawSlides(ctx, S, t) {
    const n = S.imgs.length;
    const sd = S.slideDur;
    const k = Math.floor(t / sd);
    const idx = k % n, local = (t - k * sd) / sd;
    const img = S.imgs[idx], prev = S.imgs[(idx - 1 + n) % n];
    // background: blurred photo + dark gradient
    ctx.drawImage(S.blur[idx], -40, -40, W + 80, H + 80);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.45, 'rgba(0,0,0,.15)'); g.addColorStop(1, 'rgba(0,0,0,.7)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const C = S.card;
    const tr = k > 0 ? easeOut((t - k * sd) / 0.35) : 1;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
    rr(ctx, C.x, C.y, C.w, C.h, C.r); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, C.x, C.y, C.w, C.h, C.r); ctx.clip();
    const drawImg = (im, l, alpha, dx) => {
      const s0 = Math.min(C.w / im.width, C.h / im.height);
      const z = 1.0 + 0.09 * l;
      const s = s0 * z * (S.variant % 2 ? 1.06 : 1);
      const dir = (k % 2 ? -1 : 1) * 26 * (l - 0.5);
      ctx.globalAlpha = alpha;
      ctx.drawImage(im, C.x + (C.w - im.width * s) / 2 + dir + (dx || 0), C.y + (C.h - im.height * s) / 2, im.width * s, im.height * s);
      ctx.globalAlpha = 1;
    };
    if (tr < 1 && n > 1) {
      if (S.variant % 2) { drawImg(prev, 1, 1, -tr * C.w); drawImg(img, local, 1, (1 - tr) * C.w); }
      else { drawImg(prev, 1, 1); drawImg(img, local, tr); }
    } else drawImg(img, local, 1);
    if (tr < 1 && k > 0) { ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - tr)})`; ctx.fillRect(C.x, C.y, C.w, C.h); }
    ctx.restore();
  }
  function drawVideoBase(ctx, S) {
    const v = S.video;
    const vw = v.videoWidth || W, vh = v.videoHeight || H;
    const s = Math.max(W / vw, H / vh);
    ctx.drawImage(v, (W - vw * s) / 2, (H - vh * s) / 2, vw * s, vh * s);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.25, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function drawHeadline(ctx, S, t) {
    const D = S.data, th = S.theme;
    if (!D.headline) return;
    if (S.video && t > 3.2) return;
    const p = easeBack(t / 0.45);
    ctx.save();
    ctx.translate(W / 2, S.headY);
    ctx.scale(p, p);
    ctx.rotate((S.variant % 2 ? 1 : -1) * 0.025);
    const size = fitFont(ctx, D.headline, 1500, 92, 70);
    ctx.font = font(size);
    const lines = wrap(ctx, D.headline, 900, 2);
    const lh = size * 1.18;
    const bw = Math.min(1000, Math.max(...lines.map(l => ctx.measureText(l).width)) + 90);
    const bh = lines.length * lh + 46;
    const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    grad.addColorStop(0, th.a); grad.addColorStop(1, th.b);
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    rr(ctx, -bw / 2, -bh / 2, bw, bh, 34); ctx.fillStyle = grad; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => outlined(ctx, l, 0, -bh / 2 + 23 + lh * (i + 0.5) + 4, '#fff', 'rgba(0,0,0,.35)', 10));
    ctx.restore();
  }
  function drawChips(ctx, S, t) {
    const D = S.data;
    if (!D.chips.length || (S.video && t > 3.2)) return;
    ctx.save();
    ctx.font = font(42, 700);
    const gap = 18;
    const ws = D.chips.map(c => ctx.measureText(c).width + 48);
    let x = (W - ws.reduce((a, b) => a + b, 0) - gap * (ws.length - 1)) / 2;
    D.chips.forEach((c, i) => {
      const p = easeBack((t - 0.5 - i * 0.2) / 0.4);
      if (p <= 0) { x += ws[i] + gap; return; }
      ctx.save();
      ctx.translate(x + ws[i] / 2, S.chipY);
      ctx.scale(p, p);
      rr(ctx, -ws[i] / 2, -36, ws[i], 72, 36); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(c, 0, 3);
      ctx.restore();
      x += ws[i] + gap;
    });
    ctx.restore();
  }
  function drawPrice(ctx, S, t) {
    const D = S.data, th = S.theme;
    if (!D.price) return;
    const p = easeBack((t - 1.1) / 0.5);
    if (p <= 0) return;
    const C = S.card;
    const bx = S.video ? 70 : C.x + C.w - 40, by = S.video ? 1330 : C.y + C.h - 30;
    const align = S.video ? 'left' : 'right';
    ctx.save();
    ctx.translate(bx, by);
    const wob = Math.sin(t * 3.2) * 0.02;
    ctx.rotate(-0.04 + wob);
    ctx.scale(p, p);
    ctx.font = font(118);
    const pw = ctx.measureText(D.price).width + 80;
    const x0 = align === 'right' ? -pw : 0;
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
    rr(ctx, x0, -150, pw, 150, 40); ctx.fillStyle = th.badge; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    outlined(ctx, D.price, x0 + pw / 2, -70, th.badgeText);
    if (D.orig) {
      ctx.font = font(52, 700);
      const ow = ctx.measureText(D.orig).width;
      const ox = x0 + pw / 2;
      outlined(ctx, D.orig, ox, -190, '#fff', 'rgba(0,0,0,.7)', 10);
      ctx.strokeStyle = th.sticker; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(ox - ow / 2 - 6, -188); ctx.lineTo(ox + ow / 2 + 6, -194); ctx.stroke();
    }
    ctx.restore();
    if (D.discount && !S.video) {
      const q = easeBack((t - 1.5) / 0.45);
      if (q > 0) {
        ctx.save();
        ctx.translate(C.x + C.w - 30, C.y + 40);
        ctx.rotate(0.18 + Math.sin(t * 4) * 0.06);
        ctx.scale(q, q);
        ctx.beginPath();
        for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? 98 : 116; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fillStyle = th.sticker; ctx.fill();
        ctx.font = font(64); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        outlined(ctx, D.discount, 0, 4, '#fff');
        ctx.restore();
      }
    }
  }
  function drawPoints(ctx, S, t) {
    const D = S.data;
    if (S.video || !D.points.length) return;
    const start = Math.max(2.4, S.T * 0.3);
    const C = S.card;
    ctx.save();
    D.points.forEach((pt, i) => {
      const p = easeOut((t - start - i * 0.85) / 0.35);
      if (p <= 0) return;
      ctx.font = font(46, 700);
      const txt = '✔ ' + pt;
      const w = Math.min(C.w - 60, ctx.measureText(txt).width + 50);
      const y = C.y + 60 + i * 96;
      const x = C.x + 30 - (1 - p) * 300;
      ctx.globalAlpha = p;
      rr(ctx, x, y, w, 78, 22); ctx.fillStyle = 'rgba(15,15,20,.78)'; ctx.fill();
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
      ctx.fillText(txt, x + 24, y + 42, w - 40);
    });
    ctx.restore();
  }
  function drawSubs(ctx, S, t) {
    const cur = S.subs.find(s => t >= s.t0 && t < s.t1);
    if (!cur) return;
    const p = easeBack((t - cur.t0) / 0.18);
    ctx.save();
    ctx.translate(W / 2, S.subY);
    ctx.scale(0.85 + 0.15 * p, 0.85 + 0.15 * p);
    const size = fitFont(ctx, cur.text, 960, 84, 56);
    ctx.font = font(size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = wrap(ctx, cur.text, 960, 2);
    lines.forEach((l, i) => outlined(ctx, l, 0, (i - (lines.length - 1) / 2) * size * 1.15, i === 0 ? '#fff' : S.theme.sub, '#000', 16));
    ctx.restore();
  }
  function drawCta(ctx, S, t) {
    const t0 = S.T - S.ctaDur;
    if (t < t0) return;
    const p = easeOut((t - t0) / 0.3);
    const th = S.theme, D = S.data;
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.5 * p})`; ctx.fillRect(0, 0, W, H);
    const pulse = 1 + Math.sin((t - t0) * 9) * 0.04;
    ctx.translate(W / 2, 1120);
    ctx.scale(easeBack((t - t0) / 0.4) * pulse, easeBack((t - t0) / 0.4) * pulse);
    const label = '🛒 กดตะกร้าเลย!';
    ctx.font = font(104);
    const bw = ctx.measureText(label).width + 120;
    const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    grad.addColorStop(0, th.a); grad.addColorStop(1, th.b);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    rr(ctx, -bw / 2, -95, bw, 190, 95); ctx.fillStyle = grad; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    outlined(ctx, label, 0, 6, '#fff', 'rgba(0,0,0,.3)', 8);
    if (D.price) {
      ctx.font = font(70);
      outlined(ctx, (D.orig ? 'เหลือแค่ ' : 'ราคา ') + D.price + (D.promo ? '' : ''), 0, -190, th.badge, '#000', 12);
    }
    if (D.promo) { ctx.font = font(50, 700); outlined(ctx, D.promo.slice(0, 34), 0, -275, '#fff', '#000', 10); }
    ctx.restore();
    // arrow to the basket (bottom-left, where TikTok shows the product link)
    const b = Math.abs(Math.sin((t - t0) * 6)) * 40;
    ctx.save();
    ctx.translate(250, 1390 + b);
    ctx.globalAlpha = p;
    ctx.fillStyle = th.badge; ctx.strokeStyle = '#000'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-40, -110); ctx.lineTo(40, -110); ctx.lineTo(40, 0); ctx.lineTo(95, 0); ctx.lineTo(0, 100); ctx.lineTo(-95, 0); ctx.lineTo(-40, 0); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  function drawProgress(ctx, S, t) {
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, 0, W, 10);
    ctx.fillStyle = S.theme.badge; ctx.fillRect(0, 0, W * clamp(t / S.T, 0, 1), 10);
  }
  function drawFrame(ctx, S, t) {
    ctx.save();
    if (S.video) drawVideoBase(ctx, S); else drawSlides(ctx, S, t);
    drawPoints(ctx, S, t);
    drawHeadline(ctx, S, t);
    drawChips(ctx, S, t);
    drawPrice(ctx, S, t);
    drawSubs(ctx, S, t);
    drawCta(ctx, S, t);
    drawProgress(ctx, S, t);
    ctx.restore();
  }

  function layout(S, subStart, subEnd) {
    const cardW = S.variant % 3 === 2 ? 960 : 880;
    S.card = { x: (W - cardW) / 2, y: 500, w: cardW, h: cardW, r: 44 };
    S.headY = 250; S.chipY = 432;
    S.subY = S.video ? 1500 : Math.min(S.card.y + S.card.h + 135, 1560);
    S.subs = timeline(chunkThai(S.data.dialogue, 15), subStart, Math.max(subStart + 1, subEnd));
  }

  // opts: { images[], video (dataUrl), product, clip, facts, theme, variant, seconds, voice: [ArrayBuffer], music, musicVol,
  //         canvas (attached to the page for preview), fontBase, onProgress(t,T), signal: { stop } }
  async function render(opts) {
    if (opts.fontBase) await loadFonts(opts.fontBase);
    const canvas = opts.canvas || document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const theme = THEMES[opts.theme] || THEMES[THEME_IDS[(opts.variant || 0) % THEME_IDS.length]];
    const S = { theme, variant: opts.variant || 0, data: overlayData(opts.product, opts.clip, opts.facts), ctaDur: 2.3 };
    const actx = new AudioContext({ sampleRate: 48000 });
    const dest = actx.createMediaStreamDestination();
    let voice = null, video = null;
    try {
      if (opts.voice && opts.voice.length) voice = await decodeAll(actx, opts.voice);
    } catch (e) { voice = null; if (opts.onWarn) opts.onWarn('อ่านไฟล์เสียงไม่ได้ — ทำคลิปโดยไม่มีเสียงพากย์'); }
    if (opts.video) {
      video = document.createElement('video');
      video.src = opts.video; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
      await new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('เปิดวิดีโอไม่ได้')); });
      S.video = video;
    } else {
      const srcs = (opts.images || []).filter(Boolean);
      if (!srcs.length) throw new Error('ไม่มีรูปสินค้า');
      S.imgs = await Promise.all(srcs.map(loadImg));
      S.blur = S.imgs.map(blurred);
    }
    const base = Number(opts.seconds) || 10;
    const vDur = voice ? voice.duration + 0.4 + 1.0 : 0;
    S.T = video ? Math.min(60, video.duration || base) : clamp(Math.max(base, vDur), 5, 60);
    S.T = Math.max(S.T, (voice ? vDur : 0));
    if (!video) S.slideDur = Math.max(1.7, Math.min(3.2, (S.T - S.ctaDur) / Math.max(1, S.imgs.length)));
    layout(S, voice ? 0.4 : 0.3, voice ? 0.4 + voice.duration : S.T - S.ctaDur);

    // audio graph
    const musicGain = actx.createGain();
    musicGain.connect(dest);
    const t0 = actx.currentTime + 0.25;
    if (opts.music !== false) {
      const vol = opts.musicVol != null ? Number(opts.musicVol) : 0.5;
      const lvl = vol * ((voice || video) ? 0.35 : 0.8);
      musicGain.gain.setValueAtTime(lvl, t0);
      musicGain.gain.setValueAtTime(lvl, t0 + S.T - 1.0);
      musicGain.gain.linearRampToValueAtTime(0.0001, t0 + S.T);
      scheduleMusic(actx, musicGain, t0, S.T, (opts.variant || 0) * 31 + (S.data.name || '').length);
    }
    if (voice) {
      const src = actx.createBufferSource(), vg = actx.createGain();
      src.buffer = voice; vg.gain.value = 1.0;
      src.connect(vg).connect(dest); src.start(t0 + 0.4);
    }
    if (video) {
      const vs = actx.createMediaElementSource(video);
      vs.connect(dest);
    }

    const stream = canvas.captureStream(FPS);
    dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    const mime = pickMime();
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 9e6, audioBitsPerSecond: 160000 });
    const chunks = [];
    rec.ondataavailable = e => e.data && e.data.size && chunks.push(e.data);
    const stopped = new Promise(res => (rec.onstop = res));
    drawFrame(ctx, S, 0);
    await actx.resume();
    rec.start(500);
    if (video) { video.currentTime = 0; await video.play().catch(() => {}); }
    await new Promise(resolve => {
      const tick = () => {
        const t = actx.currentTime - t0;
        if ((opts.signal && opts.signal.stop) || t >= S.T) return resolve();
        drawFrame(ctx, S, Math.max(0, t));
        if (opts.onProgress) opts.onProgress(t, S.T);
        if (document.hidden) setTimeout(tick, 16); else requestAnimationFrame(tick);
      };
      tick();
    });
    drawFrame(ctx, S, S.T - 0.001);
    await new Promise(r => setTimeout(r, 150));
    rec.stop();
    await stopped;
    if (video) video.pause();
    stream.getTracks().forEach(tr => tr.stop());
    actx.close().catch(() => {});
    if (opts.signal && opts.signal.stop) throw new Error('ABORTED');
    const type = mime.split(';')[0];
    let blob = new Blob(chunks, { type });
    if (type.includes('webm')) blob = new Blob([fixWebmDuration(await blob.arrayBuffer(), S.T * 1000)], { type });
    return { blob, ext: type.includes('mp4') ? 'mp4' : 'webm', seconds: S.T, mime };
  }

  // one still frame (for previews / tests)
  async function still(opts, t) {
    if (opts.fontBase) await loadFonts(opts.fontBase);
    const canvas = opts.canvas || document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const theme = THEMES[opts.theme] || THEMES[THEME_IDS[(opts.variant || 0) % THEME_IDS.length]];
    const S = { theme, variant: opts.variant || 0, data: overlayData(opts.product, opts.clip, opts.facts), ctaDur: 2.3, T: Number(opts.seconds) || 10 };
    S.imgs = await Promise.all((opts.images || []).map(loadImg));
    S.blur = S.imgs.map(blurred);
    S.slideDur = Math.max(1.7, Math.min(3.2, (S.T - S.ctaDur) / Math.max(1, S.imgs.length)));
    layout(S, 0.3, S.T - S.ctaDur);
    drawFrame(ctx, S, t);
    return canvas;
  }

  return { W, H, THEMES, THEME_IDS, fixWebmDuration, words, chunkThai, timeline, overlayData, pickMime, loadFonts, render, still, ttsGoogle, ttsEleven };
});
