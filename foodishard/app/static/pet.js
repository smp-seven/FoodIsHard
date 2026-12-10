// A small extra. Everything for it lives in this one file.
// To take it out: delete this file, its <script> line in index.html and "pet.js" in sw.js.
globalThis.FIH_PET_BUILD = "0.38.1"; // this file's version: must match the app's (checked when it opens); set by tools/bump_version.py
(() => {
  const KEY = "fihPet", HOUR = 3600000;
  const load = () => {
    try { const p = JSON.parse(localStorage.getItem(KEY)) || null; if (p && p.kind === "strawberry" && p.name === "Bea") p.name = "Jammy"; return p; } catch { return null; } // renamed
  };
  const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* fine */ } };
  const clamp = (n) => Math.max(0, Math.min(100, n));
  const RATE = { food: 4, fun: 3, clean: 2 }; // points lost per hour
  // Who might come up when you pull: body shape, colours, and whether there are leaves on top
  const VEG = {
    potato: { name: "Spud", what: "a potato", fill: "#d9a865", line: "#b9854a", body: "M30 40c4-22 30-30 50-24s28 22 24 42-14 38-40 40-40-14-38-30 0-18 4-28z" },
    carrot: { name: "Cara", what: "a carrot", fill: "#ef8a2c", line: "#c96a14", leafy: true, body: "M30 30Q62 16 94 30Q90 60 66 102Q62 108 58 102Q34 60 30 30z" },
    beetroot: { name: "Beetrice", what: "a beetroot", fill: "#a3324f", line: "#7a2238", leafy: true, body: "M62 24c22 0 36 16 36 38s-16 34-32 36l-4 10-4-10c-16-2-32-14-32-36s14-38 36-38z" },
    parsnip: { name: "Nip", what: "a parsnip", fill: "#efe0bb", line: "#c9b17e", leafy: true, body: "M32 30Q62 18 92 30Q88 62 65 104Q62 108 59 104Q36 62 32 30z" },
    radish: { name: "Rad", what: "a radish", fill: "#e0465a", line: "#b02d40", leafy: true, body: "M62 26c20 0 34 14 34 32s-14 30-28 34l-6 14-6-14c-14-4-28-16-28-34s14-32 34-32z" },
    strawberry: { name: "Jammy", what: "a strawberry", fill: "#e0384a", line: "#a8202f", leafy: true },
    apple: { name: "Granny", what: "an apple", fill: "#d8453a", line: "#9c2a22", leafy: true },
    banana: { name: "Nana", what: "a banana", fill: "#f2d34a", line: "#b89520" },
    pear: { name: "Pearl", what: "a pear", fill: "#b5cc4e", line: "#7d9128", leafy: true },
    orange: { name: "Jaffa", what: "an orange", fill: "#f39a2a", line: "#c06f10", leafy: true },
  };
  const veg = (p) => VEG[(p && p.kind) || "potato"] || VEG.potato;

  function tick(p) { // catch up on the time away
    const now = Date.now(), questing = p.away ? Math.max(0, Math.min(now, p.away) - p.at) : 0, hrs = (now - p.at - questing) / HOUR; // nothing wears down while it's out on a quest
    if (p.stage === "pet") {
      // when everything ran out (worked out, so it's right even after weeks away); two days after that, Spud leaves
      const rate = (k) => RATE[k] * (p.cls === "knight" && k !== "fun" ? 0.5 : 1); // a knight's sturdy
      const emptyAt = p.emptyAt || p.at + questing + Math.max(...Object.keys(RATE).map((k) => p[k] / rate(k))) * HOUR; // the quest's time doesn't count
      for (const k in RATE) p[k] = clamp(p[k] - rate(k) * hrs);
      if (p.food + p.fun + p.clean === 0) { p.emptyAt = emptyAt; if (now - emptyAt > 48 * HOUR) p.stage = "gone"; }
      else p.emptyAt = 0;
    }
    p.at = now; return p;
  }
  const nightNow = () => { const h = new Date().getHours(); return h >= 22 || h < 7; };
  // asleep at night, unless woken for a bit (an admin testing the pot), or napping on demand (the same)
  const asleep = (p) => Date.now() < ((p && p.napUntil) || 0) || (nightNow() && Date.now() >= ((p && p.wakeUntil) || 0));
  /** Two pixel z's, drifting up: the same at the pot and on the pet's own screen. */
  const zzz = (size) => {
    // a Z: a bar, a diagonal down to the left, a bar
    const z = (x, y, n) => [[0, 0, n], ...Array.from({ length: n - 2 }, (_, i) => [n - 2 - i, i + 1, 1]), [0, n - 1, n]].map(([a, b, w]) => `<rect x="${x + a}" y="${y + b}" width="${w}" height="1"/>`).join("");
    return `<svg class="pet-zzz" viewBox="0 0 10 10" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${z(0, 6, 4)}${z(5, 0, 5)}</svg>`;
  };
  const mood = (p) => { const m = Math.min(p.food, p.fun, p.clean); return m > 55 ? "happy" : m > 20 ? "ok" : "sad"; };

  // ---- Pixel art: each veg is worked out on a 32 x 30 grid, outlined, shaded (lit from the top left) and given a face ----
  const PW = 32, PH = 30, INK = "#2b1d12", BLUSH = "#f08a7a", LEAF = "#6fae63", LEAF2 = "#3f7a44";
  const PAL = {
    potato: { body: "#d9a865", shade: "#b98a4c", light: "#ecc58a", line: "#6b4a26" },
    carrot: { body: "#ef8a2c", shade: "#c96a14", light: "#f7ac5e", line: "#7a3d0a" },
    beetroot: { body: "#a3324f", shade: "#7a2238", light: "#c4566f", line: "#4a1222" },
    parsnip: { body: "#efe0bb", shade: "#d1bd8c", light: "#fbf3dd", line: "#7d6a40" },
    radish: { body: "#e0465a", shade: "#b02d40", light: "#f07484", line: "#5e1520", tip: "#f6eef0" },
    strawberry: { body: "#e0384a", shade: "#b0222f", light: "#f26b78", line: "#5c0f17", seed: "#f6d86b" },
    apple: { body: "#d8453a", shade: "#a92e25", light: "#ec7b6c", line: "#561510" },
    banana: { body: "#f2d34a", shade: "#d1ad26", light: "#f9e88a", line: "#6e5410", tip: "#5a3d1a" },
    pear: { body: "#b5cc4e", shade: "#8fa632", light: "#d3e27e", line: "#3f4c12" },
    orange: { body: "#f39a2a", shade: "#cf7612", light: "#f8bb63", line: "#6b3606" },
  };
  // the colours between the palette's: mix two hex colours
  const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  const rampMemo = new Map();
  const ramp = (k) => {
    if (!rampMemo.has(k)) rampMemo.set(k, { deep: mix(k.shade, k.line, 0.45), mid: mix(k.shade, k.body, 0.5), shine: mix(k.light, "#ffffff", 0.55), rim: mix(k.line, k.shade, 0.55) });
    return rampMemo.get(k);
  };
  function inside(kind, x, y) {
    const X = x + 0.5, Y = y + 0.5;
    if (kind === "carrot" || kind === "parsnip") {
      const top = 9, bottom = kind === "parsnip" ? 29 : 28, sh = kind === "parsnip" ? 11 : 10.5;
      if (Y < top || Y > bottom) return false;
      const t = (Y - top) / (bottom - top), half = Y < top + 3 ? sh * Math.sqrt(1 - ((top + 3 - Y) / 3.2) ** 2) : sh * (1 - t) ** (kind === "parsnip" ? 1.35 : 0.95);
      return Math.abs(X - 16) <= half;
    }
    if (kind === "beetroot" || kind === "radish") {
      const r = kind === "beetroot" ? 9.8 : 8.8, cy = kind === "beetroot" ? 18 : 18.5;
      if ((X - 16) ** 2 + (Y - cy) ** 2 <= r * r) return true;
      return Math.abs(X - 16) <= (Y < cy + r + 2 ? 1.2 : 0.6) && Y > cy && Y < cy + r + 3.5;
    }
    if (kind === "strawberry") { // round shoulders, a rounded point
      if (Y < 9 || Y > 28) return false;
      const half = Y < 13 ? 11 * Math.sqrt(Math.max(0, 1 - ((13 - Y) / 4.4) ** 2)) : 11 * (1 - (Y - 13) / 16) ** 0.65;
      return Math.abs(X - 16) <= half;
    }
    if (kind === "apple") { if (Y < 11 && Math.abs(X - 16) < 2) return false; return (X - 16) ** 2 + ((Y - 18.5) * 1.05) ** 2 <= 100; }
    if (kind === "orange") return (X - 16) ** 2 + (Y - 18.5) ** 2 <= 108;
    if (kind === "pear") {
      if ((X - 16) ** 2 + (Y - 21) ** 2 <= 90 || (X - 16) ** 2 + (Y - 12.5) ** 2 <= 34) return true;
      return Y > 12.5 && Y < 21 && Math.abs(X - 16) <= 5.8 + (9.5 - 5.8) * ((Y - 12.5) / 8.5) ** 1.6;
    }
    if (kind === "banana") { // a smile-shaped curve
      if (X < 3 || X > 29.5) return false;
      const yc = 21 - 0.045 * (X - 16) ** 2, t = 0.9 + 4.6 * Math.sqrt(Math.max(0, 1 - ((X - 16) / 13.5) ** 2));
      return Math.abs(Y - yc) <= t;
    }
    const dx = (X - 16) / 12, dy = (Y - 17 + (X - 16) * 0.08) / 10.6; // potato: a lumpy oval
    return dx * dx + dy * dy <= 1 + 0.06 * Math.sin(X * 0.9);
  }
  const LEAF_ROWS = ["......G.......G....", ".....GgG..G..GgG...", "....GggG.GgG.GggG..", "....GggGGgggGGggG..", ".....GgGGgggGGgG...", "......GGGgggGGG....", "........GgggG......", ".........GgG......."];
  const FACE_Y = { potato: 15, carrot: 12, parsnip: 12, beetroot: 17, radish: 17, strawberry: 13, apple: 16, orange: 16, pear: 18, banana: 18 };
  /** A veg as a grid of colours (null = clear). mood: happy, ok, sad or asleep. */
  function sprite(kind, mood, dirty, cls) {
    const k = PAL[kind] || PAL.potato, g = Array.from({ length: PH }, () => Array(PW).fill(null));
    const ins = (x, y) => x >= 0 && y >= 0 && x < PW && y < PH && inside(kind, x, y);
    // 16-bit shading, lit from the top left: a five-tone ramp, dithered where tones meet, a little shine,
    // and an outline in the veg's own dark colour that softens where the light hits it
    const R = ramp(k), run = (x, y, dx, dy) => { let n = 0; while (ins(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      if (!ins(x, y)) continue;
      if (!ins(x - 1, y) || !ins(x + 1, y) || !ins(x, y - 1) || !ins(x, y + 1)) { g[y][x] = !ins(x - 1, y) || !ins(x, y - 1) ? R.rim : k.line; continue; }
      const toLight = (run(x, y, -1, 0) + run(x, y, 0, -1) + run(x, y, -1, -1)) / 3, toDark = (run(x, y, 1, 0) + run(x, y, 0, 1) + run(x, y, 1, 1)) / 3;
      const t = (toDark - toLight) / (toDark + toLight + 1); // +1 by the lit edge, -1 by the shadowed one
      const shine = toLight >= 1.5 && toLight <= 3 && t > 0.45;
      const steps = [-0.82, -0.55, -0.25, 0.5], band = steps.filter((v) => t > v).length; // 0 deep … 4 light: mostly its own colour
      const near = steps.some((v) => Math.abs(t - v) < 0.05), dith = near && (x + y) % 2 === 0;
      const tone = shine ? 5 : Math.max(0, band - (dith ? 1 : 0));
      g[y][x] = [R.deep, k.shade, R.mid, k.body, k.light, R.shine][tone];
    }
    const put = (x, y, c) => { if (y >= 0 && y < PH && g[y][x] && g[y][x] !== k.line) g[y][x] = c; };
    if (kind === "radish") { // red at the top fading to white at the bottom (dithered where they meet), with a thin white root
      const T = { light: "#fffafb", body: "#f4e9ec", shade: "#ddc9cf", line: "#b8a1a8" };
      for (let y = 24; y < PH; y++) for (let x = 0; x < PW; x++) {
        const c = g[y][x]; if (!c || (y === 24 && (x + y) % 2) || (y === 25 && x % 4 === 1)) continue; // the fade: half, then most, then all white
        g[y][x] = c === k.line ? (y >= 24 ? T.line : c) : c === k.shade || c === R.deep || c === R.mid ? T.shade : c === k.light || c === R.shine ? T.light : T.body;
      }
    }
    if (kind === "potato") [[9, 12], [22, 20], [13, 22], [21, 11]].forEach(([x, y]) => put(x, y, k.shade));
    if (kind === "carrot" || kind === "parsnip") [[11, 19, 3], [17, 21, 3], [14, 24, 2]].forEach(([x, y, n]) => { for (let i = 0; i < n; i++) put(x + i, y, k.shade); });
    const top = (pts, c) => pts.forEach(([x, y]) => { if (y >= 0 && y < PH && (!g[y][x] || g[y][x] === k.line)) g[y][x] = c; });
    if (["carrot", "beetroot", "parsnip", "radish"].includes(kind)) {
      LEAF_ROWS.forEach((row, y) => [...row].forEach((c, x) => { if (c !== "." && !g[y + 1][x + 6]) g[y + 1][x + 6] = c === "g" ? LEAF : LEAF2; }));
      for (let y = LEAF_ROWS.length + 1; y < PH && !ins(16, y); y++) { g[y][15] = LEAF2; g[y][16] = LEAF; g[y][17] = LEAF2; } // no floating leaves: a stalk down to the body
    }
    if (kind === "strawberry") {
      for (let y = 10; y < 27; y++) for (let x = 0; x < PW; x++) if ((x * 3 + y * 5) % 7 === 0 && !(y >= 12 && y <= 19 && x >= 9 && x <= 23)) put(x, y, k.seed); // seeds, not on the face
      top([[10, 9], [11, 8], [12, 9], [13, 8], [14, 9], [15, 8], [16, 7], [16, 8], [17, 8], [18, 9], [19, 8], [20, 9], [21, 8], [22, 9], [15, 6], [16, 6], [16, 5]], LEAF2);
      top([[12, 10], [14, 10], [16, 9], [18, 10], [20, 10], [11, 9], [21, 9]], LEAF);
    }
    if (kind === "apple" || kind === "pear") {
      const sy = kind === "apple" ? 7 : 4;
      top([[16, sy], [16, sy + 1], [16, sy + 2], [17, sy - 1]], "#6b4a26");
      top([[18, sy], [19, sy], [20, sy], [18, sy + 1], [19, sy + 1], [20, sy - 1], [21, sy - 1]], LEAF); top([[17, sy + 1], [21, sy]], LEAF2);
    }
    if (kind === "orange") {
      for (let y = 10; y < 28; y++) for (let x = 0; x < PW; x++) if ((x * 5 + y * 3) % 9 === 0) put(x, y, k.light); // dimpled skin
      top([[16, 7], [16, 8], [17, 6], [18, 6], [19, 6], [18, 7], [19, 7]], LEAF); top([[16, 6], [20, 6]], LEAF2);
    }
    if (kind === "banana") { for (let y = 0; y < PH; y++) for (const x of [3, 4, 28, 29]) put(x, y, k.tip); [[13, 25, 4], [18, 24, 3]].forEach(([x, y, n]) => { for (let i = 0; i < n; i++) put(x + i, y, k.shade); }); }
    if (kind === "apple") [[10, 13], [10, 14], [11, 12]].forEach(([x, y]) => put(x, y, "#fbd3cc"));
    const fy = FACE_Y[kind] || 15;
    if (mood === "none") { /* no face: the corner pet draws its own, smaller */ }
    else if (mood === "asleep") { [11, 12, 19, 20].forEach((x) => put(x, fy + 1, INK)); put(15, fy + 5, INK); put(16, fy + 5, INK); }
    else if (mood === "shocked") { // wide eyes and a little "O": being pushed in the pot
      for (const ex of [10, 19]) for (let dy = -1; dy <= 1; dy++) for (let dx = 0; dx < 3; dx++) put(ex + dx, fy + dy, dx === 1 && dy === 0 ? INK : "#ffffff");
      [[".##.", "#oo#", "#oo#", ".##."]].flat().forEach((row, dy) => [...row].forEach((c, dx) => c !== "." && put(14 + dx, fy + 3 + dy, c === "#" ? INK : "#5a1e22")));
    } else {
      for (const ex of [11, 19]) { put(ex, fy, INK); put(ex + 1, fy, "#ffffff"); put(ex, fy + 1, INK); put(ex + 1, fy + 1, INK); }
      const m = fy + 4;
      if (mood === "happy") { put(13, m, INK); [14, 15, 16, 17].forEach((x) => put(x, m + 1, INK)); put(18, m, INK); [9, 10, 21, 22].forEach((x) => put(x, fy + 3, BLUSH)); }
      else if (mood === "ok") [14, 15, 16, 17].forEach((x) => put(x, m + 1, INK));
      else { [14, 15, 16, 17].forEach((x) => put(x, m, INK)); put(13, m + 1, INK); put(18, m + 1, INK); }
    }
    if (dirty) [[9, 14], [21, 12], [19, 18], [12, 19]].forEach(([x, y]) => [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]].forEach(([a, b]) => put(x + a, y + b, b ? "#5a3d22" : "#7a5634")));
    if (cls) outfit(g, kind, cls, ins, fy);
    return g;
  }
  /** Level 10: what it chose to be. Drawn on top of the veg, on the same pixel grid. */
  const CLASSES = { knight: "Knight", wizard: "Wizard", bard: "Bard", ranger: "Ranger" };
  // Hand-drawn outfit pieces. Lower case: lit by position (light on the left, dark on the right);
  // other letters are fixed colours. "." is see-through.
  const OUTFIT = {
    knight: { // a saucepan helmet, handle out to the side
      wide: ["....oooooooo....", "..oowwssssmmoo..", ".owwsssssssmmdo.", ".owssssssssmmmdo", "osssssssssmmmmdo", "oRRRRRRRRRRRRRRoHHHHHK"],
      narrow: ["...oooooo...", ".oowwssmmoo.", "owwsssssmmdo", "owssssssmmdo", "oRRRRRRRRRRoHHHHK"],
      col: { o: "#3a4047", w: "#eef2f5", s: "#c3cbd2", m: "#9aa3ab", d: "#6d767f", R: "#58616a", H: "#4a3a28", K: "#2e2418" } },
    wizard: { // a pointy hat with stars, tip curled over
      wide: ["..........oo....", ".........oPo....", "........oPPo....", ".......oPPpo....", ".......oPYpo....", "......oPPPppo...", "......oPPPppo...", ".....oPPYPpppo..", ".....oPPPPpYpo..", "..ooBBBBBBBBBoo.", ".oBBBBBBBBBBBBBo", "..oooooooooooo.."],
      narrow: [".......oo...", "......oPo...", ".....oPPo...", ".....oPYo...", "....oPPppo..", "....oPPppo..", "...oPYPppo..", "...oPPPpYpo.", ".ooBBBBBBBoo", "oBBBBBBBBBBo", ".oooooooooo."],
      col: { o: "#2b2140", P: "#7a62cf", p: "#4f3d96", Y: "#f2d34a", B: "#3f3080" } },
    ranger: { // a hood with a peak, open round the face
      wide: [".........oo.........", "........oggo........", "......ooggggoo......", "....ooggggggggoo....", "...oggggggggggggo...", "..oggggggggggggggo..", "..ogggddddddddgggo..", ".oggd..........dggo.",
        ".ogd............dgo.", ".ogd............dgo.", ".ogd............dgo.", ".ogd............dgo.", ".oggd..........dggo.", "..oggd........dggo..", "...ogo........ogo...", "....o..........o...."],
      col: { o: "#1e3318", g: "#4f7d3a", d: "#24401c" }, shade: { g: ["#7bb064", "#5a8d45", "#4f7d3a", "#3d6430"] } },
  };
  function stamp(set, tpl, col, shade, left, top) {
    const w = Math.max(...tpl.map((r) => r.length));
    tpl.forEach((r, dy) => [...r].forEach((c, dx) => {
      if (c === ".") return;
      const ramp = shade && shade[c];
      set(left + dx, top + dy, ramp ? ramp[Math.min(ramp.length - 1, Math.floor((dx / w) * ramp.length + ((dx + dy) % 2 ? 0.25 : 0)))] : col[c] || c);
    }));
  }
  /** A wizard's hat, made to fit: a brim wider than the head, a cone wide enough to hide the top of the head,
   *  tapering to a tip that flops over to one side, with a band and a few stars. */
  function wizardHat(set, ins, fy, kind) {
    const [lo, hi] = kind === "banana" ? [9, 22] : [0, PW - 1]; // a banana's "head" is the middle of the curve, not its two ends
    const span = (y) => { const xs = [...Array(PW).keys()].filter((x) => x >= lo && x <= hi && ins(x, y)); return xs.length ? [xs[0], xs[xs.length - 1]] : null; };
    const brim = fy - 2, base = span(brim) || [10, 21], cx = (base[0] + base[1]) / 2;
    let headTop = 0; while (headTop < PH && !span(headTop)) headTop++;
    const H = Math.max(11, brim - headTop + 6), baseHalf = Math.max(5, (base[1] - base[0]) / 2 - 1);
    const C = { o: "#2b2140", hi: "#8f78e0", lt: "#7a62cf", dk: "#4f3d96", dd: "#3f3080", star: "#f2d34a", band: "#c9a227" };
    for (let i = 1; i <= H; i++) { // i rows above the brim
      const y = brim - i; if (y < 0) break;
      const f = i / H, bend = f > 0.72 ? Math.round((f - 0.72) * 14) : 0; // the tip flops to the right
      let half = Math.max(0.5, baseHalf * Math.pow(1 - f, 0.8));
      const head = span(y); if (head) half = Math.max(half, Math.max(cx - head[0], head[1] - cx) + 1); // always cover the head
      const L = Math.round(cx - half) + bend, R = Math.round(cx + half) + bend;
      for (let x = L; x <= R; x++) {
        const t = (x - L) / Math.max(1, R - L);
        set(x, y, x === L || x === R ? C.o : i === 1 || i === 2 ? (i === 1 ? C.band : C.dd) : t < 0.2 && (x + y) % 2 ? C.hi : t < 0.55 ? C.lt : t < 0.7 && (x + y) % 2 ? C.lt : C.dk);
      }
      if (i === H || y === 0) set(Math.round(cx) + bend + 1, Math.max(0, y), C.star); // a star on the tip
    }
    [[0.35, -0.4], [0.6, 0.3], [0.8, -0.1]].forEach(([f, dx]) => { const i = Math.round(f * H), y = brim - i; if (y > 0 && i > 2) set(Math.round(cx + dx * baseHalf * (1 - f)) + (f > 0.72 ? Math.round((f - 0.72) * 14) : 0), y, C.star); });
    const bl = Math.round(cx - baseHalf - 3), br = Math.round(cx + baseHalf + 3); // the brim
    for (let x = bl; x <= br; x++) { set(x, brim, x === bl || x === br ? C.o : x < cx ? C.lt : C.dk); set(x, brim + 1, x === bl || x === br ? null : C.o); }
    set(bl, brim + 1, null); set(br, brim + 1, null);
  }
  function outfit(g, kind, cls, ins, fy) {
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < PW && y < PH) g[y][x] = c; };
    // how wide the head is just above the eyes decides the size of hat
    const xs = [...Array(PW).keys()].filter((x) => ins(x, fy - 2)), wide = xs.length >= 15;
    if (cls === "wizard") { wizardHat(set, ins, fy, kind); return; }
    if (cls === "knight") {
      const o = OUTFIT[cls], tpl = [...(wide ? o.wide : o.narrow)], w = tpl[0].length, rim = fy - 2 + (cls === "wizard" ? 1 : 0); // the rim sits just above the eyes
      let left = 16 - Math.floor(w / 2);
      if (cls === "knight") {
        // a tall head gets a taller helmet, so the whole top is covered…
        let top = 0; while (top < PH && !ins(16, top)) top++;
        while (rim - (tpl.length - 1) > top - 1 && tpl.length < 10) tpl.splice(3, 0, tpl[3]);
        // …and the broad round ones (potato, beetroot) a wider one, so nothing pokes out at the sides
        let lo = PW, hi = -1;
        if (["potato", "beetroot"].includes(kind))
        for (let y = Math.max(0, rim - (tpl.length - 1)); y <= rim; y++) for (let x = 0; x < PW; x++) if (ins(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
        const need = hi >= 0 ? hi - lo + 3 : 0;
        let width = w; while (width < need) { for (let i = 0; i < tpl.length; i++) tpl[i] = tpl[i].slice(0, 6) + tpl[i][6] + tpl[i].slice(6); width++; }
        if (hi >= 0) left = Math.round((lo + hi) / 2) - Math.floor(width / 2);
      }
      stamp(set, tpl, o.col, null, left, rim - (tpl.length - 1));
    } else if (cls === "ranger") {
      const o = OUTFIT.ranger, tpl = [...o.wide];
      let left = 6, top = fy - 8;
      if (["potato", "beetroot", "pear", "orange"].includes(kind)) {
        let headTop = 0; while (headTop < PH && ![...Array(PW).keys()].some((x) => ins(x, headTop))) headTop++;
        while (top > headTop - 2 && tpl.length < 24) { tpl.splice(5, 0, tpl[5]); top--; } // taller cap over a tall head
        let lo = PW, hi = -1;
        for (let y = Math.max(0, top); y < top + tpl.length; y++) for (let x = 0; x < PW; x++) if (ins(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
        let width = tpl[0].length; while (width < hi - lo + 3) { for (let i = 0; i < tpl.length; i++) tpl[i] = tpl[i].slice(0, 10) + tpl[i][10] + tpl[i].slice(10); width++; } // wider round a broad one
        left = Math.round((lo + hi) / 2) - Math.floor(width / 2);
      }
      stamp(set, tpl, o.col, o.shade, left, top);
    } else if (cls === "bard") { // a lute held out at its side, neck up and away from the face
      const L = ["..###..", ".#ooo#.", "#ooooo#", "#oo*oo#", "#ooooo#", ".#####."], top = Math.min(fy + 6, PH - L.length), left = 22;
      L.forEach((r, dy) => [...r].forEach((c, dx) => c !== "." && set(left + dx, top + dy, c === "#" ? "#5a3a1a" : c === "*" ? "#3a2410" : "#e3b06a")));
      for (let i = 1; i <= 5; i++) { set(left + 3 + i, top - i, "#7d5127"); set(left + 4 + i, top - i, "#5a3a1a"); }
      set(left + 9, top - 6, "#3a2410"); set(left + 8, top - 6, "#3a2410");
      }
  }
  /** Before the pet: a sprout in a mound of soil. Each tug pulls it up a little; on the second the veg shows. */
  // Fruit that grows on trees: once you've found out it's one, it's a little tree you shake, not something you pull up
  const TREES = new Set(["apple", "pear", "orange", "banana"]);
  function eggGrid(pulls, kind) {
    const g = Array.from({ length: PH }, () => Array(PW).fill(null)), k = PAL[kind] || PAL.potato, up = pulls * 2;
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < PW && y < PH) g[y][x] = c; };
    if (pulls > 0 && TREES.has(kind)) return treeGrid(g, set, pulls, kind, k);
    for (let y = 8 - up; y < 23 - up; y++) set(16, y, LEAF2); // stem
    [[12, 12], [13, 11], [14, 12], [13, 12], [12, 13], [14, 13], [15, 13], [19, 9], [18, 10], [17, 10], [19, 10], [20, 10], [18, 11], [19, 11], [12, 16], [13, 16], [14, 16], [15, 17], [13, 17], [14, 17], [18, 15], [19, 15], [20, 14], [17, 16], [18, 16], [19, 16]]
      .forEach(([x, y]) => set(x, y - up, LEAF));
    if (pulls > 1) for (let y = 19; y < 24; y++) for (let x = 11; x < 22; x++) if ((x - 16) ** 2 / 30 + (y - 22) ** 2 / 9 <= 1) set(x, y - up + 2, y === 19 || x === 11 || x === 21 ? k.line : k.body);
    for (let y = 21; y < PH; y++) for (let x = 0; x < PW; x++) { // the mound
      const top = 21 + Math.abs(x - 16) ** 1.6 / 9;
      if (y >= top && x > 1 && x < 30) set(x, y, y < top + 1 ? "#5e4329" : (x * 7 + y * 3) % 11 === 0 ? "#5e4329" : "#7a5a3a");
    }
    return g;
  }
  function pixelSvg(g, w, shadow) {
    let r = shadow ? `<ellipse cx="16" cy="29.4" rx="10" ry="1.1" fill="rgba(0,0,0,.15)"/>` : "";
    g.forEach((row, y) => { for (let x = 0; x < PW;) { const c = row[x]; if (!c) { x++; continue; } let n = 1; while (x + n < PW && row[x + n] === c) n++; r += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`; x += n; } });
    return `<svg viewBox="0 0 ${PW} ${PH}" width="${w}" height="${Math.round(w * PH / PW)}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
  }
  function spud(p, anim) {
    const sleeping = asleep(p), kind = (p && p.kind) || "potato";
    return `<div class="pet-spud ${anim || ""} ${sleeping ? "zzz" : ""}">${pixelSvg(sprite(kind, sleeping ? "asleep" : mood(p), p.clean < 40, p.cls), 150, true)}${sleeping ? zzz(36) : ""}</div>`;
  }
  /** A little fruit tree on its mound: trunk, a round dithered canopy, and the fruit hanging lower with each shake. */
  function treeGrid(g, set, pulls, kind, k) {
    for (let y = 21; y < PH; y++) for (let x = 0; x < PW; x++) { const top = 21 + Math.abs(x - 16) ** 1.6 / 9; if (y >= top && x > 1 && x < 30) set(x, y, y < top + 1 ? "#5e4329" : (x * 7 + y * 3) % 11 === 0 ? "#5e4329" : "#7a5a3a"); }
    for (let y = 11; y < 22; y++) { set(15, y, "#7a5634"); set(16, y, "#5a3d22"); } // the trunk
    set(14, 20, "#7a5634"); set(17, 20, "#5a3d22"); // a little flare at the bottom
    for (let y = 1; y < 15; y++) for (let x = 4; x < 29; x++) { // the canopy: clumps of leaves, lit from the top left like the pets
      const d = ((x + 0.5 - 16) / 11.5) ** 2 + ((y + 0.5 - 7.5) / 6.8) ** 2; if (d > 1) continue;
      const lit = (x - 16) + (y - 7) * 1.4, clump = ((x * 5 + y * 7) % 9 === 0) || ((x * 3 + y * 11) % 13 === 0);
      set(x, y, d > 0.84 ? "#2f5a2f" : clump ? (lit < 0 ? "#8cc47c" : "#2f5a2f") : lit < -8 ? "#8cc47c" : lit < 4 ? LEAF : LEAF2);
    }
    const fruit = (fx, fy, r) => { // a round fruit, shaded, hanging from a stalk
      if (kind === "banana") { [[0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [-1, 3]].concat(r > 1 ? [[2, 1], [2, 2], [1, 3], [0, 4], [-2, 2], [-2, 3]] : []).forEach(([a, b]) => set(fx + a, fy + b, b === 0 ? k.line : a > 0 ? k.shade : k.body)); return; }
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const e = a * a + b * b; if (e > r * r + r) continue; set(fx + a, fy + b, e > r * r - 1 ? k.line : a < 0 && b < 0 ? k.light : a > 0 && b > 0 ? k.shade : k.body); }
    };
    fruit(9, 10, 1); fruit(23, 6, 1); // a couple more up in the branches
    const fx = 20, fy = pulls > 1 ? 16 : 14; // the one: hanging lower and bigger after another shake
    for (let y = 11; y < fy - (pulls > 1 ? 3 : 2); y++) set(fx, y, "#5a3d22"); // its stalk
    fruit(fx, fy, pulls > 1 ? 3 : 2);
    return g;
  }
  const egg = (pulls, kind) => `<div class="pet-spud egg ${pulls ? (TREES.has(kind) ? "shake" : "tug") : ""}">${pixelSvg(eggGrid(pulls, kind), 150, false)}</div>`;
  // For other little extras (the communal pot): draw a veg, and see or let go of the current one
  globalThis.FIHPet = {
    svg: (kind, mood, w, dirty, cls) => pixelSvg(sprite(kind, mood || "happy", !!dirty, cls), w || 64, false),
    current: () => {
      const p = load(); if (!p || p.stage !== "pet") return null; tick(p);
      return { away: !!p.away, name: p.name, kind: p.kind || "potato", mood: asleep(p) ? "asleep" : mood(p), dirty: p.clean < 40, stuffed: Date.now() - (p.stuffedAt || 0) < HOUR, food: p.food, cls: p.cls || "", level: level(p), title: titled(p), days: Math.floor((Date.now() - p.born) / (24 * HOUR)) };
    },
    // for an admin testing the pot: put the pet straight into a state
    test: (what) => {
      if (typeof app === "undefined" || !app.staging) return; // test version only
      const p = load(); if (!p || p.stage !== "pet") return; tick(p); const now = Date.now();
      // one state at a time: start from a healthy, wide-awake young pet (for ten minutes, so testing at night isn't all naps), then add the one asked for
      if (what === "level10") { p.xp = xpFor(10); delete p.cls; return save(p); } // ready to choose a class
      const set = { sleepy: { napUntil: now + 10 * 60000 }, hungry: { food: 15 }, stuffed: { food: 100, stuffedAt: now }, mucky: { clean: 20 }, old: { born: now - 16 * 24 * HOUR }, reset: {} }[what];
      if (set) save(Object.assign(p, { food: 80, fun: 80, clean: 90, stuffedAt: 0, born: now, napUntil: 0, wakeUntil: now + 10 * 60000 }, set));
    },
    zzz, miniGrid,
    /** Everyone's pets were reset at this time (from the server): clear this phone's pet and past pets from before it,
     *  so the pet (and the plot) are undiscovered again. Nothing else on the phone is touched. */
    reset: (at) => {
      if (!at) return;
      let seen = 0; try { seen = +localStorage.getItem("fihPetReset") || 0; } catch { /* fine */ }
      if (seen >= at) return;
      const p = load(), born = p ? (p.stage === "egg" ? p.at : p.born) || 0 : 0;
      if (p && born < at) { try { localStorage.removeItem(KEY); } catch { /* fine */ } }
      try {
        localStorage.setItem(PAST_KEY, JSON.stringify(pastPets().filter((x) => x.at >= at)));
        localStorage.removeItem("fihRetroKey"); // Retro mode is earned again (anyone who's used it keeps it)
        localStorage.setItem("fihPetReset", String(at));
      } catch { /* fine */ }
      for (const sel of ["#petMini", "#petBox"]) { const el = document.querySelector(sel); if (el) el.remove(); }
    },
    /** Has this phone ever hatched a pet? (Lost and replanted ones count.) The plot stays hidden until then. */
    found: () => { const p = load(); return (!!p && (p.stage === "pet" || p.stage === "gone")) || pastPets().length > 0; },
    /** A quest started (or found to be running) somewhere: the pet's away until then. 0: it's home. */
    setAway: (until) => {
      const p = load(); if (!p || p.stage !== "pet") return; tick(p); p.away = until || 0; if (!until) catchUp(p); save(p);
      const m = document.querySelector("#petMini");
      if (until && until <= Date.now()) { if (m) m.remove(); checkBack(); } // already back: say so in the corner straight away
      else if (until) { if (m) m.remove(); setTimeout(checkBack, until - Date.now() + 500); } // and again the moment it's due home
      else if (p.mini) setMini(true);
    },
    kinds: () => Object.keys(VEG), classes: () => ({ ...CLASSES }),
    /** Hop into the corner with a "!" that does something else when tapped (unless something's already showing). */
    notify: (onTap) => { const p = load(); if (!p || p.stage !== "pet" || document.querySelector("#petBox") || document.querySelector("#petMini.news")) return false; setMini(true, { news: true, onTap }); return true; },
    /** The admin sandbox: set the pet up exactly (kind, class, level, age), or start again from an egg / hatch one now. */
    sandbox: (o) => {
      if (typeof app === "undefined" || !app.staging) return; // test version only
      const now = Date.now();
      if (o.egg) { save({ stage: "egg", cracks: 0, at: now }); return; }
      const p = load() || {}; tick(p);
      const kind = VEG[o.kind] ? o.kind : p.kind || "potato";
      Object.assign(p, { stage: "pet", kind, name: VEG[kind].name, at: now, food: p.stage === "pet" ? p.food : 80, fun: p.stage === "pet" ? p.fun : 80, clean: p.stage === "pet" ? p.clean : 90,
        born: now - Math.max(0, +o.days || 0) * 24 * HOUR, xp: xpFor(Math.max(1, Math.min(LEVEL_TOP, +o.level || 1))), xpDay: "", cookDay: "", wakeUntil: now + 10 * 60000, napUntil: 0 });
      if (CLASSES[o.cls]) p.cls = o.cls; else delete p.cls;
      save(p); const m = document.querySelector("#petMini"); if (m) setMini(true);
    },
    /** You got to the end of a recipe: a pet that's out watches you cook, and goes up a level (once a day). */
    cooked: (recipe, { byHousehold = false } = {}) => {
      const p = load(); if (!p || p.stage !== "pet") return; tick(p);
      const day = new Date().toDateString(); if (p.cookDay === day) return; // one level a day, whoever cooked
      if (p.away) { if (!p.missed || p.missed.day !== day) { p.missed = { day, recipe: recipe || "" }; save(p); } return; } // out on a quest: the level waits until it's home
      p.cookDay = day; count(p, "meals");
      const what = recipe ? ` ${recipe.toLowerCase()}` : "", g = gain(p, "cook");
      if (g && g.up) p.news = byHousehold ? `${p.name} smelled${what || " dinner"} cooking at home. Level up! Now level ${g.after.level}.` : `${p.name} watched you cook${what}. Level up! Now level ${g.after.level}.`;
      save(p); showXp(g);
    },
    /** Something done in the app (the pot, the plot, the shopping, a quest): a little experience, once a day for each. */
    xp: (what) => { const p = load(); if (!p || p.stage !== "pet") return null; tick(p); const g = gain(p, what); if (!g) return null; if (g.up) p.news = `${p.name} grew. Level up! Now level ${g.after.level}.`; save(p); showXp(g); return { amount: g.amount, up: g.up, level: g.after.level, name: p.name }; },
    feed: (n) => { const p = load(); if (!p || p.stage !== "pet") return 0; tick(p); const was = p.food; p.food = clamp(p.food + (p.cls === "ranger" ? n / 2 : n)); /* a ranger nibbles */ count(p, "snacks"); const g = topUp(p, "food", p.food - was); save(p); showXp(g); return p.food; }, // a handful from the pot
    lose: (how) => { const p = load(); if (p && p.stage === "pet") { remember(p, how || "plain"); save({ stage: "egg", cracks: 0, mini: false, at: Date.now() }); } const m = document.querySelector("#petMini"); if (m) m.remove(); },
  };

  // ---- stats: what it's done, its level, and the pets that came before (all on this phone) ----
  const PAST_KEY = "fihPets";
  const count = (p, k) => { p.n = p.n || {}; p.n[k] = (p.n[k] || 0) + 1; };
  // ---- experience: doing things in the app. Each kind of thing counts once a day, so adding and taking away can't farm it ----
  const XP = { cook: 50, pot: 15, plant: 5, water: 5, harvest: 20, shop: 20, quest: 10, food: 10, fun: 10, clean: 10, battle: 40 };
  const WEEKLY = new Set(["battle"]); // these count once a week, not once a day
  const weekNow = () => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toDateString(); };
  const LEVEL_TOP = 100; // the server believes up to here
  const toNext = (L) => 100 + 5 * (L - 1); // each level takes a little longer than the last
  const xpFor = (L) => { let t = 0; for (let l = 1; l < L; l++) t += toNext(l); return t; }; // all the experience it takes to reach level L
  const xpOf = (p) => (typeof p.xp === "number" ? p.xp : xpFor(1 + ((p.n && p.n.meals) || 0))); // a pet from before: a level per meal, as it was
  const progress = (p) => { let L = 1, x = xpOf(p); while (L < LEVEL_TOP && x >= toNext(L)) { x -= toNext(L); L++; } return { level: L, into: x, need: toNext(L) }; };
  const level = (p) => progress(p).level;
  /** Today's tally on this phone: what's counted already, and how much each bar's been topped up. */
  const today = (p) => { const d = new Date().toDateString(); if (p.xpDay !== d) { p.xpDay = d; p.xpGot = {}; p.topped = {}; } return p; };
  /** Add experience for something done (once a day for each kind). Returns what changed, for the little bar, or null. */
  function gain(p, what, amount) {
    today(p);
    if (amount == null) {
      if (!XP[what]) return null;
      if (WEEKLY.has(what)) { const w = weekNow(); if (p.xpWeek !== w) { p.xpWeek = w; p.xpWeekGot = {}; } if (p.xpWeekGot[what]) return null; p.xpWeekGot[what] = 1; }
      else { if (p.xpGot[what]) return null; p.xpGot[what] = 1; }
      amount = XP[what];
    }
    const before = progress(p); p.xp = xpOf(p) + amount; const after = progress(p);
    return { before, after, amount, up: after.level > before.level };
  }
  /** A bar went up: once a bar's been topped up by a full 100 in a day (in as many goes as it takes), that's worth a little. */
  function topUp(p, k, by) { if (!(by > 0)) return null; today(p); p.topped[k] = (p.topped[k] || 0) + by; return p.topped[k] >= 100 ? gain(p, k) : null; }
  const pastPets = () => { try { return JSON.parse(localStorage.getItem(PAST_KEY)) || []; } catch { return []; } };
  /** Keep a pet in the family history when it goes: into the pot (and how), replanted, or off to its nan's. */
  function remember(p, how) {
    const list = [{ name: titled(p), kind: p.kind || "potato", days: Math.floor((Date.now() - p.born) / (24 * HOUR)), level: level(p), how, at: Date.now() }, ...pastPets()].slice(0, 30);
    try { localStorage.setItem(PAST_KEY, JSON.stringify(list)); } catch { /* fine */ }
  }
  /** Where the pet was: a little signpost pointing off on the quest (with its pack dropped by it, once it's home). */
  function signpost(back) {
    const rows = ["..............", "..oooooooooo..", "..oyyyyyyyyyo.", "..oyykkkkyyyyo", "..oyyyyyyyyyo.", "..oooooooooo..", "......ob......", "......ob......", "......ob......", "......ob......", "......ob......",
      back ? "..ggg.ob......" : "......ob......", back ? ".gGGGgob......" : "......ob......", back ? ".gGGGgob......" : "......ob......", "dddddddddddddd"];
    const col = { o: "#5a3a1a", y: "#d9a865", k: "#5a3a1a", b: "#8a5a2b", d: "#7a5634", g: "#3f6a33", G: "#6fae63" };
    return `<svg viewBox="0 0 14 15" width="84" height="90" shape-rendering="crispEdges" aria-hidden="true">${rows.flatMap((r, y) => [...r].map((c, x) => c === "." ? "" : `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[c]}"/>`)).join("")}</svg>`;
  }
  /** Home from a quest: a meal cooked while it was away still counts (once for that day). */
  function catchUp(p) {
    const m = p.missed; if (!m) return; delete p.missed;
    if (p.cookDay === m.day) return;
    p.cookDay = m.day; count(p, "meals"); const g = gain(p, "cook", XP.cook);
    p.news = `While ${p.name} was away, someone cooked${m.recipe ? ` ${m.recipe.toLowerCase()}` : " dinner"}.${g.up ? ` Level up! Now level ${g.after.level}.` : ""}`;
  }
  const titled = (p) => (p.cls && CLASSES[p.cls] ? `${p.name} the ${CLASSES[p.cls]}` : p.name);
  const WAYS = [["plain", "pushed"], ["sleepy", "tired"], ["hungry", "hungry"], ["stuffed", "stuffed"], ["old", "old"], ["mucky", "dirty"]];
  const WENT = { plain: "fell in the pot", sleepy: "fell in the pot, too sleepy to dodge", hungry: "leaned into the pot too far", stuffed: "fell in the pot, too full to dodge",
    old: "fell in the pot, not as quick as it was", mucky: "had a bath in the pot", replanted: "was replanted", nan: "went to stay with its nan" };
  function statsView(p) {
    const n = p.n || {}, past = pastPets();
    // which ways into the pot you've managed: the server knows (across phones); before it's been asked, what this phone remembers
    const used = (typeof app !== "undefined" && app.pot && app.pot.petUsed) || past.map((x) => x.how);
    const stat = (label, v) => `<div class="pet-stat"><b>${v}</b><span>${label}</span></div>`;
    return `<div class="pet-stats">
      <div class="pet-stat-row">${stat("Level", level(p))}${stat("Meals", n.meals || 0)}${stat("Fed", n.fed || 0)}${stat("Played", n.played || 0)}${stat("Washed", n.washed || 0)}${stat("Snacks", n.snacks || 0)}${n.quests ? stat("Quests", n.quests) : ""}</div>
      <p class="pet-h">Ways into the pot</p>
      <div class="pet-ways">${WAYS.map(([w, word]) => used.includes(w) ? `<span class="on">${word}</span>` : `<span>?</span>`).join("")}</div>
      ${past.length ? `<p class="pet-h">Past pets</p><div class="pet-past">${past.slice(0, 6).map((x) => `<div><b>${esc2(x.name)}</b> <span>(${x.days} day${x.days === 1 ? "" : "s"}, level ${x.level || 1})</span> ${WENT[x.how] || WENT.plain}.</div>`).join("")}</div>` : ""}
      <div class="pet-btns"><button class="btn sm" data-pet="back">Back</button></div></div>`;
  }
  const esc2 = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const xpBar = (p) => { const g = progress(p); return `<div class="pet-bar pet-xp"><span>XP</span><i><b style="width:${g.level >= LEVEL_TOP ? 100 : Math.round((g.into / g.need) * 100)}%;background:#6a7fd8"></b></i><em>${g.level >= LEVEL_TOP ? "Max" : `${g.into}/${g.need}`}</em></div>`; };
  const bar = (label, v) => `<div class="pet-bar"><span>${label}</span><i><b style="width:${Math.round(v)}%;background:${v > 55 ? "#5b9a6b" : v > 20 ? "#e0a93b" : "#d4573b"}"></b></i></div>`;
  const ageText = (p) => { const d = Math.floor((Date.now() - p.born) / (24 * HOUR)); return d < 1 ? "Brand new" : `${d} day${d === 1 ? "" : "s"} old`; };
  function tonight() {
    try { const days = planFor(app.weekStart), i = (new Date().getDay() + 6) % 7, r = days[i] && app.byId[days[i].recipe]; return r ? r.name.toLowerCase() : ""; } catch { return ""; }
  }

  let say = "", anim = "", replant = false, stats = false, choosing = "", questBusy = false, xpNow = null; // xpNow: experience just gained (the bar fills from where it was)
  function draw() {
    const box = document.querySelector("#petBox"); if (!box) return;
    const p = tick(load() || { stage: "egg", cracks: 0, at: Date.now() }); save(p);
    let body;
    if (p.stage === "egg") body = `${egg(p.cracks, p.kind)}<p class="pet-say">${esc2(say || "Something's growing here. Give it a pull?")}</p>`;
    else if (p.stage === "gone") body = `<div class="pet-note">Dear you,<br>Nobody fed me for ages so I've gone to stay with my nan. She does a lovely roast. Don't worry about me.<br>— ${p.name} x</div>
      <div class="pet-btns"><button class="btn" data-pet="restart">Find a new egg</button></div>`;
    else {
      const sleeping = asleep(p);
      if (p.news && !say) { say = p.news; anim = "bounce"; } // news from the kitchen
      if (p.away) { // out on a quest: its spot's empty
        const back = Date.now() >= p.away, when = new Date(p.away).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
        box.querySelector(".pet-body").innerHTML = `<div class="pet-away">${signpost(back)}</div><p class="pet-name"><b>${titled(p)}</b></p>
          <p class="pet-say">${esc2(say || (back ? `${p.name}'s back, with something in its pack!` : `Off on a quest. Back around ${when}.`))}</p>
          ${back ? `<div class="pet-btns"><button class="btn sm primary" data-pet="collect">See what it found</button></div>` : ""}`;
        anim = ""; say = ""; return;
      }
      const Q = globalThis.FIHQuest, pend = Q && Q.pending();
      const pendHtml = pend ? `<div class="pet-choose"><p><b>${pend.name(pend.seed)} seed</b>, but your seed tin's full. Swap it for:</p><div class="pet-btns">${pend.tin.map((id) => `<button class="btn sm" data-pet="swap:${id}">${pend.name(id)}</button>`).join("")}<button class="btn sm" data-pet="toss">Throw it in the pot</button></div></div>` : "";
      if (stats) body = `<p class="pet-name"><b>${titled(p)}</b> · <span class="muted">${ageText(p)}</span></p>${statsView(p)}`;
      else body = `${spud(p, anim)}<p class="pet-name"><b>${titled(p)}</b> · <span class="muted">Level ${level(p)} · ${ageText(p)}</span></p>
        ${level(p) >= 10 && !p.cls ? (choosing ? `<div class="pet-choose"><p>${p.name} the ${CLASSES[choosing]}? This is for good.</p><div class="pet-btns"><button class="btn sm" data-pet="cls-back">Not yet</button><button class="btn sm primary" data-pet="cls-yes">Yes</button></div></div>`
          : `<div class="pet-choose"><p><b>Level 10!</b> What will ${p.name} become?</p><div class="pet-btns">${Object.entries(CLASSES).map(([k, v]) => `<button class="btn sm" data-pet="cls-${k}">${v}</button>`).join("")}</div></div>`) : ""}
        ${pendHtml}<p class="pet-say">${esc2(say || (sleeping ? "Zzz… (it's bedtime)" : mood(p) === "happy" ? "Living its best life." : mood(p) === "ok" ? "Doing alright." : "Looking a bit sorry for itself."))}</p>
        ${bar("Fed", p.food)}${bar("Fun", p.fun)}${bar("Clean", p.clean)}${xpBar(p)}
        ${replant ? `<div class="pet-btns"><button class="btn sm" data-pet="keep">No, keep him</button><button class="btn sm primary" data-pet="restart">Yes, replant</button></div>`
          : `<div class="pet-btns"><button class="btn sm" data-pet="feed">Feed</button><button class="btn sm" data-pet="play">Play</button><button class="btn sm" data-pet="wash">Wash</button></div>
            ${level(p) >= 10 && !sleeping ? `<div class="pet-btns"><button class="btn sm" data-pet="quest">Send on a quest</button></div>` : ""}
            <button class="pet-link" data-pet="stats">Stats</button>`}`;
    }
    box.querySelector(".pet-body").innerHTML = body; anim = ""; say = "";
    const xb = box.querySelector(".pet-xp b"); // fill up from where it was
    if (xb && xpNow) { const now = xb.style.width; xb.style.transition = "none"; xb.style.width = `${xpNow.up ? 0 : Math.round((xpNow.before.into / xpNow.before.need) * 100)}%`; void xb.offsetWidth; xb.style.transition = ""; xb.style.width = now; }
    xpNow = null;
    if (p.news) { delete p.news; save(p); }
  }
  function act(what) {
    const p = tick(load()); if (!p) return;
    if (what === "egg" && p.stage === "egg") {
      p.cracks++;
      if (!p.kind) { const ks = Object.keys(VEG); p.kind = ks[Math.floor(Math.random() * ks.length)]; } // decided on the first pull
      const tree = TREES.has(p.kind);
      if (p.cracks >= 3) { const v = veg(p); Object.assign(p, { stage: "pet", name: v.name, born: Date.now(), food: 70, fun: 70, clean: 90 }); say = tree ? `Thunk! Down drops ${v.what}! Say hello to ${v.name}.` : `Pop! It's ${v.what}! Say hello to ${v.name}.`; anim = "pop"; }
      else say = tree ? (p.cracks === 1 ? "It won't come up… it's a little tree! Give it a shake." : "It's wobbling… one more shake!") : p.cracks === 1 ? "It's stuck fast. Pull harder!" : "Nearly… one more!";
    } else if (what === "restart") { if (p.stage === "pet" || p.stage === "gone") remember(p, p.stage === "gone" ? "nan" : "replanted"); replant = false; save({ stage: "egg", cracks: 0, mini: p.mini, at: Date.now() }); return draw(); }
    else if (what === "stats" || what === "back") { stats = what === "stats"; return draw(); }
    else if (what === "toss" || what.startsWith("swap:")) { // a find that didn't fit in the tin
      const Q = globalThis.FIHQuest, pend = Q && Q.pending(); if (!pend) return draw();
      Q.resolve(pend.seed, what === "toss" ? null : what.slice(5)).then(() => { say = what === "toss" ? "Into the pot it goes." : `Swapped. The ${pend.name(what.slice(5)).toLowerCase()} seed went in the pot.`; draw(); }).catch((err) => { say = err.message; draw(); });
      return;
    }
    else if (what === "quest" || what === "collect") { // off it goes, or home it comes (the server keeps the time and decides the find)
      const Q = globalThis.FIHQuest; if (!Q || questBusy) return; // one tap at a time
      questBusy = true;
      (what === "quest" ? Q.start(level(p), p.cls || "") : Q.collect()).then((r) => {
        const q = tick(load());
        if (what === "quest") { q.away = r.until; say = `Off ${q.name} goes. Back in about eight hours.`; const m = document.querySelector("#petMini"); if (m) m.remove(); }
        else { q.away = 0; catchUp(q); xpNow = gain(q, "quest"); if (xpNow && xpNow.up && !q.news) q.news = `Level up! Now level ${xpNow.after.level}.`; say = r.say + (q.news ? ` ${q.news}` : ""); delete q.news; anim = "pop"; count(q, "quests"); }
        save(q); draw();
      }).catch((err) => {
        if (/Not out on a quest/.test(err.message)) { const q = tick(load()); q.away = 0; catchUp(q); save(q); say = `${q.name}'s home.`; } // collected on another phone, or the answer got lost: home anyway
        else say = err.message;
        draw();
      }).finally(() => { questBusy = false; });
      return;
    }
    else if (what.startsWith("cls-")) { // choosing a class at level 10: pick, then confirm
      const c = what.slice(4);
      if (c === "back") choosing = "";
      else if (c === "yes" && choosing && level(p) >= 10 && !p.cls) { p.cls = choosing; choosing = ""; say = `${p.name} the ${CLASSES[p.cls]}! It suits them.`; anim = "pop"; }
      else if (CLASSES[c]) choosing = c;
      save(p); return draw();
    }
    else if (what === "keep") { replant = false; say = "Phew."; }
    else if (what === "replant") { replant = true; say = TREES.has(p.kind) ? `Send ${p.name} back to the orchard and start again?` : `Put ${p.name} back in the ground and start again?`; }
    else if (p.stage === "pet" && asleep(p) && what !== "egg") { say = `Shh, ${p.name}'s asleep.`; }
    else if (what === "feed") {
      if (p.food > 90) { // keep going and it gives in: overstuffed, and slow, for the next hour
        p.over = (p.over || 0) + 1;
        if (p.over >= 3) { p.over = 0; p.stuffedAt = Date.now(); say = `${p.name} ate it anyway. Ooof.`; anim = "chomp"; }
        else say = p.over === 1 ? `${p.name}'s stuffed. No more, thanks.` : "Really, no more.";
      } else { p.over = 0; count(p, "fed"); const t = tonight(), was = p.food; p.food = clamp(p.food + 30); xpNow = topUp(p, "food", p.food - was); say = t ? `${p.name} had a little bit of ${t}. Nom.` : "Nom nom."; anim = "chomp"; }
    } else if (what === "play") { count(p, "played"); const was = p.fun; p.fun = clamp(p.fun + 25); p.food = clamp(p.food - 5); p.clean = clamp(p.clean - 5); xpNow = topUp(p, "fun", p.fun - was); say = "Wheee!"; anim = "bounce"; }
    else if (what === "wash") { count(p, "washed"); const was = p.clean; p.clean = 100; xpNow = topUp(p, "clean", p.clean - was); say = `Squeaky clean (for ${veg(p).what}).`; anim = "wash"; }
    if (xpNow && xpNow.up) say = `${say} Level up! Now level ${xpNow.after.level}.`;
    save(p); draw();
  }
  // Shrunk: a tiny pixel veg sits in the bottom-right corner (remembered on this phone); tap it to open the pet again
  const mini = { sleeping: false };
  /** Home from a quest: the pet turns up in the corner with a "!", even if it wasn't sitting there before. */
  const backFromQuest = () => { const p = load(); return !!p && p.stage === "pet" && !!p.away && Date.now() >= p.away; };
  const checkBack = () => { if (backFromQuest() && !document.querySelector("#petBox") && !document.querySelector("#petMini.news")) setMini(true, { news: true }); };
  setInterval(checkBack, 60000); setTimeout(checkBack, 1500);
  /** Someone in the household finished cooking tonight's dinner (it's marked cooked in the shared plan): every pet at home levels up, once a day. */
  const checkCooked = () => {
    try {
      if (typeof todaySlot !== "function" || typeof planFor !== "function" || !app.state) return;
      const { week, i } = todaySlot(), d = planFor(week)[i];
      if (d && d.cooked) FIHPet.cooked((app.byId[d.cooked] || {}).name, { byHousehold: true });
    } catch { /* not ready yet */ }
  };
  setInterval(checkCooked, 30000); setTimeout(checkCooked, 2500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkCooked(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkBack(); }); // coming back to the app
  { const p = load(); if (p && p.away && p.away > Date.now() && p.away - Date.now() < 9 * HOUR) setTimeout(checkBack, p.away - Date.now() + 500); }
  // the corner pet nods off at night and wakes in the morning by itself
  setInterval(() => { const p = load(); if (document.querySelector("#petMini") && p && p.stage === "pet" && asleep(p) !== mini.sleeping) setMini(true); }, 60000);
  /** The corner pet: the real pet (or its sprout or tree), shrunk to half size. Each 2 x 2 block becomes one pixel;
   *  the face (eyes, mouth, blush) wins over the skin so it never blurs away, and a mostly empty block stays empty. */
  function miniGrid(p) {
    const pet = !!p && p.stage === "pet", kind = (p && p.kind) || "potato";
    const full = !p ? eggGrid(0, "potato") : pet ? sprite(kind, "none", p.clean < 40, p.cls) : eggGrid(p.cracks || 0, p.kind);
    const face = [INK, "#ffffff", BLUSH, "#5a1e22"], out = [];
    for (let y = 0; y < PH; y += 2) {
      const row = [];
      for (let x = 0; x < PW; x += 2) {
        const cells = [full[y][x], full[y][x + 1], (full[y + 1] || [])[x], (full[y + 1] || [])[x + 1]];
        const filled = cells.filter(Boolean);
        if (filled.length < 2) { row.push(null); continue; }
        const f = face.find((c) => filled.includes(c));
        if (f) { row.push(f === "#ffffff" ? (filled.includes(INK) ? INK : filled.find((c) => c !== "#ffffff")) : f); continue; } // a lone eye-glint gives way to the skin
        const tally = {}; filled.forEach((c) => { tally[c] = (tally[c] || 0) + 1; });
        row.push(Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0]);
      }
      out.push(row);
    }
    if (pet) { // a face drawn for this size: one-pixel eyes, a tiny mouth, a touch of blush
      const e = Math.round((FACE_Y[kind] || 15) / 2), m = e + 2, put = (x, y, c) => { if (out[y] && out[y][x]) out[y][x] = c; };
      const md = asleep(p) ? "asleep" : mood(p);
      if (md === "asleep") { [5, 6, 9, 10].forEach((x) => put(x, e, INK)); put(7, m, INK); put(8, m, INK); }
      else {
        put(5, e, INK); put(10, e, INK);
        if (md === "happy") { put(6, m, INK); put(9, m, INK); put(7, m + 1, INK); put(8, m + 1, INK); put(4, e + 1, BLUSH); put(11, e + 1, BLUSH); }
        else if (md === "ok") { put(7, m, INK); put(8, m, INK); }
        else { put(7, m, INK); put(8, m, INK); put(6, m + 1, INK); put(9, m + 1, INK); }
      }
    }
    return out;
  }
  /** Experience gained: a little bar pops up over the pet's head and fills a bit. On the pet's screen its own bar fills; at the pot, over the pet
   *  looking over the rim; anywhere else over the corner pet (which peeks out for it if it isn't sitting there). */
  let peekT = 0;
  function showXp(g) {
    if (!g) return;
    const p = load(); if (!p || p.stage !== "pet" || (p.away && !backFromQuest())) return;
    css();
    if (document.querySelector("#petBox")) { if (!xpNow) xpNow = g; draw(); return; }
    const pc = (x) => `${Math.round((x.into / x.need) * 100)}%`;
    const bar = `<i class="pet-xpbar"><b style="width:${pc(g.before)}"></b>${g.up ? `<em>Lv ${g.after.level}!</em>` : ""}</i>`;
    let host = null, peek = false;
    const potPet = document.querySelector(".pot-pet"), scene = potPet && potPet.closest(".pot-scene");
    if (scene && potPet.getClientRects().length) { // at the pot: above the pet's head (its clip would hide anything on the pet itself)
      const r = potPet.getBoundingClientRect(), sr = scene.getBoundingClientRect();
      scene.querySelectorAll(".pet-xpbar").forEach((e) => e.remove());
      scene.insertAdjacentHTML("beforeend", bar); host = scene;
      Object.assign(scene.lastElementChild.style, { left: `${r.left - sr.left + r.width / 2}px`, top: `${Math.max(-4, r.top - sr.top + 6)}px`, zIndex: 4 });
    } else {
      host = document.querySelector("#petMini");
      if (!host) { setMini(true, { peek: true }); host = document.querySelector("#petMini"); peek = true; } if (!host) return;
      host.querySelectorAll(".pet-xpbar").forEach((e) => e.remove()); host.insertAdjacentHTML("afterbegin", bar);
      host.classList.add("xp"); // above any sheet that's open (finishing a recipe opens one straight away), just while the bar shows
    }
    const el = host.querySelector(".pet-xpbar"), b = el.querySelector("b"); void b.offsetWidth;
    b.style.width = g.up ? "100%" : pc(g.after);
    if (g.up) setTimeout(() => { b.style.transition = "none"; b.style.width = "0%"; void b.offsetWidth; b.style.transition = ""; b.style.width = pc(g.after); }, 700);
    clearTimeout(peekT);
    peekT = setTimeout(() => { el.remove(); const m = document.querySelector("#petMini"); if (m) m.classList.remove("xp"); if (peek && m && !(load() || {}).mini) m.remove(); }, g.up ? 3200 : 2400);
  }
  function setMini(on, { news = false, onTap = null, peek = false } = {}) {
    const p = load(); if (p && !news && !peek) { p.mini = on; save(p); } // a "back home" notice (or a peek for experience) doesn't change where you keep it
    const old = document.querySelector("#petMini"); if (old) old.remove();
    if (!on || (p && p.away && !backFromQuest() && !onTap)) return; // nobody in the corner while it's out on a quest
    css();
    const sleeping = !!p && p.stage === "pet" && asleep(p);
    mini.sleeping = sleeping;
    const g = miniGrid(p), px = g.flatMap((row, y) => row.map((c, x) => c ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>` : "")).join("");
    document.body.insertAdjacentHTML("beforeend", `<button id="petMini"${news ? ' class="news"' : ""} aria-label="${p ? esc2(p.name) : "Pet"}${news ? " is back" : ""}"><svg viewBox="0 0 16 15" width="32" height="30" shape-rendering="crispEdges">${px}</svg>${news ? `<b class="pet-bang">!</b>` : ""}</button>`);
    document.querySelector("#petMini").addEventListener("click", (e) => {
      e.stopPropagation(); e.currentTarget.remove();
      if (!onTap) return open();
      onTap(); const q = load(); if (q && q.mini) setMini(true); // something else to see (not the pet's screen): the pet goes back to the corner if it lives there
    });
  }
  function css() {
    if (document.querySelector("#petCss")) return;
    document.head.insertAdjacentHTML("beforeend", `<style id="petCss">
      #petBox{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35);animation:petFade .2s}
      #petBox .pet-card{position:relative;width:min(320px,90vw);background:var(--surface,#fff);border:1px solid var(--line,#ddd);border-radius:22px;padding:42px 18px 16px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.25);animation:petPop .3s cubic-bezier(.34,1.56,.64,1)}
      #petBox .pet-x{position:absolute;z-index:1;top:8px;right:10px;background:none;border:0;font-size:22px;line-height:1;color:inherit;cursor:pointer}
      .pet-spud{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;display:inline-block;animation:petBob 2.4s ease-in-out infinite;cursor:pointer}
      .pet-spud.zzz{animation-duration:5s;position:relative}.pet-spud .pet-zzz{position:absolute;right:-6px;top:-4px;fill:var(--muted,#888);animation:petZzz 2.4s steps(4,end) infinite}
      @keyframes petZzz{0%{transform:translate(0,8px)}100%{transform:translate(8px,-8px)}}
      .pet-spud.tug{animation:petTug .45s}.pet-spud.shake{animation:petShake .5s;transform-origin:50% 80%}@keyframes petShake{20%{transform:rotate(-5deg)}40%{transform:rotate(4deg)}60%{transform:rotate(-3deg)}80%{transform:rotate(2deg)}}.pet-spud.pop{animation:petPop .5s cubic-bezier(.34,1.56,.64,1)}
      .pet-spud.bounce{animation:petBounce .45s 3}.pet-spud.chomp{animation:petChomp .25s 4}.pet-spud.wash{animation:petWobble .4s 2}
      .pet-name{margin:4px 0 0}.pet-say{min-height:2.6em;margin:6px 0 10px;font-size:14px}
      .pet-bar{display:flex;align-items:center;gap:8px;font-size:12px;margin:4px 0}.pet-bar span{width:42px;text-align:left}
      .pet-bar i{flex:1;height:8px;border-radius:5px;background:rgba(127,127,127,.2);overflow:hidden}.pet-bar b{display:block;height:100%;border-radius:5px;transition:width .4s}
      .pet-btns{display:flex;gap:8px;justify-content:center;margin-top:12px}
      #petMini.news{animation:petHop .6s 3;z-index:45}#petMini .pet-bang{position:absolute;top:-8px;right:-8px;min-width:18px;height:18px;border-radius:9px;background:var(--info,#2563c9);color:#fff;font:800 12px/18px system-ui;text-align:center}
      #petMini.hop{animation:petHop .5s 2}@keyframes petHop{50%{transform:translateY(-8px)}}
      .pet-choose{border:1px solid var(--line,#ddd);border-radius:14px;padding:10px;margin:8px 0}.pet-choose p{margin:0 0 4px;font-size:14px}.pet-choose .pet-btns{flex-wrap:wrap;margin-top:6px}
      .pet-away{margin:14px 0 6px}
      .pet-link{background:none;border:0;font:inherit;font-size:13px;color:var(--muted,#888);text-decoration:underline;cursor:pointer;margin-top:10px;padding:4px 8px}
      .pet-stats{text-align:left;margin-top:8px}.pet-stat-row{display:flex;gap:6px;justify-content:space-between}
      .pet-stat{flex:1;text-align:center;border:1px solid var(--line,#ddd);border-radius:10px;padding:6px 2px}.pet-stat b{display:block;font-size:17px}.pet-stat span{font-size:11px;color:var(--muted,#888)}
      .pet-h{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--muted,#888);margin:14px 0 6px}
      .pet-ways{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.pet-ways span{text-align:center;font-size:12px;border:1px dashed var(--line,#ccc);border-radius:8px;padding:5px 0;color:var(--muted,#888)}
      .pet-ways span.on{border-style:solid;border-color:var(--accent,#3f8a5e);color:var(--accent,#3f8a5e);font-weight:700}
      .pet-past{font-size:13px;line-height:1.4;max-height:132px;overflow:auto}.pet-past div{margin-bottom:4px}.pet-past span{color:var(--muted,#888)}
      .pet-note{margin-top:18px;font-family:cursive,serif;text-align:left;background:#fffbe8;color:#3b2a1a;border-radius:10px;padding:14px;transform:rotate(-1.5deg);line-height:1.5}
      @keyframes petFade{from{opacity:0}}@keyframes petPop{from{transform:scale(.4);opacity:0}}
      @keyframes petTug{30%{transform:translateY(-8px) scaleY(1.08)}60%{transform:translateY(2px) scaleY(.96)}}@keyframes petBob{50%{transform:translateY(-5px)}}@keyframes petBounce{40%{transform:translateY(-22px) scaleY(1.05)}80%{transform:translateY(0) scaleY(.92)}}
      @keyframes petChomp{50%{transform:scale(1.06,.94)}}@keyframes petWobble{25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}
      body.has-dock #petMini{bottom:calc(var(--nav-h,70px) + 84px + env(safe-area-inset-bottom))}
      body.has-bubble #petMini{bottom:calc(var(--nav-h,70px) + 54px + env(safe-area-inset-bottom))}
      body.has-bubble.has-dock #petMini{bottom:calc(var(--nav-h,70px) + 124px + env(safe-area-inset-bottom))}
      #petBox .pet-close{position:absolute;z-index:1;top:10px;left:12px;background:none;border:0;font:inherit;font-size:14px;color:var(--muted,#888);cursor:pointer;padding:4px}
      .pet-xpbar{position:absolute;left:50%;top:-5px;transform:translateX(-50%);width:30px;height:5px;background:#2b1d12;border:1px solid #fff;box-sizing:content-box;animation:petFade .2s;pointer-events:none}
      .pot-scene .pet-xpbar{width:44px;height:6px}
      .pet-xpbar b{display:block;height:100%;background:#8fa2ff;transition:width .6s ease-out}
      .pet-xpbar em{position:absolute;left:50%;bottom:7px;transform:translateX(-50%);font:700 10px/1 var(--pixel-font,monospace);font-style:normal;color:#fff;background:#6a7fd8;padding:2px 3px;white-space:nowrap;border-radius:2px}
      .pet-xp em{font-style:normal;font-size:11px;color:var(--muted,#888);min-width:52px;text-align:right}
      #petMini.xp{z-index:45}
      #petMini{position:fixed;right:11px;bottom:calc(var(--nav-h,70px) + 14px + env(safe-area-inset-bottom));z-index:15;background:none;border:0;padding:4px;cursor:pointer;animation:petBob 2.4s ease-in-out infinite;filter:drop-shadow(0 2px 2px rgba(0,0,0,.25))}
      @media (prefers-reduced-motion:reduce){.pet-spud,.pet-zzz,#petBox,#petBox .pet-card{animation:none!important}}</style>`);
  }
  function open() {
    if (document.querySelector("#petBox")) return;
    stats = false; choosing = "";
    css();
    document.body.insertAdjacentHTML("beforeend", `<div id="petBox" role="dialog" aria-label="Pet"><div class="pet-card"><button class="pet-close" data-pet="close">Close</button><button class="pet-x" data-pet="min" aria-label="Shrink to the corner">–</button><div class="pet-body"></div></div></div>`);
    const box = document.querySelector("#petBox");
    box.addEventListener("click", (e) => {
      e.stopPropagation();
      const b = e.target.closest("[data-pet]");
      if (b && b.dataset.pet === "close") { setMini(false); return box.remove(); }
      if (b && b.dataset.pet === "min") { box.remove(); return setMini(true); }
      if (b) return act(b.dataset.pet);
      if (e.target.closest(".pet-spud.egg")) return act("egg");
      if (e.target.closest(".pet-spud") && !replant && asleep(load())) { say = `Shh, ${load().name}'s asleep.`; draw(); return; } // no chat while it sleeps
      if (e.target.closest(".pet-spud") && !replant && (load() || {}).cls === "bard") { tune(); say = `${load().name} strums a little tune.`; anim = "bounce"; draw(); return; }
      if (e.target.closest(".pet-spud") && !replant) { say = ["Hello!", "Hehe, that tickles.", `I'm ${veg(load()).what}.`, "Is it dinner yet?"][Math.floor(Math.random() * 4)]; anim = "bounce"; draw(); }
    });
    // press and hold Spud for 1.5 seconds to put him back in the ground
    let holdT = 0;
    box.addEventListener("pointerdown", (e) => { if (e.target.closest(".pet-spud:not(.egg)")) holdT = setTimeout(() => { holdT = 0; act("replant"); }, 1500); });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) box.addEventListener(ev, () => { clearTimeout(holdT); holdT = 0; });
    draw();
  }
  if ((load() || {}).mini) setMini(true); // still in the corner from last time

  // The way in: tap the version tile at the bottom of Settings seven times, quickly.
  // Each press makes a tiny click, in and out, made on the spot (no sound file).
  let audio = null;
  const click = (hz) => {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = "square"; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz / 2, t + 0.03);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.02, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.05);
    } catch { /* no sound, no matter */ }
  };
  /** A bard's little tune: six square-wave notes, quiet. */
  const tune = () => {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume();
      [523, 659, 784, 659, 880, 784].forEach((hz, i) => {
        const t = audio.currentTime + i * 0.13, o = audio.createOscillator(), g = audio.createGain();
        o.type = "square"; o.frequency.setValueAtTime(hz, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.13);
      });
    } catch { /* no sound, no matter */ }
  };
  document.addEventListener("pointerdown", (e) => { if (e.target.closest(".fih-ver")) click(900); }, true);
  document.addEventListener("pointerup", (e) => { if (e.target.closest(".fih-ver")) click(1300); }, true);
  document.addEventListener("click", (e) => { if (e.target.closest(".fih-ver")) open(); }, true); // one press of the version tile
})();
