// META SHOP CLIP AI — TikTok Studio upload driver.
// Uploads a video, writes the caption, optionally pins a product (experimental), schedules and posts.
(() => {
  if (window.__MSC_TT) return;
  window.__MSC_TT = true;

  const T = {
    postWords: ['Post', 'โพสต์', 'Schedule', 'ตั้งเวลา'],
    scheduleWords: ['Schedule', 'ตั้งเวลา', 'กำหนดเวลา'],
    nowWords: ['Now', 'ทันที', 'ตอนนี้'],
    addLinkWords: ['Add link', 'เพิ่มลิงก์', 'Link', 'ลิงก์'],
    productWords: ['Products', 'Product', 'สินค้า'],
    nextWords: ['Next', 'ถัดไป'],
    addWords: ['Add', 'เพิ่ม'],
    confirmWords: ['Post now', 'โพสต์เลย', 'Continue', 'ดำเนินการต่อ', 'Confirm', 'ยืนยัน'],
    doneWords: ['Your video has been', 'video has been uploaded', 'Manage your posts', 'วิดีโอของคุณ', 'ถูกโพสต์', 'โพสต์แล้ว', 'scheduled', 'ตั้งเวลาแล้ว']
  };
  let aborted = false;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const checkAbort = () => { if (aborted) throw new Error('ABORTED'); };
  const visible = el => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  async function waitFor(fn, ms, step = 400) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { checkAbort(); const v = fn(); if (v) return v; await sleep(step); }
    return null;
  }
  const textOf = el => ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).trim();
  const disabled = b => b.disabled || b.getAttribute('aria-disabled') === 'true' || /disabled/i.test(b.getAttribute('data-disabled') || '');
  function clickables(root) {
    return [...(root || document).querySelectorAll('button,[role="button"],[role="radio"],[role="tab"],[role="option"],label,a')].filter(visible);
  }
  // exact (or startsWith) match on visible clickable text
  function findBtn(words, root, exact = true, last = false) {
    const list = clickables(root);
    if (last) list.reverse(); // dialogs are appended at the end of the page
    for (const w of words) {
      const wl = w.toLowerCase();
      const hit = list.find(b => {
        const t = (b.innerText || b.getAttribute('aria-label') || '').trim().toLowerCase();
        return exact ? t === wl : t.includes(wl);
      });
      if (hit) return hit;
    }
    return null;
  }
  function realClick(el) {
    el.scrollIntoView({ block: 'center' });
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true }));
    el.click();
  }

  const fileInput = () => [...document.querySelectorAll('input[type="file"]')].find(i => /video|mp4|\*/.test(i.accept || '*')) || document.querySelector('input[type="file"]');
  const captionBox = () => {
    const list = [...document.querySelectorAll('.public-DraftEditor-content,[contenteditable="true"]')].filter(visible);
    return list[0] || null;
  };
  const postBtn = () => document.querySelector('[data-e2e="post_video_button"]') ||
    [...clickables()].reverse().find(b => b.tagName === 'BUTTON' && T.postWords.some(w => (b.innerText || '').trim().toLowerCase() === w.toLowerCase()));

  async function dataUrlToFile(u, name) {
    const b = await (await fetch(u)).blob();
    return new File([b], name, { type: b.type || 'video/mp4' });
  }

  async function upload(videoDataUrl, filename) {
    const input = await waitFor(fileInput, 40000);
    if (!input) throw new Error('NO_UPLOAD_INPUT');
    const file = await dataUrlToFile(videoDataUrl, filename || 'clip.mp4');
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const box = await waitFor(captionBox, 90000);
    if (!box) throw new Error('UPLOAD_NOT_STARTED');
    return box;
  }

  async function waitUploaded(timeoutMs) {
    return waitFor(() => {
      const b = postBtn();
      const busy = /\d{1,3}\s?%/.test((document.querySelector('[class*="progress" i]') || {}).innerText || '');
      return b && !disabled(b) && !busy ? b : null;
    }, timeoutMs, 1000);
  }

  async function setCaption(text) {
    const box = captionBox();
    if (!box) throw new Error('NO_CAPTION_BOX');
    box.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(box);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('delete');
    await sleep(300);
    // type words one chunk at a time so hashtag pop-ups don't swallow the text
    const parts = text.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      document.execCommand('insertText', false, p);
      if (/^#/.test(p)) { await sleep(500); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
      await sleep(30);
    }
    await sleep(400);
    const got = (box.innerText || '').replace(/\s+/g, ' ').trim();
    const want = text.replace(/\s+/g, ' ').trim();
    return got.length >= Math.min(want.length, 10) * 0.8;
  }

  // ---------- schedule ----------
  const pad = n => String(n).padStart(2, '0');
  const dateInput = () => [...document.querySelectorAll('input')].filter(visible).find(i => /^\d{4}-\d{2}-\d{2}$/.test(i.value));
  const timeInput = () => [...document.querySelectorAll('input')].filter(visible).find(i => /^\d{1,2}:\d{2}$/.test(i.value));
  function setNative(input, v) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // visible leaf elements whose text is exactly `t`
  function leaves(t) {
    return [...document.querySelectorAll('span,div,li,td,button')].filter(e => visible(e) && e.children.length === 0 && (e.textContent || '').trim() === t);
  }
  function inListOf(el, minSiblings) {
    let n = el;
    for (let k = 0; k < 3 && n; k++) { if (n.parentElement && n.parentElement.children.length >= minSiblings) return true; n = n.parentElement; }
    return false;
  }
  async function pickTime(h, m) {
    const ti = timeInput();
    if (!ti) return false;
    realClick(ti);
    await sleep(700);
    const hourEl = leaves(pad(h)).find(e => inListOf(e, 20)) || leaves(String(h)).find(e => inListOf(e, 20));
    if (hourEl) { realClick(hourEl); await sleep(400); }
    const minEl = leaves(pad(m)).filter(e => inListOf(e, 10)).pop();
    if (minEl) { realClick(minEl); await sleep(400); }
    document.body.click();
    await sleep(400);
    const v = (timeInput() || {}).value || '';
    if (v === `${pad(h)}:${pad(m)}`) return true;
    setNative(ti, `${pad(h)}:${pad(m)}`);
    await sleep(300);
    return ((timeInput() || {}).value || '') === `${pad(h)}:${pad(m)}`;
  }
  async function pickDate(d) {
    const di = dateInput();
    if (!di) return false;
    const want = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (di.value === want) return true;
    const cur = new Date(di.value + 'T00:00:00');
    realClick(di);
    await sleep(700);
    const monthsAhead = (d.getFullYear() - cur.getFullYear()) * 12 + d.getMonth() - cur.getMonth();
    for (let k = 0; k < monthsAhead; k++) {
      const arrows = [...document.querySelectorAll('[class*="arrow" i],[aria-label*="next" i],[aria-label*="ถัดไป"],svg')]
        .map(e => e.closest('button,[role="button"],span,div')).filter(e => e && visible(e));
      const right = arrows.sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left)[0];
      if (right) { realClick(right); await sleep(500); }
    }
    const cells = leaves(String(d.getDate())).filter(e => inListOf(e, 7));
    const cell = cells.find(e => !/disabled|other|prev|next/i.test((e.className || '') + ' ' + ((e.parentElement || {}).className || ''))) || cells[0];
    if (cell) { realClick(cell); await sleep(500); }
    document.body.click();
    await sleep(400);
    if (((dateInput() || {}).value || '') === want) return true;
    setNative(di, want);
    await sleep(300);
    return ((dateInput() || {}).value || '') === want;
  }
  async function setSchedule(ms) {
    const radio = findBtn(T.scheduleWords) || findBtn(T.scheduleWords, null, false);
    if (!radio) return { ok: false, reason: 'NO_SCHEDULE_OPTION' };
    realClick(radio);
    const ok = await waitFor(() => dateInput() && timeInput(), 8000);
    if (!ok) return { ok: false, reason: 'NO_SCHEDULE_INPUTS' };
    const d = new Date(ms);
    const okDate = await pickDate(d);
    const okTime = await pickTime(d.getHours(), d.getMinutes());
    return { ok: okDate && okTime, reason: okDate ? (okTime ? '' : 'TIME_NOT_SET') : 'DATE_NOT_SET',
      shown: `${(dateInput() || {}).value || '?'} ${(timeInput() || {}).value || '?'}` };
  }

  // ---------- product link (experimental) ----------
  async function addProduct(keyword) {
    let addLink = null;
    const label = [...document.querySelectorAll('div,span,p')].find(e => visible(e) && e.children.length === 0 && T.addLinkWords.slice(0, 2).some(w => (e.textContent || '').trim() === w));
    if (label) {
      let n = label;
      for (let k = 0; k < 4 && n && !addLink; k++) { n = n.parentElement; if (n) addLink = findBtn(T.addWords, n, false); }
    }
    if (!addLink) addLink = findBtn(T.addLinkWords, null, false);
    if (!addLink) return { ok: false, reason: 'NO_ADD_LINK' };
    realClick(addLink);
    await sleep(1500);
    const prodOpt = await waitFor(() => findBtn(T.productWords, null, true, true) || findBtn(T.productWords, null, false, true), 8000);
    if (prodOpt) { realClick(prodOpt); await sleep(800); }
    const next1 = findBtn(T.nextWords, null, true, true);
    if (next1 && !disabled(next1)) { realClick(next1); await sleep(2000); }
    const search = await waitFor(() => [...document.querySelectorAll('input[type="text"],input[type="search"],input:not([type])')].filter(visible).find(i => /search|ค้นหา/i.test(i.placeholder || '')), 10000);
    if (!search) return { ok: false, reason: 'NO_PRODUCT_SEARCH' };
    search.focus();
    setNative(search, keyword);
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    await sleep(3000);
    const choice = await waitFor(() => [...document.querySelectorAll('input[type="radio"],input[type="checkbox"],[role="radio"],[role="checkbox"]')]
      .filter(e => (visible(e) || visible(e.parentElement)) && (search.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING))[0], 10000);
    if (!choice) return { ok: false, reason: 'PRODUCT_NOT_FOUND' };
    realClick(visible(choice) ? choice : choice.parentElement);
    await sleep(800);
    const next2 = findBtn(T.nextWords, null, true, true);
    if (next2 && !disabled(next2)) { realClick(next2); await sleep(1500); }
    const add = findBtn(T.addWords, null, true, true);
    if (!add || disabled(add)) return { ok: false, reason: 'NO_ADD_BUTTON' };
    realClick(add);
    await sleep(1500);
    return { ok: true };
  }

  async function waitDone(timeoutMs) {
    const startUrl = location.href;
    return waitFor(() => {
      const c = findBtn(T.confirmWords);
      if (c && !disabled(c)) realClick(c);
      if (location.href !== startUrl && /content|manage|posts/i.test(location.href)) return true;
      const txt = document.body.innerText || '';
      return T.doneWords.some(w => txt.toLowerCase().includes(w.toLowerCase())) && !captionBox() ? true :
        (T.doneWords.slice(0, 3).some(w => txt.includes(w)) ? true : null);
    }, timeoutMs, 1000);
  }

  async function post(msg) {
    aborted = false;
    const steps = {};
    await upload(msg.video, msg.filename);
    steps.upload = true;
    steps.caption = await setCaption(msg.caption || '');
    if (msg.productKeyword) {
      const r = await addProduct(msg.productKeyword).catch(e => ({ ok: false, reason: String(e.message || e) }));
      steps.product = r.ok ? true : r.reason;
    }
    if (msg.scheduleMs) {
      const r = await setSchedule(msg.scheduleMs);
      steps.schedule = r.ok ? r.shown : r.reason;
      if (!r.ok) return { posted: false, needManual: 'schedule', steps };
    }
    const btn = await waitUploaded(msg.uploadTimeoutMs || 600000);
    if (!btn) return { posted: false, needManual: 'upload', steps };
    if (msg.productKeyword && steps.product !== true) return { posted: false, needManual: 'product', steps };
    if (!msg.autoPost) return { posted: false, needManual: 'review', steps };
    realClick(btn);
    const done = await waitDone(180000);
    return { posted: !!done, needManual: done ? '' : 'confirm', steps };
  }

  // handle for tests (lives in the extension's isolated world, not visible to the page)
  window.__MSC_TT_API = { addProduct, setSchedule, setCaption };

  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (!msg || msg.ns !== 'msc-tt') return;
    // only the frame that holds the upload form answers (TikTok sometimes uses an iframe)
    if (window.top !== window && !fileInput() && !captionBox()) return;
    const run = async () => {
      switch (msg.cmd) {
        case 'ping': return { url: location.href, upload: !!fileInput(), login: /login/i.test(location.href) };
        case 'ready': {
          const ok = await waitFor(() => fileInput() || captionBox(), msg.timeoutMs || 30000);
          return { ready: !!ok, url: location.href, login: /login/i.test(location.href) };
        }
        case 'post': return post(msg);
        case 'abort': aborted = true; return {};
        default: throw new Error('UNKNOWN_CMD');
      }
    };
    run().then(r => respond(Object.assign({ ok: true }, r))).catch(e => respond({ ok: false, error: String((e && e.message) || e) }));
    return true;
  });
})();
