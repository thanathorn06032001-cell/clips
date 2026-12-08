// FB GROUP AUTO POST — รันในหน้ากลุ่ม Facebook: เปิดกล่องโพสต์ → ใส่ข้อความ → แนบรูป → กดโพสต์
(() => {
  if (window.__fbAutoPost) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  async function waitFor(fn, timeout = 20000, step = 300) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { const v = fn(); if (v) return v; } catch (_) {}
      await sleep(step);
    }
    return null;
  }
  const labelOf = (el) => norm(el.getAttribute('aria-label') || el.innerText || el.textContent);

  // ข้อความบนปุ่มเปิดกล่องโพสต์ของกลุ่ม (ไทย / อังกฤษ)
  const OPEN_RE = /^(เขียนอะไรสักหน่อย|เขียนอะไรบางอย่าง|คุณกำลังคิดอะไรอยู่|คุณคิดอะไรอยู่|สร้างโพสต์สาธารณะ|สร้างโพสต์|write something|what'?s on your mind|create a public post|create post)/i;
  const PHOTO_RE = /^(รูปภาพ\/วิดีโอ|รูปภาพ|photo\/video|photo|add photos)/i;
  const POST_RE = /^(โพสต์|post|เผยแพร่|publish)$/i;
  const NEXT_RE = /^(ถัดไป|next)$/i;

  function findComposerTrigger() {
    const scope = document.querySelector('[role="main"]') || document.body;
    const cands = scope.querySelectorAll('[role="button"], [role="textbox"], span, div[tabindex]');
    for (const el of cands) {
      if (el.closest('[role="dialog"]')) continue;
      const t = norm(el.innerText || el.getAttribute('aria-label'));
      if (t.length > 80 || !OPEN_RE.test(t) || !visible(el)) continue;
      return el.closest('[role="button"]') || el;
    }
    return null;
  }

  function findDialog() {
    const ds = [...document.querySelectorAll('[role="dialog"]')].filter(
      (d) => visible(d) && d.querySelector('[contenteditable="true"]')
    );
    return ds[ds.length - 1] || null;
  }

  function findButton(root, re) {
    const els = root.querySelectorAll('[role="button"], button, [aria-label]');
    for (const el of els) {
      if (!visible(el)) continue;
      const a = norm(el.getAttribute('aria-label'));
      const t = norm(el.innerText);
      if (re.test(a) || re.test(t)) return el.closest('[role="button"], button') || el;
    }
    return null;
  }
  const isDisabled = (el) => el.getAttribute('aria-disabled') === 'true' || el.disabled;

  async function insertText(box, text) {
    box.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(box);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    await sleep(200);

    const probe = norm(text).slice(0, 20);
    const has = () => norm(box.innerText).includes(probe);

    // วิธีที่ 1: จำลองการวาง (paste) — ตัวแก้ไขของ Facebook รองรับข้อความหลายบรรทัด
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch (_) {}
    await sleep(600);
    if (has()) return true;

    // วิธีที่ 2: พิมพ์ทีละบรรทัด
    box.focus();
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      if (i > 0) document.execCommand('insertParagraph') || document.execCommand('insertLineBreak');
      if (line) document.execCommand('insertText', false, line);
    });
    await sleep(600);
    return has();
  }

  async function dataUrlToFile(img, i) {
    const blob = await (await fetch(img.dataUrl)).blob();
    return new File([blob], img.name || `photo${i + 1}.jpg`, { type: img.type || blob.type || 'image/jpeg' });
  }

  const fileInputIn = (root) =>
    [...root.querySelectorAll('input[type="file"]')].find((i) => !i.accept || /image/.test(i.accept)) || null;

  async function attachImages(dialog, images, box) {
    const files = await Promise.all(images.map(dataUrlToFile));
    const imgCount = (d) => d.querySelectorAll('img').length;
    const baseline = imgCount(dialog);
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));

    let input = fileInputIn(dialog);
    if (!input) {
      const photoBtn = findButton(dialog, PHOTO_RE);
      if (photoBtn) {
        photoBtn.click();
        input = await waitFor(() => fileInputIn(findDialog() || dialog), 6000);
      }
    }
    if (input) {
      input.files = dt.files;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      // สำรอง: วางรูปลงในกล่องข้อความ
      const pdt = new DataTransfer();
      files.forEach((f) => pdt.items.add(f));
      box.focus();
      box.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pdt, bubbles: true, cancelable: true }));
    }

    // รอให้ภาพตัวอย่างขึ้นในกล่องโพสต์
    const ok = await waitFor(() => {
      const d = findDialog() || dialog;
      const blobs = [...d.querySelectorAll('img')].filter((im) => /^(blob:|data:)/.test(im.src)).length;
      return blobs > 0 || imgCount(d) > baseline;
    }, 30000, 500);
    return !!ok;
  }

  window.__fbAutoPost = async ({ text = '', images = [] }) => {
    try {
      if (document.querySelector('input[name="email"], form[action*="login"]') && !document.querySelector('[role="main"]')) {
        return { ok: false, msg: 'ยังไม่ได้ล็อกอิน Facebook ในเบราว์เซอร์นี้' };
      }

      // 1) เปิดกล่องเขียนโพสต์
      let dialog = findDialog();
      if (!dialog) {
        const trigger = await waitFor(findComposerTrigger, 20000, 500);
        if (!trigger) {
          return { ok: false, msg: 'ไม่พบช่อง "เขียนอะไรสักหน่อย..." (ยังไม่ได้เข้าร่วมกลุ่ม / กลุ่มปิดการโพสต์ / หน้ายังโหลดไม่เสร็จ)' };
        }
        trigger.scrollIntoView({ block: 'center' });
        await sleep(400);
        trigger.click();
        dialog = await waitFor(findDialog, 15000, 400);
        if (!dialog) return { ok: false, msg: 'กดเปิดกล่องโพสต์แล้วแต่กล่องไม่ขึ้น' };
      }
      await sleep(800);

      const box = dialog.querySelector('[contenteditable="true"][role="textbox"]') || dialog.querySelector('[contenteditable="true"]');

      // 2) ข้อความ
      if (text.trim()) {
        const okText = await insertText(box, text);
        if (!okText) return { ok: false, msg: 'ใส่ข้อความในกล่องโพสต์ไม่สำเร็จ' };
      }

      // 3) รูปภาพ
      if (images.length) {
        const okImg = await attachImages(dialog, images, box);
        if (!okImg) return { ok: false, msg: 'แนบรูปไม่สำเร็จ (ภาพตัวอย่างไม่ขึ้นภายใน 30 วินาที)' };
      }

      // 4) ปุ่มโพสต์ (บางครั้งมีขั้น "ถัดไป" ก่อน)
      let postBtn = await waitFor(() => {
        const d = findDialog() || dialog;
        const b = findButton(d, POST_RE);
        return b && !isDisabled(b) ? b : null;
      }, 60000, 500);
      if (!postBtn) {
        const d = findDialog() || dialog;
        const next = findButton(d, NEXT_RE);
        if (next && !isDisabled(next)) {
          next.click();
          postBtn = await waitFor(() => {
            const b = findButton(findDialog() || document, POST_RE);
            return b && !isDisabled(b) ? b : null;
          }, 20000, 500);
        }
      }
      if (!postBtn) return { ok: false, msg: 'ปุ่ม "โพสต์" ไม่พร้อมกด (รูปอาจอัปโหลดไม่เสร็จ)' };

      await sleep(700);
      postBtn.click();

      // 5) รอกล่องโพสต์ปิด = ส่งโพสต์แล้ว
      const closed = await waitFor(() => !dialog.isConnected || !visible(dialog), 90000, 700);
      if (!closed) return { ok: false, msg: 'กดโพสต์แล้วแต่กล่องโพสต์ยังไม่ปิด (อาจติดข้อความเตือนจาก Facebook)' };

      const pending = /รอการอนุมัติ|รอผู้ดูแลอนุมัติ|pending approval|is pending/i.test(document.body.innerText.slice(0, 5000));
      return { ok: true, msg: pending ? 'โพสต์แล้ว (รอแอดมินอนุมัติ)' : 'โพสต์สำเร็จ' };
    } catch (e) {
      return { ok: false, msg: 'ผิดพลาด: ' + (e?.message || e) };
    }
  };
})();
