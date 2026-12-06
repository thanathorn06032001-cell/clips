// End-to-end test: loads the extension in Chromium, fakes meta.ai with a local HTTPS server,
// drives the side panel through hosts → studio still → topics → script → videos, then the editor export.
// Needs k.pem / c.pem in MPA_CERT_DIR. Run: MPA_CERT_DIR=... xvfb-run -a node test/e2e.js
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');

const EXT = path.resolve(__dirname, '..');
const T = __dirname;
const file = n => fs.readFileSync(path.join(T, n));
function ok(c, m) { if (!c) throw new Error('FAIL: ' + m); console.log('  ✓', m); }

(async () => {
  const https = require('https');
  const CERT = process.env.MPA_CERT_DIR || os.tmpdir();
  const srv = https.createServer({ key: fs.readFileSync(path.join(CERT, 'k.pem')), cert: fs.readFileSync(path.join(CERT, 'c.pem')) }, (req, res) => {
    const u = new URL(req.url, 'https://' + req.headers.host);
    const send = (body, type) => { res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*' }); res.end(body); };
    if (u.pathname.startsWith('/mock/')) {
      const n = u.pathname.split('/').pop();
      return send(file(n), n.endsWith('.webm') ? 'video/webm' : 'image/png');
    }
    return send(file('mock-meta.html'), 'text/html; charset=utf-8');
  });
  await new Promise(r => srv.listen(8443, r));
  const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'mpa-dl-'));
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'mpa-prof-')), {
    headless: false, acceptDownloads: true, downloadsPath: dl, ignoreHTTPSErrors: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-first-run', '--no-proxy-server', '--ignore-certificate-errors',
      '--autoplay-policy=no-user-gesture-required', '--host-resolver-rules=MAP www.meta.ai 127.0.0.1:8443']
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const panel = await ctx.newPage();
  panel.on('dialog', d => d.accept());
  panel.on('pageerror', e => console.log('PANEL ERROR', e.message));
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  await panel.setViewportSize({ width: 420, height: 900 });
  const logTail = async () => (await panel.textContent('#log')).split('\n').slice(0, 15).join('\n');
  const sent = async () => { const m = ctx.pages().find(p => p.url().startsWith('https://www.meta.ai')); return m ? m.evaluate(() => JSON.parse(localStorage.getItem('sent') || '[]')) : []; };

  try {
    console.log('1. hosts');
    await panel.click('#modeSeg button[data-v="duo"]');
    ok((await panel.$$('.host')).length === 2, 'duo mode shows two host cards');
    await panel.setInputFiles('.host[data-k="0"] .ff', path.join(T, 'face.jpg'));
    await panel.waitForSelector('.host[data-k="0"] .face img');
    await panel.fill('.host[data-k="0"] .hn', 'เมย์');
    await panel.fill('.host[data-k="1"] .hn', 'ต้น');
    await panel.click('.host[data-k="1"] .gen');
    await panel.waitForSelector('.host[data-k="1"] .face img', { timeout: 60000 });
    ok((await panel.$$('.host[data-k="1"] .picks .thumb')).length === 4, 'AI face: 4 choices to pick from');
    let s = await sent();
    ok(/very handsome/.test(s[s.length - 1].text), 'host 2 prompt asks for a handsome man');

    console.log('2. studio still');
    await panel.click('#studios .chip[data-v="neon"]');
    await panel.click('#makeFrame');
    await panel.waitForSelector('#frameImg:not([hidden])', { timeout: 60000 });
    s = await sent();
    const fp = s[s.length - 1];
    ok(fp.files === 2 && /first attached photo/.test(fp.text) && /second attached photo/.test(fp.text) && /neon/.test(fp.text), 'frame prompt attaches both faces, neon studio');

    console.log('3. own script split');
    await panel.click('#srcSeg button[data-v="own"]');
    await panel.fill('#ownText', 'เมย์: สวัสดีค่ะ วันนี้มาคุยเรื่องความรัก\nต้น: สวัสดีครับ เรื่องนี้ผมมีเรื่องเล่าเยอะเลย');
    await panel.click('#splitOwn');
    await panel.waitForFunction(() => document.querySelectorAll('#scenes .clip').length === 2);
    ok((await panel.textContent('#scenes .clip[data-i="1"] .who')).includes('ต้น'), 'own script: second line is spoken by ต้น');

    console.log('4. topics + AI script');
    await panel.click('#srcSeg button[data-v="ai"]');
    await panel.click('#cats .chip[data-v="love"]');
    await panel.click('#bankTopics');
    ok((await panel.$$('#topics .topic')).length === 5, 'ready-made: 5 topics');
    await panel.click('#askTopics');
    await panel.waitForFunction(() => document.querySelector('#topics .topic b').textContent.includes('หัวข้อ AI'), null, { timeout: 60000 });
    ok((await panel.$$('#topics .topic')).length === 5, 'Meta AI proposed 5 topics');
    await panel.click('#topics .topic[data-i="1"]');
    await panel.fill('#scenesN', '3'); await panel.dispatchEvent('#scenesN', 'change');
    await panel.click('#writeAI');
    await panel.waitForFunction(() => document.querySelectorAll('#scenes .clip').length === 3 && !document.querySelector('#writeAI').disabled, null, { timeout: 60000 });
    s = await sent();
    ok(/หัวข้อ AI 2/.test(s[s.length - 1].text) && /แบ่งเป็น 3 ฉาก/.test(s[s.length - 1].text), 'script prompt uses picked topic and 3 scenes');
    ok(await panel.inputValue('#title') === 'ชื่อคลิปทดสอบ', 'title from script');

    console.log('5. videos');
    await panel.click('#run');
    await panel.waitForFunction(() => /เสร็จ 3\/3/.test(document.querySelector('#progress span').textContent), null, { timeout: 120000 });
    ok((await panel.$$('#scenes video')).length === 3, 'three scene videos');
    s = await sent();
    const vids = s.filter(x => /^Animate/.test(x.text));
    ok(vids.length === 3 && vids.every(v => v.files === 1), 'each video prompt attaches the studio still');
    ok(/Only the woman on the left talks/.test(vids[0].text) && /Only the man on the right talks/.test(vids[1].text), 'scene 1 → left speaks, scene 2 → right speaks');
    await panel.screenshot({ path: path.join(T, 'panel.png'), fullPage: true });

    console.log('6. editor');
    const [ed] = await Promise.all([ctx.waitForEvent('page'), panel.click('#openEditor')]);
    ed.on('pageerror', e => console.log('EDITOR ERROR', e.message));
    ed.on('console', m => { if (m.type() === 'error') console.log('EDITOR console', m.text()); });
    await ed.setViewportSize({ width: 1280, height: 1000 });
    await ed.waitForSelector('.scn .kept', { timeout: 60000 });
    await ed.waitForFunction(() => document.querySelectorAll('.scn').length === 3 && /\/ 10\.0/.test(document.querySelector('.scn .kept').textContent));
    const kept = await ed.$$eval('.scn .kept', els => els.map(e => parseFloat(e.textContent)));
    console.log('   kept per scene:', kept.join(', '));
    ok(kept.every(k => k > 3.5 && k < 6.5), 'silence + over-long tail cut (10 s → ~4-6 s per scene)');
    // manual cut of a bad take on scene 1 between 2.0 and 2.6 s
    const wave = await ed.$('.scn[data-k="0"] .wave');
    const bb = await wave.boundingBox();
    await ed.mouse.move(bb.x + bb.width * 0.2, bb.y + 30); await ed.mouse.down();
    await ed.mouse.move(bb.x + bb.width * 0.26, bb.y + 30, { steps: 4 }); await ed.mouse.up();
    const kept1 = parseFloat(await ed.textContent('.scn[data-k="0"] .kept'));
    ok(kept1 < kept[0] - 0.4, `manual cut shortens scene 1 (${kept[0]} → ${kept1})`);
    const total = kept1 + kept[1] + kept[2];
    await ed.click('#export');
    await ed.waitForSelector('#result:not([hidden])', { timeout: 120000 });
    await ed.screenshot({ path: path.join(T, 'editor.png') });
    await new Promise(r => setTimeout(r, 1500));
    const files = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } })(dl);
    const big = files.map(f => [f, fs.statSync(f).size]).sort((a, b) => b[1] - a[1]);
    console.log('   downloads:', files.length);
    // the final file is the newest big one: find by probing for the duration closest to the edit
    let final = null;
    for (const [f] of big) {
      try {
        const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', f]).toString());
        const d = parseFloat(info.format.duration);
        if (info.streams.some(x => x.width === 1080) && Math.abs(d - total) < 1.5) { final = { f, d, info }; break; }
      } catch (e) { /* not a video */ }
    }
    ok(final, `merged file found (expected ≈ ${total.toFixed(1)} s)`);
    console.log('   final:', path.basename(final.f), final.d.toFixed(2) + ' s', final.info.streams.map(x => x.codec_type).join('+'));
    ok(final.info.streams.some(x => x.codec_type === 'audio'), 'merged file has audio');
    // camera: frames at the start of scene 1 (wide) and in scene 2 (right speaker = red)
    const color = t => {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', final.f, '-frames:v', '1', '-vf', 'scale=9:16', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
      let r = 0, b = 0; for (let i = 0; i < raw.length; i += 3) { r += raw[i]; b += raw[i + 2]; }
      return { r, b };
    };
    const mid1 = kept1 * 0.8, mid2 = kept1 + kept[1] * 0.6;
    const c1 = color(mid1), c2 = color(mid2);
    ok(c1.b > c1.r * 1.5, 'scene 1 framed on the left (blue) speaker');
    ok(c2.r > c2.b * 1.5, 'scene 2 panned to the right (red) speaker');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(mid1), '-i', final.f, '-frames:v', '1', '-vf', 'scale=270:480', path.join(T, 'out-frame.png')]);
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
