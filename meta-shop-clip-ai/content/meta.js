// META SHOP CLIP AI — meta.ai page driver.
// Receives commands from the side panel: attach images, type a prompt, send, wait for text / image / video.
(() => {
  if (window.__MSC_META) return;
  window.__MSC_META = true;

  const DEFAULT_SEL = {
    input: ['div[contenteditable="true"][role="textbox"]', 'textarea', 'div[contenteditable="true"]'],
    send: ['button[aria-label*="Send" i]', 'div[role="button"][aria-label*="Send" i]',
      'button[aria-label*="ส่ง"]', 'div[role="button"][aria-label*="ส่ง"]', 'button[type="submit"]'],
    file: ['input[type="file"][accept*="image"]', 'input[type="file"]'],
    stop: ['[aria-label*="Stop" i]', '[aria-label*="หยุด"]'],
    animateWords: ['Animate', 'สร้างภาพเคลื่อนไหว', 'ทำให้เคลื่อนไหว', 'ภาพเคลื่อนไหว', 'Make video', 'Create video', 'สร้างวิดีโอ'],
    minImage: 320
  };
  let SEL = DEFAULT_SEL;
  let aborted = false;

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const visible = el => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  };
  const qAll = (list, onlyVisible = true) => {
    for (const s of list || []) {
      let els = [];
      try { els = [...document.querySelectorAll(s)]; } catch (e) { continue; }
      if (onlyVisible) els = els.filter(visible);
      if (els.length) return els;
    }
    return [];
  };
  const qLast = (list, onlyVisible = true) => { const a = qAll(list, onlyVisible); return a[a.length - 1] || null; };
  const checkAbort = () => { if (aborted) throw new Error('ABORTED'); };
  const isBusy = () => qAll(SEL.stop).length > 0;
  const pageText = () => (document.querySelector('main') || document.body).innerText || '';
  const countOf = (txt, m) => { let n = 0, i = 0; if (!m) return 0; while ((i = txt.indexOf(m, i)) >= 0) { n++; i += m.length; } return n; };

  async function waitFor(fn, ms, step = 400) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      checkAbort();
      const v = fn();
      if (v) return v;
      await sleep(step);
    }
    return null;
  }

  function findInput() { return qLast(SEL.input); }

  async function dataUrlToFile(u, name) {
    const b = await (await fetch(u)).blob();
    const ext = (b.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    return new File([b], `${name}.${ext}`, { type: b.type || 'image/png' });
  }

  const previewCount = () => [...document.querySelectorAll('img')]
    .filter(i => /^(blob:|data:)/.test(i.src) && visible(i)).length;

  async function attach(images, box) {
    const files = [];
    for (let i = 0; i < images.length; i++) files.push(await dataUrlToFile(images[i], `image${i + 1}`));
    const before = previewCount();
    const input = qLast(SEL.file, false);
    const want = before + files.length;
    if (input) {
      const many = input.multiple;
      const groups = many ? [files] : files.map(f => [f]);
      for (const g of groups) {
        const dt = new DataTransfer();
        g.forEach(f => dt.items.add(f));
        input.files = dt.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await waitFor(() => previewCount() > before, 8000);
        await sleep(600);
      }
    }
    if (previewCount() < want) {
      // fallback: paste the images into the composer
      const dt = new DataTransfer();
      files.forEach(f => dt.items.add(f));
      box.focus();
      box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await waitFor(() => previewCount() >= want, 6000);
    }
    if (previewCount() < want) {
      const dt = new DataTransfer();
      files.forEach(f => dt.items.add(f));
      for (const type of ['dragenter', 'dragover', 'drop']) {
        box.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
      }
      await waitFor(() => previewCount() >= want, 6000);
    }
    await sleep(1500); // let the upload finish
    return previewCount() - before;
  }

  function readBox(box) { return box.tagName === 'TEXTAREA' ? box.value : box.innerText; }

  async function typeInto(box, text) {
    box.focus();
    if (box.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(box, text);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(box);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('delete');
      document.execCommand('insertText', false, text);
      if (!readBox(box).trim()) {
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      }
    }
    await sleep(400);
    if (!readBox(box).trim()) throw new Error('TYPE_FAILED');
  }

  const enabled = b => b && !b.disabled && b.getAttribute('aria-disabled') !== 'true';

  async function pressSend(box) {
    const btn = await waitFor(() => { const b = qLast(SEL.send); return enabled(b) ? b : null; }, 60000, 500);
    if (btn) btn.click();
    else {
      box.focus();
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
    }
    const cleared = await waitFor(() => !readBox(findInput() || box).trim(), 6000);
    if (!cleared) {
      const b = findInput() || box;
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      await waitFor(() => !readBox(findInput() || box).trim(), 4000);
    }
  }

  // ---------- reply waiting ----------
  function hasJsonAfter(txt, marker) {
    const i = txt.lastIndexOf(marker);
    if (i < 0) return false;
    const rest = txt.slice(i);
    const a = rest.search(/[{[]/);
    if (a < 0) return false;
    let depth = 0, inStr = false, esc = false;
    for (let k = a; k < rest.length; k++) {
      const ch = rest[k];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') { depth--; if (depth === 0) return true; }
    }
    return false;
  }

  function tailAfterPrompt(txt, marker, n0) {
    if (!marker) return txt.slice(-12000);
    let idx = -1;
    for (let k = 0; k <= n0; k++) { idx = txt.indexOf(marker, idx + 1); if (idx < 0) break; }
    return idx >= 0 ? txt.slice(idx + marker.length) : txt.slice(-12000);
  }

  async function waitText(marker, n0, timeoutMs) {
    const t0 = Date.now();
    let last = '', since = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      checkAbort();
      await sleep(1000);
      const txt = pageText();
      if (txt !== last) { last = txt; since = Date.now(); continue; }
      const stable = Date.now() - since;
      if (isBusy()) continue;
      if (marker && countOf(txt, marker) >= n0 + 2 && hasJsonAfter(txt, marker) && stable >= 2500) return tailAfterPrompt(txt, marker, n0);
      if (stable >= 10000 && Date.now() - t0 > 15000) return tailAfterPrompt(txt, marker, n0);
    }
    const e = new Error('TIMEOUT');
    e.text = tailAfterPrompt(pageText(), marker, n0);
    throw e;
  }

  function mediaEls(kind) {
    if (kind === 'video') {
      return [...document.querySelectorAll('video')]
        .map(v => ({ el: v, src: v.currentSrc || v.src || (v.querySelector('source') || {}).src || '' }))
        .filter(m => m.src);
    }
    const min = SEL.minImage || 320;
    return [...document.querySelectorAll('img')]
      .filter(i => !/^(data:|blob:)/.test(i.src) && i.naturalWidth >= min && i.naturalHeight >= min)
      .map(i => ({ el: i, src: i.currentSrc || i.src }));
  }

  let tagSeq = 0;
  async function waitMedia(kind, baseline, timeoutMs) {
    const t0 = Date.now();
    let sig = '', since = Date.now();
    const stableNeed = kind === 'video' ? 8000 : 6000;
    while (Date.now() - t0 < timeoutMs) {
      checkAbort();
      await sleep(1000);
      const fresh = mediaEls(kind).filter(m => !baseline.has(m.src));
      const s = fresh.map(m => m.src).join('|');
      if (s !== sig) { sig = s; since = Date.now(); continue; }
      if (!fresh.length || isBusy() || Date.now() - since < stableNeed) continue;
      if (kind === 'video' && !fresh.some(m => m.el.readyState >= 1 || m.el.duration > 0) && Date.now() - since < 20000) continue;
      return fresh.map(m => {
        const id = 'msc' + (++tagSeq) + '_' + Date.now();
        m.el.setAttribute('data-msc-id', id);
        return { src: m.src, id, w: m.el.naturalWidth || m.el.videoWidth || 0, h: m.el.naturalHeight || m.el.videoHeight || 0 };
      });
    }
    throw new Error('TIMEOUT');
  }

  // ---------- commands ----------
  async function gen({ images = [], prompt, expect = 'text', marker = '', timeoutMs = 180000 }) {
    const box = await waitFor(findInput, 25000);
    if (!box) throw new Error('NO_INPUT');
    const kind = expect === 'video' ? 'video' : 'img';
    const baseline = new Set(mediaEls(kind).map(m => m.src));
    const n0 = countOf(pageText(), marker);
    let attached = 0;
    if (images.length) attached = await attach(images, box);
    await typeInto(findInput() || box, prompt);
    await pressSend(findInput() || box);
    if (expect === 'text') return { text: await waitText(marker, n0, timeoutMs), attached };
    // uploaded images show up in the thread right after sending: treat them as baseline
    if (images.length && kind === 'img') {
      const t1 = Date.now();
      while (Date.now() - t1 < 1200) { mediaEls(kind).forEach(m => baseline.add(m.src)); await sleep(300); }
    }
    return { media: await waitMedia(kind, baseline, timeoutMs), attached };
  }

  function labelOf(el) { return ((el.getAttribute('aria-label') || '') + ' ' + (el.innerText || '')).trim(); }
  function findAnimateButton(scope, includeHidden) {
    const words = SEL.animateWords || [];
    let els = [...(scope || document).querySelectorAll('button,[role="button"],a')];
    if (!includeHidden) els = els.filter(visible);
    return els.find(b => words.some(w => labelOf(b).toLowerCase().includes(w.toLowerCase()))) || null;
  }
  function hover(el) {
    for (const t of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'mousemove']) {
      el.dispatchEvent(new MouseEvent(t, { bubbles: true }));
    }
  }

  async function animate({ id, src, timeoutMs = 420000 }) {
    let img = id && document.querySelector(`[data-msc-id="${id}"]`);
    if (!img && src) img = [...document.querySelectorAll('img')].find(i => i.src === src || i.currentSrc === src);
    if (!img) return { ok: false, reason: 'IMAGE_NOT_FOUND' };
    img.scrollIntoView({ block: 'center' });
    const baseline = new Set(mediaEls('video').map(m => m.src));
    let btn = null;
    let node = img;
    // hover-only buttons may stay hidden to synthetic events, so accept hidden ones close to the image
    for (let k = 0; k < 5 && node && !btn; k++) { hover(node); await sleep(150); btn = findAnimateButton(node) || findAnimateButton(node, true); node = node.parentElement; }
    if (!btn) { img.click(); await sleep(1500); btn = findAnimateButton(document); }
    if (!btn) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return { ok: false, reason: 'NO_ANIMATE_BUTTON' };
    }
    btn.click();
    return { ok: true, media: await waitMedia('video', baseline, timeoutMs) };
  }

  async function fetchMedia({ src }) {
    const b = await (await fetch(src)).blob();
    const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
    return { dataUrl, type: b.type };
  }

  async function handle(msg) {
    if (msg.sel) SEL = Object.assign({}, DEFAULT_SEL, msg.sel);
    switch (msg.cmd) {
      case 'ping': return { url: location.href };
      case 'ready': {
        const box = await waitFor(findInput, msg.timeoutMs || 20000);
        return { ready: !!box, url: location.href, login: /login|signin/i.test(location.href) };
      }
      case 'gen': aborted = false; return gen(msg);
      case 'animate': aborted = false; return animate(msg);
      case 'fetchMedia': return fetchMedia(msg);
      case 'abort': aborted = true; return {};
      default: throw new Error('UNKNOWN_CMD');
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (!msg || msg.ns !== 'msc-meta') return;
    handle(msg).then(r => respond(Object.assign({ ok: true }, r)))
      .catch(e => respond({ ok: false, error: String((e && e.message) || e), text: e && e.text }));
    return true;
  });
})();
