// node cardcheck.js ep.js -> checks every wcard/bubble/choice text fits its box and stays out of the subtitle band
const { chromium } = require("playwright");
(async () => { const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto("http://localhost:8765/bs.html"); await p.waitForFunction(() => window.READY, null, { timeout: 60000 }).catch(() => {});
  const r = await p.evaluate(async (ep) => { await document.fonts.ready; const m = (await import("./" + ep + "?v=" + Date.now())).default; const c = document.createElement("canvas").getContext("2d"); const out = [];
    const W = (f, s) => { c.font = f; return c.measureText(s).width; };
    for (const f of m.fx) { if (f.type === "wcard") { const w = f.w || 520, x = f.x ?? 60, y = f.y ?? 170; const lines = f.lines || []; const H2 = 62 + (f.big !== undefined || f.roll ? 130 : 30 + lines.length * 52);
        let big = f.big; if (f.roll) big = f.roll.n.toLocaleString("en-US") + (f.roll.suf || "");
        const need = Math.max(W("600 30px Kanit", (f.icon ? f.icon + "  " : "") + f.tag) + 26, big !== undefined ? W("700 96px Kanit", String(big)) + 28 : 0, ...lines.map((l) => W("600 34px Kanit", l) + 28)) + 24;
        const bad = []; if (need > w) bad.push(`TEXT ${Math.round(need)}>${w}`); if (x < 20 || x + w > 1060) bad.push("X OUT"); if (y + H2 > 1370 && y < 1570) bad.push(`SUB BAND y${y}-${y + H2}`); if (y + H2 > 1650) bad.push("LOW");
        out.push(`${bad.length ? "BAD " : "ok  "}${f.t.toFixed(1)} ${f.tag} | ${big ?? lines.join(" / ")} | need ${Math.round(need)} / w ${w} | y ${y}-${y + H2} ${bad.join(" ")}`); }
      if (f.type === "bubble") { const s = f.size || 46; const w = W(`600 ${s}px Kanit`, f.text) + 64; const bad = f.x - w / 2 < 20 || f.x + w / 2 > 1060; out.push(`${bad ? "BAD " : "ok  "}${f.t.toFixed(1)} bubble "${f.text}" w ${Math.round(w)} x ${Math.round(f.x - w / 2)}..${Math.round(f.x + w / 2)}`); }
      if (f.type === "choice") f.items.forEach((tx, i) => { const w = W("700 44px Kanit", tx) + 70, x = f.xs[i]; out.push(`${x + w > 1060 ? "BAD " : "ok  "}choice "${tx}" ${x}..${Math.round(x + w)}`); }); }
    return out; }, process.argv[2] || "ep.js"); console.log(r.join("\n")); await b.close(); })();
