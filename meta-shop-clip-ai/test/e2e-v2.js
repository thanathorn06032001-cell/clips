// End-to-end test for v2: mock TikTok Shop marketplace → product database → daily ranking → one-click clip from real photos.
// Run: MSC_CERT_DIR=<dir with k.pem/c.pem> xvfb-run -a node test/e2e-v2.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');

const EXT = path.resolve(__dirname, '..');
const T = __dirname;
const file = n => fs.readFileSync(path.join(T, n));
function ok(c, m) { if (!c) throw new Error('FAIL: ' + m); console.log('  ✓', m); }

const NAMES = ['ขวดน้ำเก็บความเย็น 900ml สแตนเลส 304 เก็บเย็น 24 ชม.', 'ครีมกันแดด SPF50 PA++++ เนื้อบางเบา', 'พัดลมพกพา ชาร์จ USB ลมแรง 3 ระดับ',
  'กระเป๋าผ้าแคนวาส ใบใหญ่ ใส่โน้ตบุ๊กได้', 'แก้วเก็บความเย็น 30oz พร้อมหลอด', 'ที่ชาร์จไร้สาย 15W', 'ไม้ถูพื้นรีดน้ำ หมุนได้ 360', 'ผ้าห่มนาโน นุ่มพิเศษ', 'โคมไฟ LED หัวเตียง', 'หมอนยางพาราแท้'];
const IMGS = ['product.jpg', 'gen1.png', 'gen2.png', 'gen3.png'];
function apiPage(page) {
  return { code: 0, data: { has_more: page < 1, products: NAMES.slice(page * 5, page * 5 + 5).map((title, k) => {
    const i = page * 5 + k;
    return {
      product_id: '17293847561234567' + String(i).padStart(2, '0'), title,
      main_images: [{ url_list: [`https://p16-oec.ibyteimg.com/img/${IMGS[i % 4]}`] }, { url_list: [`https://p16-oec.ibyteimg.com/img/${IMGS[(i + 1) % 4]}`] }],
      price: { min_price: String(99 + i * 20) + '.00', original_price: String(299 + i * 20) + '.00' },
      sold_count: `${(i + 1) * 1.5}K`, commission: { rate: 1000 + i * 100 }, rating: 4.5, shop_name: 'ร้านทดสอบ ' + i
    };
  }) } };
}
const market = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Marketplace</title><style>.c{height:420px;border:1px solid #ccc;margin:8px}</style></head><body>
<div id="list"></div><script>
let page = 0, loading = false;
async function more() {
  if (loading || page > 1) return; loading = true;
  const j = await (await fetch('/api/v1/affiliate/marketplace/list?page=' + page++)).json();
  for (const p of j.data.products) document.getElementById('list').insertAdjacentHTML('beforeend',
    '<div class="c"><img src="' + p.main_images[0].url_list[0] + '" width="200"><a href="/product/' + p.product_id + '">' + p.title + '</a> ฿' + p.price.min_price + ' ขายแล้ว ' + p.sold_count + '</div>');
  loading = false;
}
addEventListener('scroll', () => { if (innerHeight + scrollY >= document.body.scrollHeight - 100) more(); });
more();
</script></body></html>`;

(async () => {
  const SCR = process.env.MSC_CERT_DIR || os.tmpdir();
  const srv = https.createServer({ key: fs.readFileSync(path.join(SCR, 'k.pem')), cert: fs.readFileSync(path.join(SCR, 'c.pem')) }, (req, res) => {
    const host = req.headers.host || '';
    const u = new URL(req.url, 'https://' + host);
    const send = (body, type) => { res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*' }); res.end(body); };
    if (u.pathname.startsWith('/img/')) { const n = u.pathname.split('/').pop(); return send(file(n), n.endsWith('.jpg') ? 'image/jpeg' : 'image/png'); }
    if (u.pathname.startsWith('/api/')) return send(JSON.stringify(apiPage(Number(u.searchParams.get('page')) || 0)), 'application/json');
    return send(market, 'text/html; charset=utf-8');
  });
  await new Promise(r => srv.listen(8444, r));
  const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'msc2-dl-'));
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'msc2-prof-')), {
    headless: false, acceptDownloads: true, downloadsPath: dl, ignoreHTTPSErrors: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-first-run', '--no-proxy-server', '--ignore-certificate-errors',
      '--autoplay-policy=no-user-gesture-required',
      '--host-resolver-rules=MAP affiliate.tiktok.com 127.0.0.1:8444, MAP p16-oec.ibyteimg.com 127.0.0.1:8444']
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const panel = await ctx.newPage();
  panel.on('dialog', d => d.accept());
  panel.on('pageerror', e => console.log('PANEL ERROR', e.message));
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  await panel.setViewportSize({ width: 420, height: 1000 });
  const logTail = async () => (await panel.textContent('#mkStat')) + ' / ' + (await panel.textContent('#mkState')) + ' / cards=' + (await panel.$$('#mkList .pcard')).length + '\n' + (await panel.evaluate(async () => JSON.stringify((await MSCProductDB.all()).map(r => [r.id, r.title.slice(0, 12), r.price, r.sold, r.commission, r.sources])))) + '\n' + (await panel.textContent('#log')).split('\n').slice(0, 15).join('\n');
  try {
    console.log('1. collect best sellers from the marketplace page');
    await panel.click('#s0 details.sub summary');
    await panel.fill('#ms_url', 'https://affiliate.tiktok.com/product/marketplace?shop_region=TH'); await panel.dispatchEvent('#ms_url', 'change');
    await panel.fill('#ms_scrolls', '3'); await panel.dispatchEvent('#ms_scrolls', 'change');
    await panel.click('#mkCollect');
    await panel.waitForFunction(() => /อัปเดตเสร็จ/.test(document.querySelector('#mkState').textContent), null, { timeout: 60000 });
    await panel.waitForFunction(() => document.querySelectorAll('#mkList .pcard').length === 10, null, { timeout: 10000 });
    ok(true, '10 products from 2 API pages');
    const top = await panel.textContent('#mkList .pcard');
    ok(/ค่าคอม/.test(top) && /฿/.test(top), 'card shows price and commission');
    await panel.selectOption('#mf_sort', 'sold');
    ok((await panel.textContent('#mkList .pcard .pt')).includes('หมอนยางพารา'), 'sort by total sold puts 15K item first');

    console.log('2. daily gain from yesterday snapshot');
    await panel.evaluate(async () => {
      const all = await MSCProductDB.all();
      const y = MSCProducts.dayKey(Date.now() - 86400000);
      // pretend yesterday's sales were lower, by a different amount per product
      for (const r of all) { const h = Object.assign({}, r.history); const today = Object.keys(h)[0]; h[y] = h[today] - (r.title.includes('พัดลม') ? 4000 : 100); r.history = h; }
      const db = await new Promise(res => { const q = indexedDB.open('msc-products', 1); q.onsuccess = () => res(q.result); });
      const t = db.transaction('items', 'readwrite'); all.forEach(r => t.objectStore('items').put(r));
      await new Promise(res => (t.oncomplete = res));
    });
    await panel.selectOption('#mf_sort', 'gain');
    await panel.evaluate(() => reloadMarket());
    await panel.waitForFunction(() => /\+4K วันนี้/.test(document.querySelector('#mkList .pcard').textContent));
    ok((await panel.textContent('#mkList .pcard .pt')).includes('พัดลม'), 'sort by today\'s gain: +4K item first');

    console.log('3. one-click clip from real photos');
    await panel.check('#mk_fastScript');
    await panel.selectOption('#mk_voice', 'none');
    await panel.fill('#count', '2'); await panel.dispatchEvent('#count', 'change');
    await panel.selectOption('#seconds', '8');
    await panel.click('#mkList .pcard .make');
    await panel.waitForFunction(() => /เสร็จ 2\/2/.test((document.querySelector('#progress span') || {}).textContent || ''), null, { timeout: 120000 });
    ok(await panel.inputValue('#tt_product') === '1729384756123456702', 'basket product id from database');
    ok((await panel.$$('#thumbs .thumb')).length === 2, 'two product photos loaded');
    ok((await panel.inputValue('#p_promoPrice')).includes('139'), 'promo price filled from database');
    ok((await panel.$$('.clip .media video')).length === 2, 'two clips rendered');
    const info = await panel.evaluate(async () => {
      const v = document.querySelector('.clip .media video');
      const blob = await (await fetch(v.src)).blob();
      return { type: blob.type, size: blob.size, mime: MSCRender.pickMime() };
    });
    console.log('   clip:', JSON.stringify(info));
    ok(info.size > 50000, 'clip file has content');
    await panel.evaluate(() => document.querySelector('#s0').scrollIntoView());
    await panel.screenshot({ path: path.join(T, 'panel-v2.png'), fullPage: true });
    await new Promise(r => setTimeout(r, 1500));
    const files = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } })(dl);
    console.log('   downloads:', files.length);
    ok(files.length >= 2, 'clips downloaded');
    fs.mkdirSync(path.join(T, 'out'), { recursive: true });
    const vid = files.find(f => fs.statSync(f).size > 50000);
    if (vid) fs.copyFileSync(vid, path.join(T, 'out', 'clip01' + (info.type.includes('mp4') ? '.mp4' : '.webm')));
    console.log('ALL PASSED');
  } catch (e) {
    console.log(e.message);
    console.log(await logTail());
    await panel.screenshot({ path: path.join(T, 'panel-v2-fail.png'), fullPage: true });
    process.exitCode = 1;
  } finally {
    await ctx.close();
    srv.close();
  }
})();
