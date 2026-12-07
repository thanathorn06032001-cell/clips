// End-to-end test: loads the extension in Chromium, fakes meta.ai / TikTok Studio / a shop page with
// Playwright routes, and drives the side panel through the whole flow.
// Run: xvfb-run -a node test/e2e.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

const EXT = path.resolve(__dirname, '..');
const T = __dirname;
const file = n => fs.readFileSync(path.join(T, n));
const shopPage = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>ขวดน้ำเก็บความเย็น 900ml | Mock Shop</title>
<meta property="og:image" content="https://shop.mock.test/img/product.jpg">
<script type="application/ld+json">{"@type":"Product","name":"ขวดน้ำเก็บความเย็น 900ml","image":["https://shop.mock.test/img/product.jpg","https://shop.mock.test/img/gen1.png"],"offers":{"price":"259","priceCurrency":"THB"}}</script>
</head><body><img src="/img/gen2.png"></body></html>`;

function ok(c, m) { if (!c) throw new Error('FAIL: ' + m); console.log('  ✓', m); }

(async () => {
  const https = require('https');
  const SCR = process.env.MSC_CERT_DIR || path.join(os.tmpdir());
  const srv = https.createServer({ key: fs.readFileSync(path.join(SCR, 'k.pem')), cert: fs.readFileSync(path.join(SCR, 'c.pem')) }, (req, res) => {
    const host = req.headers.host || '';
    const u = new URL(req.url, 'https://' + host);
    const send = (body, type) => { res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*' }); res.end(body); };
    if (u.pathname.startsWith('/mock/') || u.pathname.startsWith('/img/')) {
      const n = u.pathname.split('/').pop();
      return send(file(n), n.endsWith('.mp4') ? 'video/mp4' : n.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
    }
    if (host.startsWith('www.meta.ai')) return send(file('mock-meta.html'), 'text/html; charset=utf-8');
    if (host.startsWith('www.tiktok.com')) return send(file('mock-tiktok.html'), 'text/html; charset=utf-8');
    return send(shopPage, 'text/html; charset=utf-8');
  });
  await new Promise(r => srv.listen(8443, r));
  const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'msc-dl-'));
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'msc-prof-')), {
    headless: false, acceptDownloads: true, downloadsPath: dl,
    ignoreHTTPSErrors: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-first-run', '--no-proxy-server', '--ignore-certificate-errors',
      '--host-resolver-rules=MAP www.meta.ai 127.0.0.1:8443, MAP www.tiktok.com 127.0.0.1:8443, MAP shop.mock.test 127.0.0.1:8443']
  });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const panel = await ctx.newPage();
  panel.on('dialog', d => d.accept());
  panel.on('pageerror', e => console.log('PANEL ERROR', e.message));
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  await panel.setViewportSize({ width: 420, height: 900 });
  const logTail = async () => (await panel.textContent('#log')).split('\n').slice(0, 15).join('\n');

  try {
    console.log('1. link → images');
    await panel.fill('#p_link', 'ดูสินค้านี้ https://shop.mock.test/view/product/1729384756123?region=TH');
    await panel.click('#fetchLink');
    await panel.waitForSelector('#linkPick:not([hidden]) .thumb', { timeout: 40000 });
    ok((await panel.$$('#linkImgs .thumb')).length >= 2, 'found candidate images from link');
    await panel.click('#linkUse');
    await panel.waitForFunction(() => document.querySelectorAll('#thumbs .thumb').length >= 1);
    ok(await panel.inputValue('#p_name') === 'ขวดน้ำเก็บความเย็น 900ml', 'product name from link');
    ok((await panel.inputValue('#p_price')).includes('259'), 'price from link');
    ok(await panel.inputValue('#tt_product') === '1729384756123', 'product id for basket search');

    console.log('2. analyze');
    await panel.setInputFiles('#file', path.join(T, 'product.jpg'));
    await panel.click('#analyze');
    await panel.waitForFunction(() => document.querySelector('#p_features').value.includes('ไม่รั่วซึม'), null, { timeout: 90000 });
    ok(await panel.inputValue('#p_name') === 'ขวดน้ำเก็บความเย็น', 'analysis filled product name');
    ok(await panel.inputValue('#p_scene_en') === 'a tidy office desk', 'analysis filled english scene');

    console.log('3. scripts by Meta AI');
    await panel.fill('#count', '2'); await panel.dispatchEvent('#count', 'change');
    await panel.click('#writeAI');
    await panel.waitForFunction(() => document.querySelectorAll('.clip').length === 2 && !document.querySelector('#writeAI').disabled, null, { timeout: 90000 });
    ok((await panel.inputValue('.clip[data-i="1"] .dlg')) === 'บทพูดคลิป 2 กดตะกร้าเลย', 'clip 2 dialogue from Meta reply');

    console.log('4. generate scene → character → video (+ text overlay on the Meta video)');
    await panel.selectOption('#mk_mode', 'meta');
    await panel.click('#run');
    await panel.waitForFunction(() => /เสร็จ 2\/2/.test(document.querySelector('#progress span').textContent), null, { timeout: 400000 });
    ok((await panel.$$('.clip .media video')).length === 2, 'two videos made');
    ok((await panel.$$('.clip .media img')).length === 4, 'scene + character images for both clips');
    const meta = ctx.pages().find(p => p.url().startsWith('https://www.meta.ai'));
    console.log('   ' + (await logTail()).split('\n').filter(l => /Animate|แนบ/.test(l)).slice(0, 3).join('\n   '));

    console.log('5. post to TikTok with schedule + product');
    await panel.selectOption('#tt_when', 'schedule');
    const start = new Date(Date.now() + 3 * 3600000);
    start.setMinutes(10, 0, 0);
    const local = new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    await panel.fill('#tt_start', local); await panel.dispatchEvent('#tt_start', 'change');
    await panel.fill('#tt_gap', '90'); await panel.dispatchEvent('#tt_gap', 'change');
    await panel.click('#ttRun');
    await panel.waitForFunction(() => [...document.querySelectorAll('.ttrow .st')].filter(e => e.classList.contains('done')).length === 2, null, { timeout: 200000 });
    const tt = ctx.pages().find(p => p.url().startsWith('https://www.tiktok.com'));
    const posted = await tt.evaluate(() => JSON.parse(localStorage.getItem('posted') || '[]'));
    console.log('   posted:', JSON.stringify(posted));
    ok(posted.length === 2, 'two posts');
    ok(posted[0].caption.includes('แคปชั่น 1') && posted[0].caption.includes('#รีวิว'), 'caption + hashtags');
    ok(posted[0].product === 'P1', 'product pinned');
    const pad = n => String(n).padStart(2, '0');
    const want = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    ok(posted[0].schedule === want(start), 'clip 1 scheduled at ' + want(start));
    ok(posted[1].schedule === want(new Date(start.getTime() + 90 * 60000)), 'clip 2 scheduled 90 min later');
    ok(posted[0].file && posted[0].file.size > 1000, 'video file uploaded');

    await panel.bringToFront();
    await panel.screenshot({ path: path.join(T, 'panel.png'), fullPage: true });
    await new Promise(r => setTimeout(r, 1500));
    const files = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(f); } })(dl);
    console.log('   downloads:', files.length);
    console.log('ALL PASSED');
  } catch (e) {
    console.log(e.message);
    console.log(await logTail());
    await panel.screenshot({ path: path.join(T, 'panel-fail.png'), fullPage: true });
    process.exitCode = 1;
  } finally {
    await ctx.close();
    srv.close();
  }
})();
