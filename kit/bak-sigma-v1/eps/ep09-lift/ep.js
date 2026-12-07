// บักซิกม่าบอย: ถ้ามึงติดลิฟต์คนเดียว มึงสิรอดบ่?
const TL = await (await fetch("timeline.json?v=" + Date.now())).json();
const P = (n) => ({ s: TL.phrases[n - 1].start, e: TL.phrases[n - 1].end }), sc = (n) => P(n).s - 0.1, DUR = TL.duration;
const lin = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), eo = (x) => 1 - Math.pow(1 - x, 3);

// ---------- text plate (canvas texture) ----------
function plate(L, txt, w, h, bg, fg, font = 700, px = 0.7) {
  const t = L.tex(256, Math.round(256 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `${font} ${Math.round(H * px)}px Kanit`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, W / 2, H * 0.55); });
  return new L.THREE.MeshStandardMaterial({ map: t, emissive: "#FFFFFF", emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.5 });
}
// ---------- lift car: origin = car floor centre, door opening x -0.45..0.45 at z +0.7. light(on), doors(k 0 closed..1 open), show(txt) for the floor display, front (group) hide for cut-away shots ----------
function liftCar(L, o = {}) {
  const { THREE, bx, M, E } = L; const G = new THREE.Group(); G.position.y = o.y || 0; L.scene.add(G);
  const steel = M("#C3C9CF", { metalness: 0.55, roughness: 0.32 }), steel2 = M("#AEB5BC", { metalness: 0.55, roughness: 0.4 }), dk = M("#2C2F34");
  bx(1.56, 0.06, 1.46, M("#3B3D44", { roughness: 0.6 }), 0, -0.03, 0, G); bx(1.4, 0.01, 1.3, M("#55585F", { roughness: 0.5 }), 0, 0.005, -0.02, G);
  const wallL = bx(0.04, 2.3, 1.42, steel, -0.77, 1.15, 0, G); bx(0.04, 2.3, 1.42, steel, 0.77, 1.15, 0, G); bx(1.56, 2.3, 0.04, steel2, 0, 1.15, -0.72, G);
  for (const x of [-0.5, 0, 0.5]) bx(0.012, 2.2, 0.01, M("#8E959C", { metalness: 0.5 }), x, 1.15, -0.695, G);
  bx(1.3, 0.05, 0.06, M("#D8DDE2", { metalness: 0.8, roughness: 0.2 }), 0, 0.92, -0.66, G, 0.02); for (const x of [-0.6, 0.6]) bx(0.04, 0.04, 0.06, M("#999"), x, 0.92, -0.69, G);
  // roof with a hatch hole (0.56 x 0.56 at z -0.2)
  const roofM = M("#DDE1E5"); bx(1.56, 0.06, 0.44, roofM, 0, 2.33, 0.5, G); bx(1.56, 0.06, 0.46, roofM, 0, 2.33, -0.5, G); bx(0.5, 0.06, 0.56, roofM, -0.53, 2.33, -0.0, G); bx(0.5, 0.06, 0.56, roofM, 0.53, 2.33, -0.0, G);
  const hatch = new THREE.Group(); hatch.position.set(-0.28, 2.33, 0); G.add(hatch); bx(0.56, 0.04, 0.56, M("#C8CDD2"), 0.28, 0, 0, hatch); bx(0.6, 0.015, 0.6, dk, 0.28, -0.03, 0, hatch);
  const panelOn = E("#FFFFFF", 1.6), panelOff = M("#6A6E74"); const pan = bx(1.0, 0.02, 0.36, panelOn, 0, 2.29, 0.4, G); const pan2 = bx(1.0, 0.02, 0.3, panelOn, 0, 2.29, -0.45, G);
  const light = new THREE.PointLight("#FFFFFF", 3.2, 4, 1.6); light.position.set(0, 2.1, 0.1); G.add(light);
  const emOn = E("#FFB347", 2.2); const em = bx(0.18, 0.05, 0.06, M("#555"), 0, 2.16, 0.66, G); const emL = new THREE.PointLight("#FFB347", 0, 3, 1.6); emL.position.set(0, 2.0, 0.55); G.add(emL);
  // front wall + doors (in `front`)
  const front = new THREE.Group(); G.add(front);
  bx(0.32, 2.3, 0.05, steel, -0.61, 1.15, 0.7, front); bx(0.32, 2.3, 0.05, steel, 0.61, 1.15, 0.7, front); bx(0.9, 0.2, 0.05, steel, 0, 2.2, 0.7, front);
  const dm = M("#B9C0C7", { metalness: 0.6, roughness: 0.25 }); const dL = bx(0.46, 2.1, 0.03, dm, -0.225, 1.05, 0.66, front); const dR = bx(0.46, 2.1, 0.03, dm, 0.225, 1.05, 0.66, front);
  bx(0.9, 0.03, 0.08, M("#9AA0A6", { metalness: 0.7 }), 0, 0.015, 0.68, G);
  // car operating panel on the inner side of the right front wall, facing -z
  const cop = new THREE.Group(); cop.position.set(0.745, 1.2, 0.3); cop.rotation.y = -Math.PI / 2; G.add(cop);
  bx(0.22, 0.7, 0.02, M("#25282D", { metalness: 0.4, roughness: 0.3 }), 0, 0, 0, cop, 0.01);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), plate(L, "2▼", 0.16, 0.08, "#0B0B0B", "#FF5A3A")); disp.position.set(0, 0.27, 0.012); cop.add(disp);
  const btn = {}; [["G", -0.04, 0.12], ["1", 0.04, 0.12], ["2", -0.04, 0.03], ["3", 0.04, 0.03], ["◀▶", -0.04, -0.06], ["▶◀", 0.04, -0.06]].forEach(([k, x, y]) => { const b = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), plate(L, k, 0.06, 0.06, "#D9DDE2", "#222", 700, 0.55)); b.position.set(x, y, 0.012); cop.add(b); btn[k] = b; });
  const bell = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), plate(L, "🔔", 0.08, 0.08, "#F2C230", "#222", 700, 0.6)); bell.position.set(0, -0.19, 0.012); cop.add(bell);
  const spk = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.05), M("#111")); spk.position.set(0, -0.29, 0.012); cop.add(spk);
  const hemi = new THREE.HemisphereLight("#DDE6F0", "#3A3A40", 0.75); L.scene.add(hemi);
  const api = { G, front, wallL, hatch, cop, bell, disp, btn,
    light: (on) => { pan.material = pan2.material = on ? panelOn : panelOff; light.intensity = on ? 3.2 : 0; em.material = on ? M("#555") : emOn; emL.intensity = on ? 0 : 1.3; hemi.intensity = on ? 0.75 : 0.32; hemi.color.set(on ? "#DDE6F0" : "#8A9AC8"); },
    doors: (k) => { dL.position.x = -0.225 - 0.44 * k; dR.position.x = 0.225 + 0.44 * k; },
    show: (txt, col = "#FF5A3A") => { disp.material = plate(L, txt, 0.16, 0.08, "#0B0B0B", col); } };
  if (o.dark) api.light(false); return api;
}
// lift shaft around a car (cut-away look, no scene walls in front)
function shaft(L, car) { const { bx, M, E } = L; L.scene.background = new L.THREE.Color("#0C0F16");
  for (const x of [-0.95, 0.95]) bx(0.08, 14, 0.12, M("#5A5E66", { metalness: 0.6 }), x, 4, -0.1); bx(2.4, 14, 0.1, M("#2A2D34"), 0, 4, -1.2); for (let y = -2; y < 10; y += 3) bx(2.4, 0.08, 0.12, M("#3E424A"), 0, y, -1.12);
  for (const x of [-0.12, 0, 0.12]) bx(0.025, 10, 0.025, M("#2A2A2A", { metalness: 0.8 }), x, car.G.position.y + 7.4, -0.2);
  bx(0.5, 1.2, 0.3, M("#4A4E56"), -1.4, car.G.position.y + 4.5, -0.6); L.lamp(1.5, 3.5, 2.5, "#9FB8E8", 5, 9); L.scene.add(new L.THREE.HemisphereLight("#7A8AB0", "#141418", 0.5)); }
// lift lobby. floor: "G" or "2". Lift wall at z 0.74 (opening x -0.5..0.5), stairs door at x -1.8, call button x 0.85. ld(k) opens the landing doors.
function lobby(L, floor = "2") {
  const { THREE, bx, M, E } = L; L.scene.background = new THREE.Color(floor === "G" ? "#0E1626" : "#1A1C22");
  bx(6, 0.05, 6.2, L.pmat("lfl" + floor, floor === "G" ? "#D9D2C2" : "#C9CDD0", 0.06, "tile", 6, 6.2, 0.6, { roughness: 0.35 }), 0, -0.025, 3.85); bx(6, 0.05, 6.2, M("#F2F2EE"), 0, 2.75, 3.85);
  const wm = L.pmat("lwall" + floor, floor === "G" ? "#EDE3D2" : "#E2E8E4", 0.04, null, 6, 2.8); const sw = M("#A9B0B6", { metalness: 0.6, roughness: 0.3 });
  bx(2.46, 2.8, 0.06, wm, -1.77, 1.4, 0.74); bx(2.46, 2.8, 0.06, wm, 1.77, 1.4, 0.74); bx(1.0, 0.62, 0.06, wm, 0, 2.44, 0.74);
  for (const x of [-0.54, 0.54]) bx(0.08, 2.18, 0.1, sw, x, 1.09, 0.78); bx(1.16, 0.08, 0.1, sw, 0, 2.17, 0.78); bx(1.0, 0.03, 0.12, M("#8E959C", { metalness: 0.7 }), 0, 0.012, 0.8);
  const lm = M("#B4BBC2", { metalness: 0.6, roughness: 0.25 }); const lL = bx(0.5, 2.1, 0.03, lm, -0.25, 1.05, 0.8), lR = bx(0.5, 2.1, 0.03, lm, 0.25, 1.05, 0.8);
  const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), plate(L, floor, 0.36, 0.14, "#0B0B0B", "#FF5A3A")); ind.position.set(0, 2.36, 0.78); L.scene.add(ind);
  bx(0.12, 0.26, 0.03, M("#30343A", { metalness: 0.4 }), 0.82, 1.1, 0.78, null, 0.01); const cb = bx(0.05, 0.05, 0.02, E("#FFFFFF", 0.4), 0.82, 1.14, 0.8, null, 0.01); bx(0.05, 0.05, 0.02, E("#FFFFFF", 0.4), 0.82, 1.05, 0.8, null, 0.01);
  const big = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), plate(L, floor === "G" ? "G" : "2", 0.7, 0.7, floor === "G" ? "#EDE3D2" : "#E2E8E4", "#3B6FB0", 700, 0.8)); big.position.set(1.6, 1.7, 0.776); L.scene.add(big);
  // stairs door + sign
  bx(0.92, 2.1, 0.05, L.pmat("sdoor", "#8C9AA4", 0.08, null, 0.9, 2.1), -1.8, 1.05, 0.79); bx(0.04, 0.3, 0.06, M("#CCC", { metalness: 0.6 }), -1.45, 1.0, 0.83);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.22), plate(L, "บันได 🚶", 0.8, 0.22, "#1F9A4E", "#FFFFFF", 700, 0.62)); sg.position.set(-1.8, 2.3, 0.78); L.scene.add(sg);
  bx(0.06, 2.8, 6.2, wm, -3, 1.4, 3.85); bx(0.06, 2.8, 6.2, wm, 3, 1.4, 3.85);
  if (floor === "G") { bx(6, 2.8, 0.05, E("#0B1530", 0.3), 0, 1.4, 6.95); for (const x of [-2, 0, 2]) bx(0.06, 2.8, 0.08, M("#888"), x, 1.4, 6.92); }
  else bx(6, 2.8, 0.06, wm, 0, 1.4, 6.95);
  for (const z of [2.2, 4.8]) { bx(1.2, 0.03, 0.3, E("#F6FAFF", 2.0), 0, 2.72, z); L.lamp(0, 2.5, z, "#F2F6FF", 4.5, 7); }
  L.scene.add(new THREE.HemisphereLight("#F0F2F4", "#7A7670", 0.7)); L.R.toneMappingExposure = 1.0;
  return { ld: (k) => { lL.position.x = -0.25 - 0.47 * k; lR.position.x = 0.25 + 0.47 * k; }, cb };
}
// ---------- people + props ----------
const ME = (L, mood = "normal") => { const a = L.SIGMA(mood, { pack: false }); L.scene.add(a); return a; };
const RIDER = (L, mood = "normal") => { const a = L.avatar({ mood, top: "hoodie", col: "#2FA84F", helmet: "#2FA84F", shorts: null }); a.scale.setScalar(L.HUM); L.scene.add(a); return a; };
const TECH = (L, mood = "normal") => { const a = L.avatar({ mood, top: "tee", col: "#2E5C9A", pocket: "#F2C230", hairCol: "#3A3A3A", skin: "#D9A67C" }); a.scale.setScalar(L.HUM); L.scene.add(a);
  const cap = L.bx(1.12, 0.26, 1.06, L.M("#F2C230", { roughness: 0.4 }), 0, 0.98, 0, a.userData.head, 0.1); L.bx(1.0, 0.06, 0.4, L.M("#F2C230"), 0, 0.86, 0.6, a.userData.head, 0.03); return a; };
// mala skewer bag on an arm (arm space), arm index 1 = right
function malaBag(L, a, arm = 1, held = false) { const A = a.userData.arms[arm]; const g = new L.THREE.Group(); A.add(g); g.position.set(0, held ? -1.15 : -1.3, held ? 0.15 : 0.05);
  L.bx(0.6, 0.62, 0.34, L.M("#F4F2EA", { roughness: 0.3, transparent: true, opacity: 0.8 }), 0, -0.25, 0, g, 0.08);
  for (const x of [-0.16, -0.05, 0.06, 0.17]) { L.bx(0.035, 0.7, 0.035, L.M("#D8B07A"), x, 0.12, 0.02, g); L.bx(0.1, 0.34, 0.1, L.M("#B8361E", { roughness: 0.6 }), x, -0.08, 0.02, g, 0.03); }
  L.bx(0.36, 0.14, 0.24, L.M("#C9302A"), 0, -0.46, -0.04, g, 0.04); return g; }
// phone in the right hand, held forward; torch(on) adds a spot light pointing ahead; ear() moves it to the ear
function phone(L, a, mode = "front") { const A = a.userData.arms[1]; const ph = L.bx(0.3, 0.52, 0.05, L.M("#15161A"), 0, -1.02, 0.2, A, 0.03); L.bx(0.26, 0.46, 0.01, L.E("#BFE0FF", 1.6), 0, 0, 0.03, ph);
  const sp = new L.THREE.SpotLight("#FFF8E8", 0, 6, 0.55, 0.5, 1.2); sp.position.set(0, 0, -0.05); ph.add(sp); const tg = new L.THREE.Object3D(); tg.position.set(0, 0, -3); ph.add(tg); sp.target = tg; const dot = L.bx(0.06, 0.06, 0.02, L.E("#FFFFFF", 3), 0.07, 0.17, -0.035, ph); dot.visible = false;
  const set = (m) => { if (m === "front") { A.rotation.x = -1.05; A.rotation.z = 0.32; ph.rotation.set(1.1, 0, 0); } if (m === "up") { A.rotation.x = -1.6; A.rotation.z = 0.1; ph.rotation.set(1.6, Math.PI, 0); } if (m === "ear") { A.rotation.x = -2.6; A.rotation.z = -0.55; ph.rotation.set(1.3, 0, 0.9); } };
  set(mode); return { ph, set, torch: (k) => { sp.intensity = 9 * k; dot.visible = k > 0.1; } }; }
const ARMDOWN = (a) => a.userData.arms.forEach((A, i) => { A.rotation.x = 0; A.rotation.z = (i ? -1 : 1) * 0.06; });
function sweat(L, a) { const d = []; for (let i = 0; i < 4; i++) d.push(L.bx(0.07, 0.11, 0.05, L.M("#9FD8FF", { roughness: 0.1, transparent: true, opacity: 0.9 }), (i % 2 ? 1 : -1) * (0.42 + i * 0.03), 0.9, 0.3, a.userData.head, 0.03));
  return (t) => d.forEach((m, i) => { const k = ((t * 0.9 + i * 0.27) % 1); m.position.y = 0.95 - k * 0.6; m.material.opacity = 0.9 * (1 - k); }); }

export const cuts = [["h1", 0], ["h2", 2.6], ["rider", sc(2)], ["bed", 8.4], ["lobby2", 9.75], ["inlift", sc(3)], ["blackout", 12.45], ["dark", 13.9], ["intro", sc(4)], ["intro2", 17.9],
  ["pry", sc(5)], ["hatch", 21.7], ["shaft", sc(6)], ["dont2", 25.0], ["breath", sc(7)], ["breath2", 28.6], ["bell", sc(8)], ["talk", 33.4], ["torch", sc(9)], ["nolighter", 37.4],
  ["call", sc(10)], ["call2", 40.5], ["wait", sc(11)], ["sweat", 44.5], ["open", sc(12)], ["gap", 48.4], ["ask", sc(13)], ["answer", 53.2], ["silentT", P(14).s - 0.1], ["silentR", 57.2], ["mala", 58.95],
  ["stairsup", sc(15)], ["compare", 62.25], ["end", sc(16)], ["_end", DUR]];
const rule = (n, txt, t, end, y = 170) => ({ type: "wcard", t, end, tag: `ข้อ ${n} · RULE ${n}`, lines: [txt], icon: "✅", col: "#D9443C", x: 60, y, w: 660 });
const UP = 0.22;   // car floor height above the ground-floor landing at the reveal (≈ 1 คืบ)

export default {
  channel: "บักซิกม่าบอย",
  shots: {
    cover: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "shock"); a.position.set(0.05, 0, -0.15); const p = phone(L, a, "up"); p.torch(1);
      return (t) => { const A = a.userData.arms[0]; A.rotation.x = -2.8; A.rotation.z = 0.45; L.cam.position.set(0.1, 1.25, 2.3); L.cam.lookAt(0, 1.05, -0.2); L.cam.fov = 50; }; },
    h1: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "shock"); a.position.set(0.05, 0, -0.15); const p = phone(L, a, "up"); p.torch(1);
      return (t) => { a.userData.arms[0].rotation.x = -2.8 + Math.sin(t * 9) * 0.06; a.userData.arms[0].rotation.z = 0.45; a.rotation.y = Math.sin(t * 2.2) * 0.25; L.cam.position.set(0.1, 1.25, 2.6 - t * 0.15); L.cam.lookAt(0, 1.05, -0.2); L.cam.fov = 50; }; },
    h2: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(-0.3, 0, -0.35); a.rotation.y = 0.9;
      return (t) => { c.show(Math.floor(t * 6) % 3 === 0 ? "" : "- -"); L.cam.position.set(-0.2, 1.45, 1.9 - t * 0.08); L.cam.lookAt(0.74, 1.35, 0.3); L.cam.fov = 30; }; },
    rider: (L) => { const lb = lobby(L, "G"); const r = RIDER(L); r.position.set(0.4, 0, 2.2); r.rotation.y = 0.2; malaBag(L, r, 0); L.phoneIn(r);
      return (t) => { r.userData.head.rotation.x = 0.25; r.userData.arms[0].rotation.x = Math.sin(t * 2) * 0.05; L.cam.position.set(-0.3, 1.35, 5.2 - t * 0.2); L.cam.lookAt(0.2, 1.0, 1.4); L.cam.fov = 46; }; },
    bed: (L) => { L.room(); L.scene.add(new L.THREE.HemisphereLight("#C8D4F0", "#2A2A30", 0.5)); const a = ME(L, "grin"); a.position.set(-0.3, 0, 0.2); a.rotation.y = 0.25; L.phoneIn(a); L.lamp(-0.1, 1.5, 0.9, "#BFE0FF", 2, 2.5);
      return (t) => { a.userData.head.rotation.x = 0.3; a.userData.setMood(t > 0.7 ? "smile" : "grin"); L.cam.position.set(0.1, 1.35, 2.6 - t * 0.1); L.cam.lookAt(-0.3, 1.1, 0.2); L.cam.fov = 44; }; },
    lobby2: (L) => { const lb = lobby(L, "2"); const a = ME(L, "normal"); a.rotation.y = Math.PI;
      return (t) => { const k = eo(lin(t, 0.0, 0.7)); a.position.set(-1.2 + 1.0 * k, 0, 1.9); if (k < 1) L.walkPose(a, t * 7, 0.6); else ARMDOWN(a); a.userData.head.rotation.y = t < 0.8 ? 0 : t < 1.1 ? 0.6 : 0; a.userData.setMood(t > 0.85 && t < 1.15 ? "worry" : "grin");
        if (t > 1.15) { const A = a.userData.arms[0]; A.rotation.x = -1.4; A.rotation.z = -0.25; lb.cb.material = L.E("#FFB347", 2.5); } L.cam.position.set(-0.4, 1.6, 6.3); L.cam.lookAt(-0.6, 1.2, 1.0); L.cam.fov = 44; }; },
    inlift: (L) => { const c = liftCar(L); c.front.visible = false; L.scene.background = new L.THREE.Color("#1A1C22"); const a = ME(L, "smile"); a.position.set(-0.1, 0, -0.2);
      return (t) => { ARMDOWN(a); a.userData.head.rotation.z = Math.sin(t * 6) * 0.08; a.position.y = Math.abs(Math.sin(t * 6)) * 0.015; c.show(t < 0.5 ? "2▼" : "1▼"); L.cam.position.set(0.1, 1.3, 2.4); L.cam.lookAt(0, 1.05, -0.2); L.cam.fov = 48; }; },
    blackout: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "shock"); a.position.set(-0.1, 0, -0.2);
      return (t) => { c.light(t < 0.05); a.userData.arms.forEach((A, i) => { A.rotation.x = -0.6; A.rotation.z = (i ? -1 : 1) * 0.7; }); c.show("- -"); L.cam.position.set(0.1, 1.3, 2.4 - t * 0.1); L.cam.lookAt(0, 1.05, -0.2); L.cam.fov = 48; }; },
    dark: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "shock"); a.position.set(-0.1, 0, -0.2);
      return (t) => { a.userData.arms.forEach((A, i) => { A.rotation.x = -2.9; A.rotation.z = (i ? -1 : 1) * 0.3; }); a.userData.head.rotation.y = Math.sin(t * 7) * 0.4; L.cam.position.set(-0.05, 1.5, 2.3 - t * 0.12); L.cam.lookAt(-0.1, 1.35, -0.2); L.cam.fov = 40; }; },
    intro: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "grin"); a.position.set(0, 0, -0.25); const p = phone(L, a, "front"); p.torch(0.6);
      return (t) => { const w = a.userData.arms[0]; w.rotation.x = 0; w.rotation.z = -2.3 - Math.sin(t * 8) * 0.3; L.cam.position.set(0.15, 1.35, 2.3); L.cam.lookAt(0, 1.15, -0.2); L.cam.fov = 46; }; },
    intro2: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "smile"); a.position.set(0, 0, -0.25); a.rotation.y = 0.2;
      return (t) => { ARMDOWN(a); const A = a.userData.arms[1]; A.rotation.x = -2.3; A.rotation.z = 0.5; a.userData.head.rotation.z = 0.12; L.cam.position.set(-0.1, 1.5, 2.2); L.cam.lookAt(0, 1.32, -0.25); L.cam.fov = 40; }; },
    pry: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "grin"); a.position.set(0, 0, -0.1); ARMDOWN(a);
      return (t) => { const w = Math.sin(t * 9); a.userData.arms.forEach((A, i) => { A.rotation.x = -1.45; A.rotation.z = (i ? -1 : 1) * (0.05 + 0.35 * Math.max(0, w)); }); a.rotation.z = w * 0.03; a.position.y = Math.max(0, w) * 0.02;
        L.cam.position.set(0.1, 1.35, 2.4); L.cam.lookAt(0, 1.15, -0.1); L.cam.fov = 46; }; },
    hatch: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "grin"); a.position.set(0, 0, -0.05);
      return (t) => { a.userData.arms.forEach((A, i) => { A.rotation.x = -3.0; A.rotation.z = (i ? -1 : 1) * 0.15; }); a.position.y = Math.abs(Math.sin(t * 7)) * 0.12; c.hatch.rotation.z = Math.abs(Math.sin(t * 7)) * 0.12; a.userData.head.rotation.x = -0.4;
        L.cam.position.set(0.2, 0.45, 1.6); L.cam.lookAt(0, 1.7, -0.2); L.cam.fov = 55; }; },
    shaft: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = true; shaft(L, c); const a = ME(L, "shock"); c.G.add(a); a.scale.setScalar(L.HUM); a.position.set(0, 0.95, 0); c.hatch.rotation.z = 2.2;
      return (t) => { const k = lin(t, 0.6, 2.2); c.G.position.y = 0.0 + k * k * 2.4 + (t > 0.55 && t < 0.7 ? 0.03 : 0); a.userData.arms.forEach((A, i) => { A.rotation.x = -2.9; A.rotation.z = (i ? -1 : 1) * 0.35; });
        L.cam.position.set(2.4, 3.0, 3.6); L.cam.lookAt(0, 2.4 + k * 1.2, 0); L.cam.fov = 52; }; },
    dont2: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(0, 0, -0.2);
      return (t) => { a.userData.arms.forEach((A, i) => { A.rotation.x = -1.0; A.rotation.z = (i ? -1 : 1) * 0.1; }); a.userData.head.rotation.y = Math.sin(t * 14) * 0.35; L.cam.position.set(0.05, 1.45, 2.4); L.cam.lookAt(0, 1.25, -0.2); L.cam.fov = 42; }; },
    breath: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "closed"); a.position.set(0, 0, -0.45);
      return (t) => { ARMDOWN(a); const s = 1 + Math.sin(t * 2.2) * 0.025; a.scale.set(L.HUM * s, L.HUM, L.HUM * s); a.userData.head.rotation.x = -0.1 - Math.sin(t * 2.2) * 0.08; L.cam.position.set(0.2, 1.3, 2.3); L.cam.lookAt(0, 1.05, -0.4); L.cam.fov = 46; }; },
    breath2: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "closed"); a.position.set(0, 0, -0.45);
      return (t) => { ARMDOWN(a); a.userData.head.rotation.x = -0.1 - Math.sin(t * 2.2) * 0.08; a.userData.setMood(t > 1.4 ? "smile" : "closed"); L.cam.position.set(-0.1, 1.5, 1.9 - t * 0.1); L.cam.lookAt(0, 1.38, -0.45); L.cam.fov = 40; }; },
    bell: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(0.15, 0, -0.1); a.rotation.y = 0.8;
      const glow = new L.THREE.PointLight("#FFD24A", 0, 1, 2); glow.position.set(0.6, 1.0, 0.3); L.scene.add(glow);
      return (t) => { const k = eo(lin(t, 0.2, 0.7)); const A = a.userData.arms[1]; A.rotation.x = -1.45 * k; A.rotation.z = 0.1; glow.intensity = t > 0.7 ? 1.5 + Math.sin(t * 20) * 0.6 : 0; c.bell.scale.setScalar(t > 0.7 ? 0.85 : 1);
        L.cam.position.set(0.35, 1.4, 2.3); L.cam.lookAt(0.45, 1.2, 0.1); L.cam.fov = 40; }; },
    talk: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "talk"); a.position.set(0.15, 0, 0.05); a.rotation.y = 0.9;
      return (t) => { ARMDOWN(a); a.userData.setMood(Math.floor(t * 7) % 2 ? "talk" : "normal"); L.cam.position.set(-0.4, 1.5, 2.2); L.cam.lookAt(0.3, 1.3, 0.1); L.cam.fov = 40; }; },
    torch: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "normal"); a.position.set(0, 0, -0.3); const p = phone(L, a, "front");
      return (t) => { const on = t > 0.8 ? 1 : 0; p.torch(on); a.userData.setMood(on ? "grin" : "normal"); L.cam.position.set(0.25, 1.3, 2.2); L.cam.lookAt(0, 1.05, -0.3); L.cam.fov = 46; }; },
    nolighter: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(0, 0, -0.3); const p = phone(L, a, "front"); p.torch(0.8);
      const A = a.userData.arms[0]; const lt = L.bx(0.1, 0.22, 0.06, L.M("#D9443C", { roughness: 0.3 }), 0, -1.0, 0.18, A, 0.02);
      return (t) => { A.rotation.x = -1.2; A.rotation.z = -0.15; a.userData.head.rotation.y = Math.sin(t * 12) * 0.3; L.cam.position.set(-0.15, 1.35, 2.2); L.cam.lookAt(0, 1.1, -0.3); L.cam.fov = 44; }; },
    call: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "talk"); a.position.set(0, 0, -0.3); a.rotation.y = 0.15; const p = phone(L, a, "front");
      return (t) => { a.userData.setMood(t < 0.9 ? "normal" : Math.floor(t * 7) % 2 ? "talk" : "normal"); L.cam.position.set(0.3, 1.35, 2.0); L.cam.lookAt(0, 1.15, -0.3); L.cam.fov = 46; }; },
    call2: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "talk"); a.position.set(0, 0, -0.3); a.rotation.y = -0.3; const p = phone(L, a, "front");
      return (t) => { a.userData.setMood(Math.floor(t * 7) % 2 ? "talk" : "normal"); L.cam.position.set(-0.45, 1.5, 2.0); L.cam.lookAt(0, 1.3, -0.3); L.cam.fov = 40; }; },
    wait: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(-0.45, 0, -0.45); a.rotation.y = 0.5; a.rotation.z = 0.06; const sw = sweat(L, a);
      return (t) => { ARMDOWN(a); sw(t); L.cam.position.set(0.3, 1.4, 2.2); L.cam.lookAt(-0.2, 1.0, -0.4); L.cam.fov = 46; }; },
    sweat: (L) => { const c = liftCar(L, { dark: true }); c.front.visible = false; L.scene.background = new L.THREE.Color("#141820"); const a = ME(L, "worry"); a.position.set(-0.45, 0, -0.45); a.rotation.y = 0.3; const sw = sweat(L, a);
      return (t) => { ARMDOWN(a); sw(t * 1.4); a.userData.arms[1].rotation.x = -0.6 + Math.sin(t * 9) * 0.5; a.userData.arms[1].rotation.z = -0.5; L.cam.position.set(-0.1, 1.5, 1.8); L.cam.lookAt(-0.42, 1.35, -0.45); L.cam.fov = 40; }; },
    open: (L) => { const lb = lobby(L, "G"); const c = liftCar(L, { y: UP }); c.doors(1); const a = ME(L, "worry"); c.G.add(a); a.scale.setScalar(L.HUM); a.position.set(0, 0, -0.2);
      L.bx(1.0, UP, 0.05, L.M("#16181C"), 0, UP / 2, 0.74); const tch = TECH(L); tch.position.set(0.85, 0, 1.5); tch.rotation.y = -0.6; const r = RIDER(L); r.position.set(-1.0, 0, 2.3); r.rotation.y = 0.35; malaBag(L, r, 0);
      return (t) => { const k = eo(lin(t, 0.1, 1.0)); lb.ld(k); tch.userData.arms.forEach((A, i) => { A.rotation.x = -1.3; A.rotation.z = (i ? 1 : -1) * 0.2 * (1 + k); }); a.userData.setMood(k > 0.8 ? "shock" : "worry");
        L.cam.position.set(0.1, 1.35, 4.6); L.cam.lookAt(0, 1.05, 0.6); L.cam.fov = 48; }; },
    gap: (L) => { const lb = lobby(L, "G"); lb.ld(1); const c = liftCar(L, { y: UP }); c.doors(1); const a = ME(L, "worry"); c.G.add(a); a.scale.setScalar(L.HUM); a.position.set(0, 0, 0.1); L.bx(1.0, UP, 0.05, L.M("#16181C"), 0, UP / 2, 0.74);
      L.lamp(0.3, 0.8, 1.6, "#FFFFFF", 2.5, 3);
      return (t) => { ARMDOWN(a); L.cam.position.set(1.1, 0.35, 1.9 - t * 0.1); L.cam.lookAt(0, 0.3, 0.72); L.cam.fov = 44; }; },
    ask: (L) => { const lb = lobby(L, "G"); lb.ld(1); const c = liftCar(L, { y: UP }); c.doors(1); const a = ME(L, "worry"); c.G.add(a); a.scale.setScalar(L.HUM); a.position.set(0, 0, 0.1); L.bx(1.0, UP, 0.05, L.M("#16181C"), 0, UP / 2, 0.74);
      const tch = TECH(L, "talk"); tch.position.set(0.35, 0, 1.45); tch.rotation.y = Math.PI - 0.2;
      return (t) => { ARMDOWN(a); ARMDOWN(tch); tch.userData.setMood(t < 1.2 ? (Math.floor(t * 7) % 2 ? "talk" : "normal") : "normal"); L.cam.position.set(1.0, 2.0, 4.2); L.cam.lookAt(0.1, 1.2, 0.5); L.cam.fov = 42; }; },
    answer: (L) => { const lb = lobby(L, "G"); lb.ld(1); const c = liftCar(L, { y: UP }); c.doors(1); const a = ME(L, "smile"); c.G.add(a); a.scale.setScalar(L.HUM); a.position.set(0, 0, 0.1); L.bx(1.0, UP, 0.05, L.M("#16181C"), 0, UP / 2, 0.74);
      return (t) => { ARMDOWN(a); const A = a.userData.arms[1]; A.rotation.x = -2.3; A.rotation.z = 0.5; a.userData.head.rotation.z = 0.1; L.cam.position.set(-0.05, 1.65, 2.7 - t * 0.12); L.cam.lookAt(0, 1.5, 0.1); L.cam.fov = 40; }; },
    silentT: (L) => { lobby(L, "G"); const tch = TECH(L, "normal"); tch.position.set(0, 0, 1.6); tch.rotation.y = 0;
      return (t) => { ARMDOWN(tch); L.cam.position.set(0, 1.5, 4.0); L.cam.lookAt(0, 1.38, 1.6); L.cam.fov = 38; }; },
    silentR: (L) => { lobby(L, "G"); const r = RIDER(L, "normal"); r.position.set(0, 0, 1.8); malaBag(L, r, 1, true);
      return (t) => { r.userData.arms[1].rotation.x = -0.5; L.cam.position.set(0.1, 1.45, 4.4 - t * 0.08); L.cam.lookAt(0, 1.2, 1.8); L.cam.fov = 40; }; },
    mala: (L) => { lobby(L, "G"); const r = RIDER(L, "normal"); r.position.set(0, 0, 1.8); const g = malaBag(L, r, 1, true);
      return (t) => { r.userData.arms[1].rotation.x = -0.5; g.rotation.z = Math.sin(t * 3) * 0.05; L.cam.position.set(0.9, 0.9, 3.0); L.cam.lookAt(0.4, 0.6, 2.0); L.cam.fov = 36; }; },
    stairsup: (L) => { L.stairs(); L.scene.add(new L.THREE.HemisphereLight("#F2F4F0", "#5A5A54", 0.9)); L.lamp(0.8, 2.6, 0.5, "#FFF6E8", 5, 7); const a = ME(L, "grin"); a.rotation.y = Math.PI; malaBag(L, a, 1);
      return (t) => { const z = -0.1 - t * 1.6; a.position.set(0.75, Math.max(0, (-0.3 - z) / 0.28) * 0.17, z); L.walkPose(a, t * 9, 0.7); L.cam.position.set(-0.9, 1.6 + a.position.y * 0.8, z + 2.6); L.cam.lookAt(0.6, 1.0 + a.position.y, z - 0.6); L.cam.fov = 50; }; },
    compare: (L) => { const lb = lobby(L, "G"); lb.ld(1); const c = liftCar(L, { y: UP }); c.doors(1); L.bx(1.0, UP, 0.05, L.M("#16181C"), 0, UP / 2, 0.74); const a = ME(L, "closed"); a.position.set(0.1, 0, 1.5); a.rotation.y = 0.1;
      const tch = TECH(L); tch.position.set(1.0, 0, 1.9); tch.rotation.y = -0.7; const r = RIDER(L); r.position.set(-0.9, 0, 2.0); r.rotation.y = 0.6; malaBag(L, r, 0);
      return (t) => { ARMDOWN(a); ARMDOWN(tch); const A = a.userData.arms[1]; A.rotation.x = -2.55; A.rotation.z = 0.75; a.userData.head.rotation.x = 0.2; L.cam.position.set(0.1, 1.35, 4.9); L.cam.lookAt(0.05, 1.0, 1.4); L.cam.fov = 44; }; },
    end: (L) => { L.room(); L.scene.add(new L.THREE.HemisphereLight("#FFF2E0", "#3A3430", 0.5)); const a = ME(L, "grin"); a.position.set(0.2, 0, 0.2); a.rotation.y = 0.15; malaBag(L, a, 0, true);
      return (t) => { const A0 = a.userData.arms[0]; A0.rotation.x = -0.6; const w = a.userData.arms[1]; w.rotation.x = 0; w.rotation.z = 2.3 + Math.sin(t * 6) * 0.3; L.cam.position.set(0.3, 1.35, 3.0); L.cam.lookAt(0.2, 1.05, 0.2); L.cam.fov = 46; }; },
  },
  fx: [
    { type: "shake", t: 0.15, a: 10 },
    { type: "wcard", t: 3.0, end: sc(2), tag: "ลิฟต์ค้าง · STUCK", big: "22:00", icon: "🛗", col: "#1F1F24", x: 300, y: 200, w: 480, rot: 3 },
    { type: "bubble", t: 6.5, end: 8.35, text: "📱 พี่ครับ ผมถึงแล้วครับ", x: 560, y: 560, tx: 600, ty: 820, size: 46 },
    { type: "bubble", t: 10.6, end: sc(3), text: "ขั้นได? บ่ล่ะ 😌", x: 470, y: 520, tx: 420, ty: 760, size: 48 },
    { type: "shake", t: 12.49, a: 18 }, { type: "flash", t: 12.47, d: 0.08 },
    { type: "name", t: P(4).s + 0.1, end: 17.85, name: "บักซิกม่าบอย", status: "สายเอาตัวรอด · ขี้คร้านตัวพ่อ 🛋️", y: 1150 },
    { type: "bubble", t: 20.0, end: sc(6), text: "โหมดฮีโร่ 🦸", x: 560, y: 330, tx: 600, ty: 520, size: 54 },
    { type: "wcard", t: P(6).s + 0.1, end: sc(7), tag: "อย่าเฮ็ด · DON'T", lines: ["อย่างัดประตู อย่าปีนออกเอง"], icon: "❌", col: "#1F1F24", x: 60, y: 170, w: 660 },
    rule(1, "ตั้งสติ หายใจช้าๆ", P(7).s + 0.2, sc(8)),
    { type: "bubble", t: 28.8, end: sc(8), text: "เข้า… ออก… 😮‍💨", x: 560, y: 560, tx: 540, ty: 800, size: 50 },
    rule(2, "กดกริ่งฉุกเฉิน / อินเตอร์คอม", P(8).s + 0.2, sc(9)),
    { type: "wcard", t: 33.55, end: sc(9), tag: "บอกเขา · TELL", lines: ["ค้างชั้นไหน · อยู่จักคน", "มีคนเจ็บบ่"], icon: "📢", col: "#2E8C86", x: 60, y: 1060, w: 660 },
    { type: "bubble", t: 33.5, end: sc(9), text: "🔊 นิติ: ค้างชั้นไหนครับ?", x: 540, y: 560, tx: 760, ty: 800, size: 44 },
    rule(3, "เปิดไฟฉายมือถือ", P(9).s + 0.2, sc(10)),
    { type: "wcard", t: 37.55, end: sc(10), tag: "ห้าม · NO FIRE", lines: ["ไฟแช็ก ❌ เปลืองอากาศ"], icon: "🔥", col: "#1F1F24", x: 60, y: 1080, w: 660 },
    rule(4, "ติดต่อไผบ่ได้ โทร", P(10).s + 0.2, sc(11)),
    { type: "wcard", t: 40.6, end: sc(11), tag: "ดับเพลิงกู้ภัย · RESCUE", big: "199", icon: "📞", col: "#D9443C", x: 520, y: 1020, w: 460, rot: 3 },
    { type: "wcard", t: P(11).s + 0.2, end: sc(12), tag: "รอช่าง · WAITING", roll: { n: 40, d: 1.6, suf: " นาที" }, icon: "⏳", col: "#2E8C86", x: 60, y: 170, w: 560 },
    { type: "bubble", t: 44.7, end: sc(12), text: "📱 ไรเดอร์: พี่อยู่ไสครับ 🥲", x: 560, y: 600, tx: 560, ty: 820, size: 44 },
    { type: "flash", t: sc(12), d: 0.1 },
    { type: "wcard", t: 50.0, end: sc(13), tag: "ห่างพื้นชั้น 1 · GAP", big: "1 คืบ", icon: "📏", col: "#F2A23D", x: 300, y: 200, w: 480, rot: 3 },
    { type: "bubble", t: P(13).s + 0.1, end: 53.25, text: "ห้องชั้นไหน?", x: 560, y: 560, tx: 700, ty: 820, size: 54 },
    { type: "bubble", t: 53.35, end: sc(14), text: "ชั้น… สอง 🙂", x: 540, y: 560, tx: 540, ty: 820, size: 58 },
    { type: "bubble", t: 59.1, end: sc(15), text: "❄️ เย็นชืด", x: 560, y: 540, tx: 520, ty: 760, size: 54 },
    { type: "wcard", t: P(15).s + 0.1, end: sc(16), tag: "ขั้นได · STAIRS", big: "30 วิ", icon: "🚶", col: "#2E8C86", x: 60, y: 170, w: 470, rot: -2 },
    { type: "wcard", t: 62.3, end: sc(16), tag: "ลิฟต์ · LIFT", big: "40 นาที", icon: "🛗", col: "#D9443C", x: 500, y: 430, w: 520, rot: 3 },
    { type: "choice", t: P(16).s + 0.6, items: ["🛗 ลิฟต์", "🚶 ขั้นได"], y: 230, xs: [140, 560] },
    { type: "bubble", t: P(16).e + 0.3, end: DUR, text: "📱 แม่: ชั้นสองกะย่างเอาเด้อลูก 😑", x: 540, y: 1180, tx: 540, ty: 1180, size: 42 },
    { type: "black", t: DUR - 0.25, d: 1 },
  ],
  cues: [[0.15, "thud", 0.5], [3.0, "pop", 0.4], [sc(2), "whoosh", 0.4], [6.5, "click", 0.5], [10.6, "pop", 0.4], [12.47, "thud", 0.7], [P(4).s, "whoosh", 0.4], [20.0, "pop", 0.4],
    [sc(6), "whoosh", 0.5], [P(6).s + 0.1, "hit", 0.5], [P(7).s + 0.2, "pop", 0.5], [P(8).s + 0.2, "pop", 0.5], [31.9, "click", 0.6], [33.55, "pop", 0.4], [P(9).s + 0.2, "pop", 0.5], [35.6, "click", 0.5], [37.55, "pop", 0.4],
    [P(10).s + 0.2, "pop", 0.5], [40.6, "pop", 0.5], [P(11).s + 0.2, "pop", 0.5], [44.7, "click", 0.5], [sc(12), "whoosh", 0.5], [50.0, "pop", 0.5], [P(13).s + 0.1, "pop", 0.4], [53.35, "pop", 0.4],
    [59.1, "pop", 0.4], [P(15).s + 0.1, "pop", 0.5], [62.3, "hit", 0.5], [sc(16), "whoosh", 0.4], [P(16).s + 0.6, "pop", 0.5], [P(16).s + 0.9, "pop", 0.5], [P(16).e + 0.3, "click", 0.5]],
};
