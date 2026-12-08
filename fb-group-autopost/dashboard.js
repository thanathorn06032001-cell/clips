// FB GROUP AUTO POST — หน้าแดชบอร์ด
const $ = (id) => document.getElementById(id);
const MAX_IMAGES = 10;
const FB = 'https://www.facebook.com';

let state = { settings: {}, groups: [], post: { text: '', images: [] }, run: {}, logs: [] };

const send = (msg) => chrome.runtime.sendMessage(msg);
const save = (obj) => chrome.storage.local.set(obj);

async function loadAll() {
  const s = await chrome.storage.local.get(['settings', 'groups', 'post', 'run', 'logs']);
  state.settings = { intervalMin: 10, rounds: 1, showTab: true, closeTab: true, ...(s.settings || {}) };
  state.groups = s.groups || [];
  state.post = { text: '', images: [], ...(s.post || {}) };
  state.run = s.run || {};
  state.logs = s.logs || [];
}

// ---------- รูปภาพ ----------
async function compress(file) {
  const bmp = await createImageBitmap(file);
  const max = 2048;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL('image/jpeg', 0.92);
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  return { name, type: 'image/jpeg', dataUrl };
}

async function addFiles(files) {
  const imgs = [...files].filter((f) => f.type.startsWith('image/'));
  for (const f of imgs) {
    if (state.post.images.length >= MAX_IMAGES) { alert(`ใส่ได้สูงสุด ${MAX_IMAGES} รูป`); break; }
    try { state.post.images.push(await compress(f)); } catch (e) { alert('เปิดรูปไม่ได้: ' + f.name); }
  }
  await save({ post: state.post });
  renderImages();
}

function renderImages() {
  const box = $('thumbs');
  box.innerHTML = '';
  state.post.images.forEach((img, i) => {
    const d = document.createElement('div');
    d.className = 'thumb';
    d.innerHTML = `<img alt=""><button title="ลบรูป">✕</button>`;
    d.querySelector('img').src = img.dataUrl;
    d.querySelector('button').onclick = async (e) => {
      e.preventDefault();
      state.post.images.splice(i, 1);
      await save({ post: state.post });
      renderImages();
    };
    box.appendChild(d);
  });
  $('imgCount').textContent = state.post.images.length ? `(${state.post.images.length} รูป)` : '';
}

// ---------- กลุ่ม ----------
function parseGroup(link) {
  const m = String(link).trim().match(/facebook\.com\/groups\/([^/?#\s]+)/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]);
  return { id, name: id, url: `${FB}/groups/${id}/`, selected: true };
}

function renderGroups() {
  const ul = $('groups');
  const q = $('filter').value.trim().toLowerCase();
  ul.innerHTML = '';
  const list = state.groups.filter((g) => !q || g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q));
  if (!list.length) {
    ul.innerHTML = `<li class="empty">${state.groups.length ? 'ไม่พบกลุ่มที่ค้นหา' : 'ยังไม่มีกลุ่ม — กด "ดึงกลุ่มที่ฉันเป็นสมาชิกอัตโนมัติ" หรือวางลิงก์กลุ่มเอง'}</li>`;
  }
  for (const g of list) {
    const li = document.createElement('li');
    if (state.run.current === g.id) li.className = 'current';
    li.innerHTML = `<input type="checkbox"><span class="name"></span><a target="_blank">เปิดกลุ่ม</a><button class="btn light small" title="โพสต์กลุ่มนี้ทันที">โพสต์เลย</button>`;
    const cb = li.querySelector('input');
    cb.checked = !!g.selected;
    cb.onchange = async () => { g.selected = cb.checked; await save({ groups: state.groups }); updateCounts(); };
    li.querySelector('.name').textContent = g.name;
    li.querySelector('a').href = g.url;
    li.querySelector('button').onclick = () => testPost(g.id);
    ul.appendChild(li);
  }
  updateCounts();
}

function updateCounts() {
  const sel = state.groups.filter((g) => g.selected).length;
  $('groupCount').textContent = `(เลือก ${sel} / ทั้งหมด ${state.groups.length} กลุ่ม)`;
  const iv = intervalValue();
  const rounds = Number(state.settings.rounds);
  if (sel) {
    const mins = (sel - 1) * iv;
    const total = rounds > 0 ? (sel * rounds - 1) * iv : null;
    $('estimate').textContent = total != null
      ? `เลือก ${sel} กลุ่ม × ${rounds} รอบ ทุก ${iv} นาที → ใช้เวลาประมาณ ${fmtDur(total)}`
      : `เลือก ${sel} กลุ่ม ทุก ${iv} นาที → ครบ 1 รอบใน ${fmtDur(mins)} แล้ววนใหม่`;
  } else {
    $('estimate').textContent = '';
  }
}

function fmtDur(min) {
  if (min < 60) return `${min} นาที`;
  const h = Math.floor(min / 60), m = min % 60;
  return `${h} ชม.${m ? ` ${m} นาที` : ''}`;
}

// ---------- ตั้งค่า ----------
function intervalValue() {
  return Math.max(1, Number(state.settings.intervalMin) || 10);
}

function renderSettings() {
  const iv = String(state.settings.intervalMin);
  const preset = [...$('interval').options].some((o) => o.value === iv);
  $('interval').value = preset ? iv : 'custom';
  $('intervalCustom').hidden = $('minLabel').hidden = preset;
  $('intervalCustom').value = state.settings.intervalMin;
  $('rounds').value = String(state.settings.rounds);
  $('showTab').checked = !!state.settings.showTab;
  $('closeTab').checked = !!state.settings.closeTab;
}

async function saveSettings() {
  const sel = $('interval').value;
  const custom = sel === 'custom';
  $('intervalCustom').hidden = $('minLabel').hidden = !custom;
  state.settings.intervalMin = custom ? Math.max(1, Number($('intervalCustom').value) || 10) : Number(sel);
  state.settings.rounds = Number($('rounds').value);
  state.settings.showTab = $('showTab').checked;
  state.settings.closeTab = $('closeTab').checked;
  await save({ settings: state.settings });
  updateCounts();
}

// ---------- สถานะ + ประวัติ ----------
function renderStatus() {
  const r = state.run;
  const btn = $('startStop');
  btn.textContent = r.running ? '⏹ หยุดโพสต์' : '▶ เริ่มโพสต์อัตโนมัติ';
  btn.classList.toggle('stop', !!r.running);
  $('testOne').disabled = !!r.busy;

  const nameOf = (id) => state.groups.find((g) => g.id === id)?.name || id;
  let s;
  if (r.running) {
    const total = r.order?.length || 0;
    s = `🟢 กำลังทำงาน — รอบที่ ${r.round}, กลุ่มที่ ${Math.min((r.idx || 0) + 1, total)} / ${total}`;
    s += `\nสำเร็จ ${r.done || 0} · ไม่สำเร็จ ${r.failed || 0}`;
    if (r.busy) s += `\n⏳ กำลังโพสต์: ${nameOf(r.current)}`;
    else if (r.nextAt) {
      const sec = Math.max(0, Math.round((r.nextAt - Date.now()) / 1000));
      s += `\n⏱ โพสต์กลุ่มถัดไป (${nameOf(r.order[r.idx])}) ในอีก ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }
  } else if (r.busy) {
    s = `⏳ กำลังทดสอบโพสต์: ${nameOf(r.current)}`;
  } else {
    s = 'ยังไม่ได้เริ่ม' + (r.done || r.failed ? ` (ครั้งล่าสุด: สำเร็จ ${r.done || 0} · ไม่สำเร็จ ${r.failed || 0})` : '');
  }
  $('status').textContent = s;
}

function renderLogs() {
  const tb = $('log');
  tb.innerHTML = '';
  if (!state.logs.length) {
    tb.innerHTML = '<tr><td></td><td class="hint">ยังไม่มีประวัติ</td></tr>';
    return;
  }
  for (const l of state.logs.slice(0, 150)) {
    const tr = document.createElement('tr');
    const t = new Date(l.t);
    const icon = l.ok === true ? '✅' : l.ok === false ? '❌' : 'ℹ️';
    const cls = l.ok === true ? 'ok' : l.ok === false ? 'fail' : 'info';
    tr.innerHTML = `<td></td><td class="${cls}"></td>`;
    tr.children[0].textContent = t.toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    tr.children[1].textContent = `${icon} ${l.name ? l.name + ' — ' : ''}${l.msg}`;
    tb.appendChild(tr);
  }
}

async function testPost(groupId) {
  if (!state.post.text.trim() && !state.post.images.length) return alert('ใส่รูปหรือข้อความก่อน');
  if (!groupId && !state.groups.some((g) => g.selected)) return alert('เลือกกลุ่มอย่างน้อย 1 กลุ่ม');
  const res = await send({ cmd: 'postNow', groupId });
  if (res && !res.ok) alert('ทดสอบไม่สำเร็จ: ' + res.msg);
}

// ---------- ผูกปุ่ม ----------
function bind() {
  const drop = $('drop');
  $('file').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };
  document.addEventListener('paste', (e) => {
    if (e.target === $('text') || e.target === $('links')) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) addFiles(files);
  });

  let tTimer;
  $('text').oninput = () => {
    state.post.text = $('text').value;
    $('textLen').textContent = `${state.post.text.length} ตัวอักษร`;
    clearTimeout(tTimer);
    tTimer = setTimeout(() => save({ post: state.post }), 300);
  };

  $('fetchGroups').onclick = async () => {
    $('fetchGroups').disabled = true;
    $('fetchMsg').textContent = 'กำลังเปิด Facebook และเลื่อนดูรายชื่อกลุ่ม... (ประมาณ 30-60 วินาที)';
    const res = await send({ cmd: 'fetchGroups' });
    $('fetchGroups').disabled = false;
    $('fetchMsg').textContent = res?.ok
      ? `พบ ${res.found} กลุ่ม (เพิ่มใหม่ ${res.added} กลุ่ม)`
      : `ดึงไม่สำเร็จ: ${res?.msg || ''}`;
  };
  $('addLinks').onclick = async () => {
    let added = 0;
    for (const line of $('links').value.split(/\s+/)) {
      const g = parseGroup(line);
      if (g && !state.groups.some((x) => x.id === g.id)) { state.groups.push(g); added++; }
    }
    await save({ groups: state.groups });
    $('links').value = '';
    renderGroups();
    if (!added) alert('ไม่พบลิงก์กลุ่มใหม่ (ต้องเป็นลิงก์แบบ facebook.com/groups/...)');
  };
  const setAll = async (v) => {
    const q = $('filter').value.trim().toLowerCase();
    state.groups.forEach((g) => { if (!q || g.name.toLowerCase().includes(q)) g.selected = v; });
    await save({ groups: state.groups });
    renderGroups();
  };
  $('selAll').onclick = () => setAll(true);
  $('selNone').onclick = () => setAll(false);
  $('delSel').onclick = async () => {
    const n = state.groups.filter((g) => g.selected).length;
    if (!n || !confirm(`ลบ ${n} กลุ่มที่เลือกออกจากรายการ?`)) return;
    state.groups = state.groups.filter((g) => !g.selected);
    await save({ groups: state.groups });
    renderGroups();
  };
  $('filter').oninput = renderGroups;

  ['interval', 'intervalCustom', 'rounds', 'showTab', 'closeTab'].forEach((id) => ($(id).onchange = saveSettings));

  $('startStop').onclick = async () => {
    if (state.run.running) {
      await send({ cmd: 'stop' });
      return;
    }
    await saveSettings();
    const res = await send({ cmd: 'start' });
    if (res && !res.ok) alert(res.msg);
  };
  $('testOne').onclick = () => testPost(null);
  $('clearLog').onclick = () => save({ logs: [] });

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.run) { state.run = ch.run.newValue || {}; renderStatus(); renderGroups(); }
    if (ch.logs) { state.logs = ch.logs.newValue || []; renderLogs(); }
    if (ch.groups && JSON.stringify(ch.groups.newValue) !== JSON.stringify(state.groups)) {
      state.groups = ch.groups.newValue || [];
      renderGroups();
    }
  });
  setInterval(renderStatus, 1000);
}

(async () => {
  await loadAll();
  $('text').value = state.post.text;
  $('textLen').textContent = `${state.post.text.length} ตัวอักษร`;
  renderImages();
  renderSettings();
  renderGroups();
  renderStatus();
  renderLogs();
  bind();
})();
