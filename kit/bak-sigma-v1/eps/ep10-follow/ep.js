// บักซิกม่าบอย EP.10: ถ้ามีคนเดินตามมึงตอนตีหนึ่ง มึงสิรอดบ่?
const TL = await (await fetch("timeline.json?v=" + Date.now())).json();
const P = (n) => ({ s: TL.phrases[n - 1].start, e: TL.phrases[n - 1].end }), sc = (n) => P(n).s - 0.1, DUR = TL.duration;
const lin = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), eo = (x) => 1 - Math.pow(1 - x, 3);

// ---------- text plate (canvas texture) ----------
function plate(L, txt, w, h, bg, fg, font = 700, px = 0.7) {
  const t = L.tex(256, Math.round(256 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `${font} ${Math.round(H * px)}px Kanit`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, W / 2, H * 0.55); });
  return new L.THREE.MeshStandardMaterial({ map: t, emissive: "#FFFFFF", emissiveMap: t, emissiveIntensity: 0.7, roughness: 0.5 });
}
// ---------- night soi (kit street) + a 24h shop sign + police box at x 6.2 z -4 (front faces -x/-z) ----------
function night(L, o = {}) {
  L.street(); L.scene.add(new L.THREE.HemisphereLight("#8A9AD0", "#201818", 0.35));
  const sg = new L.THREE.Mesh(new L.THREE.PlaneGeometry(2.4, 0.6), plate(L, "ร้าน 24 ชม.", 2.4, 0.6, "#1F9A6A", "#FFFFFF", 700, 0.6)); sg.position.set(7.9, 3.75, -21.7); sg.rotation.y = -Math.PI / 2; L.scene.add(sg);
  L.bx(0.1, 3.0, 3.6, L.E("#E6F2EE", 0.9), 7.98, 1.55, -21.7); L.lamp(6.4, 2.6, -21.7, "#E0F4F0", 10, 7);
  return pbox(L);
}
function pbox(L, x = 6.2, z = -4) {
  const { bx, M, E, THREE } = L; const G = new THREE.Group(); G.position.set(x, 0, z); L.scene.add(G);
  const wm = M("#F0F0EA"), bl = M("#2E5AA8", { roughness: 0.5 });
  bx(2.2, 0.15, 2.4, M("#8A8A84"), 0, 0.075, 0, G);
  bx(0.12, 2.5, 2.2, wm, -0.9, 1.4, 0, G); bx(0.12, 2.5, 2.2, wm, 0.9, 1.4, 0, G); bx(1.8, 2.5, 0.12, wm, 0, 1.4, 1.1, G); bx(1.8, 2.5, 0.12, wm, 0, 1.4, -1.1, G);
  bx(0.02, 0.9, 1.4, E("#DFF0FF", 1.4), -0.97, 1.75, 0, G); bx(1.2, 0.9, 0.02, E("#DFF0FF", 1.4), 0, 1.75, -1.17, G);
  bx(0.14, 0.22, 2.24, bl, -0.9, 0.95, 0, G); bx(1.84, 0.22, 0.14, bl, 0, 0.95, -1.1, G);
  bx(2.3, 0.22, 2.6, bl, 0, 2.75, 0, G, 0.04);
  const s1 = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.34), plate(L, "ป้อมตำรวจ", 1.7, 0.34, "#2E5AA8", "#FFFFFF", 700, 0.72)); s1.position.set(0, 2.45, -1.17); s1.rotation.y = Math.PI; G.add(s1);
  const s2 = s1.clone(); s2.position.set(-0.97, 2.45, 0); s2.rotation.y = -Math.PI / 2; G.add(s2);
  const red = bx(0.34, 0.18, 0.3, E("#FF3030", 2), 0, 2.97, -0.2, G, 0.04), blu = bx(0.34, 0.18, 0.3, E("#3060FF", 2), 0, 2.97, 0.2, G, 0.04);
  const lr = new THREE.PointLight("#FF3030", 3, 7, 1.6), lb = new THREE.PointLight("#3060FF", 3, 7, 1.6); lr.position.set(-0.3, 3.1, -0.8); lb.position.set(-0.3, 3.1, 0.8); G.add(lr, lb);
  const fl = new THREE.PointLight("#E8F0FF", 7, 7, 1.5); fl.position.set(-1.2, 2.3, -1.6); G.add(fl);
  return { G, flash: (t) => { const k = Math.floor(t * 4) % 2; lr.intensity = k ? 4 : 0.4; lb.intensity = k ? 0.4 : 4; red.material.emissiveIntensity = k ? 2.5 : 0.4; blu.material.emissiveIntensity = k ? 0.4 : 2.5; } };
}
const fill = (L, x, y, z, p = 2.2, col = "#C8D6FF") => L.lamp(x, y, z, col, p, 7);

// ---------- people ----------
// บักซิกม่าบอย with big headphones (hp.visible) and a plastic bag of instant noodles in the left hand
function ME(L, mood = "normal", o = {}) {
  const a = L.SIGMA(mood, { pack: false }); L.scene.add(a); const H = a.userData.head; const k = L.M("#17181D", { roughness: 0.35 });
  const hp = new L.THREE.Group(); H.add(hp);
  for (const s of [-1, 1]) { L.bx(0.18, 0.44, 0.44, k, s * 0.64, 0.5, 0, hp, 0.09); L.bx(0.04, 0.28, 0.28, L.E("#FF4FA0", 1.4), s * 0.74, 0.5, 0, hp, 0.03); L.bx(0.1, 0.62, 0.14, k, s * 0.66, 1.0, 0, hp, 0.04); }
  L.bx(1.42, 0.1, 0.16, k, 0, 1.36, 0, hp, 0.05);
  if (o.hp === false) hp.visible = false;
  let bag = null; if (o.bag !== false) { const A = a.userData.arms[0]; bag = new L.THREE.Group(); A.add(bag); bag.position.set(0, -1.3, 0.05);
    L.bx(0.56, 0.6, 0.34, L.M("#F4F2EA", { roughness: 0.3, transparent: true, opacity: 0.82 }), 0, -0.25, 0, bag, 0.08);
    for (const [x, y] of [[-0.12, -0.2], [0.12, -0.26], [0, -0.02]]) L.bx(0.24, 0.3, 0.08, L.M("#F2A23D", { roughness: 0.5 }), x, y, 0.02, bag, 0.02); }
  return Object.assign(a, { hp, bag });
}
// the follower = night cashier in a dark hoodie (long hair hidden under the hood, face in shadow). setHood(on, shade)
function STALK(L, mood = "normal", hood = true) {
  const a = L.avatar({ mood, top: "hoodie", col: "#2B2E38", long: 1, hairCol: "#2A1E1A", skin: "#EBC39E", shoes: "#F4F4F0" }); a.scale.setScalar(L.HUM); L.scene.add(a);
  const H = a.userData.head, hair = H.children[2], hm = L.M("#262932", { roughness: 0.95 });
  const hd = new L.THREE.Group(); H.add(hd);
  L.bx(1.3, 0.32, 1.18, hm, 0, 1.16, -0.03, hd, 0.15); L.bx(1.3, 1.3, 0.32, hm, 0, 0.55, -0.56, hd, 0.14); for (const s of [-1, 1]) L.bx(0.2, 1.2, 1.12, hm, s * 0.63, 0.52, -0.02, hd, 0.09);
  const shade = L.bx(1.02, 0.96, 0.02, L.M("#04050A", { transparent: true, opacity: 0.9, roughness: 1 }), 0, 0.53, 0.49, hd);
  L.bx(0.28, 0.1, 0.03, L.M("#FFFFFF"), 0.24, 1.78, 0.27, a, 0.01); L.bx(0.08, 0.06, 0.035, L.M("#1F9A6A"), 0.14, 1.78, 0.27, a, 0.01);
  a.setHood = (on, sh = on) => { hd.visible = on; hair.visible = !on; shade.visible = sh; };
  a.hd = hd; a.setHood(hood); return a;
}
function wallet(L, a, arm = 1) { const A = a.userData.arms[arm]; return L.bx(0.36, 0.26, 0.1, L.M("#7A4A2A", { roughness: 0.6 }), 0, -1.18, 0.2, A, 0.03); }
const COP = (L, mood = "normal") => { const a = L.avatar({ mood, top: "tee", col: "#7A5A3A", pocket: "#5E4128", hairCol: "#1A1A1A", skin: "#D9A67C", shoes: "#141414" }); a.scale.setScalar(L.HUM); L.scene.add(a);
  L.bx(1.14, 0.3, 1.08, L.M("#4E3A26", { roughness: 0.5 }), 0, 1.0, 0, a.userData.head, 0.1); L.bx(1.0, 0.06, 0.42, L.M("#1A1A1A"), 0, 0.88, 0.62, a.userData.head, 0.03); L.bx(0.16, 0.16, 0.04, L.E("#F2C230", 0.6), 0, 1.02, 0.55, a.userData.head, 0.02);
  L.bx(0.22, 0.16, 0.03, L.M("#F2C230", { metalness: 0.6 }), -0.24, 1.75, 0.26, a, 0.02); return a; };
function phone(L, a, mode = "front") { const A = a.userData.arms[1]; const ph = L.bx(0.3, 0.52, 0.05, L.M("#15161A"), 0, -1.02, 0.2, A, 0.03); L.bx(0.26, 0.46, 0.01, L.E("#BFE0FF", 1.6), 0, 0, 0.03, ph);
  const set = (m) => { if (m === "front") { A.rotation.x = -1.05; A.rotation.z = 0.32; ph.rotation.set(1.1, 0, 0); } if (m === "ear") { A.rotation.x = -2.6; A.rotation.z = -0.55; ph.rotation.set(1.3, 0, 0.9); } };
  set(mode); return { ph, set }; }
const ARMDOWN = (a) => a.userData.arms.forEach((A, i) => { A.rotation.x = 0; A.rotation.z = (i ? -1 : 1) * 0.06; });
function sweat(L, a) { const d = []; for (let i = 0; i < 4; i++) d.push(L.bx(0.07, 0.11, 0.05, L.M("#9FD8FF", { roughness: 0.1, transparent: true, opacity: 0.9 }), (i % 2 ? 1 : -1) * (0.42 + i * 0.03), 0.9, 0.3, a.userData.head, 0.03));
  return (t) => d.forEach((m, i) => { const k = ((t * 0.9 + i * 0.27) % 1); m.position.y = 0.95 - k * 0.6; m.material.opacity = 0.9 * (1 - k); }); }
// walk/run along a line; returns position
const go = (L, a, t, x0, z0, x1, z1, t0, t1, sp = 7, amp = 0.6) => { const k = lin(t, t0, t1); a.position.x = x0 + (x1 - x0) * k; a.position.z = z0 + (z1 - z0) * k; if (k > 0 && k < 1) L.walkPose(a, t * sp, amp); else L.walkPose(a, 0, 0); };
const look = (L, p, q, fov) => { L.cam.position.set(...p); L.cam.lookAt(...q); L.cam.fov = fov; };

export const cuts = [["h1", 0], ["h2", 2.45], ["buy", sc(2)], ["vol", 7.6], ["walk", sc(3)], ["back", 11.15], ["stop", sc(4)], ["walk2", 15.8], ["intro", sc(5)], ["intro2", 21.0],
  ["imag", sc(6)], ["dont", sc(7)], ["dont2", 28.5], ["cross", sc(8)], ["cross2", 33.8], ["turn", sc(9)], ["noid", 38.4], ["light", sc(10)], ["box", 43.8], ["c191", sc(11)], ["c191b", 47.7],
  ["inbox", sc(12)], ["unplug", 53.7], ["hear", 55.2], ["shout", sc(13)], ["wal", 58.9], ["hood", sc(14)], ["dist", 63.6], ["laugh", sc(15)], ["shame", 67.7], ["purse", sc(16)], ["sigh", 72.6],
  ["end", sc(17)], ["_end", DUR]];
const rule = (n, txt, t, end, y = 170) => ({ type: "wcard", t, end, tag: `ข้อ ${n} · RULE ${n}`, lines: [txt], icon: "✅", col: "#D9443C", x: 60, y, w: 660 });

export default {
  channel: "บักซิกม่าบอย",
  shots: {
    cover: (L) => { night(L); const a = ME(L, "worry"); a.position.set(1.95, 0, -19.6); a.rotation.y = 0.25; const f = STALK(L); f.position.set(3.25, 0, -24.2); fill(L, 2.2, 2.0, -17.6, 2.6); L.lamp(3.4, 2.4, -25.6, "#8FB0FF", 9, 4); L.lamp(2.6, 1.8, -22.4, "#FFB070", 1.6, 3); const sw = sweat(L, a);
      return (t) => { sw(0.3); a.userData.head.rotation.y = 0.45; a.userData.arms[1].rotation.x = -0.3; look(L, [2.35, 1.35, -16.6], [2.6, 1.3, -21.5], 46); }; },
    h1: (L) => { night(L); const a = ME(L, "normal"); const f = STALK(L); fill(L, 2.3, 2.0, -16.5, 2.2);
      return (t) => { go(L, a, t, 2.5, -21, 2.5, -19.6, 0, 2.5, 7, 0.5); go(L, f, t, 3.0, -32, 3.0, -30.8, 0, 2.5, 7, 0.5); a.userData.head.rotation.y = t > 1.4 ? -0.5 : 0; a.userData.setMood(t > 1.4 ? "worry" : "normal");
        look(L, [2.1, 1.45, -15.8 - t * 0.2], [2.6, 1.15, -24], 46); }; },
    h2: (L) => { night(L); const a = ME(L, "worry"); a.position.set(2.5, 0, -19.4); const f = STALK(L); f.position.set(3.1, 0, -29); fill(L, 2.6, 2.0, -17.8, 2.4); const sw = sweat(L, a);
      return (t) => { L.walkPose(a, t * 6, 0.25); a.userData.head.rotation.y = -0.6 + Math.sin(t * 3) * 0.08; sw(t); look(L, [2.35, 1.58, -17.6 + t * 0.1], [2.6, 1.42, -19.6], 34); }; },
    buy: (L) => { L.store(); const a = ME(L, "grin"); a.position.set(2.3, 0, -1.75); a.rotation.y = Math.PI; const c = STALK(L, "smile", false); c.position.set(2.25, 0, -3.25);
      L.bx(0.24, 0.3, 0.08, L.M("#F2A23D"), 2.0, 1.2, -2.6, null, 0.02); L.bx(0.24, 0.3, 0.08, L.M("#F2A23D"), 2.3, 1.2, -2.55, null, 0.02);
      return (t) => { a.userData.head.rotation.z = Math.sin(t * 9) * 0.12; a.position.y = Math.abs(Math.sin(t * 9)) * 0.02; const A = c.userData.arms[1]; A.rotation.x = -1.0 + Math.sin(t * 5) * 0.25; c.userData.setMood(Math.floor(t * 3) % 2 ? "talk" : "smile");
        look(L, [-1.0, 1.6, -2.6], [2.3, 1.25, -2.5], 50); }; },
    vol: (L) => { night(L); const a = ME(L, "closed"); a.position.set(2.4, 0, -21.2); fill(L, 2.4, 2.1, -19.3, 2.8, "#FFD9F0");
      return (t) => { a.userData.head.rotation.z = Math.sin(t * 9) * 0.15; a.userData.head.rotation.x = -0.15; a.position.y = Math.abs(Math.sin(t * 9)) * 0.03; const A = a.userData.arms[1]; A.rotation.x = -2.7; A.rotation.z = 0.2 + Math.sin(t * 9) * 0.2;
        look(L, [2.4, 1.55, -19.2], [2.4, 1.45, -21.2], 38); }; },
    walk: (L) => { night(L); const a = ME(L, "normal"); const f = STALK(L); fill(L, 2.2, 1.8, -17.6, 2);
      return (t) => { go(L, a, t, 2.5, -22.5, 2.5, -20.6, 0, 1.7, 7, 0.55); go(L, f, t, 3.0, -32.5, 3.0, -30.8, 0, 1.7, 7, 0.55); look(L, [1.7, 1.0, -17.2], [2.7, 1.4, -26], 48); }; },
    back: (L) => { night(L); const a = ME(L, "worry"); a.position.set(2.4, 0, -20.4); a.rotation.y = Math.PI * 0.85; const f = STALK(L); f.position.set(3.05, 0, -33.2); fill(L, 2.6, 2.0, -18.5, 1.6);
      return (t) => { ARMDOWN(a); a.userData.setMood(t > 0.9 ? "shock" : "worry"); look(L, [1.5, 1.7, -18.6], [3.05, 1.15 + 0.03 * t, -33], 26 - t * 2.5); }; },
    stop: (L) => { night(L); const a = ME(L, "worry"); const f = STALK(L); fill(L, 1.5, 2.6, -16, 2);
      return (t) => { go(L, a, t, 2.5, -20.2, 2.5, -19.3, 0, 0.6, 7, 0.5); go(L, f, t, 3.0, -29.4, 3.0, -28.4, 0, 0.9, 7, 0.5); a.userData.head.rotation.y = t > 1.2 ? -0.7 : 0; look(L, [1.3, 2.7, -15.2], [2.9, 0.8, -24], 50); }; },
    walk2: (L) => { night(L); const a = ME(L, "shock"); const f = STALK(L); fill(L, 1.5, 2.6, -15.5, 2);
      return (t) => { go(L, a, t, 2.5, -19.3, 2.5, -17.7, 0.1, 3.1, 7, 0.5); go(L, f, t, 3.0, -28.4, 3.0, -26.8, 0.35, 3.3, 7, 0.5); look(L, [1.3, 2.7, -14.6 + t * 0.1], [2.9, 0.8, -23], 50); }; },
    intro: (L) => { night(L); const a = ME(L, "grin"); a.position.set(2.4, 0, -17); const f = STALK(L); f.position.set(3.05, 0, -26.5); fill(L, 2.4, 1.9, -14.8, 2.6);
      return (t) => { const w = a.userData.arms[1]; w.rotation.x = 0; w.rotation.z = 2.3 + Math.sin(t * 8) * 0.3; a.position.x = 2.4 + Math.sin(t * 40) * 0.008; look(L, [2.45, 1.42, -14.4], [2.4, 1.15, -17], 46); }; },
    intro2: (L) => { night(L); const a = ME(L, "worry"); a.position.set(2.4, 0, -17); fill(L, 2.4, 1.9, -15, 2.4);
      return (t) => { a.userData.legs.forEach((g, i) => (g.rotation.z = Math.sin(t * 38 + i * 3) * 0.06)); a.userData.setMood(t > 0.9 ? "grin" : "worry"); look(L, [2.4, 0.95, -14.9], [2.4, 0.85, -17], 44); }; },
    imag: (L) => { night(L); const a = ME(L, "shock"); fill(L, 2.3, 2.0, -9.5, 3, "#FFE6B8");
      return (t) => { go(L, a, t, 2.4, -17, 2.4, -11.5, 0, 3.5, 16, 1.35); a.position.y = Math.abs(Math.sin(t * 16)) * 0.06; look(L, [2.2, 1.3, a.position.z + 3.4], [2.4, 1.1, a.position.z], 46); }; },
    dont: (L) => { night(L); const f = STALK(L); f.position.set(7.0, 0, -12.2); f.rotation.y = Math.PI / 2; fill(L, 5.5, 2.4, -11, 1.4);
      const pin = L.bx(0.1, 1.55, 2.6, L.E("#FFD24A", 1.6), 7.97, 6.2, -12.2);
      return (t) => { f.userData.head.rotation.x = -0.45; pin.material.emissiveIntensity = 1.2 + Math.sin(t * 6) * 0.5; look(L, [2.6, 1.4, -8.6], [7.4, 2.5, -12.2], 56); }; },
    dont2: (L) => { night(L); const a = ME(L, "shock"); a.position.set(2.4, 0, -15); fill(L, 2.5, 1.9, -13, 2.6); const sw = sweat(L, a);
      return (t) => { ARMDOWN(a); a.userData.arms.forEach((A, i) => { A.rotation.x = -2.8; A.rotation.z = (i ? -1 : 1) * 0.5; }); a.userData.head.rotation.y = Math.sin(t * 14) * 0.3; sw(t); look(L, [2.45, 1.5, -13.0], [2.4, 1.4, -15], 40); }; },
    cross: (L) => { night(L); const a = ME(L, "worry"); const f = STALK(L); fill(L, 0, 4, -9, 3);
      return (t) => { go(L, a, t, 2.6, -16, -2.4, -13.2, 0.3, 3.0, 7, 0.55); a.rotation.y = t > 0.3 && t < 3.0 ? -1.0 : 0; go(L, f, t, 3.0, -25, 3.0, -23.3, 0, 3.2, 7, 0.55); look(L, [0.2, 5.6, -5.5], [0.2, 0.4, -18], 52); }; },
    cross2: (L) => { night(L); const a = ME(L, "worry"); const f = STALK(L); fill(L, 0, 4, -9, 3);
      return (t) => { go(L, a, t, -2.4, -13.2, -2.4, -11.4, 0, 2.4, 7, 0.55); a.userData.head.rotation.y = t > 0.9 ? 0.6 : 0; go(L, f, t, 3.0, -23.3, -1.9, -20.6, 0.2, 2.2, 7, 0.55); f.rotation.y = t > 0.2 && t < 2.2 ? -1.0 : 0; look(L, [0.2, 5.6, -5.0], [0.2, 0.4, -17.5], 52); }; },
    turn: (L) => { night(L); const a = ME(L, "worry"); const f = STALK(L); fill(L, 0, 6, -12, 4);
      return (t) => { if (t < 0.5) { go(L, a, t, -2.4, -13, -2.4, -12.4, 0, 0.5); a.rotation.y = 0; } else { go(L, a, t, -2.4, -12.4, 0.2, -10.4, 0.5, 2.0); a.rotation.y = 0.9; }
        if (t < 1.4) { go(L, f, t, -2.0, -20.5, -2.4, -16.4, 0, 1.4); f.rotation.y = -0.1; } else { go(L, f, t, -2.4, -16.4, -1.0, -15.4, 1.4, 2.4); f.rotation.y = 0.9; }
        look(L, [0.6, 11.5, -6.2], [-0.6, 0, -13.4], 46); }; },
    noid: (L) => { night(L); const a = ME(L, "shock"); a.position.set(0.3, 0, -10.6); a.rotation.y = 0.2; const f = STALK(L); f.position.set(-0.8, 0, -16.6); f.rotation.y = 0.5; fill(L, 0.5, 1.9, -8.6, 2.6); const sw = sweat(L, a);
      return (t) => { ARMDOWN(a); a.userData.head.rotation.y = Math.sin(t * 16) * 0.12; a.position.x = 0.3 + Math.sin(t * 50) * 0.006; sw(t); look(L, [0.55, 1.52, -8.7], [0.25, 1.38, -10.8], 38); }; },
    light: (L) => { const pb = night(L); const a = ME(L, "worry"); a.rotation.y = Math.PI; fill(L, 1.5, 2.2, -14, 1.6);
      return (t) => { pb.flash(t); go(L, a, t, 1.2, -13.0, 3.6, -8.6, 0, 4.0, 12, 1.0); a.rotation.y = Math.PI - 0.5; look(L, [0.8, 1.9, -16.6 + t * 0.5], [5, 1.4, -4.5], 46); }; },
    box: (L) => { const pb = night(L); const c = COP(L, "smile"); c.position.set(5.0, 0, -5.7); c.rotation.y = Math.PI * 0.82; fill(L, 4.2, 2.0, -8.2, 2.4);
      return (t) => { pb.flash(t); const A = c.userData.arms[1]; A.rotation.x = 0; A.rotation.z = 2.4 + Math.sin(t * 7) * 0.3; look(L, [3.8, 1.6, -9.6], [5.6, 1.5, -4.8], 44); }; },
    c191: (L) => { const pb = night(L); const a = ME(L, "worry"); a.position.set(3.6, 0, -8.6); a.rotation.y = 0.1; const p = phone(L, a, "front"); fill(L, 3.6, 2.0, -6.6, 2.4);
      return (t) => { pb.flash(t); look(L, [3.7, 1.55, -6.6], [3.6, 1.25, -8.6], 42); }; },
    c191b: (L) => { const pb = night(L); const a = ME(L, "shock"); a.position.set(3.8, 0, -7.4); a.rotation.y = Math.PI * 0.9; const f = STALK(L); fill(L, 3.8, 2.0, -6, 1.6);
      return (t) => { pb.flash(t); ARMDOWN(a); go(L, f, t, 2.6, -17.5, 2.8, -15.2, 0, 2.4, 12, 0.9); look(L, [4.9, 1.7, -6.0], [2.7, 1.1, -16], 32); }; },
    inbox: (L) => { const pb = night(L); const c = COP(L, "normal"); c.position.set(4.6, 0, -5.9); c.rotation.y = Math.PI; const a = ME(L, "shock"); fill(L, 4.2, 2.2, -9, 2.6);
      return (t) => { pb.flash(t); if (t < 1.4) { go(L, a, t, 2.4, -9.5, 5.4, -5.3, 0, 1.4, 14, 1.1); a.rotation.y = 2.2; } else { ARMDOWN(a); a.position.set(5.4, 0, -5.3); a.rotation.y = Math.PI; a.userData.arms.forEach((A, i) => { A.rotation.x = -1.2; A.rotation.z = (i ? -1 : 1) * 0.5; }); }
        c.userData.setMood(t > 1.4 ? "shock" : "normal"); look(L, [3.6, 1.5, -10.4], [4.9, 1.3, -5.4], 46); }; },
    unplug: (L) => { const pb = night(L); const c = COP(L, "worry"); c.position.set(4.55, 0, -5.9); c.rotation.y = Math.PI; const a = ME(L, "worry", { bag: false }); a.position.set(5.35, 0, -5.4); a.rotation.y = Math.PI * 0.95; fill(L, 5, 2.0, -7.6, 2.6);
      return (t) => { pb.flash(t); const k = eo(lin(t, 0.2, 0.9)); a.hp.position.y = k * 0.5; a.hp.rotation.z = k * 0.5; a.hp.visible = k < 0.98; const A = a.userData.arms[0]; A.rotation.x = -2.9 * Math.sin(Math.min(1, lin(t, 0, 1.0)) * Math.PI); A.rotation.z = 0.25;
        look(L, [5.15, 1.55, -7.7], [5.2, 1.45, -5.4], 36); }; },
    hear: (L) => { const pb = night(L); const a = ME(L, "shock", { bag: false, hp: false }); a.position.set(5.35, 0, -5.4); a.rotation.y = Math.PI * 0.95; const p = phone(L, a, "ear"); fill(L, 5, 2.0, -7.4, 2.6);
      return (t) => { pb.flash(t); a.position.y = t < 0.25 ? Math.sin(t / 0.25 * Math.PI) * 0.12 : 0; a.userData.head.rotation.y = t > 0.35 ? 0.35 : 0; look(L, [5.3, 1.6, -7.2 + t * 0.15], [5.3, 1.5, -5.4], 32); }; },
    shout: (L) => { const pb = night(L); const f = STALK(L); const w = wallet(L, f); fill(L, 4.2, 2.2, -8, 3); const c = COP(L, "worry"); c.position.set(4.6, 0, -5.9); c.rotation.y = Math.PI;
      return (t) => { pb.flash(t); go(L, f, t, 3.4, -16, 4.0, -9.4, 0, 3.4, 13, 1.0); const A = f.userData.arms[1]; A.rotation.x = -2.9 + Math.sin(t * 13) * 0.15; A.rotation.z = 0.2; look(L, [3.0, 1.7, -5.6], [3.8, 1.3, -12], 42); }; },
    wal: (L) => { const pb = night(L); const f = STALK(L); f.position.set(4.3, 0, -8.6); f.rotation.y = 0.15; const w = wallet(L, f); fill(L, 4.4, 2.2, -6.8, 3);
      return (t) => { pb.flash(t); const A = f.userData.arms[1]; A.rotation.x = -2.0 + Math.sin(t * 8) * 0.12; A.rotation.z = 0.1; f.position.y = Math.abs(Math.sin(t * 5)) * 0.03; look(L, [4.4, 1.55, -6.3], [4.3, 1.45, -8.6], 40); }; },
    hood: (L) => { const pb = night(L); const f = STALK(L, "talk"); f.position.set(4.3, 0, -8.4); f.rotation.y = 0.12; const w = wallet(L, f); fill(L, 4.4, 2.1, -6.6, 3.2, "#FFF0E0");
      return (t) => { pb.flash(t); const k = eo(lin(t, 0.15, 0.75)); f.hd.rotation.x = -1.4 * k; f.hd.position.z = -0.35 * k; if (k > 0.5) f.setHood(false); f.hd.visible = k < 0.6; const A = f.userData.arms[0]; A.rotation.x = -2.8 * Math.sin(lin(t, 0, 0.9) * Math.PI); A.rotation.z = -0.2;
        const B = f.userData.arms[1]; B.rotation.x = -0.9; f.userData.setMood(t > 0.8 ? (Math.floor(t * 6) % 2 ? "talk" : "worry") : "talk"); f.position.y = Math.abs(Math.sin(t * 6)) * 0.03; f.userData.head.rotation.x = Math.sin(t * 6) * 0.05;
        look(L, [4.4, 1.5, -6.3 + Math.min(t, 2) * 0.12], [4.3, 1.4, -8.4], 36); }; },
    dist: (L) => { const pb = night(L); const f = STALK(L, "talk", false); const a = ME(L, "shock", { bag: false, hp: false }); a.position.set(5.3, 0, -5.4); a.rotation.y = -2.6; const c = COP(L); c.position.set(4.6, 0, -5.9); c.rotation.y = -2.6; f.position.set(4.1, 0, -7.6); f.rotation.y = 0.3; fill(L, 2, 6, -10, 4);
      const tr = []; for (let i = 0; i < 16; i++) tr.push(L.bx(0.3, 0.02, 0.5, L.E("#FFD24A", 1.5), 3.2 + Math.sin(i * 0.3) * 0.3, 0.04, -8.8 - i * 0.85));
      return (t) => { pb.flash(t); tr.forEach((m, i) => (m.visible = i / 16 < lin(t, 0.1, 1.4))); look(L, [0.2, 7.2, 0.4 - t * 0.2], [3.4, 0, -13.5], 50); }; },
    laugh: (L) => { const pb = night(L); const c = COP(L, "happy"); c.position.set(4.6, 0, -5.4); c.rotation.y = Math.PI * 1.08; const f = STALK(L, "talk", false); f.position.set(3.6, 0, -6.2); f.rotation.y = Math.PI * 0.75; fill(L, 4.2, 2.0, -8.2, 2.8);
      return (t) => { pb.flash(t); c.position.y = Math.abs(Math.sin(t * 11)) * 0.03; c.userData.arms[1].rotation.x = -0.7; c.userData.arms[0].rotation.x = -1.3; c.userData.head.rotation.x = -0.25 + Math.sin(t * 11) * 0.05; f.userData.setMood(Math.floor(t * 6) % 2 ? "talk" : "worry"); f.position.y = Math.abs(Math.sin(t * 6)) * 0.03;
        look(L, [3.6, 1.5, -9.4], [4.4, 1.35, -5.6], 40); }; },
    shame: (L) => { const pb = night(L); const a = ME(L, "closed", { bag: false, hp: false }); a.position.set(5.0, -0.32, -6.6); a.rotation.y = -0.25; const f = STALK(L, "smile", false); f.position.set(3.8, 0, -7.2); f.rotation.y = 0.6; fill(L, 4.6, 2.0, -9.2, 2.6);
      return (t) => { pb.flash(t); a.userData.legs.forEach((g) => (g.rotation.x = -1.1)); a.userData.arms.forEach((A, i) => { A.rotation.x = -2.5; A.rotation.z = (i ? 1 : -1) * 0.55; }); a.userData.head.rotation.x = 0.35; a.rotation.x = 0.25; a.scale.y = 0.98 * L.HUM;
        look(L, [5.6, 1.4, -3.5], [4.6, 0.85, -6.9], 48); }; },
    purse: (L) => { const pb = night(L); const { bx, M, E } = L; const G = new L.THREE.Group(); G.position.set(4.2, 1.2, -7.5); G.rotation.x = 0.9; L.scene.add(G); fill(L, 4.2, 2.2, -6.6, 3, "#FFF4E0");
      bx(0.62, 0.02, 0.42, M("#7A4A2A", { roughness: 0.6 }), 0, 0, -0.23, G, 0.01); bx(0.62, 0.02, 0.42, M("#6A3E22", { roughness: 0.6 }), 0, 0, 0.23, G, 0.01);
      const note = bx(0.5, 0.012, 0.26, L.M("#4CAF6A"), 0, 0.03, -0.22, G); note.rotation.y = 0.06; bx(0.16, 0.014, 0.12, L.M("#E8F2E0"), 0.12, 0.04, -0.22, G);
      const card = bx(0.34, 0.014, 0.22, L.M("#F2A23D"), -0.05, 0.03, 0.24, G); bx(0.3, 0.016, 0.05, L.M("#D9443C"), -0.05, 0.04, 0.2, G);
      return (t) => { pb.flash(t); G.rotation.z = Math.sin(t * 2) * 0.03; look(L, [4.2, 2.6, -6.3 - t * 0.06], [4.2, 1.2, -7.5], 40); }; },
    sigh: (L) => { const pb = night(L); const a = ME(L, "closed", { bag: false, hp: false }); a.position.set(5.0, 0, -6.4); a.rotation.y = -0.15; fill(L, 4.8, 2.0, -4.6, 2.6);
      return (t) => { pb.flash(t); a.userData.arms.forEach((A, i) => { A.rotation.x = -0.4; A.rotation.z = (i ? -1 : 1) * 0.9; }); a.userData.head.rotation.z = 0.15; a.userData.setMood(t > 0.6 ? "worry" : "closed"); look(L, [4.85, 1.5, -4.5], [5.0, 1.3, -6.4], 40); }; },
    end: (L) => { const pb = night(L); const a = ME(L, "grin", { bag: false }); a.position.set(4.3, 0, -6.6); a.rotation.y = -0.1; a.hp.position.set(0, -0.75, 0.05); a.hp.rotation.x = 1.4;
      const c = COP(L, "smile"); c.position.set(5.3, 0, -5.8); c.rotation.y = -0.4; const f = STALK(L, "smile", false); f.position.set(3.2, 0, -7.0); f.rotation.y = 0.35; fill(L, 4.2, 2.4, -2.6, 3);
      return (t) => { pb.flash(t); const w = a.userData.arms[1]; w.rotation.x = 0; w.rotation.z = 2.3 + Math.sin(t * 6) * 0.25; f.userData.arms[1].rotation.x = -1.2; look(L, [4.3, 1.75, -0.8], [4.3, 1.05, -6.4], 46); }; },
  },
  fx: [
    { type: "shake", t: 0.15, a: 8 },
    { type: "wcard", t: 3.0, end: sc(2), tag: "ซอยมืด · 1 AM", big: "01:00", icon: "🌙", col: "#1F1F24", x: 300, y: 200, w: 480, rot: 3 },
    { type: "bubble", t: 7.9, end: sc(3), text: "🎧 เสียง 100% 🔊", x: 540, y: 470, tx: 540, ty: 700, size: 52 },
    { type: "bubble", t: 11.6, end: sc(4), text: "เงาดำ… 👀", x: 560, y: 470, tx: 600, ty: 760, size: 54 },
    { type: "bubble", t: 13.9, end: 15.75, text: "กูหยุด ✋", x: 330, y: 330, tx: 380, ty: 560, size: 48 },
    { type: "bubble", t: 14.6, end: 15.75, text: "มันกะหยุด ✋", x: 720, y: 520, tx: 700, ty: 700, size: 48 },
    { type: "bubble", t: 15.95, end: sc(5), text: "กูย่าง 🚶", x: 330, y: 330, tx: 380, ty: 560, size: 48 },
    { type: "bubble", t: 16.5, end: sc(5), text: "มันกะย่าง 🚶", x: 720, y: 520, tx: 700, ty: 700, size: 48 },
    { type: "name", t: P(5).s + 0.1, end: 22.9, name: "บักซิกม่าบอย", status: "สายเอาตัวรอด · ขาสั่นตัวพ่อ 🦵", y: 1150 },
    { type: "bubble", t: 23.2, end: 24.9, text: "💭 ในหัวกู: แล่น!", x: 540, y: 330, tx: 540, ty: 560, size: 52 },
    { type: "bubble", t: 25.0, end: sc(7), text: "🔒🔒🔒 ล็อก 3 ชั้น", x: 540, y: 330, tx: 540, ty: 560, size: 52 },
    { type: "wcard", t: P(7).s + 0.1, end: sc(8), tag: "อย่าเฮ็ด · DON'T", lines: ["อย่าพาเขาไปฮู้ว่าห้องมึงอยู่ไส"], icon: "❌", col: "#1F1F24", x: 60, y: 170, w: 660 },
    { type: "bubble", t: 27.7, end: 28.45, text: "📍 ห้องมึง", x: 760, y: 560, tx: 800, ty: 760, size: 46 },
    { type: "bubble", t: 28.7, end: sc(8), text: "จบเห่ 😵", x: 540, y: 560, tx: 540, ty: 760, size: 56 },
    rule(1, "ข้ามถนน / เลี้ยวผิดทางเบิ่ง", P(8).s + 0.2, sc(9)),
    { type: "wcard", t: 34.0, end: sc(9), tag: "เช็ก · TEST", lines: ["มันเลี้ยวตาม = ตามอีหลี"], icon: "🔍", col: "#2E8C86", x: 60, y: 1060, w: 660 },
    { type: "bubble", t: 36.6, end: 38.3, text: "กูเลี้ยว… มันกะเลี้ยว 😨", x: 540, y: 300, tx: 540, ty: 520, size: 48 },
    { type: "bubble", t: 38.6, end: sc(10), text: "นอยด์ขั้นสุด 😰", x: 560, y: 520, tx: 560, ty: 740, size: 54 },
    rule(2, "ไปที่สว่าง มีคน", P(10).s + 0.2, sc(11)),
    { type: "wcard", t: 41.5, end: sc(11), tag: "ที่ปลอดภัย · SAFE", lines: ["ร้าน 24 ชม. · ปั๊ม · ป้อมตำรวจ"], icon: "💡", col: "#2E8C86", x: 60, y: 1060, w: 660 },
    rule(3, "แน่ใจว่าอันตราย โทร", P(11).s + 0.2, sc(12)),
    { type: "wcard", t: 46.6, end: sc(12), tag: "ตำรวจ · POLICE", big: "191", icon: "📞", col: "#D9443C", x: 520, y: 1020, w: 460, rot: 3 },
    { type: "bubble", t: 50.9, end: 51.8, text: "ช่วยแหน่!! 🙏", x: 540, y: 330, tx: 520, ty: 560, size: 54 },
    rule(4, "โทรหาคนฮู้จัก เว้าดังๆ", 51.9, sc(13)),
    { type: "bubble", t: 54.0, end: 55.2, text: "🎧 ถอด…", x: 560, y: 560, tx: 560, ty: 760, size: 50 },
    { type: "flash", t: 55.25, d: 0.08 }, { type: "shake", t: 55.3, a: 14 },
    { type: "bubble", t: 55.35, end: sc(13), text: "“พี่!! พี่!!” 📢", x: 540, y: 560, tx: 400, ty: 820, size: 56 },
    { type: "bubble", t: 57.2, end: 58.85, text: "พี่! ลืมกระเป๋าตังค์!! 👛", x: 540, y: 330, tx: 460, ty: 560, size: 50 },
    { type: "bubble", t: 59.1, end: sc(14), text: "ฮ้องตั้งแต่หน้าร้าน 😤", x: 540, y: 330, tx: 540, ty: 560, size: 50 },
    { type: "flash", t: 61.95, d: 0.1 },
    { type: "wcard", t: 62.2, end: sc(15), tag: "เงาดำ คือ · REVEAL", lines: ["👩 น้องพนักงานร้าน 24 ชม."], icon: "🫢", col: "#F2A23D", x: 60, y: 170, w: 660 },
    { type: "wcard", t: 63.8, end: sc(15), tag: "แล่นตาม · RUN", roll: { n: 500, d: 1.2, suf: " เมตร" }, icon: "🏃", col: "#D9443C", x: 400, y: 1020, w: 560, rot: 3 },
    { type: "bubble", t: 65.6, end: 67.6, text: "ตำรวจ: 55555 🤣", x: 560, y: 330, tx: 620, ty: 560, size: 50 },
    { type: "bubble", t: 67.9, end: sc(16), text: "อายจนอยากมุดดิน 🫣", x: 540, y: 330, tx: 560, ty: 560, size: 50 },
    { type: "wcard", t: P(16).s + 0.9, end: sc(17), tag: "ในกระเป๋า · WALLET", big: "20 บาท", icon: "👛", col: "#2E8C86", x: 60, y: 170, w: 520, rot: -2 },
    { type: "wcard", t: 71.3, end: sc(17), tag: "แถม · BONUS", lines: ["บัตรสะสมแต้ม 1 ใบ 🪪"], icon: "➕", col: "#F2A23D", x: 380, y: 1060, w: 600, rot: 2 },
    { type: "bubble", t: 72.9, end: sc(17), text: "ชิบหาย 🫠", x: 540, y: 560, tx: 540, ty: 760, size: 58 },
    { type: "choice", t: P(17).s + 0.6, items: ["🏠 แล่นกลับห้อง", "💡 เข้าที่สว่าง"], y: 230, xs: [60, 560] },
    { type: "bubble", t: P(17).e + 0.3, end: DUR, text: "น้อง: เงินทอนอีก 2 บาทเด้อพี่ 🥲", x: 540, y: 1180, tx: 540, ty: 1180, size: 42 },
    { type: "black", t: DUR - 0.25, d: 1 },
  ],
  cues: [[0.15, "thud", 0.5], [3.0, "pop", 0.4], [sc(2), "whoosh", 0.4], [7.9, "pop", 0.4], [11.6, "hit", 0.4], [13.9, "step", 0.6], [14.6, "step", 0.6], [15.95, "pop", 0.4], [16.5, "pop", 0.4],
    [P(5).s, "whoosh", 0.4], [23.2, "pop", 0.4], [25.0, "click", 0.6], [25.3, "click", 0.6], [25.6, "click", 0.6], [P(7).s + 0.1, "hit", 0.5], [28.7, "pop", 0.4],
    [sc(8), "whoosh", 0.4], [P(8).s + 0.2, "pop", 0.5], [34.0, "pop", 0.4], [36.6, "pop", 0.4], [38.6, "pop", 0.4], [P(10).s + 0.2, "pop", 0.5], [41.5, "pop", 0.4],
    [P(11).s + 0.2, "pop", 0.5], [46.6, "pop", 0.5], [50.9, "pop", 0.4], [51.9, "pop", 0.5], [54.0, "click", 0.5], [55.25, "hit", 0.7], [57.2, "pop", 0.5], [59.1, "pop", 0.4],
    [61.95, "whoosh", 0.5], [62.2, "hit", 0.6], [63.8, "pop", 0.5], [65.6, "pop", 0.4], [67.9, "pop", 0.4], [P(16).s + 0.9, "pop", 0.5], [71.3, "pop", 0.4], [72.9, "thud", 0.5],
    [sc(17), "whoosh", 0.4], [P(17).s + 0.6, "pop", 0.5], [P(17).s + 0.9, "pop", 0.5], [P(17).e + 0.3, "click", 0.5]],
};
