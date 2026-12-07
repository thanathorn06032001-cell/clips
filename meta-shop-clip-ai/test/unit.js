// Unit tests for lib/products.js and the new prompt helpers. Run: node test/unit.js
const P = require('../lib/products.js');
const M = require('../lib/prompts.js');
let n = 0;
function ok(c, m) { if (!c) throw new Error('FAIL: ' + m); n++; console.log('  ✓', m); }

// numbers
ok(P.parseCount('1.2K') === 1200, 'parseCount 1.2K');
ok(P.parseCount('ขายแล้ว 3.5 หมื่น ชิ้น') === 35000, 'parseCount Thai หมื่น');
ok(P.parseCount('1,234 sold') === 1234, 'parseCount commas');
ok(P.parseCount('2.1M+') === 2100000, 'parseCount M');
ok(P.parsePrice('฿1,299.00') === 1299, 'parsePrice baht string');
ok(P.parsePrice(19900, 'sale_price_cent') === 199, 'parsePrice cents');
ok(P.parseRate(0.15) === 15 && P.parseRate('12%') === 12 && P.parseRate(1500) === 15 && P.parseRate(8) === 8, 'parseRate variants');

// affiliate-marketplace-like payload
const market = { code: 0, data: { products: [
  { product_id: '1729384756123456789', title: 'ขวดน้ำเก็บความเย็น 900ml สแตนเลส', main_images: [{ url_list: ['https://p16-oec.ibyteimg.com/a.jpeg', 'https://p16-oec.ibyteimg.com/a.webp'] }],
    price: { min_price: '159.00', max_price: '199.00', original_price: '399.00' }, sold_count: '2.3K', commission: { rate: 1500 }, rating: 4.8, shop_name: 'ร้านขวดน้ำ' },
  { base_info: { product_id: '1729999999999999999', title: 'ครีมกันแดด SPF50 PA++++', images: ['https://p16-oec.ibyteimg.com/b.jpeg'] },
    sale_info: { sales: 12000 }, price_info: { sale_price_cent: 25900, origin_price_cent: 45900 }, commission_rate: '20%' },
  { id: '7300000000000000001', desc: 'a video', author: { avatar: 'https://x/avatar.jpg' } }
] } };
const got = P.extractProducts(market);
ok(got.length === 2, 'two products found, video ignored');
const a = got.find(p => p.id === '1729384756123456789');
ok(a.price === 159 && a.origPrice === 399, 'price + original price');
ok(a.sold === 2300 && a.commission === 15 && a.rating === 4.8 && a.shop === 'ร้านขวดน้ำ', 'sold, commission, rating, shop');
ok(a.images.length === 2, 'images from url_list');
const b = got.find(p => p.id === '1729999999999999999');
ok(b.price === 259 && b.origPrice === 459 && b.sold === 12000 && b.commission === 20, 'wrapped product with cents fields');

// daily snapshots
let rec = P.upsertRecord(undefined, a, '2026-12-05', 'market');
rec = P.upsertRecord(rec, Object.assign({}, a, { sold: 2900 }), '2026-12-06', 'market');
rec = P.upsertRecord(rec, Object.assign({}, a, { sold: 3700, price: 149 }), '2026-12-07', 'market');
ok(P.dailyGain(rec, '2026-12-07') === 800, 'daily gain = 3700 - 2900');
ok(P.dailyGain(rec, '2026-12-05') === null, 'no gain on first day');
ok(rec.price === 149 && rec.firstSeen === '2026-12-05' && rec.lastSeen === '2026-12-07', 'record keeps first seen, updates price');
let recB = P.upsertRecord(undefined, b, '2026-12-06');
recB = P.upsertRecord(recB, Object.assign({}, b, { sold: 12100 }), '2026-12-07');
const ranked = P.rank([rec, recB], { day: '2026-12-07', sort: 'gain' });
ok(ranked[0].id === a.id && ranked[0].gain === 800 && ranked[1].gain === 100, 'rank by daily gain');
ok(P.rank([rec, recB], { day: '2026-12-07', sort: 'sold' })[0].id === b.id, 'rank by total sold');
ok(P.rank([rec, recB], { q: 'กันแดด' }).length === 1, 'search filter');
ok(P.estEarn(recB) === 51.8, 'commission per sale 259 × 20%');
ok(P.toCsv(ranked).split('\n').length === 3, 'csv rows');
ok(P.fromCards([{ id: '1729384756123456700', title: 'พัดลมพกพา', image: 'https://x/y.jpg', prices: [99, 199], soldText: '5.6K', rateText: '10%' }])[0].sold === 5600, 'DOM card fallback');

// prompts
const prod = { name: 'ขวดน้ำ', features: ['เก็บเย็น 24 ชม.', 'ไม่รั่วซึม'], price: '399 บาท', promoPrice: '159 บาท', facts: { soldText: '3.7K', rating: 4.8, discount: 60 } };
ok(/3.7K/.test(M.productBrief(prod)) && /4.8/.test(M.productBrief(prod)), 'brief includes real sales facts');
const c = M.normalizeClip({}, 0, 'review', prod, { cats: ['review'], seconds: 10 });
ok(c.headline && c.points.length >= 1, 'clip gets on-screen headline and points');
console.log(`\n${n} tests passed`);

const R = require('../lib/render.js');
const ch = R.chunkThai('ใช้ขวดน้ำเก็บความเย็นมาสักพักต้องบอกต่อ เก็บเย็นได้ทั้งวัน กดตะกร้าเลย', 15);
ok(ch.length >= 3 && ch.every(x => x.length <= 22) && ch.join('').replace(/\s/g, '') === 'ใช้ขวดน้ำเก็บความเย็นมาสักพักต้องบอกต่อเก็บเย็นได้ทั้งวันกดตะกร้าเลย', 'Thai subtitle chunks keep every word');
const tl = R.timeline(ch, 0.3, 8);
ok(Math.abs(tl[0].t0 - 0.3) < 1e-9 && Math.abs(tl[tl.length - 1].t1 - 8) < 1e-9, 'subtitle timeline spans voice');
const od = R.overlayData({ name: 'ขวดน้ำ', price: '399 บาท', promoPrice: '159 บาท', features: ['a', 'b'] }, { headline: 'เย็นทั้งวัน!', points: [] }, { soldText: '3.7K', rating: 4.8 });
ok(od.price === '฿159' && od.orig === '฿399' && od.discount === '-60%' && od.chips.length === 2 && od.points.length === 2, 'overlay price, discount, chips');
console.log(`${n} tests passed (with render helpers)`);
const full = P.upsertRecord(undefined, a, '2026-12-07', 'page');
const afterDom = P.upsertRecord(full, P.fromCards([{ id: a.id, title: 'x', image: 'https://x/y.jpg', prices: [159], soldText: '2.3K' }])[0], '2026-12-07', 'dom');
ok(afterDom.origPrice === 399 && afterDom.commission === 15 && afterDom.title === a.title, 'DOM card data does not overwrite API data');
