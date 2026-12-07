// META SHOP CLIP AI — product extraction, daily snapshots and ranking.
// Pure functions: used by the capture script, the service worker, the side panel and the Node tests.
// TikTok Shop has no public best-seller API, so we read the JSON that the user's own logged-in
// TikTok Shop pages load (affiliate marketplace, showcase "add product" dialog, product pages)
// and recognise product objects by their shape instead of a fixed schema.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MSCProducts = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clean = s => (s == null ? '' : String(s)).replace(/\s+/g, ' ').trim();

  // ---------- numbers ----------
  // "1.2K", "1,234", "1.2 พัน", "3หมื่น", "1.5M+", "ขายแล้ว 2.3k ชิ้น", 12000 → number
  const UNITS = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9, 'พัน': 1e3, 'หมื่น': 1e4, 'แสน': 1e5, 'ล้าน': 1e6 };
  function parseCount(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const s = String(v).replace(/,/g, '');
    const m = /(\d+(?:\.\d+)?)\s*(พัน|หมื่น|แสน|ล้าน|[kKmMbB](?![a-zA-Z]))?/.exec(s);
    if (!m) return null;
    const n = parseFloat(m[1]) * (m[2] ? UNITS[m[2]] : 1);
    return isFinite(n) ? Math.round(n) : null;
  }
  // "฿199.00", "THB 1,299", "199", 19900 (cents when key says so) → 199
  function parsePrice(v, key) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') {
      if (!isFinite(v) || v < 0) return null;
      if (/cent|micro|fen/i.test(key || '')) return /micro/i.test(key) ? v / 1e6 : v / 100;
      return v;
    }
    const s = String(v).replace(/,/g, '');
    const m = /(\d+(?:\.\d+)?)/.exec(s);
    if (!m) return null;
    return parseFloat(m[1]);
  }
  // 0.15, "15%", 1500 (basis points), 15 → 15 (percent)
  function parseRate(v) {
    if (v == null || v === '') return null;
    let n;
    if (typeof v === 'number') n = v;
    else {
      const m = /(\d+(?:\.\d+)?)/.exec(String(v).replace(/,/g, ''));
      if (!m) return null;
      n = parseFloat(m[1]);
      if (/%/.test(String(v))) return n <= 100 ? n : null;
    }
    if (!isFinite(n) || n <= 0) return null;
    if (n <= 1) return Math.round(n * 1000) / 10;
    if (n <= 100) return n;
    if (n <= 10000) return n / 100; // basis points
    return null;
  }
  function fmtCount(n) {
    if (n == null) return '-';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return String(n);
  }
  function fmtPrice(n) {
    if (n == null) return '';
    return '฿' + (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  // ---------- shape recognition ----------
  const ID_KEYS = /^(product_?id|productid|item_?id|itemid|spu_?id|id)$/i;
  const TITLE_KEYS = /^(title|product_?name|productname|name|item_?name)$/i;
  const IMG_KEY = /(img|image|cover|thumb|pic|photo|url_list|urls|main_images?)/i;
  const SOLD_KEY = /(sold|sale_?count|sales(_count|_num|_volume)?$|units_sold|order_?count|sale_num|sold_num|global_sold|history_sales)/i;
  const PRICE_KEY = /price/i;
  const ORIG_KEY = /(original|origin|market|list|before|strike|line)/i;
  const RATE_KEY = /commission/i;
  const RATING_KEY = /^(rating|product_?rating|review_?rating|star|stars|score|rate_score|avg_rating)$/i;
  const SHOP_KEY = /^(shop_?name|seller_?name|store_?name|shopname)$/i;
  const CAT_KEY = /^(category(_name)?|categoryname|first_category_name|category_names?)$/i;
  const IMG_URL = /^https?:\/\/[^\s"']+/;

  const isId = v => (typeof v === 'string' || typeof v === 'number') && /^\d{8,21}$/.test(String(v));

  function collectImages(o, out, depth) {
    if (depth > 4 || out.length >= 12 || o == null) return;
    if (typeof o === 'string') {
      if (IMG_URL.test(o) && !/\.(mp4|m3u8|webm)(\?|$)/i.test(o) && !/avatar|logo|icon/i.test(o)) out.push(o);
      return;
    }
    if (Array.isArray(o)) { for (const x of o) collectImages(x, out, depth + 1); return; }
    if (typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (/avatar|logo|icon|video|shop_?img|seller/i.test(k)) continue;
        if (typeof v === 'string' ? /url|uri|src|^(cover|image|img|thumb)/i.test(k) || IMG_KEY.test(k) : true) collectImages(v, out, depth + 1);
      }
    }
  }

  // Find numbers under keys matching `re` (searches one or two levels into price/sales objects).
  function findField(o, re, depth = 0, path = '') {
    const hits = [];
    if (!o || typeof o !== 'object' || depth > 2) return hits;
    for (const [k, v] of Object.entries(o)) {
      const p = path ? path + '.' + k : k;
      if (v != null && typeof v === 'object' && !Array.isArray(v)) {
        if (re.test(k) || depth < 1) hits.push(...findField(v, re.test(k) ? /./ : re, depth + 1, p));
      } else if (re.test(k) && (typeof v === 'number' || typeof v === 'string')) hits.push({ key: p, v });
    }
    return hits;
  }

  function pickTitle(o) {
    for (const [k, v] of Object.entries(o)) if (TITLE_KEYS.test(k) && typeof v === 'string' && clean(v).length >= 4) return clean(v);
    return '';
  }
  function pickId(o) {
    for (const [k, v] of Object.entries(o)) if (ID_KEYS.test(k) && isId(v) && String(v).length >= 10) return String(v);
    return '';
  }

  // Try to read one product from an object; returns null when the object does not look like a product.
  function asProduct(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    // some APIs wrap the real product: { product: {...}, commission: ... }
    const inner = ['product', 'product_info', 'productInfo', 'base_info', 'product_base', 'item'].map(k => o[k]).find(v => v && typeof v === 'object' && !Array.isArray(v));
    const base = inner ? Object.assign({}, o, inner) : o;
    const id = pickId(base);
    const title = pickTitle(base);
    if (!id || !title) return null;
    const images = [];
    collectImages(base, images, 0);
    if (!images.length) return null;

    const prices = findField(base, PRICE_KEY).map(h => ({ key: h.key, n: parsePrice(h.v, h.key) })).filter(h => h.n != null && h.n > 0 && h.n < 1e7);
    const orig = prices.filter(h => ORIG_KEY.test(h.key));
    const sale = prices.filter(h => !ORIG_KEY.test(h.key) && !/commission|earn|max_/i.test(h.key));
    let price = sale.length ? Math.min(...sale.map(h => h.n)) : null;
    let origPrice = orig.length ? Math.max(...orig.map(h => h.n)) : null;
    if (price == null && origPrice != null) { price = origPrice; origPrice = null; }
    if (origPrice != null && price != null && origPrice <= price) origPrice = null;

    const soldHits = findField(base, SOLD_KEY).filter(h => !PRICE_KEY.test(h.key) && !/text_?color|style/i.test(h.key));
    let sold = null;
    for (const h of soldHits) { const n = parseCount(h.v); if (n != null && (sold == null || n > sold)) sold = n; }

    const rateHits = findField(base, RATE_KEY).filter(h => /rate|ratio|percent|pct/i.test(h.key) || /%/.test(String(h.v)));
    let commission = null;
    for (const h of rateHits) { const n = parseRate(h.v); if (n != null && (commission == null || n > commission)) commission = n; }

    let rating = null;
    for (const [k, v] of Object.entries(base)) {
      if (!RATING_KEY.test(k)) continue;
      const n = parseFloat(typeof v === 'object' && v ? v.score || v.value || v.rating : v);
      if (n > 0 && n <= 5) { rating = Math.round(n * 10) / 10; break; }
    }
    let shop = '';
    const shopObj = base.shop || base.shop_info || base.seller || base.seller_info;
    if (shopObj && typeof shopObj === 'object') shop = clean(shopObj.shop_name || shopObj.name || shopObj.seller_name || '');
    if (!shop) for (const [k, v] of Object.entries(base)) if (SHOP_KEY.test(k) && typeof v === 'string') { shop = clean(v); break; }
    let category = '';
    for (const [k, v] of Object.entries(base)) {
      if (!CAT_KEY.test(k)) continue;
      if (typeof v === 'string') category = clean(v);
      else if (Array.isArray(v)) category = clean(v.map(x => (typeof x === 'string' ? x : x && (x.name || x.category_name))).filter(Boolean).join(' / '));
      else if (v && typeof v === 'object') category = clean(v.name || v.category_name || '');
      if (category) break;
    }
    // a product needs at least one selling signal, otherwise it is probably a video/user object with an id
    if (price == null && sold == null && commission == null) return null;
    return {
      id, title: title.slice(0, 200), images: [...new Set(images)].slice(0, 8),
      price, origPrice, sold, commission, rating, shop, category,
      link: `https://shop.tiktok.com/view/product/${id}?region=TH`
    };
  }

  // Walk any JSON value and return all product-like objects found (deduped by id, best data kept).
  function extractProducts(json) {
    const found = new Map();
    let budget = 60000;
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 14 || --budget < 0) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
      const p = asProduct(o);
      if (p) {
        const prev = found.get(p.id);
        found.set(p.id, prev ? mergeProduct(prev, p) : p);
      }
      for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, depth + 1);
    };
    walk(json, 0);
    return [...found.values()];
  }

  function mergeProduct(a, b) {
    const pick = (x, y) => (y != null && y !== '' ? y : x);
    return {
      id: a.id,
      title: (b.title || '').length > (a.title || '').length ? b.title : a.title,
      images: [...new Set([...(a.images || []), ...(b.images || [])])].slice(0, 8),
      price: pick(a.price, b.price), origPrice: pick(a.origPrice, b.origPrice),
      sold: Math.max(a.sold || 0, b.sold || 0) || pick(a.sold, b.sold),
      commission: pick(a.commission, b.commission), rating: pick(a.rating, b.rating),
      shop: pick(a.shop, b.shop), category: pick(a.category, b.category), link: a.link || b.link
    };
  }

  // ---------- DOM fallback (runs inside the page) ----------
  // Exported as a plain function so it can be injected with chrome.scripting.executeScript.
  function scrapeProductCards() {
    const out = [];
    const seen = new Set();
    const idOf = href => {
      const m = /product\/(\d{10,21})/.exec(href) || /[?&](?:product_?id|productId|item_id)=(\d{10,21})/.exec(href);
      return m ? m[1] : '';
    };
    const nodes = [...document.querySelectorAll('a[href*="product"],[data-product-id],[data-e2e*="product"]')];
    for (const a of nodes) {
      const id = a.getAttribute('data-product-id') || idOf(a.getAttribute('href') || '');
      if (!id || seen.has(id)) continue;
      let card = a;
      for (let k = 0; k < 6 && card.parentElement; k++) {
        if (card.querySelector('img') && /฿|THB|\d/.test(card.innerText || '')) break;
        card = card.parentElement;
      }
      const img = card.querySelector('img');
      const text = (card.innerText || '').replace(/\s+/g, ' ').trim();
      if (!img || !text) continue;
      seen.add(id);
      const title = (a.getAttribute('title') || img.getAttribute('alt') || text.split(/฿|THB/)[0] || '').trim().slice(0, 200);
      const prices = [...text.matchAll(/(?:฿|THB)\s*([\d,]+(?:\.\d+)?)/g)].map(m => parseFloat(m[1].replace(/,/g, '')));
      const soldM = /(?:ขายแล้ว|ขายได้|ยอดขาย|sold)\s*:?\s*([\d.,]+\s*(?:พัน|หมื่น|แสน|ล้าน|[kKmM])?)/i.exec(text) || /([\d.,]+\s*(?:พัน|หมื่น|แสน|ล้าน|[kKmM])?)\s*(?:sold|ชิ้น)/i.exec(text);
      const rateM = /(?:ค่าคอม\w*|commission|คอมมิชชั่น)\s*:?\s*([\d.]+)\s*%/i.exec(text) || /([\d.]+)\s*%\s*(?:ค่าคอม|commission)/i.exec(text);
      out.push({ id, title, image: img.currentSrc || img.src, prices, soldText: soldM ? soldM[1] : '', rateText: rateM ? rateM[1] + '%' : '', text: text.slice(0, 400) });
    }
    return out;
  }
  function fromCards(cards) {
    return (cards || []).map(c => {
      const prices = (c.prices || []).filter(n => n > 0);
      const price = prices.length ? Math.min(...prices) : null;
      const origPrice = prices.length > 1 ? Math.max(...prices) : null;
      return {
        id: String(c.id), title: clean(c.title), images: c.image ? [c.image] : [],
        price, origPrice: origPrice && origPrice > price ? origPrice : null,
        sold: parseCount(c.soldText), commission: parseRate(c.rateText), rating: null, shop: '', category: '',
        link: `https://shop.tiktok.com/view/product/${c.id}?region=TH`, partial: true
      };
    }).filter(p => p.id && p.title && p.images.length);
  }

  // ---------- daily database ----------
  function dayKey(ms) {
    const d = new Date(ms == null ? Date.now() : ms);
    const z = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }
  // rec = stored record (or undefined); p = freshly captured product; returns updated record
  function upsertRecord(rec, p, day, source) {
    const r = rec ? Object.assign({}, rec) : { id: p.id, firstSeen: day, history: {}, sources: [] };
    const m = mergeProduct(r.title ? r : { id: p.id }, p);
    // card text read from the page (partial) only fills gaps left by the page's own data
    if (p.partial && rec && rec.title) {
      for (const k of ['price', 'origPrice', 'commission', 'rating']) if (r[k] == null && p[k] != null) r[k] = p[k];
      if (p.sold != null && p.sold > (r.sold || 0)) {
        r.sold = p.sold;
        r.history = Object.assign({}, r.history, { [day]: Math.max((r.history || {})[day] || 0, p.sold) });
      }
      r.lastSeen = day;
      if (source && !(r.sources || []).includes(source)) r.sources = [...(r.sources || []), source].slice(-5);
      return r;
    }
    Object.assign(r, m, { lastSeen: day });
    // new prices/commission replace old ones (they change), images and title keep the best
    if (p.price != null) r.price = p.price;
    r.origPrice = p.origPrice != null ? p.origPrice : p.price != null ? null : r.origPrice;
    if (p.commission != null) r.commission = p.commission;
    if (p.sold != null) {
      r.sold = p.sold;
      const h = Object.assign({}, r.history);
      h[day] = Math.max(h[day] || 0, p.sold);
      r.history = h;
    }
    if (source && !(r.sources || []).includes(source)) r.sources = [...(r.sources || []), source].slice(-5);
    return r;
  }
  // sales gained on `day` = sold on that day minus the last earlier snapshot
  function dailyGain(rec, day) {
    const h = rec.history || {};
    const days = Object.keys(h).sort();
    const upto = days.filter(d => d <= day);
    if (!upto.length || upto[upto.length - 1] !== day) return null;
    if (upto.length < 2) return null;
    const prevDay = upto[upto.length - 2];
    const span = Math.max(1, Math.round((Date.parse(day) - Date.parse(prevDay)) / 86400000));
    return Math.max(0, Math.round((h[day] - h[prevDay]) / span));
  }
  function estEarn(rec) {
    return rec.price != null && rec.commission != null ? Math.round(rec.price * rec.commission) / 100 : null;
  }
  const SORTS = {
    gain: { th: 'ยอดขายเพิ่มวันนี้ 🔥', key: (r, day) => dailyGain(r, day) },
    sold: { th: 'ยอดขายรวมสูงสุด', key: r => r.sold },
    earn: { th: 'ค่าคอมต่อชิ้นสูงสุด (บาท)', key: r => estEarn(r) },
    commission: { th: 'ค่าคอม % สูงสุด', key: r => r.commission },
    hot: { th: 'คะแนนรวม (ขายดี × ค่าคอม)', key: (r, day) => hotScore(r, day) },
    newest: { th: 'เจอใหม่ล่าสุด', key: r => Date.parse(r.firstSeen || 0) }
  };
  function hotScore(r, day) {
    const g = dailyGain(r, day);
    const base = g != null ? g * 30 : r.sold || 0;
    const earn = estEarn(r);
    return Math.round(Math.log10(1 + base) * 100 * (earn != null ? Math.log10(10 + earn) : 1));
  }
  // records: array; opts: { day, sort, q, minPrice, maxPrice, minRate, onlyDay }
  function rank(records, opts) {
    opts = opts || {};
    const day = opts.day || dayKey();
    const q = clean(opts.q).toLowerCase();
    const sort = SORTS[opts.sort] ? opts.sort : 'hot';
    let list = records.filter(r => {
      if (opts.onlyDay && r.lastSeen < day) return false;
      if (q && !(`${r.title} ${r.shop} ${r.category} ${r.id}`.toLowerCase().includes(q))) return false;
      if (opts.minPrice != null && opts.minPrice !== '' && (r.price == null || r.price < Number(opts.minPrice))) return false;
      if (opts.maxPrice != null && opts.maxPrice !== '' && (r.price == null || r.price > Number(opts.maxPrice))) return false;
      if (opts.minRate != null && opts.minRate !== '' && (r.commission == null || r.commission < Number(opts.minRate))) return false;
      return true;
    });
    const k = SORTS[sort].key;
    list = list.map(r => ({ r, v: k(r, day) }));
    list.sort((a, b) => (b.v == null ? -Infinity : b.v) - (a.v == null ? -Infinity : a.v) || (b.r.sold || 0) - (a.r.sold || 0));
    return list.map(x => Object.assign({}, x.r, { gain: dailyGain(x.r, day), earn: estEarn(x.r) }));
  }
  function discountPct(r) {
    return r.origPrice && r.price && r.origPrice > r.price ? Math.round((1 - r.price / r.origPrice) * 100) : null;
  }
  function toCsv(list) {
    const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['อันดับ', 'รหัสสินค้า', 'ชื่อสินค้า', 'ราคา', 'ราคาเดิม', 'ยอดขายรวม', 'ขายเพิ่มวันนี้', 'ค่าคอม%', 'ค่าคอม/ชิ้น', 'คะแนนรีวิว', 'ร้าน', 'หมวด', 'เจอครั้งแรก', 'ล่าสุด', 'ลิงก์'];
    const rows = list.map((r, i) => [i + 1, r.id, r.title, r.price, r.origPrice, r.sold, r.gain, r.commission, r.earn, r.rating, r.shop, r.category, r.firstSeen, r.lastSeen, r.link]);
    return [head, ...rows].map(row => row.map(esc).join(',')).join('\n');
  }
  // keep only the last `keepDays` days of history per record
  function pruneHistory(rec, keepDays) {
    const days = Object.keys(rec.history || {}).sort();
    if (days.length <= keepDays) return rec;
    const h = {};
    days.slice(-keepDays).forEach(d => (h[d] = rec.history[d]));
    return Object.assign({}, rec, { history: h });
  }

  // Product facts for the script prompt / clip overlay
  function factsFor(r) {
    if (!r) return {};
    return {
      sold: r.sold, soldText: r.sold != null ? fmtCount(r.sold) : '', rating: r.rating,
      discount: discountPct(r), commission: r.commission, gain: r.gain != null ? r.gain : null
    };
  }

  return {
    parseCount, parsePrice, parseRate, fmtCount, fmtPrice,
    asProduct, extractProducts, mergeProduct, scrapeProductCards, fromCards,
    dayKey, upsertRecord, dailyGain, estEarn, hotScore, SORTS, rank, discountPct, toCsv, pruneHistory, factsFor
  };
});
