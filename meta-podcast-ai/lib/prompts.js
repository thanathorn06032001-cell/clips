// META PODCAST AI — prompt builders, topic bank, script splitting and JSON parsing.
// Pure functions: used by the side panel, the editor and the Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MPP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- topic categories ----------
  const CATEGORIES = [
    { id: 'love', name: 'ความรัก', hint: 'ความสัมพันธ์ แฟน คนคุย อกหัก' },
    { id: 'life', name: 'ข้อคิดชีวิต', hint: 'แรงบันดาลใจ การใช้ชีวิต มุมมองดีๆ' },
    { id: 'self', name: 'ดูแลตัวเอง', hint: 'ความสวยความงาม รักตัวเอง สุขภาพใจ' },
    { id: 'money', name: 'เงินและการงาน', hint: 'เก็บเงิน หารายได้ ที่ทำงาน อาชีพ' },
    { id: 'psych', name: 'จิตวิทยา', hint: 'นิสัยคน ความคิด การอ่านคน' },
    { id: 'story', name: 'เรื่องเล่า', hint: 'ประสบการณ์ เรื่องจริงที่เจอมา' },
    { id: 'family', name: 'ครอบครัว', hint: 'พ่อแม่ ลูก พี่น้อง' },
    { id: 'friend', name: 'มิตรภาพ', hint: 'เพื่อน เพื่อนร่วมงาน สังคม' },
    { id: 'mystery', name: 'ลึกลับชวนคิด', hint: 'เรื่องแปลก ความเชื่อ คำถามชวนคิด' },
    { id: 'tech', name: 'เทคโนโลยี/AI', hint: 'AI แอป โซเชียล โลกออนไลน์' },
    { id: 'fun', name: 'ขำๆ ชวนคุย', hint: 'เรื่องฮา ชีวิตประจำวัน' }
  ];
  const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  // Ready-made topics so the panel works even before Meta AI answers.
  const TOPIC_BANK = {
    love: [
      ['สัญญาณว่าเขาไม่ได้จริงจังกับเรา', 'เช็กลิสต์พฤติกรรมเล็กๆ ที่บอกว่าเราเป็นแค่ตัวเลือก', 'ถ้าเขาทำแบบนี้ เธอคือตัวเลือกนะ'],
      ['ทำไมคนดีๆ ถึงมักอกหัก', 'มองมุมใหม่ว่าการให้มากเกินไปทำร้ายความรักยังไง', 'ยิ่งดีกับเขา ทำไมเขายิ่งไป'],
      ['คนคุยหายไปเฉยๆ ควรทำยังไง', 'วิธีรับมือการโดนเทแบบไม่บอกลา', 'คนคุยหายไปไม่บอกสักคำ'],
      ['ความรักที่ดีควรรู้สึกแบบไหน', 'ลักษณะของความสัมพันธ์ที่ทำให้เราโตขึ้น', 'รักที่ดี ไม่ควรทำให้เราเหนื่อยแบบนี้'],
      ['ทำไมเรายังคิดถึงแฟนเก่า', 'เหตุผลทางใจที่ทำให้ลืมไม่ได้และวิธีปล่อยวาง', 'เลิกกันตั้งนาน ทำไมยังคิดถึง']
    ],
    life: [
      ['ถ้าร่างนี้เป็นของที่ยืมมา', 'มองร่างกายเป็นของยืม แล้วเราจะดูแลมันดีขึ้นยังไง', 'ไปเจอข้อความหนึ่งมา แล้วคิดตามไม่หยุด'],
      ['อายุ 25 แล้วยังไม่มีอะไรเลย ผิดไหม', 'ปลอบใจคนที่รู้สึกช้ากว่าคนอื่น', 'ใครรู้สึกว่าตัวเองช้ากว่าเพื่อนบ้าง'],
      ['เลิกเปรียบเทียบตัวเองกับคนอื่น', 'โซเชียลทำให้เราทุกข์โดยไม่รู้ตัว', 'ไถโซเชียลแล้วรู้สึกแย่ไหม'],
      ['นิสัยเล็กๆ ที่เปลี่ยนชีวิต', 'สิ่งเล็กที่ทำทุกวันแล้วชีวิตดีขึ้นจริง', 'ทำแค่นี้ทุกวัน ชีวิตเปลี่ยนเลย'],
      ['วันที่เหนื่อยจนอยากหยุด', 'กำลังใจให้คนที่กำลังเหนื่อย', 'ถ้าวันนี้เหนื่อย ฟังอันนี้ก่อน']
    ],
    self: [
      ['รักตัวเองให้เป็นเริ่มยังไง', 'วิธีง่ายๆ ที่ทำให้เราใจดีกับตัวเองมากขึ้น', 'เรารักตัวเองพอหรือยัง'],
      ['ความสวยที่ไม่ต้องใช้เงิน', 'การนอน น้ำ รอยยิ้ม และความมั่นใจ', 'สวยขึ้นได้โดยไม่ต้องจ่ายสักบาท'],
      ['ทำไมเราถึงไม่กล้าปฏิเสธ', 'ฝึกพูดคำว่าไม่โดยไม่รู้สึกผิด', 'ใครปฏิเสธคนอื่นไม่เป็นบ้าง'],
      ['หยุดพักบ้างไม่ใช่ความขี้เกียจ', 'การพักคือส่วนหนึ่งของการไปต่อ', 'พักแล้วรู้สึกผิด อันนี้สำหรับเธอ'],
      ['เช้าที่ดีเริ่มยังไง', 'กิจวัตรตอนเช้าที่ทำให้ทั้งวันดีขึ้น', 'ตื่นมาทำแบบนี้ ทั้งวันดีเลย']
    ],
    money: [
      ['เงินเดือนออกแล้วหายไปไหนหมด', 'วิธีแบ่งเงินง่ายๆ สำหรับมนุษย์เงินเดือน', 'เงินเดือนออกวันเดียว หมดแล้ว'],
      ['เก็บเงินไม่อยู่ต้องแก้ตรงไหน', 'นิสัยใช้เงินที่ทำให้กระเป๋ารั่ว', 'ใครเก็บเงินไม่อยู่ยกมือขึ้น'],
      ['งานที่ใช่ดูยังไง', 'สัญญาณว่าถึงเวลาเปลี่ยนงานแล้ว', 'ตื่นมาไม่อยากไปทำงาน ฟังนี่ก่อน'],
      ['หัวหน้าแบบไหนที่ควรหนี', 'ลักษณะที่ทำงานที่บั่นทอนใจ', 'ถ้าหัวหน้าทำแบบนี้ เตรียมยื่นใบลาออก'],
      ['รายได้เสริมเริ่มจากศูนย์', 'ใช้สิ่งที่มีอยู่แล้วสร้างรายได้เพิ่ม', 'ไม่มีทุนก็เริ่มได้']
    ],
    psych: [
      ['คนที่เงียบที่สุดมักคิดเยอะที่สุด', 'เข้าใจคนเก็บตัวมากขึ้น', 'คนเงียบๆ ไม่ได้แปลว่าไม่มีอะไรในใจ'],
      ['ทำไมเราถึงจำเรื่องแย่ได้นานกว่า', 'สมองกับความทรงจำด้านลบ', 'ทำไมคำพูดแย่ๆ ถึงจำได้ทั้งชีวิต'],
      ['อ่านคนจากการตอบแชท', 'พฤติกรรมแชทบอกอะไรเราได้บ้าง', 'เขาตอบแชทแบบนี้ แปลว่าอะไร'],
      ['คนที่ชอบพูดว่าไม่เป็นไร', 'ความรู้สึกที่ซ่อนอยู่หลังคำว่าไม่เป็นไร', 'คนที่บอกว่าไม่เป็นไร บ่อยที่สุด'],
      ['ทำไมเราถึงผัดวันประกันพรุ่ง', 'ไม่ใช่ขี้เกียจ แต่เป็นเรื่องของความกลัว', 'เดี๋ยวค่อยทำ คำนี้มาจากไหน']
    ],
    story: [
      ['ข้อความจากคนแปลกหน้าที่เปลี่ยนวันนั้น', 'เล่าเรื่องจริงเล็กๆ ที่อบอุ่นใจ', 'วันนั้นมีคนแปลกหน้าพูดกับเราประโยคหนึ่ง'],
      ['ครั้งแรกที่ต้องอยู่คนเดียว', 'ประสบการณ์การย้ายออกมาใช้ชีวิตเอง', 'วันแรกที่ย้ายออกจากบ้าน'],
      ['บทเรียนจากการโดนหลอก', 'เรื่องที่อยากเตือนทุกคน', 'เกือบเสียเงินก้อนใหญ่เพราะเชื่อคนง่าย'],
      ['สิ่งที่อยากบอกตัวเองตอนอายุ 18', 'จดหมายถึงตัวเองในอดีต', 'ถ้ากลับไปตอน 18 ได้'],
      ['วันที่ล้มเหลวที่สุด', 'ล้มแล้วลุกขึ้นมาได้ยังไง', 'วันนั้นคิดว่าชีวิตจบแล้ว']
    ],
    family: [
      ['คำที่พ่อแม่ไม่เคยพูด', 'ความรักแบบไทยๆ ที่ไม่พูดแต่ทำ', 'พ่อไม่เคยบอกรักเลยสักครั้ง'],
      ['กลับบ้านครั้งล่าสุดเมื่อไหร่', 'เวลากับครอบครัวที่ไม่มีวันย้อนกลับ', 'กลับบ้านครั้งล่าสุดเมื่อไหร่'],
      ['ลูกคนโตต้องแบกอะไรบ้าง', 'ความรู้สึกของพี่คนโต', 'ใครเป็นลูกคนโตฟังทางนี้'],
      ['ทะเลาะกับพ่อแม่ทำยังไงดี', 'คุยกันให้เข้าใจโดยไม่ต้องเสียงดัง', 'ทะเลาะกับแม่ทีไร จบไม่สวยทุกที'],
      ['สิ่งที่แม่ทำแล้วเราเพิ่งเข้าใจ', 'โตขึ้นถึงเข้าใจความหวังดี', 'เพิ่งเข้าใจว่าทำไมแม่ถึงทำแบบนั้น']
    ],
    friend: [
      ['เพื่อนแท้ดูยังไง', 'ลักษณะเพื่อนที่ควรเก็บไว้ทั้งชีวิต', 'เพื่อนแบบนี้ อย่าปล่อยไป'],
      ['ทำไมเพื่อนสนิทถึงห่างกันไป', 'มิตรภาพที่เปลี่ยนไปตามวัย', 'เพื่อนสนิทที่ไม่ได้คุยกันนานแล้ว'],
      ['เพื่อนที่ชอบยืมเงิน', 'ปฏิเสธยังไงไม่ให้เสียเพื่อน', 'เพื่อนมายืมเงินอีกแล้ว'],
      ['สังคมที่ทำงานรับมือยังไง', 'อยู่รอดในออฟฟิศแบบไม่เหนื่อยใจ', 'ที่ทำงานมีคนแบบนี้ไหม'],
      ['คนที่อยู่ข้างเราตอนแย่ที่สุด', 'ขอบคุณคนที่ไม่ทิ้งกัน', 'ตอนที่แย่ที่สุด ใครอยู่ข้างเธอ']
    ],
    mystery: [
      ['เคยรู้สึกเหมือนเคยเกิดขึ้นมาก่อนไหม', 'เดจาวูคืออะไร มีคำอธิบายแบบไหนบ้าง', 'เหตุการณ์นี้ เหมือนเคยเจอมาแล้ว'],
      ['ความฝันบอกอะไรเรา', 'มุมมองเรื่องความฝันที่น่าสนใจ', 'เมื่อคืนฝันแปลกมาก'],
      ['ถ้าได้ย้อนเวลาได้หนึ่งครั้ง', 'คำถามชวนคิดถึงชีวิต', 'ถ้าย้อนเวลาได้ จะกลับไปวันไหน'],
      ['ลางสังหรณ์มีจริงไหม', 'เรื่องเล่าและมุมมองเรื่องสัญชาตญาณ', 'วันนั้นใจมันบอกว่าอย่าไป'],
      ['ทำไมเราถึงกลัวความมืด', 'ความกลัวที่ติดตัวมาตั้งแต่เด็ก', 'โตแล้วแต่ยังกลัวความมืดอยู่ไหม']
    ],
    tech: [
      ['AI จะมาแทนงานเราไหม', 'มุมมองแบบไม่ตื่นตูมและวิธีเตรียมตัว', 'งานของเธอ AI ทำแทนได้หรือยัง'],
      ['ติดมือถือจนเสียเวลาชีวิต', 'วิธีใช้มือถือให้เป็นประโยชน์', 'วันนี้ใช้มือถือไปกี่ชั่วโมงแล้ว'],
      ['ภาพสวยในโซเชียลไม่ใช่ชีวิตจริง', 'เบื้องหลังโพสต์ที่ดูสมบูรณ์แบบ', 'อย่าเพิ่งเชื่อทุกอย่างที่เห็นในฟีด'],
      ['มิจฉาชีพออนไลน์มุกใหม่', 'สังเกตยังไงไม่ให้โดนหลอก', 'ข้อความแบบนี้ อย่ากดเด็ดขาด'],
      ['ใช้ AI ช่วยงานแบบง่ายๆ', 'ไอเดียใช้ AI ในชีวิตประจำวัน', 'ทุกวันนี้ใช้ AI ช่วยอะไรบ้าง']
    ],
    fun: [
      ['นิสัยคนไทยที่ต่างชาติงง', 'เรื่องขำๆ ที่เราทำจนชิน', 'ต่างชาติงงมาก คนไทยทำแบบนี้'],
      ['ตอนเด็กเราเชื่ออะไรบ้าง', 'ความเชื่อตลกๆ วัยเด็ก', 'ตอนเด็กเชื่อสนิทใจเลยว่า'],
      ['ประโยคที่แม่พูดทุกบ้าน', 'คำพูดคลาสสิกของแม่ไทย', 'แม่ทุกบ้านต้องเคยพูดประโยคนี้'],
      ['ไดเอทวันจันทร์ จบวันอังคาร', 'ชีวิตคนพยายามลดน้ำหนัก', 'ลดน้ำหนักรอบที่ร้อยของปี'],
      ['สิ่งที่ทำตอนอยู่คนเดียว', 'เรื่องที่ทุกคนทำแต่ไม่มีใครพูด', 'อยู่คนเดียวทีไร ต้องทำแบบนี้']
    ]
  };

  // ---------- hosts ----------
  const GENDERS = { female: { th: 'ผู้หญิง', en: 'woman', pr: 'she', looks: 'very beautiful' }, male: { th: 'ผู้ชาย', en: 'man', pr: 'he', looks: 'very handsome' } };
  const AGES = {
    a20: { th: '20-24 ปี', en: 'in their early 20s' },
    a25: { th: '25-30 ปี', en: 'in their late 20s' },
    a31: { th: '31-40 ปี', en: 'in their 30s' },
    a41: { th: '41-55 ปี', en: 'in their 40s' }
  };
  // en = woman, m = man (falls back to en)
  const LOOKS = {
    elegant: { th: 'หรูหรา เรียบร้อย', en: 'elegant and classy, long glossy hair, a black tweed jacket over a white top, subtle jewelry',
      m: 'elegant and classy, neatly styled hair, a well-tailored dark blazer over a white shirt' },
    idol: { th: 'สไตล์ไอดอลเกาหลี', en: 'K-pop idol style, glowing flawless skin, trendy Korean fashion' },
    natural: { th: 'ธรรมชาติ เป็นกันเอง', en: 'natural and friendly, light makeup, simple knit sweater', m: 'natural and friendly, clean look, simple knit sweater' },
    smart: { th: 'มืออาชีพ', en: 'sharp and professional, well-fitted blazer, neat styling' },
    street: { th: 'แฟชั่นสตรีท', en: 'trendy streetwear, fashionable and cool' },
    cute: { th: 'น่ารักสดใส', en: 'cute and cheerful, bright pastel outfit', m: 'boyish and cheerful, bright casual outfit' }
  };
  const STUDIOS = {
    cozy: { th: 'สตูดิโออบอุ่น โมเดิร์น', en: 'a cozy modern podcast studio with wooden shelves, books, warm table lamps, candles, plants and framed art in the soft-focus background' },
    white: { th: 'มินิมอลสีขาว', en: 'a bright minimalist white podcast studio with soft daylight, beige sofa and a few plants in the soft-focus background' },
    neon: { th: 'ไฟนีออนกลางคืน', en: 'a dark podcast studio with acoustic foam panels and purple and pink neon lights glowing in the soft-focus background' },
    library: { th: 'ห้องสมุดไม้คลาสสิก', en: 'a classic wood-paneled library with tall bookshelves and warm golden light in the soft-focus background' },
    cafe: { th: 'มุมคาเฟ่', en: 'a cozy café corner with plants, brick wall and warm window light in the soft-focus background' },
    city: { th: 'วิวเมืองยามค่ำ', en: 'a modern studio with a big window showing a city night skyline with bokeh lights in the background' }
  };
  const TONES = {
    chill: { th: 'เป็นกันเอง ชิลๆ', en: 'a relaxed, friendly conversational voice' },
    deep: { th: 'ซึ้ง จริงจัง', en: 'a soft, sincere and thoughtful voice' },
    fun: { th: 'สนุก ตลก', en: 'a cheerful, playful voice with light laughter' },
    power: { th: 'ปลุกพลัง', en: 'a confident, energetic and inspiring voice' }
  };

  const oneLine = s => String(s).replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  const clean = s => (s == null ? '' : String(s)).trim();
  const quoteSafe = s => clean(s).replace(/["“”]/g, "'").replace(/\s*\n\s*/g, ' ');

  // Thai speech runs ~6-7 characters a second; leave a breath at the end.
  function dialogueLimit(seconds) { return Math.round((Number(seconds) || 10) * 6.5); }

  function hostEn(h) {
    const G = GENDERS[h && h.gender] || GENDERS.female;
    const A = AGES[h && h.age] || AGES.a25;
    const L = LOOKS[h && h.look] || LOOKS.elegant;
    const age = A.en.replace('their', G.pr === 'she' ? 'her' : 'his');
    const look = G.pr === 'he' && L.m ? L.m : L.en;
    return `a ${G.looks}, attractive and photogenic Thai ${G.en} ${age}, with a symmetrical face and flawless skin, ${look}`;
  }
  function hostWord(h) { return (GENDERS[h && h.gender] || GENDERS.female).en; }
  function hostName(h, k) { return clean(h && h.name) || (k ? 'แขกรับเชิญ' : 'พิธีกร'); }

  // ---------- image prompts ----------
  function buildHostPrompt(h) {
    return oneLine(`Imagine a vertical 9:16 photorealistic portrait photo of ${hostEn(h)},
      looking at the camera with a warm natural smile, upper body, soft beauty lighting,
      softly blurred neutral background, sharp focus on the face, high detail. No text, no logo.`);
  }

  const DESK = 'a white podcast desk with a professional black podcast microphone on a boom arm in front of each speaker and a black coffee mug';

  // faces: [bool, bool] = which hosts have a photo attached (attached in that order)
  function buildFramePrompt(mode, hosts, studioId, faces) {
    const studio = (STUDIOS[studioId] || STUDIOS.cozy).en;
    faces = faces || [];
    const tail = `Cinematic shallow depth of field, soft warm key light, natural colors, sharp faces, 4k.
      Mouths closed, relaxed natural expressions. No text, no subtitles, no logo, no watermark.`;
    if (mode !== 'duo') {
      const who = faces[0]
        ? 'the exact same person as in the attached photo (keep the face, hairstyle, skin tone and outfit identical)'
        : hostEn(hosts[0]);
      return oneLine(`Imagine a vertical 9:16 photorealistic still frame from a video podcast:
        ${who} sitting at ${DESK}, ${studio}.
        Medium shot from the waist up, the person centered in the frame, body slightly turned, looking just off camera.
        ${tail}`);
    }
    const nAttached = faces.filter(Boolean).length;
    const ref = k => {
      if (!faces[k]) return hostEn(hosts[k]);
      const which = nAttached > 1 ? (k === 0 ? 'first' : 'second') : '';
      return `the exact same person as in the ${which ? which + ' ' : ''}attached photo (keep the face, hairstyle and outfit identical)`;
    };
    return oneLine(`Imagine a vertical 9:16 photorealistic still frame from a video podcast with two people
      sitting side by side at ${DESK}, slightly turned toward each other, ${studio}.
      On the LEFT half of the frame: ${ref(0)}. On the RIGHT half of the frame: ${ref(1)}.
      Both fully visible from the waist up with some space between them, faces at the same height in the upper part of the frame.
      ${tail}`);
  }

  // ---------- video prompt (one scene = one speaker) ----------
  function buildVideoPrompt(scene, mode, hosts, settings) {
    const sec = Number(settings && settings.seconds) || 10;
    const tone = (TONES[settings && settings.tone] || TONES.chill).en;
    const line = quoteSafe(scene.text);
    const common = `Realistic lip sync to Thai speech, natural blinking, small head movements and hand gestures,
      static camera, keep the exact same framing, faces and outfits. Thai language only. No subtitles, no text, no music.`;
    if (mode !== 'duo') {
      const w = hostWord(hosts[0]);
      return oneLine(`Animate this image into a ${sec}-second video podcast clip.
        The ${w} talks into the microphone in Thai in ${tone} and says: "${line}"
        ${clean(scene.emo) ? 'Mood: ' + clean(scene.emo) + '.' : ''} ${common}`);
    }
    const k = scene.sp === 'B' ? 1 : 0;
    const spk = `${hostWord(hosts[k])} on the ${k ? 'right' : 'left'}`;
    const lis = `${hostWord(hosts[1 - k])} on the ${k ? 'left' : 'right'}`;
    return oneLine(`Animate this image into a ${sec}-second video podcast clip.
      Only the ${spk} talks into the microphone in Thai in ${tone} and says: "${line}"
      The ${lis} stays silent with mouth closed, listens, nods and reacts naturally.
      ${clean(scene.emo) ? 'Mood: ' + clean(scene.emo) + '.' : ''} ${common}`);
  }

  // ---------- topics ----------
  const TOPICS_MARKER = 'TOPICS_JSON';
  function buildTopicsPrompt(catId, keyword, avoid) {
    const c = CAT[catId] || CATEGORIES[0];
    const kw = clean(keyword) ? ` เน้นเรื่อง "${clean(keyword)}".` : '';
    const av = avoid && avoid.length ? ` ห้ามซ้ำกับหัวข้อเหล่านี้: ${avoid.join(' / ')}.` : '';
    return oneLine(`คุณคือนักจัดพอดแคสต์คลิปสั้นภาษาไทยที่มีคนติดตามเยอะบน TikTok และ Reels
      เสนอหัวข้อพอดแคสต์สั้นหมวด ${c.name} (${c.hint}) มา 5 หัวข้อ${kw}${av}
      แต่ละหัวข้อต้องทำให้คนดูอยากฟังจนจบ ไม่ซ้ำแนวกัน ห้ามข้อมูลเท็จ ห้ามอ้างผลทางการแพทย์
      ให้ตอบโดยพิมพ์คำว่า ${TOPICS_MARKER} ขึ้นบรรทัดแรก แล้วตามด้วย JSON array 5 รายการเท่านั้น
      แต่ละรายการมีคีย์ title = ชื่อหัวข้อสั้นๆ, angle = มุมที่จะเล่า 1 ประโยค, hook = ประโยคเปิดที่ดึงคนดูใน 3 วินาที`);
  }
  function bankTopics(catId, offset) {
    const list = TOPIC_BANK[catId] || TOPIC_BANK.life;
    const o = Number(offset) || 0;
    return list.map((_, i) => list[(i + o) % list.length]).map(([title, angle, hook]) => ({ title, angle, hook, from: 'bank' }));
  }
  function normalizeTopics(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.map(t => (typeof t === 'string' ? { title: clean(t) } : t || {}))
      .map(t => ({ title: clean(t.title || t.topic || t.name), angle: clean(t.angle || t.detail || t.desc), hook: clean(t.hook) }))
      .filter(t => t.title).slice(0, 5);
  }

  // ---------- script ----------
  const SCRIPT_MARKER = 'SCRIPT_JSON';
  function modeText(mode, hosts) {
    if (mode !== 'duo') return `พูดคนเดียว: A = ${hostName(hosts[0], 0)} เล่าให้คนดูฟังเหมือนคุยกับเพื่อนสนิท ทุกฉาก speaker = "A"`;
    return `คุยกัน 2 คน: A = ${hostName(hosts[0], 0)} (${(GENDERS[hosts[0].gender] || GENDERS.female).th} พิธีกร นั่งซ้าย) และ B = ${hostName(hosts[1], 1)} (${(GENDERS[hosts[1].gender] || GENDERS.male).th} นั่งขวา)
      ผลัดกันพูดเหมือนคุยกันจริง มีถาม ตอบ เสริม แซวกันเล็กน้อย แต่ละฉากมีคนพูดแค่คนเดียว speaker = "A" หรือ "B"`;
  }
  function scriptRules(sec, limit, tone) {
    return `แต่ละฉากยาว ${sec} วินาที บทพูดฉากละไม่เกิน ${limit} ตัวอักษร (ต้องพูดจบใน ${sec} วินาที ห้ามยาวกว่านี้)
      ภาษาพูดธรรมชาติแบบคนไทยคุยพอดแคสต์ โทน${tone}`;
  }
  function scriptFormat() {
    return `ให้ตอบโดยพิมพ์คำว่า ${SCRIPT_MARKER} ขึ้นบรรทัดแรก แล้วตามด้วย JSON object เดียวเท่านั้น มีคีย์:
      title = ชื่อคลิปสั้นๆ, caption = แคปชั่นโพสต์ 1-2 บรรทัดพร้อมอีโมจิ, hashtags = array แฮชแท็ก 4-6 อัน,
      scenes = array ของฉาก แต่ละฉากมีคีย์ no = เลขฉาก, speaker = "A" หรือ "B", text = บทพูดภาษาไทย,
      emotion_en = อารมณ์และท่าทางของคนพูดเป็นภาษาอังกฤษสั้นๆ`;
  }
  function buildScriptPrompt(topic, mode, hosts, settings) {
    const sec = Number(settings.seconds) || 10;
    const n = Math.max(1, Math.min(30, Number(settings.scenes) || 6));
    const tone = (TONES[settings.tone] || TONES.chill).th;
    const t = topic || {};
    return oneLine(`คุณคือนักเขียนบทพอดแคสต์คลิปสั้นแนวตั้งภาษาไทยที่ทำคลิปไวรัลบ่อยมาก
      เขียนบทพอดแคสต์หัวข้อ "${clean(t.title)}"${t.angle ? ' (มุมที่จะเล่า: ' + clean(t.angle) + ')' : ''}
      ${t.hook ? 'ประโยคเปิดแนะนำ: "' + clean(t.hook) + '".' : ''}
      แบ่งเป็น ${n} ฉากพอดี. ${modeText(mode, hosts)}.
      ${scriptRules(sec, limit(sec), tone)}
      ฉากแรกต้องเปิดด้วยประโยคที่ทำให้คนหยุดเลื่อน ฉากสุดท้ายสรุปข้อคิดและชวนกดติดตาม
      ห้ามข้อมูลเท็จ ห้ามอ้างผลทางการแพทย์ ห้ามคำหยาบ. ${scriptFormat()}`);
  }
  function limit(sec) { return dialogueLimit(sec); }
  function buildArrangePrompt(ownText, mode, hosts, settings) {
    const sec = Number(settings.seconds) || 10;
    const tone = (TONES[settings.tone] || TONES.chill).th;
    return oneLine(`ช่วยจัดบทพอดแคสต์ภาษาไทยด้านล่างนี้ให้เป็นฉากสำหรับทำคลิปสั้น ${modeText(mode, hosts)}.
      ${scriptRules(sec, limit(sec), tone)}
      ใช้ถ้อยคำเดิมให้มากที่สุด ห้ามเพิ่มเนื้อหาใหม่ ตัดแบ่งตามจังหวะพูด ถ้าประโยคยาวให้แบ่งเป็นหลายฉาก
      ${scriptFormat()}`) + '\nบท:\n' + clean(ownText).slice(0, 6000);
  }

  function normalizeScenes(raw, mode) {
    let arr = raw && Array.isArray(raw.scenes) ? raw.scenes : Array.isArray(raw) ? raw : [];
    let last = 'B';
    return arr.map(s => (typeof s === 'string' ? { text: s } : s || {}))
      .map(s => {
        let sp = clean(s.speaker || s.sp).toUpperCase();
        if (mode !== 'duo') sp = 'A';
        else if (sp !== 'A' && sp !== 'B') sp = last === 'A' ? 'B' : 'A';
        last = sp;
        return { sp, text: clean(s.text || s.dialogue || s.line), emo: clean(s.emotion_en || s.emo), sel: true };
      })
      .filter(s => s.text)
      .map((s, i) => Object.assign({ no: i + 1 }, s));
  }
  function normalizeScript(raw, mode) {
    raw = raw || {};
    let tags = raw.hashtags;
    if (typeof tags === 'string') tags = tags.split(/[\s,]+/);
    tags = (Array.isArray(tags) ? tags : []).map(clean).filter(Boolean).map(t => (t.startsWith('#') ? t : '#' + t));
    return { title: clean(raw.title), caption: clean(raw.caption), hashtags: [...new Set(tags)].slice(0, 8), scenes: normalizeScenes(raw, mode) };
  }

  // ---------- own script → scenes (no AI) ----------
  function words(text, segmenter) {
    const seg = segmenter || (typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null);
    if (!seg) return text.split(/(\s+)/).filter(Boolean);
    return [...seg.segment(text)].map(x => x.segment);
  }
  // Break text into pieces of at most `max` characters, preferring sentence ends, then spaces, then words.
  function chunkText(text, max, segmenter) {
    text = clean(text).replace(/\s+/g, ' ');
    if (!text) return [];
    if (text.length <= max) return [text];
    const out = [];
    const sentences = text.split(/(?<=[.!?。…ๆ]|นะคะ|นะครับ|ค่ะ|ครับ|จ้า|เลย)\s+/);
    let cur = '';
    const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
    const add = piece => {
      if (!piece) return;
      if ((cur + piece).length <= max) { cur += piece; return; }
      if (piece.length > max) {
        // split the long piece at spaces, then at word boundaries
        const parts = piece.includes(' ') ? piece.split(/(\s+)/) : words(piece, segmenter);
        if (parts.length <= 1) { push(); for (let i = 0; i < piece.length; i += max) out.push(piece.slice(i, i + max)); return; }
        for (const p of parts) {
          if ((cur + p).length > max) push();
          if (p.length > max) { add(p); continue; }
          cur += cur || !/^\s+$/.test(p) ? p : '';
        }
        return;
      }
      push();
      cur = piece;
    };
    sentences.forEach((s, i) => add((i && cur ? ' ' : '') + s));
    push();
    // merge a tiny tail into the previous piece when it fits
    for (let i = out.length - 1; i > 0; i--) {
      if (out[i].length < max * 0.25 && (out[i - 1] + ' ' + out[i]).length <= max) { out[i - 1] += ' ' + out[i]; out.splice(i, 1); }
    }
    return out;
  }

  // Lines like "A: ...", "B: ...", "ชื่อ: ..." set the speaker. In duo mode, a blank line without a prefix switches speaker.
  function splitOwnScript(text, mode, hosts, seconds, segmenter) {
    const max = dialogueLimit(seconds);
    const names = [hostName(hosts && hosts[0], 0), hostName(hosts && hosts[1], 1)].map(n => n.toLowerCase());
    const turns = [];
    let sp = 'A', buf = [], blank = false;
    const flush = () => { const t = buf.join(' ').trim(); if (t) turns.push({ sp, text: t }); buf = []; };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) { blank = true; continue; }
      const m = /^([^:：]{1,20})\s*[:：]\s*(.*)$/.exec(line);
      let who = null, body = line;
      if (m) {
        const tag = m[1].trim().toLowerCase();
        if (/^(a|ก|คนที่\s*1|1)$/.test(tag) || tag === names[0]) who = 'A';
        else if (/^(b|ข|คนที่\s*2|2)$/.test(tag) || tag === names[1]) who = 'B';
        if (who) body = m[2];
      }
      if (mode !== 'duo') who = 'A';
      if (who) { flush(); sp = who; }
      else if (blank && mode === 'duo' && buf.length) { flush(); sp = sp === 'A' ? 'B' : 'A'; }
      else if (blank) flush();
      blank = false;
      buf.push(body);
    }
    flush();
    const scenes = [];
    for (const t of turns) for (const c of chunkText(t.text, max, segmenter)) scenes.push({ no: scenes.length + 1, sp: t.sp, text: c, emo: '', sel: true });
    return scenes;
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
  // Returns the JSON value that follows the last marker; otherwise the outermost last JSON value.
  function parseJsonFrom(text, marker, want) {
    text = String(text || '');
    const ok = v => v && (want === 'array' ? Array.isArray(v) : typeof v === 'object' && !Array.isArray(v));
    if (marker) {
      let idx = text.lastIndexOf(marker);
      while (idx >= 0) {
        for (let i = idx + marker.length; i < text.length; i++) {
          if (text[i] === '{' || text[i] === '[') {
            const v = tryParse(balancedFrom(text, i));
            if (ok(v)) return v;
            if (want === 'array' && v && Array.isArray(v.topics)) return v.topics;
          }
        }
        idx = idx > 0 ? text.lastIndexOf(marker, idx - 1) : -1;
      }
    }
    let best = null;
    for (let i = text.length - 1; i >= 0; i--) {
      if (text[i] === '{' || text[i] === '[') {
        const v = tryParse(balancedFrom(text, i));
        if (ok(v)) best = v;
      }
    }
    return best;
  }

  function scriptText(st) {
    const out = [`META PODCAST AI — ${st.title || (st.topic && st.topic.title) || ''}`];
    if (st.caption) out.push(`แคปชั่น: ${st.caption} ${(st.hashtags || []).join(' ')}`);
    out.push('');
    (st.scenes || []).forEach(s => {
      const who = st.mode === 'duo' ? `${hostName(st.hosts[s.sp === 'B' ? 1 : 0], s.sp === 'B' ? 1 : 0)}: ` : '';
      out.push(`ฉาก ${s.no} — ${who}${s.text}`);
      out.push('   ' + buildVideoPrompt(s, st.mode, st.hosts, st.settings));
    });
    return out.join('\n');
  }

  function safeName(s) {
    return clean(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/\s+/g, '_').slice(0, 40) || 'podcast';
  }

  return {
    CATEGORIES, CAT, TOPIC_BANK, GENDERS, AGES, LOOKS, STUDIOS, TONES,
    TOPICS_MARKER, SCRIPT_MARKER,
    oneLine, dialogueLimit, hostEn, hostName,
    buildHostPrompt, buildFramePrompt, buildVideoPrompt,
    buildTopicsPrompt, bankTopics, normalizeTopics,
    buildScriptPrompt, buildArrangePrompt, normalizeScript, normalizeScenes,
    chunkText, splitOwnScript, parseJsonFrom, scriptText, safeName
  };
});
