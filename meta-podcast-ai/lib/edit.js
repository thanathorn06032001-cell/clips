// META PODCAST AI — editing maths: speech detection, cuts, timeline, camera pans, subtitle timing.
// Pure functions shared by the editor page and the Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MPE = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIN = 0.02; // seconds per level window

  // RMS level in dBFS for every WIN-second window of a mono signal.
  function levels(samples, rate, win) {
    win = win || WIN;
    const n = Math.max(1, Math.round(rate * win));
    const out = new Float32Array(Math.ceil(samples.length / n));
    for (let w = 0; w < out.length; w++) {
      let sum = 0;
      const a = w * n, b = Math.min(samples.length, a + n);
      for (let i = a; i < b; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / Math.max(1, b - a));
      out[w] = rms > 1e-6 ? 20 * Math.log10(rms) : -120;
    }
    return out;
  }

  function percentile(arr, p) {
    const a = Array.from(arr).sort((x, y) => x - y);
    if (!a.length) return -120;
    return a[Math.min(a.length - 1, Math.max(0, Math.floor(p * (a.length - 1))))];
  }

  // Threshold between room noise and speech: 30% of the way from the noise floor to the loud parts.
  function autoThreshold(lv) {
    const floor = percentile(lv, 0.1), peak = percentile(lv, 0.95);
    if (peak - floor < 6) return Math.min(-30, peak - 3); // flat clip: almost everything is speech
    return Math.max(-55, Math.min(-22, floor + (peak - floor) * 0.3));
  }

  // Speech regions [{s,e}] in seconds.
  // opts: threshold (dB or 'auto'), minSilence (gap shorter than this is kept), pad, minSpeech, duration
  function detectSpeech(lv, opts) {
    opts = opts || {};
    const win = opts.win || WIN;
    const thr = opts.threshold == null || opts.threshold === 'auto' ? autoThreshold(lv) : Number(opts.threshold);
    const minSil = opts.minSilence == null ? 0.35 : opts.minSilence;
    const pad = opts.pad == null ? 0.12 : opts.pad;
    const minSpeech = opts.minSpeech == null ? 0.12 : opts.minSpeech;
    const dur = opts.duration || lv.length * win;
    let segs = [];
    let start = -1;
    for (let i = 0; i <= lv.length; i++) {
      const on = i < lv.length && lv[i] >= thr;
      if (on && start < 0) start = i;
      if (!on && start >= 0) { segs.push({ s: start * win, e: i * win }); start = -1; }
    }
    // close short gaps
    const merged = [];
    for (const g of segs) {
      const last = merged[merged.length - 1];
      if (last && g.s - last.e < minSil) last.e = g.e; else merged.push({ s: g.s, e: g.e });
    }
    segs = merged.filter(g => g.e - g.s >= minSpeech)
      .map(g => ({ s: Math.max(0, g.s - pad), e: Math.min(dur, g.e + pad) }));
    return union(segs);
  }

  function union(segs) {
    const a = segs.filter(g => g.e > g.s).sort((x, y) => x.s - y.s);
    const out = [];
    for (const g of a) {
      const last = out[out.length - 1];
      if (last && g.s <= last.e + 1e-6) last.e = Math.max(last.e, g.e); else out.push({ s: g.s, e: g.e });
    }
    return out;
  }

  // Remove manual cut ranges from keep ranges.
  function subtract(keep, cuts) {
    let out = keep.map(g => ({ s: g.s, e: g.e }));
    for (const c of cuts || []) {
      const next = [];
      for (const g of out) {
        if (c.e <= g.s || c.s >= g.e) { next.push(g); continue; }
        if (c.s > g.s) next.push({ s: g.s, e: c.s });
        if (c.e < g.e) next.push({ s: c.e, e: g.e });
      }
      out = next;
    }
    return out.filter(g => g.e - g.s > 0.04);
  }

  function clipTo(keep, from, to) {
    return keep.map(g => ({ s: Math.max(g.s, from), e: Math.min(g.e, to) })).filter(g => g.e - g.s > 0.04);
  }

  // Where the scripted line should be finished: Meta AI often keeps mumbling after the line ends.
  // charsPerSec ~ 7 for Thai speech, `slack` multiplies the estimate.
  function expectedSpeechEnd(text, firstStart, charsPerSec, slack) {
    const n = String(text || '').replace(/\s+/g, '').length;
    const need = n / (charsPerSec || 7);
    return (firstStart || 0) + need * (slack || 1.35) + 0.6;
  }

  // Final keep ranges for one scene.
  // sc: { duration, speech:[{s,e}] | null, cuts:[{s,e}], trimIn, trimOut, text }
  // o: { cutSilence, tailCut, slack, charsPerSec }
  function keepRanges(sc, o) {
    o = o || {};
    const dur = sc.duration || 0;
    const tin = Math.max(0, sc.trimIn || 0);
    const tout = Math.min(dur, sc.trimOut || dur);
    let keep = o.cutSilence !== false && sc.speech && sc.speech.length ? sc.speech : [{ s: 0, e: dur }];
    keep = clipTo(keep, tin, tout);
    if (o.tailCut && keep.length && sc.text) {
      const end = expectedSpeechEnd(sc.text, keep[0].s, o.charsPerSec, o.slack);
      keep = clipTo(keep, 0, Math.max(end, keep[0].s + 1));
    }
    return subtract(keep, sc.cuts);
  }

  // Lay the kept pieces of every scene end to end.
  // scenes: [{ id, keep:[{s,e}], sp, text }] → { pieces:[{scene, s, e, t0, t1}], total, sceneSpans:[{scene,t0,t1,speech}] }
  function timeline(scenes) {
    const pieces = [], spans = [];
    let t = 0;
    scenes.forEach((sc, k) => {
      const t0 = t;
      for (const g of sc.keep || []) {
        const len = g.e - g.s;
        if (len <= 0.04) continue;
        pieces.push({ scene: k, s: g.s, e: g.e, t0: t, t1: t + len });
        t += len;
      }
      if (t > t0) spans.push({ scene: k, t0, t1: t, sp: sc.sp || 'A' });
    });
    return { pieces, total: t, spans };
  }

  // Map an output time to the piece being shown.
  function pieceAt(tl, t) {
    const p = tl.pieces;
    let lo = 0, hi = p.length - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (t < p[m].t0) hi = m - 1; else if (t >= p[m].t1) lo = m + 1; else return p[m];
    }
    return p[p.length - 1] || null;
  }

  const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

  // Camera shots: one per scene span. Duo: frame the speaker (pan when the speaker changes).
  // Solo: alternate a wide and a closer framing at every cut.
  // o: { mode, leftX, rightX, faceY, zoom, style:'pan'|'cut', panTime, openWide }
  function shots(tl, o) {
    o = o || {};
    const out = [];
    tl.spans.forEach((sp, i) => {
      let x, z;
      if (o.mode === 'duo') {
        x = sp.sp === 'B' ? (o.rightX == null ? 0.72 : o.rightX) : (o.leftX == null ? 0.28 : o.leftX);
        z = o.zoom || 1.7;
      } else {
        x = o.soloX == null ? 0.5 : o.soloX;
        z = i % 2 ? (o.zoom || 1.15) : 1;
      }
      out.push({ t0: sp.t0, t1: sp.t1, x, y: o.faceY == null ? 0.4 : o.faceY, z });
    });
    if (o.mode === 'duo' && o.openWide && out.length) {
      // start on the wide two-shot for a moment, then move in on the first speaker
      const w = Math.min(1.2, (out[0].t1 - out[0].t0) / 2);
      out.unshift({ t0: 0, t1: w, x: 0.5, y: out[0].y, z: 1 });
      out[1].t0 = w;
    }
    return out;
  }

  // Camera at time t: {x, y, z}. Moves smoothly from the previous shot when style is 'pan'.
  function cameraAt(sh, t, o) {
    o = o || {};
    if (!sh.length) return { x: 0.5, y: 0.4, z: 1 };
    let i = sh.findIndex(s => t < s.t1);
    if (i < 0) i = sh.length - 1;
    const cur = sh[i];
    if (o.style === 'cut' || i === 0) return { x: cur.x, y: cur.y, z: cur.z };
    const prev = sh[i - 1];
    if (prev.x === cur.x && prev.z === cur.z && prev.y === cur.y) return { x: cur.x, y: cur.y, z: cur.z };
    const pt = o.panTime == null ? 0.6 : o.panTime;
    const k = ease((t - cur.t0) / Math.max(0.01, Math.min(pt, cur.t1 - cur.t0)));
    return { x: prev.x + (cur.x - prev.x) * k, y: prev.y + (cur.y - prev.y) * k, z: prev.z + (cur.z - prev.z) * k };
  }

  // Source rectangle for a 9:16 output from a srcW×srcH frame with camera {x,y,z}.
  function cropRect(srcW, srcH, cam, outAspect) {
    const a = outAspect || 9 / 16;
    let h = srcH, w = h * a;
    if (w > srcW) { w = srcW; h = w / a; }
    w /= cam.z; h /= cam.z;
    let sx = cam.x * srcW - w / 2, sy = cam.y * srcH - h * 0.42;
    sx = Math.max(0, Math.min(srcW - w, sx));
    sy = Math.max(0, Math.min(srcH - h, sy));
    return { sx, sy, w, h };
  }

  // Subtitle cues for a scene: the line is split into short captions spread over its speech time,
  // weighted by length. `pieces` are the scene's pieces in output time.
  function sceneCues(text, pieces, maxChars, segmenter) {
    const chunks = captionChunks(text, maxChars || 34, segmenter);
    if (!chunks.length || !pieces.length) return [];
    const total = pieces.reduce((a, p) => a + (p.t1 - p.t0), 0);
    const weights = chunks.map(c => c.replace(/\s/g, '').length + 2);
    const sum = weights.reduce((a, b) => a + b, 0);
    // convert "speech time" offsets into output time across the pieces
    const at = off => {
      let left = off;
      for (const p of pieces) {
        const len = p.t1 - p.t0;
        if (left <= len + 1e-9) return p.t0 + left;
        left -= len;
      }
      return pieces[pieces.length - 1].t1;
    };
    const cues = [];
    let acc = 0;
    chunks.forEach((c, i) => {
      const a = acc, b = acc + (weights[i] / sum) * total;
      acc = b;
      cues.push({ t0: at(a), t1: at(b), text: c });
    });
    return cues;
  }

  function captionChunks(text, maxChars, segmenter) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return [];
    const seg = segmenter || (typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null);
    const parts = seg ? [...seg.segment(text)].map(x => x.segment) : text.split(/(\s+)/);
    const out = [];
    let cur = '';
    for (const p of parts) {
      if (cur && (cur + p).trim().length > maxChars) { out.push(cur.trim()); cur = ''; }
      cur += cur || p.trim() ? p : '';
    }
    if (cur.trim()) out.push(cur.trim());
    // avoid a lonely last word
    if (out.length > 1 && out[out.length - 1].length < 6 && (out[out.length - 2] + ' ' + out[out.length - 1]).length <= maxChars + 6) {
      out[out.length - 2] += ' ' + out.pop();
    }
    return out;
  }

  // Break a caption into display lines that fit `maxWidth` using measure(text) → px.
  function wrapLines(text, maxWidth, measure, segmenter) {
    const seg = segmenter || (typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null);
    const parts = seg ? [...seg.segment(text)].map(x => x.segment) : text.split(/(\s+)/);
    const lines = [];
    let cur = '';
    for (const p of parts) {
      if (cur && measure((cur + p).trim()) > maxWidth) { lines.push(cur.trim()); cur = p.trim() ? p : ''; }
      else cur += p;
    }
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  }

  function fmtTime(t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }

  return {
    WIN, levels, percentile, autoThreshold, detectSpeech, union, subtract, clipTo,
    expectedSpeechEnd, keepRanges, timeline, pieceAt, shots, cameraAt, cropRect,
    sceneCues, captionChunks, wrapLines, fmtTime, ease
  };
});
