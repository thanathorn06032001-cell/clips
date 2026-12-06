// Unit tests for the pure modules. Run: node test/unit.js
const P = require('../lib/prompts.js');
const E = require('../lib/edit.js');
let n = 0;
function ok(c, m) { if (!c) { console.log('  ✗', m); process.exitCode = 1; } else { n++; console.log('  ✓', m); } }
const near = (a, b, d = 0.06) => Math.abs(a - b) <= d;

// --- speech detection on a synthetic clip: noise, speech 0.5-3.0, pause 3.0-4.2, speech 4.2-6.0, short gap 5.0-5.2
const rate = 16000, dur = 8;
const x = new Float32Array(rate * dur);
for (let i = 0; i < x.length; i++) {
  const t = i / rate;
  const speech = (t >= 0.5 && t < 3.0) || (t >= 4.2 && t < 5.0) || (t >= 5.2 && t < 6.0);
  x[i] = (Math.random() - 0.5) * 0.002 + (speech ? 0.3 * Math.sin(2 * Math.PI * 220 * t) : 0);
}
const lv = E.levels(x, rate);
const sp = E.detectSpeech(lv, { duration: dur });
ok(sp.length === 2, 'two speech regions (short gap merged): ' + JSON.stringify(sp.map(g => [g.s.toFixed(2), g.e.toFixed(2)])));
ok(near(sp[0].s, 0.38) && near(sp[0].e, 3.12) && near(sp[1].s, 4.08) && near(sp[1].e, 6.12), 'region edges include padding');

// --- cuts and tail trimming
const keep = E.keepRanges({ duration: dur, speech: sp, cuts: [{ s: 1, e: 1.5 }], text: 'สวัสดีค่ะ' }, { cutSilence: true, tailCut: true });
ok(keep.length === 2 && near(keep[0].e, 1) && near(keep[1].s, 1.5), 'manual cut splits a region');
ok(keep[keep.length - 1].e < 3.2, 'tail after expected speech end removed (short line)');
const keep2 = E.keepRanges({ duration: dur, speech: sp, cuts: [] }, { cutSilence: false });
ok(keep2.length === 1 && keep2[0].e === dur, 'no silence cut keeps the whole clip');

// --- timeline + camera
const tl = E.timeline([{ keep: [{ s: 0, e: 2 }, { s: 3, e: 4 }], sp: 'A' }, { keep: [{ s: 1, e: 3 }], sp: 'B' }]);
ok(near(tl.total, 5) && tl.pieces.length === 3, 'timeline total 5s, 3 pieces');
ok(E.pieceAt(tl, 2.5).s === 3 && E.pieceAt(tl, 3.5).scene === 1, 'pieceAt finds the right piece');
const sh = E.shots(tl, { mode: 'duo', leftX: 0.3, rightX: 0.7, zoom: 1.6 });
ok(sh[0].x === 0.3 && sh[1].x === 0.7, 'duo shots frame the speaker');
const c0 = E.cameraAt(sh, 3.0, { style: 'pan', panTime: 0.6 }), c1 = E.cameraAt(sh, 3.3), c2 = E.cameraAt(sh, 4);
ok(near(c0.x, 0.3) && c1.x > 0.3 && c1.x < 0.7 && near(c2.x, 0.7), 'camera pans from left to right speaker');
ok(near(E.cameraAt(sh, 3.01, { style: 'cut' }).x, 0.7), 'cut style jumps');
const r = E.cropRect(720, 1280, { x: 0.7, y: 0.4, z: 1.6 });
ok(near(r.w, 450, 1) && near(r.h, 800, 1) && r.sx + r.w <= 720 && r.sx > 200, 'crop rect inside the frame');
const wide = E.shots(tl, { mode: 'duo', openWide: true });
ok(wide[0].z === 1 && wide.length === 3, 'open on a wide shot');

// --- captions
const cues = E.sceneCues('ไปเจอข้อความหนึ่งมา ละรู้สึกว่ามันดีมาก ถ้าร่างนี้ให้เราอาศัยอยู่ชั่วคราว', tl.pieces.filter(p => p.scene === 0), 20);
ok(cues.length >= 3 && near(cues[0].t0, 0) && near(cues[cues.length - 1].t1, 3), 'captions spread over the scene: ' + cues.map(c => c.text).join(' | '));
const lines = E.wrapLines('เราจงตอบแทนร่างนี้ด้วยการแต่งตัวสวยๆ กินอาหารดีๆ', 400, s => s.length * 14);
ok(lines.length === 2 && lines.every(l => l.length * 14 <= 400), 'wrap into 2 lines: ' + lines.join(' / '));

// --- prompts
const hosts = [{ name: 'เมย์', gender: 'female', age: 'a25', look: 'elegant' }, { name: 'ต้น', gender: 'male', age: 'a25', look: 'smart' }];
ok(/very handsome/.test(P.buildHostPrompt(hosts[1])) && /very beautiful/.test(P.buildHostPrompt(hosts[0])), 'AI hosts are beautiful / handsome');
const vp = P.buildVideoPrompt({ sp: 'B', text: 'ใช่ครับ "เห็นด้วย"' }, 'duo', hosts, { seconds: 10, tone: 'chill' });
ok(/man on the right talks/.test(vp) && /woman on the left stays silent/.test(vp) && !/"เห็นด้วย"/.test(vp), 'duo video prompt: speaker on the right, quotes made safe');
ok(/attached photo/.test(P.buildFramePrompt('solo', hosts, 'cozy', [true])), 'solo frame uses the attached photo');
const fp = P.buildFramePrompt('duo', hosts, 'neon', [true, true]);
ok(/first attached photo/.test(fp) && /second attached photo/.test(fp), 'duo frame refers to both photos');
ok(P.bankTopics('love').length === 5 && P.bankTopics('love', 1)[0].title === P.TOPIC_BANK.love[1][0], 'bank gives 5 topics, rotates');
ok(P.CATEGORIES.every(c => P.TOPIC_BANK[c.id] && P.TOPIC_BANK[c.id].length === 5), 'every category has 5 ready topics');
const sc = P.normalizeScript({ title: 't', hashtags: 'a #b', scenes: [{ speaker: 'b', text: 'x' }, { text: 'y' }, { speaker: 'A', text: '' }] }, 'duo');
ok(sc.scenes.length === 2 && sc.scenes[0].sp === 'B' && sc.scenes[1].sp === 'A' && sc.hashtags.join() === '#a,#b', 'normalize script (speaker fix, alternation, tags)');
const own = P.splitOwnScript('เมย์: สวัสดีค่ะ\nต้น: สวัสดีครับ วันนี้มาคุยเรื่องความรัก\n\nความรักที่ดีควรเป็นยังไง', 'duo', hosts, 10);
ok(own.map(s => s.sp).join('') === 'ABA', 'own script: names and blank lines switch speaker');
ok(P.splitOwnScript('ก'.repeat(200), 'solo', hosts, 10).every(s => s.text.length <= 65), 'own script chunks respect the 10 s limit');
console.log(process.exitCode ? 'FAILED' : `ALL ${n} PASSED`);
