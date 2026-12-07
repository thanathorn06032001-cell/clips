// META SHOP CLIP AI — prompt builders, script templates and JSON parsing.
// Pure functions: used by the side panel and by the Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MSP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = [
    { id: 'review', head: ['รีวิวจริง ไม่อวย!', 'ใช้จริงต้องบอกต่อ'], name: 'รีวิวสินค้า', hint: 'รีวิวจากการใช้จริง จริงใจ',
      action: 'holds the product up close to the camera, uses it briefly and nods with genuine satisfaction' },
    { id: 'promo', head: ['ลดราคาแรงมาก!', 'โปรนี้คุ้มสุดๆ'], name: 'บอกโปรโมชั่น', hint: 'แจ้งราคา ส่วนลด โปรพิเศษ',
      action: 'excitedly holds the product next to the face, points at it and then points down toward the bottom of the screen' },
    { id: 'problem', head: ['ปัญหานี้จบแล้ว!', 'ตัวช่วยที่ต้องมี'], name: 'ปัญหา → ทางแก้', hint: 'เล่าปัญหาที่เจอ แล้วสินค้านี้ช่วยได้',
      action: 'starts with a frustrated expression, then picks up the product, uses it and smiles with relief' },
    { id: 'unbox', head: ['แกะกล่องของจริง!', 'ของมาส่งแล้ว!'], name: 'แกะกล่อง', hint: 'แกะพัสดุ โชว์ของจริง',
      action: 'opens a delivery parcel on the table, takes out the product and shows it to the camera with delight' },
    { id: 'howto', head: ['ใช้ง่ายมาก ดูนะ!', 'สอนใช้ใน 10 วิ'], name: 'สอนวิธีใช้', hint: 'สาธิตวิธีใช้ทีละขั้น',
      action: 'demonstrates how to use the product step by step with clear hand movements while explaining' },
    { id: 'beforeafter', head: ['ก่อน VS หลังใช้', 'เห็นผลชัดมาก!'], name: 'ก่อน/หลังใช้', hint: 'เทียบผลก่อนและหลังใช้',
      action: 'shows the situation before, uses the product, then proudly presents the improved result' },
    { id: 'compare', head: ['ดีกว่าแบบเดิมเยอะ', 'เลิกใช้แบบเดิมแล้ว'], name: 'เทียบของเดิม', hint: 'ดีกว่าของที่เคยใช้ยังไง',
      action: 'puts an old ordinary item aside, picks up the product and shows why it is better' },
    { id: 'lifestyle', head: ['ของมันต้องมี!', 'ใช้ทุกวันเลย'], name: 'ใช้ในชีวิตประจำวัน', hint: 'สินค้าในชีวิตจริง ดูน่าใช้',
      action: 'casually uses the product in a relaxed everyday moment, smiling naturally at the camera' },
    { id: 'gift', head: ['ของขวัญที่ใช่!', 'บอกต่อเพื่อนเลย'], name: 'ของขวัญ/บอกต่อ', hint: 'ซื้อให้คนที่รัก บอกต่อเพื่อน',
      action: 'happily presents the product like a gift toward the camera with both hands' },
    { id: 'urgent', head: ['ใกล้หมดแล้ว!', 'รีบกดก่อนหมด!'], name: 'ของใกล้หมด รีบกด', hint: 'สต็อกจำกัด เร่งตัดสินใจ',
      action: 'urgently holds the product toward the camera, talks fast and points down toward the bottom of the screen' }
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  const GENDERS = { female: { th: 'ผู้หญิง', en: 'woman', pr: 'she' }, male: { th: 'ผู้ชาย', en: 'man', pr: 'he' } };
  const AGES = {
    a18: { th: '18-24 ปี', en: 'in their early 20s' },
    a25: { th: '25-34 ปี', en: 'in their late 20s' },
    a35: { th: '35-45 ปี', en: 'around 40 years old' },
    a46: { th: '46-60 ปี', en: 'in their 50s' }
  };
  const LOOKS = {
    cute: { th: 'น่ารักสดใส', en: 'cute and cheerful, bright casual outfit, natural makeup' },
    fashion: { th: 'สายแฟชั่น', en: 'trendy and fashionable outfit, stylish look' },
    pro: { th: 'เรียบร้อยมืออาชีพ', en: 'neat and professional, smart casual outfit' },
    homey: { th: 'บ้านๆ เป็นกันเอง', en: 'friendly and down-to-earth, simple comfortable home clothes' },
    mom: { th: 'คุณแม่อบอุ่น', en: 'warm caring parent look, simple neat clothes' },
    sport: { th: 'สายสปอร์ต', en: 'sporty and energetic, athletic wear' }
  };
  const TONES = {
    fun: { th: 'สนุกสดใส', en: 'fun and cheerful' },
    sincere: { th: 'จริงใจ เป็นกันเอง', en: 'sincere and friendly' },
    hype: { th: 'ตื่นเต้น เร้าใจ', en: 'very excited and energetic' },
    calm: { th: 'นุ่มนวล ละมุน', en: 'calm and soft-spoken' }
  };

  const oneLine = s => String(s).replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const clean = s => (s == null ? '' : String(s)).trim();
  const quoteSafe = s => clean(s).replace(/"/g, "'");

  // Thai speech runs ~6-7 characters a second; leave a breath at the end.
  function dialogueLimit(seconds) { return Math.round((Number(seconds) || 10) * 6.5); }

  function distributeCategories(selected, n) {
    const list = (selected && selected.length ? selected : ['review']).filter(id => CAT[id]);
    const use = list.length ? list : ['review'];
    return Array.from({ length: n }, (_, i) => use[i % use.length]);
  }

  function personFor(settings, i) {
    let g = settings.gender || 'female';
    if (g === 'random') g = (settings.sameChar ? 0 : i) % 2 === 0 ? 'female' : 'male';
    const G = GENDERS[g] || GENDERS.female;
    const A = AGES[settings.age] || AGES.a25;
    const L = LOOKS[settings.look] || LOOKS.cute;
    const age = A.en.replace('their', G.pr === 'she' ? 'her' : 'his');
    return { gender: g, word: G.en, pr: G.pr, en: `a Thai ${G.en} ${age}, ${L.en}` };
  }

  // ---------- analysis ----------
  const ANALYZE_MARKER = 'PRODUCT_JSON';
  function buildAnalyzePrompt() {
    return oneLine(`คุณคือผู้เชี่ยวชาญด้านสินค้าขายออนไลน์ ดูรูปสินค้าที่แนบมาอย่างละเอียด แล้วสรุปว่าเป็นสินค้าอะไร ใช้ทำอะไร
      ให้ตอบโดยพิมพ์คำว่า ${ANALYZE_MARKER} ขึ้นบรรทัดแรก แล้วตามด้วย JSON object เดียวเท่านั้น ไม่ต้องอธิบายอย่างอื่น
      JSON ต้องมีคีย์ดังนี้: name = ชื่อสินค้าสั้นๆ ภาษาไทย, type = ประเภทสินค้า, use = ใช้ทำอะไร 1-2 ประโยค,
      features = array จุดเด่น 3-5 ข้อ ข้อละสั้นๆ, audience = กลุ่มลูกค้าที่เหมาะ, scene = ฉากหรือสถานที่ที่เหมาะกับการถ่ายคลิปขายสินค้านี้,
      scene_en = ฉากเดียวกันเป็นภาษาอังกฤษ, product_en = คำบรรยายรูปลักษณ์สินค้าเป็นภาษาอังกฤษ (สี รูปทรง วัสดุ ฉลาก) สำหรับใช้สร้างภาพ,
      price = ราคาถ้าเห็นในรูป ถ้าไม่เห็นให้เป็นค่าว่าง.
      ถ้าในรูปมีข้อความหรือชื่อแบรนด์ให้ใช้ข้อมูลนั้น ห้ามแต่งสรรพคุณเกินจริงหรืออ้างผลทางการแพทย์`);
  }

  // ---------- JSON extraction ----------
  function balancedFrom(text, start) {
    const open = text[start], close = open === '{' ? '}' : ']';
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') {
        depth--;
        if (depth === 0) return ch === close ? text.slice(start, i + 1) : null;
      }
    }
    return null;
  }
  function tryParse(s) {
    if (!s) return null;
    const fixed = s.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(fixed); } catch (e) { return null; }
  }
  // Returns the JSON value that follows the last marker; otherwise the last JSON value in the text.
  function parseJsonFrom(text, marker, want) {
    text = String(text || '');
    const ok = v => v && (want === 'array' ? Array.isArray(v) || Array.isArray(v.clips) : typeof v === 'object');
    const fix = v => (want === 'array' && v && !Array.isArray(v) && Array.isArray(v.clips) ? v.clips : v);
    if (marker) {
      let idx = text.lastIndexOf(marker);
      while (idx >= 0) {
        for (let i = idx + marker.length; i < text.length; i++) {
          if (text[i] === '{' || text[i] === '[') {
            const v = tryParse(balancedFrom(text, i));
            if (ok(v)) return fix(v);
          }
        }
        idx = idx > 0 ? text.lastIndexOf(marker, idx - 1) : -1;
      }
    }
    for (let i = text.length - 1; i >= 0; i--) {
      if (text[i] === '{' || text[i] === '[') {
        const v = tryParse(balancedFrom(text, i));
        if (ok(v)) {
          // prefer the outermost value starting here: walk back to an enclosing one
          let best = v;
          for (let j = i - 1; j >= 0; j--) {
            if (text[j] === '{' || text[j] === '[') {
              const w = tryParse(balancedFrom(text, j));
              if (ok(w)) best = w;
            }
          }
          return fix(best);
        }
      }
    }
    return null;
  }

  function normalizeProduct(o) {
    o = o || {};
    let features = o.features;
    if (typeof features === 'string') features = features.split(/\n|,|•|- /).map(clean).filter(Boolean);
    if (!Array.isArray(features)) features = [];
    return {
      name: clean(o.name), type: clean(o.type), use: clean(o.use),
      features: features.map(clean).filter(Boolean).slice(0, 6),
      audience: clean(o.audience), scene: clean(o.scene), scene_en: clean(o.scene_en),
      product_en: clean(o.product_en), price: clean(o.price)
    };
  }

  // real numbers from the best-seller database (only facts we actually captured)
  function factLines(f) {
    if (!f) return [];
    return [
      f.soldText && `ยอดขายจริงบน TikTok Shop: ${f.soldText} ชิ้น`,
      f.gain && `ขายเพิ่มวันนี้ราว ${f.gain} ชิ้น`,
      f.rating && `คะแนนรีวิว ${f.rating}/5`,
      f.discount && `ลดราคา ${f.discount}%`
    ].filter(Boolean);
  }
  function productBrief(p) {
    const lines = [
      `ชื่อสินค้า: ${p.name || '-'}`,
      p.type && `ประเภท: ${p.type}`,
      p.use && `ใช้ทำอะไร: ${p.use}`,
      p.features && p.features.length && `จุดเด่น: ${p.features.join(' / ')}`,
      p.audience && `กลุ่มลูกค้า: ${p.audience}`,
      p.price && `ราคาปกติ: ${p.price}`,
      p.promoPrice && `ราคาโปร: ${p.promoPrice}`,
      p.promo && `โปรโมชั่น: ${p.promo}`,
      ...factLines(p.facts)
    ];
    return lines.filter(Boolean).join(' | ');
  }

  // ---------- scripts ----------
  const SCRIPT_MARKER = 'CLIPS_JSON';
  function buildScriptPrompt(product, settings, cats, startNo, avoidHooks) {
    const sec = Number(settings.seconds) || 10;
    const limit = dialogueLimit(sec);
    const tone = (TONES[settings.tone] || TONES.fun).th;
    const list = cats.map((id, k) => `คลิปที่ ${startNo + k}: หมวด ${CAT[id].name} (${CAT[id].hint}) category=${id}`).join(' ; ');
    const avoid = avoidHooks && avoidHooks.length ? ` ห้ามใช้ประโยคเปิดซ้ำกับเหล่านี้: ${avoidHooks.join(' / ')}.` : '';
    return oneLine(`คุณคือครีเอเตอร์ TikTok สายป้ายยาที่ขายของปักตะกร้าเก่งมาก เขียนบทคลิปสั้นแนวตั้งขายสินค้านี้ ${cats.length} คลิป
      ข้อมูลสินค้า: ${productBrief(product)}.
      แต่ละคลิปยาว ${sec} วินาที เป็นคนพูดหน้ากล้องคนเดียว โทน${tone} บทพูดภาษาไทยภาษาพูดธรรมชาติ ยาวไม่เกิน ${limit} ตัวอักษร
      ต้องมีประโยคเปิดที่ดึงความสนใจใน 2 วินาทีแรก และปิดด้วยการชวนกดตะกร้า.
      ถ้ามียอดขายจริงหรือคะแนนรีวิวในข้อมูล ใช้ตัวเลขนั้นได้ แต่ห้ามแต่งตัวเลขขึ้นเอง.
      ${list}.${avoid}
      ห้ามอ้างสรรพคุณเกินจริง ห้ามอ้างผลทางการแพทย์ ห้ามบอกว่าดีที่สุดหรืออันดับหนึ่ง.
      ให้ตอบโดยพิมพ์คำว่า ${SCRIPT_MARKER} ขึ้นบรรทัดแรก แล้วตามด้วย JSON array เท่านั้น แต่ละรายการมีคีย์:
      no = เลขคลิป, category = รหัสหมวดตามที่ให้, title = ชื่อคลิปสั้นๆ, hook = ประโยคเปิด, dialogue = บทพูดทั้งหมดรวมประโยคเปิด,
      action_en = ท่าทางของคนในคลิปเป็นภาษาอังกฤษ 1 ประโยค, scene_en = ฉากของคลิปนี้เป็นภาษาอังกฤษสั้นๆ (ให้แต่ละคลิปต่างกันเล็กน้อย),
      headline = ข้อความตัวใหญ่บนจอช่วงเปิดคลิป ไม่เกิน 22 ตัวอักษร, points = array ข้อความสั้นบนจอ 2-3 ข้อ ข้อละไม่เกิน 18 ตัวอักษร,
      caption = แคปชั่นโพสต์ TikTok ภาษาไทย 1-2 บรรทัดพร้อมอีโมจิ, hashtags = array แฮชแท็ก 4-6 อัน`);
  }

  function pick(arr, i) { return arr && arr.length ? arr[i % arr.length] : ''; }
  function tagify(s) { return '#' + clean(s).replace(/[\s#.,!?'"()\[\]{}:;\/\\|-]+/g, ''); }

  function templateFor(cat, p, i, variant) {
    variant = variant || 0;
    const n = p.name || 'สินค้านี้';
    const f1 = pick(p.features, i) || 'ใช้งานง่าย';
    const f2 = pick(p.features, i + 1 + variant) || 'คุ้มราคา';
    const price = p.promoPrice || p.price;
    const priceTxt = price ? `เหลือแค่ ${price}` : 'ราคาดีมาก';
    const T = {
      review: [[`ใช้${n}มาสักพักต้องบอกต่อ`, `ใช้${n}มาสักพักต้องบอกต่อ ${f1} แถม${f2} ใครหาอยู่กดตะกร้าเลย`],
               [`รีวิวจริงไม่อวย ${n}`, `รีวิวจริงไม่อวยเลยนะ ${n} ${f1} ที่ชอบสุดคือ${f2} กดตะกร้าได้เลย`]],
      promo: [[`${n} ลดราคาแล้ว!`, `${n} ลดราคาแล้ว ${priceTxt} ${p.promo || ''} รีบกดตะกร้าก่อนหมดโปรนะ`],
              [`โปรนี้คุ้มมาก`, `โปรนี้คุ้มมาก ${n} ${priceTxt} ${p.promo || ''} ${f1} กดตะกร้าเลย`]],
      problem: [[`ใครเคยเจอปัญหานี้บ้าง`, `ใครเคยเจอปัญหานี้บ้าง ลองใช้${n}สิ ${f1} ชีวิตง่ายขึ้นเยอะ กดตะกร้าเลย`],
                [`เบื่อแบบเดิมไหม`, `เบื่อแบบเดิมไหม ${n}ช่วยได้ ${f1} แถม${f2} กดตะกร้าเลย`]],
      unbox: [[`แกะกล่อง${n}กัน`, `แกะกล่อง${n}กัน ของจริงสวยกว่าในรูปอีก ${f1} กดตะกร้าได้เลย`],
              [`ของมาส่งแล้ว!`, `ของมาส่งแล้ว ${n} แพ็คมาดีมาก ${f1} ใครอยากได้กดตะกร้าเลย`]],
      howto: [[`ใช้${n}ง่ายมาก ดูนะ`, `ใช้${n}ง่ายมาก ดูนะ แค่นี้เอง ${f1} ใครอยากได้กดตะกร้าเลย`],
              [`สอนใช้${n}ใน 10 วิ`, `สอนใช้${n} ง่ายๆ แบบนี้เลย ${f1} ${f2} กดตะกร้าเลย`]],
      beforeafter: [[`ก่อนกับหลังใช้ต่างกันมาก`, `ก่อนกับหลังใช้${n}ต่างกันมาก ${f1} เห็นผลเลย กดตะกร้าได้เลย`],
                    [`ดูก่อนแล้วดูหลัง`, `ดูก่อนแล้วดูหลัง ใช้${n}แล้ว${f1} ชอบมาก กดตะกร้าเลย`]],
      compare: [[`เลิกใช้แบบเดิมแล้ว`, `เลิกใช้แบบเดิมแล้ว เปลี่ยนมาใช้${n} ${f1} แถม${f2} กดตะกร้าเลย`],
                [`ทำไมไม่ใช้ตั้งนาน`, `ทำไมไม่ใช้${n}ตั้งนาน ${f1} ดีกว่าที่เคยใช้เยอะ กดตะกร้าเลย`]],
      lifestyle: [[`ของติดบ้านที่ขาดไม่ได้`, `${n} ของติดบ้านที่ขาดไม่ได้ ${f1} ใช้ทุกวันเลย กดตะกร้าเลย`],
                  [`หนึ่งวันของเรากับ${n}`, `วันนี้ก็ใช้${n}อีกแล้ว ${f1} ${f2} ใครยังไม่มีกดตะกร้าเลย`]],
      gift: [[`หาของขวัญอยู่ใช่ไหม`, `หาของขวัญอยู่ใช่ไหม ${n}เลย ${f1} ให้ใครก็ปลื้ม กดตะกร้าเลย`],
             [`บอกต่อเพื่อนเลย`, `อันนี้ต้องบอกต่อ ${n} ${f1} ซื้อให้ตัวเองหรือให้เพื่อนก็ดี กดตะกร้าเลย`]],
      urgent: [[`ด่วน! ของใกล้หมดแล้ว`, `ด่วน ${n}ใกล้หมดแล้ว ${priceTxt} ใครยังไม่กด รีบกดตะกร้าตอนนี้เลย`],
               [`สต็อกเหลือน้อยแล้ว`, `สต็อก${n}เหลือน้อยแล้ว ${f1} ${priceTxt} รีบกดตะกร้าก่อนหมด`]]
    };
    const variants = T[cat] || T.review;
    const [hook, dialogue] = variants[variant % variants.length];
    return { hook, dialogue: dialogue.replace(/\s{2,}/g, ' ').trim() };
  }

  function defaultHashtags(p) {
    const tags = [p.name && tagify(p.name), p.type && tagify(p.type), '#รีวิว', '#ของดีบอกต่อ', '#TikTokShop', '#ปักตะกร้า'];
    return [...new Set(tags.filter(t => t && t.length > 1))].slice(0, 6);
  }

  function normalizeClip(raw, i, cat, product, settings) {
    raw = raw || {};
    const c = CAT[raw.category] ? raw.category : cat;
    const nCats = Math.max(1, ((settings && settings.cats) || []).length);
    const tpl = templateFor(c, product, i, Math.floor(i / nCats));
    let tags = raw.hashtags;
    if (typeof tags === 'string') tags = tags.split(/[\s,]+/);
    tags = (Array.isArray(tags) ? tags : []).map(clean).filter(Boolean).map(t => (t.startsWith('#') ? t : '#' + t));
    if (!tags.length) tags = defaultHashtags(product);
    const dialogue = clean(raw.dialogue) || tpl.dialogue;
    let points = raw.points;
    if (typeof points === 'string') points = points.split(/\n|,|•|\|/);
    points = (Array.isArray(points) ? points : []).map(clean).filter(Boolean);
    if (!points.length) points = (product.features || []).slice(i % 2, (i % 2) + 3);
    const hook = clean(raw.hook) || tpl.hook;
    return {
      no: i + 1,
      cat: c,
      title: clean(raw.title) || `${CAT[c].name} #${i + 1}`,
      hook,
      dialogue,
      headline: (clean(raw.headline) || CAT[c].head[Math.floor(i / nCats) % CAT[c].head.length]).slice(0, 40),
      points: points.map(x => x.slice(0, 30)).slice(0, 3),
      action_en: clean(raw.action_en) || CAT[c].action,
      scene_en: clean(raw.scene_en) || product.scene_en || '',
      caption: clean(raw.caption) || `${clean(raw.hook) || tpl.hook} ${product.name || ''} 🛒 กดตะกร้าเลย`.trim(),
      hashtags: [...new Set(tags)].slice(0, 8),
      sel: true
    };
  }

  function templateClips(product, settings) {
    const n = Math.max(1, Math.min(30, Number(settings.count) || 1));
    const cats = distributeCategories(settings.cats, n);
    return cats.map((cat, i) => normalizeClip({}, i, cat, product, settings));
  }

  // ---------- Meta AI generation prompts ----------
  function sceneFor(clip, product) {
    return clip.scene_en || product.scene_en || 'a bright, tidy modern Thai home interior';
  }
  function buildScenePrompt(clip, product, settings) {
    return oneLine(`Imagine a vertical 9:16 realistic photo of ${sceneFor(clip, product)}, with no people,
      bright soft natural lighting, clean and aesthetic, shallow depth of field,
      an empty clear spot in the middle for presenting a product (${product.product_en || product.name || 'the product'}),
      background for a TikTok product review video. No text, no logos.`);
  }
  function buildCharacterPrompt(clip, product, settings, i, hasSceneRef, hasFaceRef) {
    const p = personFor(settings, i);
    const prod = product.product_en || product.name || 'the product';
    return oneLine(`Imagine a vertical 9:16 realistic photo of ${p.en},
      ${hasSceneRef ? 'in the same setting as the attached background image' : 'in ' + sceneFor(clip, product)},
      holding the exact product from the attached product photo (${prod}) toward the camera at chest height,
      friendly smile, looking at the camera, upper body shot, soft natural lighting.
      Keep the product's shape, color, label and packaging exactly the same as the product photo.
      ${hasFaceRef ? 'Use the same person (same face and hairstyle) as the attached person photo.' : ''} No text overlay.`);
  }
  function buildVideoPrompt(clip, product, settings, i) {
    const p = personFor(settings, i);
    const sec = Number(settings.seconds) || 10;
    const tone = (TONES[settings.tone] || TONES.fun).en;
    return oneLine(`Animate this image into a ${sec}-second vertical video. The ${p.word} ${clip.action_en}.
      ${p.pr === 'she' ? 'She' : 'He'} talks to the camera in Thai in a ${tone} voice and says: "${quoteSafe(clip.dialogue)}"
      Natural lip movement and hand gestures, gentle handheld camera, realistic.
      Keep the product identical and clearly visible the whole time.`);
  }

  function captionText(clip) {
    const tags = (clip.hashtags || []).join(' ');
    return [clip.caption, tags].filter(Boolean).join(' ').trim();
  }

  function scriptsText(product, clips, settings) {
    const out = [`META SHOP CLIP AI — บทคลิป: ${product.name || ''}`, productBrief(product), ''];
    clips.forEach((c, i) => {
      out.push(`===== คลิป ${c.no}: ${c.title} [${CAT[c.cat].name}] =====`);
      out.push(`ประโยคเปิด: ${c.hook}`);
      out.push(`บทพูด (${settings.seconds || 10} วิ): ${c.dialogue}`);
      out.push(`แคปชั่น: ${captionText(c)}`);
      out.push(`ฉาก: ${buildScenePrompt(c, product, settings)}`);
      out.push(`ตัวละคร: ${buildCharacterPrompt(c, product, settings, i, true, false)}`);
      out.push(`วิดีโอ: ${buildVideoPrompt(c, product, settings, i)}`);
      out.push('');
    });
    return out.join('\n');
  }

  // ---------- TikTok schedule ----------
  // TikTok allows scheduling from 15 minutes up to 10 days ahead.
  function scheduleTimes(startMs, intervalMin, n, nowMs) {
    const now = nowMs || Date.now();
    const min = now + 16 * 60000, max = now + 10 * 24 * 3600000;
    const step = Math.max(0, Number(intervalMin) || 0) * 60000;
    let t = Math.max(Number(startMs) || min, min);
    t = Math.ceil(t / 300000) * 300000; // TikTok picker uses 5-minute steps
    return Array.from({ length: n }, (_, k) => {
      const v = t + k * step;
      return { ms: v, ok: v <= max };
    });
  }

  function safeName(s) {
    return clean(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, '_').slice(0, 40) || 'product';
  }

  return {
    CATEGORIES, CAT, GENDERS, AGES, LOOKS, TONES,
    ANALYZE_MARKER, SCRIPT_MARKER,
    oneLine, dialogueLimit, distributeCategories, personFor,
    buildAnalyzePrompt, parseJsonFrom, normalizeProduct, productBrief, factLines,
    buildScriptPrompt, normalizeClip, templateClips, defaultHashtags,
    buildScenePrompt, buildCharacterPrompt, buildVideoPrompt,
    captionText, scriptsText, scheduleTimes, safeName
  };
});
