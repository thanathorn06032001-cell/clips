// FB GROUP AUTO POST — service worker
// คิว: โพสต์ทีละ 1 กลุ่ม ทุก N นาที วนตามรายชื่อกลุ่มที่เลือก

const ALARM = 'fbap-tick';
const FB = 'https://www.facebook.com';

const DEFAULTS = {
  settings: { intervalMin: 10, rounds: 1, showTab: true, closeTab: true },
  groups: [],            // [{id, name, url, selected}]
  post: { text: '', images: [] },  // images: [{name, type, dataUrl}]
  run: { running: false, order: [], idx: 0, round: 1, nextAt: 0, busy: false, busySince: 0, current: null, done: 0, failed: 0 },
  logs: []               // [{t, group, name, ok, msg}]
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function load(keys) {
  const got = await chrome.storage.local.get(keys);
  const out = {};
  for (const k of keys) out[k] = got[k] ?? structuredClone(DEFAULTS[k]);
  return out;
}
const save = (obj) => chrome.storage.local.set(obj);

async function patchRun(patch) {
  const { run } = await load(['run']);
  Object.assign(run, patch);
  await save({ run });
  return run;
}

async function addLog(entry) {
  const { logs } = await load(['logs']);
  logs.unshift({ t: Date.now(), ...entry });
  await save({ logs: logs.slice(0, 300) });
}

// ---------- เปิดหน้าแดชบอร์ด ----------
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('dashboard.html');
  const [tab] = await chrome.tabs.query({ url });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const cur = await chrome.storage.local.get(null);
  const init = {};
  for (const k of Object.keys(DEFAULTS)) if (cur[k] === undefined) init[k] = structuredClone(DEFAULTS[k]);
  if (Object.keys(init).length) await save(init);
  // งานที่ค้างจากเวอร์ชันก่อนถือว่าหยุด
  await patchRun({ running: false, busy: false, current: null });
  await chrome.alarms.clear(ALARM);
});

chrome.runtime.onStartup.addListener(async () => {
  const { run, settings } = await load(['run', 'settings']);
  await patchRun({ busy: false, current: null });
  if (run.running) {
    // เปิดเบราว์เซอร์ใหม่ → ตั้งนาฬิกาใหม่ (alarm อาจหายตอนปิดเบราว์เซอร์)
    await scheduleNext(settings.intervalMin);
  }
});

async function scheduleNext(intervalMin) {
  const minutes = Math.max(1, Number(intervalMin) || 10);
  await chrome.alarms.clear(ALARM);
  await chrome.alarms.create(ALARM, { delayInMinutes: minutes, periodInMinutes: minutes });
  await patchRun({ nextAt: Date.now() + minutes * 60000 });
}

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== ALARM) return;
  const { run } = await load(['run']);
  if (!run.running) { await chrome.alarms.clear(ALARM); return; }
  await patchRun({ nextAt: a.scheduledTime + (a.periodInMinutes || 10) * 60000 });
  tick();
});

// ---------- คำสั่งจากแดชบอร์ด ----------
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    switch (msg?.cmd) {
      case 'start': return start();
      case 'stop': return stop('หยุดโดยผู้ใช้');
      case 'postNow': return postNow(msg.groupId);
      case 'tickNow': tick(); return { ok: true };
      case 'fetchGroups': return fetchMyGroups();
      default: return { ok: false, msg: 'unknown command' };
    }
  })().then(sendResponse, (e) => sendResponse({ ok: false, msg: String(e?.message || e) }));
  return true;
});

async function start() {
  const { groups, post, settings } = await load(['groups', 'post', 'settings']);
  const order = groups.filter((g) => g.selected).map((g) => g.id);
  if (!order.length) return { ok: false, msg: 'ยังไม่ได้เลือกกลุ่ม' };
  if (!post.text.trim() && !post.images.length) return { ok: false, msg: 'ยังไม่มีรูปภาพหรือข้อความ' };
  await save({ run: { ...structuredClone(DEFAULTS.run), running: true, order } });
  await addLog({ ok: null, msg: `▶ เริ่มโพสต์ ${order.length} กลุ่ม ทุก ${settings.intervalMin} นาที` });
  await scheduleNext(settings.intervalMin);
  tick(); // กลุ่มแรกโพสต์ทันที
  return { ok: true };
}

async function stop(reason) {
  await chrome.alarms.clear(ALARM);
  const run = await patchRun({ running: false, nextAt: 0 });
  await addLog({ ok: null, msg: `⏹ ${reason} (สำเร็จ ${run.done} / ไม่สำเร็จ ${run.failed})` });
  return { ok: true };
}

// ---------- 1 รอบ = โพสต์ 1 กลุ่ม ----------
async function tick() {
  let { run, groups, post, settings } = await load(['run', 'groups', 'post', 'settings']);
  if (!run.running) return;
  if (run.busy && Date.now() - run.busySince < 4 * 60000) return; // ยังโพสต์กลุ่มก่อนหน้าไม่เสร็จ
  if (!run.order.length) return stop('ไม่มีกลุ่มในคิว');

  const gid = run.order[run.idx % run.order.length];
  const group = groups.find((g) => g.id === gid) || { id: gid, name: gid, url: `${FB}/groups/${gid}/` };
  await patchRun({ busy: true, busySince: Date.now(), current: group.id });

  const res = await postToGroup(group, post, settings);
  await addLog({ group: group.id, name: group.name, ok: res.ok, msg: res.msg });

  ({ run } = await load(['run']));
  run.busy = false;
  run.current = null;
  run[res.ok ? 'done' : 'failed']++;
  run.idx++;
  if (run.idx >= run.order.length) {
    run.idx = 0;
    run.round++;
  }
  await save({ run });

  const rounds = Number(settings.rounds) || 0; // 0 = วนไม่หยุด
  if (run.running && rounds > 0 && run.round > rounds) {
    await stop(`ครบ ${rounds} รอบแล้ว`);
    notify('โพสต์ครบทุกกลุ่มแล้ว', `สำเร็จ ${run.done} กลุ่ม / ไม่สำเร็จ ${run.failed} กลุ่ม`);
  }
}

async function postNow(groupId) {
  const { groups, post, settings, run } = await load(['groups', 'post', 'settings', 'run']);
  if (run.busy) return { ok: false, msg: 'กำลังโพสต์อยู่ รอสักครู่' };
  const group = groups.find((g) => g.id === groupId) || groups.find((g) => g.selected);
  if (!group) return { ok: false, msg: 'ยังไม่ได้เลือกกลุ่ม' };
  await patchRun({ busy: true, busySince: Date.now(), current: group.id });
  try {
    const res = await postToGroup(group, post, settings);
    await addLog({ group: group.id, name: group.name, ok: res.ok, msg: '[ทดสอบ] ' + res.msg });
    return res;
  } finally {
    await patchRun({ busy: false, current: null });
  }
}

function notify(title, message) {
  try {
    chrome.notifications.create({ type: 'basic', iconUrl: 'icons/icon128.png', title, message });
  } catch (_) {}
}

// ---------- ทำงานกับแท็บ Facebook ----------
function keepAlive() {
  // service worker ของ MV3 จะหลับถ้าเงียบเกิน 30 วิ — เรียก API เบาๆ ไว้ระหว่างโพสต์
  const t = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  return () => clearInterval(t);
}

function waitTabComplete(tabId, timeout = 45000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; chrome.tabs.onUpdated.removeListener(fn); clearTimeout(to); resolve(v); } };
    const fn = (id, info) => { if (id === tabId && info.status === 'complete') finish(true); };
    const to = setTimeout(() => finish(false), timeout);
    chrome.tabs.onUpdated.addListener(fn);
    chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete') finish(true); }, () => finish(false));
  });
}

function withTimeout(p, ms, msg) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
}

async function postToGroup(group, post, settings) {
  const stopAlive = keepAlive();
  let tabId = null;
  try {
    const tab = await chrome.tabs.create({ url: group.url, active: !!settings.showTab });
    tabId = tab.id;
    await waitTabComplete(tabId);
    await sleep(3500); // ให้ Facebook โหลดหน้ากลุ่มให้เสร็จ
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content/poster.js'] });
    const [r] = await withTimeout(
      chrome.scripting.executeScript({
        target: { tabId },
        func: (payload) => window.__fbAutoPost(payload),
        args: [{ text: post.text, images: post.images }]
      }),
      150000,
      'หมดเวลา (เกิน 2.5 นาที)'
    );
    const res = r?.result || { ok: false, msg: 'ไม่มีผลลัพธ์จากหน้าเว็บ' };
    if (res.ok) await sleep(2500); // รอให้คำขอโพสต์ส่งออกไปก่อนปิดแท็บ
    return res;
  } catch (e) {
    return { ok: false, msg: String(e?.message || e) };
  } finally {
    stopAlive();
    if (tabId != null && settings.closeTab) chrome.tabs.remove(tabId).catch(() => {});
  }
}

// ---------- ดึงรายชื่อกลุ่มที่เราเป็นสมาชิก ----------
async function fetchMyGroups() {
  const stopAlive = keepAlive();
  let tabId = null;
  try {
    const tab = await chrome.tabs.create({ url: `${FB}/groups/joins/?nav_source=tab`, active: true });
    tabId = tab.id;
    await waitTabComplete(tabId);
    await sleep(3000);
    const [r] = await withTimeout(
      chrome.scripting.executeScript({ target: { tabId }, func: collectGroupsInPage }),
      120000,
      'หมดเวลาดึงรายชื่อกลุ่ม'
    );
    const res = r?.result;
    if (!res?.ok) return res || { ok: false, msg: 'ดึงรายชื่อกลุ่มไม่สำเร็จ' };

    const { groups } = await load(['groups']);
    let added = 0;
    for (const g of res.groups) {
      const old = groups.find((x) => x.id === g.id);
      if (old) {
        if (g.name && (!old.name || old.name === old.id)) old.name = g.name;
      } else {
        groups.push({ id: g.id, name: g.name || g.id, url: `${FB}/groups/${g.id}/`, selected: true });
        added++;
      }
    }
    await save({ groups });
    return { ok: true, found: res.groups.length, added };
  } catch (e) {
    return { ok: false, msg: String(e?.message || e) };
  } finally {
    stopAlive();
    if (tabId != null) chrome.tabs.remove(tabId).catch(() => {});
  }
}

// ฟังก์ชันนี้รันในหน้า facebook.com/groups/joins
async function collectGroupsInPage() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (document.querySelector('input[name="email"], form[action*="login"]')) {
    return { ok: false, msg: 'ยังไม่ได้ล็อกอิน Facebook ในเบราว์เซอร์นี้' };
  }
  const SKIP = new Set(['joins', 'feed', 'discover', 'create', 'notifications', 'search', 'you', 'browse', 'category', 'pending', 'manage', 'invites', 'membership']);
  const found = new Map();
  const scan = () => {
    const main = document.querySelector('[role="main"]') || document.body;
    for (const a of main.querySelectorAll('a[href*="/groups/"]')) {
      const m = a.href.match(/\/groups\/([^/?#]+)\/?(?:[?#]|$)/);
      if (!m) continue;
      const id = decodeURIComponent(m[1]);
      if (SKIP.has(id.toLowerCase())) continue;
      const name = (a.getAttribute('aria-label') || a.innerText || '').trim().split('\n')[0].trim();
      const prev = found.get(id);
      if (!found.has(id) || (name && name.length > (prev || '').length && name.length < 120)) found.set(id, name);
    }
  };
  let still = 0;
  for (let i = 0; i < 40 && still < 3; i++) {
    const before = found.size;
    scan();
    window.scrollTo(0, document.documentElement.scrollHeight);
    await sleep(1500);
    still = found.size === before ? still + 1 : 0;
  }
  scan();
  return { ok: true, groups: [...found].map(([id, name]) => ({ id, name })) };
}
