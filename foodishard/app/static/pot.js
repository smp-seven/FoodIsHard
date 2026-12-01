// A small extra: the communal pot. Everyone using FoodIsHard adds one ingredient a day to the same pot of soup;
// it's served (and a fresh one started) every Monday. It's anonymous: the server only counts what goes in.
// If you've found the pet, it waits beside the pot. Tap it and it falls in (once each; after that, pets dodge).
// To take it out: delete this file, its <script> line in index.html, "pot.js" in sw.js, and the pot routes.

const POT_AISLE_COLOUR = { veg: "#7cae5a", fruit: "#e0a23b", dairy: "#f1e6c8", chilled: "#e8d3a8", bakery: "#d8a868", tins: "#c4472f",
  dry: "#e2c48d", world: "#d9822b", frozen: "#9cc98a", cupboard: "#8a5a2b", baby: "#e8c9b5", other: "#a08060" };
const PET_COLOUR = { potato: "#d9a865", carrot: "#ef8a2c", beetroot: "#a3324f", parsnip: "#efe0bb", radish: "#e0465a", strawberry: "#e0384a", apple: "#d8453a", banana: "#f2d34a", pear: "#b5cc4e", orange: "#f39a2a" };
// A pet is kept as "pet:<kind>", or "pet:<how>-<kind>" if it was caught off guard; named that way in the soup,
// so the ingredients drop a hint about how each one got in.
const PET_HOW = { sleepy: "tired", hungry: "hungry", stuffed: "stuffed", old: "old", mucky: "dirty", dirty: "dirty" };
// …and a pet of level 20 or more as "pet:<how>-<kind>~<class>~<level>"
const petBits = (k) => {
  const [main, cls = "", lvl = ""] = k.slice(4).split("~"), [how, kind] = main.includes("-") ? main.split("-") : ["", main];
  return { how: PET_HOW[how] || "", kind, cls, level: +lvl || 0 };
};
const petWord = (k) => { const { how, kind } = petBits(k); return how ? `${how} ${kind}` : kind; };
const anA = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");
const potName = (k) => (k.startsWith("seed:") ? (SPECIAL_COLOUR[k.slice(5)] ? `${anA(seedName(k.slice(5)))} ${seedName(k.slice(5)).toLowerCase()} seed` : `${k.slice(5)} seeds`)
  : k.startsWith("crop:") ? `${anA(seedName(k.slice(5)))} ${seedName(k.slice(5)).toLowerCase()}`
  : k.startsWith("pet:") ? ((b) => { const w = [b.how, b.level ? `level ${b.level}` : "", b.cls, "pet"].filter(Boolean).join(" "); return `${anA(w)} ${w} ${b.kind}`; })(petBits(k)) : ((app.ing.items[k] || {}).n || k).replace(/\s*\(.*\)/, "").toLowerCase());
// What colour a thing turns the soup: by what it is where we can tell, otherwise by its aisle
const POT_WORD_COLOUR = [[/tomato|pepper|chilli|paprika|harissa|ketchup|radish|strawberr|raspberr|cherr/, "#c8412c"], [/beetroot|red cabbage|plum|blueberr|blackberr/, "#7a2a4f"],
  [/carrot|squash|sweet potato|orange|mango|apricot|turmeric|curry|lentil/, "#e08a2c"], [/spinach|kale|pea|bean|herb|basil|coriander|parsley|mint|broccoli|courgette|cabbage|leek|pesto|lettuce|rocket|cucumber|lime|edamame|green/, "#6aa84f"],
  [/chickpea|cannellini|butter bean|haricot|hummus|houmous|tahini|oat|rice|pasta|noodle|flour|bread|potato|parsnip|onion|garlic|tofu|cauliflower|couscous/, "#e3cc98"],
  [/cheese|cheddar|mozzarella|cream|milk|yoghurt|butter|mascarpone|ricotta|paneer|halloumi|feta/, "#f3e6be"], [/mushroom|cumin|cinnamon|soy|miso|chocolate|cocoa|coffee|marmite|gravy/, "#7a5232"]];
// found seeds: "seed:<id>" when tipped in (or an ordinary one a pet brought back), "crop:<id>" when one was grown
const SPECIAL_COLOUR = { firepepper: "#e0452a", moonbean: "#3d3a7a", honeyroot: "#e0a52a", ghostgarlic: "#e8eef2", thunderleek: "#5a7fb0", cloudberry: "#f4ecf6",
  grumbleroot: "#6b5a3a", royalsprout: "#8a4fc0", goldheart: "#f2c63a", prismpea: "#d05ad0", toxiccap: "#7dff3a", glowbulb: "#fff6a0", frostmelon: "#bfe6ff", starseed: "#ffe27a", volcanopepper: "#ff4a1a" };
const seedName = (id) => id.replace(/^(fire|moon|honey|ghost|thunder|cloud|grumble|royal|gold|prism|toxic|glow|frost|star|volcano)/, "$1 ").replace(/ $/, "").replace(/^./, (c) => c.toUpperCase());
const potColour = (k) => {
  if (k.startsWith("seed:") || k.startsWith("crop:")) return SPECIAL_COLOUR[k.slice(5)] || "#9a6a3c";
  if (k.startsWith("pet:")) { const { how, kind } = petBits(k); return how === "dirty" ? "#8a6a44" : PET_COLOUR[kind] || "#d9a865"; } // a dirty one's muddy
  const m = app.ing.items[k] || {}, n = (m.n || "").toLowerCase(), hit = POT_WORD_COLOUR.find(([re]) => re.test(n));
  return hit ? hit[1] : POT_AISLE_COLOUR[m.a] || "#a08060";
};
const potMix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const hashOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** This week's soup, named after what's in it (the same name for everyone). */
function soupName(v) {
  if (!v.total) return "An empty pot";
  // the two biggest ingredients, plus any pets that fell in (however few): they always make the name
  const h = hashOf(v.week), pets = [...new Set(v.top.filter((t) => t.k.startsWith("pet:")).map((t) => petWord(t.k)))].slice(0, 2);
  // a special crop always makes the name too, unless its whole job was changing the name's first word (then it's said already)
  const renames = (id) => { const x = (v.special || {})[id] || {}; return !!x.word || x.effect === "acid" || x.effect === "fire"; };
  const grown = [...new Set(v.top.filter((t) => t.k.startsWith("crop:") && !renames(t.k.slice(5))).map((t) => seedName(t.k.slice(5)).toLowerCase()))].slice(0, 2);
  const names = [...v.top.filter((t) => !t.k.startsWith("pet:") && !t.k.startsWith("crop:")).slice(0, 2).map((t) => potName(t.k)), ...grown, ...pets];
  const top = names.length > 2 ? [names.slice(0, -1).join(", "), names[names.length - 1]] : names;
  const adj = v.effect === "acid" ? "Toxic" : v.effect === "fire" ? "Bubbling" : v.adj || ["Hearty", "Mysterious", "Bubbling", "Questionable", "Golden", "Rustic", "Chaotic", "Velvety", "Bold", "Suspicious"][h % 10]; // a name seed (or a toxic bloom) picks the word
  const style = ["soup", "broth", "stew", "potage", "chowder", "hotpot", "pottage", "bisque"][(h >> 4) % 8];
  return `${adj} ${top.join(" & ")} ${style}`.replace(/^./, (c) => c.toUpperCase());
}
const WATER = "#5b93cf"; // an empty pot is just water, until the first thing goes in
function mixColour(top) {
  const n = top.reduce((a, t) => a + t.n, 0); if (!n) return WATER;
  const rgb = top.reduce((acc, t) => { const c = potColour(t.k); [1, 3, 5].forEach((i, j) => { acc[j] += parseInt(c.slice(i, i + 2), 16) * t.n; }); return acc; }, [0, 0, 0]);
  return "#" + rgb.map((x) => Math.round(x / n).toString(16).padStart(2, "0")).join("");
}

/** The cauldron, in pixels (48 x 36): iron pot, rim, handles, legs; soup coloured by what's in it; bubbles and steam. */
function cauldronSvg(v, w = 240) {
  // a rare bloom this week changes the pot for everyone: gold, rainbow, acid, glow, frost or stars
  const fx = v.effect || "", W = 48, H = 36, cells = [];
  const soup = fx === "acid" ? "#7dff3a" : fx === "glow" ? potMix(mixColour(v.top), "#ffffff", 0.35) : fx === "frost" ? potMix(mixColour(v.top), "#d8f0ff", 0.6) : mixColour(v.top);
  const BODY = fx === "gold" ? ["#5a420c", "#fff2b0", "#f2cf5a", "#d9b23a", "#b8902a", "#8f6c1c"] : ["#1c1f22", "#8a939a", "#525a61", "#41474d", "#33383d", "#272b2f"];
  const METAL = fx === "gold" ? "#b8902a" : "#5a6168";
  const px = (x, y, c, cls = "") => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"${cls ? ` class="${cls}"` : ""}/>`);
  for (let y = 12; y < 33; y++) for (let x = 4; x < 44; x++) { // the body: a wide bowl
    const dx = (x + 0.5 - 24) / 20, dy = (y + 0.5 - 12) / 21;
    if (dx * dx + dy * dy > 1) continue;
    const edge = ((x - 0.5 - 24) / 20) ** 2 + dy * dy > 1 || ((x + 1.5 - 24) / 20) ** 2 + dy * dy > 1 || dx * dx + ((y + 1.5 - 12) / 21) ** 2 > 1;
    // Rounded shading: rings of light around a point on the upper left, dithered where they meet, and a curved glint
    const d = Math.hypot(dx + 0.38, (dy - 0.22) * 1.15) + (((x + y) & 1) ? 0.04 : -0.04);
    const g = Math.hypot(dx + 0.5, dy - 0.32), glint = g > 0.16 && g < 0.24 && dx < -0.44 && dy < 0.46 && dy > 0.2;
    px(x, y, edge ? BODY[0] : glint ? BODY[1] : d < 0.32 ? BODY[2] : d < 0.62 ? BODY[3] : d < 0.92 ? BODY[4] : BODY[5]);
  }
  for (let x = 3; x < 45; x++) { px(x, 11, x === 3 || x === 44 ? BODY[0] : fx === "gold" ? "#e0bd48" : fx === "frost" ? "#cfeaff" : "#4a5157"); px(x, 12, BODY[0]); } // rim
  if (fx === "frost") { // a frosted rim, icicles, and frost creeping up the sides
    for (let x = 5; x < 43; x++) { if (x % 3 !== 1) px(x, 13, "#cfeaff"); if (x % 4 === 2) px(x, 14, "#e6f5ff"); if (x % 8 === 2) px(x, 15, "#ffffff"); }
    for (let y = 14; y < 26; y++) for (let x = 4; x < 44; x++) { const dx = (x + 0.5 - 24) / 20, dy = (y + 0.5 - 12) / 21, r = dx * dx + dy * dy; if (r <= 1 && r > 0.8 && (x * 3 + y) % 4 === 0) px(x, y, "#a9d4f0"); }
  }
  const lighter = "#" + [1, 3, 5].map((i) => Math.min(255, parseInt(soup.slice(i, i + 2), 16) + 28).toString(16).padStart(2, "0")).join("");
  const rb = (x) => (fx === "rainbow" ? `rb rb${Math.floor(x / 3) % 6}` : ""); // a rainbow soup: bands of colour that roll along
  for (let x = 5; x < 43; x++) px(x, 10, soup, rb(x)); // the soup, mounded a little above the rim
  for (let x = 8; x < 40; x++) px(x, 9, x % 6 === 1 ? lighter : soup, rb(x));
  for (let x = 13; x < 35; x++) px(x, 8, x % 5 === 0 ? lighter : soup, rb(x));
  [[1, 15], [1, 16], [2, 14], [2, 17], [46, 15], [46, 16], [45, 14], [45, 17]].forEach(([x, y]) => px(x, y, METAL)); // handles
  [[13, 33], [14, 34], [34, 33], [33, 34], [23, 33], [24, 33]].forEach(([x, y]) => px(x, y, METAL)); // legs
  if (fx === "fire") { // a volcano pepper: the fire roars, right round the bottom of the pot
    for (let x = 8; x < 41; x++) { const h = 2 + ((x * 7) % 5 > 2 ? 2 : 1) + (x > 16 && x < 32 ? 1 : 0); for (let i = 0; i < h; i++) px(x, 35 - i, i === h - 1 ? "#ffe27a" : i >= h - 2 ? "#f2b33a" : i ? "#e0702a" : "#c8341a", `flame f${(x + i) % 3}`); }
  } else for (let x = 12; x < 37; x++) if ((x * 5) % 7 < 3) px(x, 35, x % 2 ? "#e0702a" : "#f2b33a", "flame"); // a little fire
  const chunks = v.total ? v.top.slice(0, 4).map((t) => potColour(t.k)) : ["#cfe6fb"]; // empty: just a few bubbles in the water
  [[11, 8], [19, 7], [28, 7], [36, 8], [15, 9], [32, 9]].forEach(([x, y], i) => { const c = chunks[i % Math.max(1, chunks.length)] || "#fff"; px(x, y, c, `bub b${i % 3}`); px(x + 1, y, c, `bub b${i % 3}`); });
  const steam = fx === "frost" ? "#dff3ff" : fx === "acid" ? "#c6ff7a" : "#ffffff";
  [[18, 4], [24, 2], [30, 4], [21, 0], [27, 1]].forEach(([x, y], i) => { px(x, y, steam, `steam s${i % 3}`); px(x + 1, y, steam, `steam s${i % 3}`); });
  if (fx === "stars") [[13, 3], [33, 1], [25, 5], [38, 5], [8, 6], [19, 1], [42, 2]].forEach(([x, y], i) => [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].forEach(([a, b]) => px(x + a, y + b, a === 1 && b === 1 ? "#fff6c8" : "#ffd84a", `twinkle t${i % 3}`))); // little stars over the steam
  return `<svg class="pot-svg${fx ? " fx-" + fx : ""}"${fx === "glow" ? ` style="--glow:${soup}"` : ""} viewBox="0 0 ${W} ${H}" width="${w}" height="${Math.round(w * H / W)}" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}

/** The pet's wooden spoon, on the pot's own pixel grid: it goes down into the soup behind the pot's front,
 *  and two little round "hands" in the pet's colour hold it. The whole thing stirs in a small circle. */
function stirSvg(kind) {
  const W = 48, H = 30, cells = [], hand = PET_COLOUR[kind] || "#d9a865", INK = "#1c1f22";
  const px = (x, y, c) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`);
  const at = (y) => 12 + Math.floor((y - 2) / 2); // leans up and to the left, beside the pet: one across for every two up
  for (let y = 2; y < H; y++) { const x = at(y); px(x - 1, y, INK); px(x, y, "#b07a40"); px(x + 1, y, "#7d5127"); px(x + 2, y, INK); }
  [0, 1].forEach((i) => px(at(2) + i, 1, INK)); // the end of the handle
  const lighter = lighten(hand);
  [6, 12].forEach((hy) => handCells(px, at(hy + 2) - 1, hy, hand, lighter)); // wrapped round the handle
  return `<svg class="pot-stir" viewBox="0 0 ${W} ${H}" width="240" height="${H * 5}" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}

const lighten = (c) => "#" + [1, 3, 5].map((i) => Math.min(255, parseInt(c.slice(i, i + 2), 16) + 40).toString(16).padStart(2, "0")).join("");
/** A round hand: a 5 x 5 blob with its corners off, outlined, with a little shine. */
function handCells(px, hx, hy, hand, lighter) {
  for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) {
    if ((dx === 0 || dx === 4) && (dy === 0 || dy === 4)) continue;
    const rim = dx === 0 || dx === 4 || dy === 0 || dy === 4;
    px(hx + dx, hy + dy, rim ? "#1c1f22" : dx === 1 && dy === 1 ? lighter : hand);
  }
}
/** A wizard stirs with sparkles: little pixel stars that twinkle over the soup. */
function sparkleSvg() {
  const star = (x, y) => `<g transform="translate(${x} ${y})"><rect x="1" y="0" width="1" height="3"/><rect x="0" y="1" width="3" height="1"/></g>`;
  return `<svg class="pot-sparkle" viewBox="0 0 48 4" width="240" height="20" shape-rendering="crispEdges" aria-hidden="true"><g class="s1">${star(9, 1)}${star(30, 0)}</g><g class="s2">${star(18, 1)}${star(38, 0)}</g><g class="s3">${star(24, 0)}${star(13, 1)}</g></svg>`;
}
// ---- the plot beside the pot ----
let plotPicking = false, tinPick = null;
const SEED_NAME = (id) => id[0].toUpperCase() + id.slice(1);
// What each seed grows into, as a little pixel sprite: a shape and a colour. B body, L light, S shade, O outline,
// G/g leaves, W spots, w stem; "." is see-through.
const CROP_SHAPES = {
  root: [".....gG.Gg....", "......gGg.....", "...OOOOOOOO...", "...OLLBBBSO...", "....OLBBBSO...", "....OLBBBSO...", ".....OLBSO....", ".....OBBSO....", "......OBO.....", "......OBO.....", ".......O......"],
  bulb: ["......gG......", "......gG......", ".....OOOO.....", "...OOLLBBOO...", "..OLLBBBBBSO..", "..OLBBBBBBSO..", "..OBBBBBBSSO..", "...OBBBBSSO...", "....OOSSOO....", "......OO......"],
  leafy: ["....GL..LG....", "...GLLGGLLG...", "..GLLLGGLLLG..", "..GLLGLLGLLG..", "...GLGLLGLG...", "....GLLLLG....", ".....GLLG.....", "......gg......", "......gg......"],
  long: ["..........gG..", ".........gGg..", "........OOOO..", ".......OLBSO..", "......OLBSO...", ".....OLBSO....", "....OLBSO.....", "...OLBSO......", "..OLBSO.......", "..OBSO........", "...OO........."],
  round: ["......gG......", "....OOOOOO....", "...OLLBBBBO...", "..OLLBBBBBSO..", "..OLBBBBBBSO..", "..OBBBBBBBSO..", "..OBBBBBBSSO..", "...OBBBBSSO...", "....OOOOOO...."],
  pod: ["...........gG.", "..........gG..", ".........OO...", "......OOOLO...", "....OOLLBBO...", "...OLLBBBSO...", "..OLBBBBSO....", "..OBBBSSO.....", "..OBSSOO......", "...OOO........"],
  pepper: ["......gGg.....", ".......G......", "....OOOOOO....", "...OLLBBBSO...", "...OLBBBBSO...", "....OLBBBSO...", "....OLBBSO....", ".....OBBSO....", ".....OBSO.....", "......OSO.....", "......OO......"],
  mushroom: ["....OOOOOO....", "..OOLLBBBBOO..", ".OLLBWBBBWBSO.", ".OLBBBBWBBBSO.", ".OOOOOOOOOOOO.", ".....OwwO.....", ".....OwwO.....", ".....OwwO.....", "......OO......"],
};
const CROP = { // seed → [shape, colour]
  radish: ["bulb", "#e0465a"], spinach: ["leafy", "#3f8a3a"], carrot: ["root", "#ef8a2c"], onion: ["bulb", "#c99a5a"], courgette: ["long", "#3f7a3a"], kale: ["leafy", "#2f6a3a"],
  leek: ["long", "#cfe0a0"], potato: ["round", "#d9a865"], firepepper: ["pepper", "#e0452a"], moonbean: ["pod", "#4d4a9a"], honeyroot: ["root", "#e0a52a"], ghostgarlic: ["bulb", "#eef2f5"],
  thunderleek: ["long", "#5a7fb0"], cloudberry: ["round", "#f4ecf6"], grumbleroot: ["root", "#7a6a4a"], royalsprout: ["round", "#8a4fc0"], goldheart: ["round", "#f2c63a"],
  prismpea: ["pod", "#d05ad0"], toxiccap: ["mushroom", "#7dff3a"], glowbulb: ["bulb", "#fff6a0"], frostmelon: ["round", "#bfe6ff"], starseed: ["round", "#ffe27a"], volcanopepper: ["pepper", "#ff4a1a"],
};
function cropSvg(seed, size = 56) {
  const [shape, c] = CROP[seed] || ["round", "#9a6a3c"], rows = CROP_SHAPES[shape], W = 14, H = rows.length;
  const col = { B: c, L: potMix(c, "#ffffff", 0.35), S: potMix(c, "#000000", 0.25), O: potMix(c, "#000000", 0.6), G: shape === "leafy" ? potMix(c, "#000000", 0.25) : "#3f7a3a", g: "#2c5a2a", W: "#ffffff", w: "#efe6cf" };
  if (shape === "leafy") col.L = c;
  const cells = rows.flatMap((r, y) => [...r].map((ch, x) => ch === "." ? "" : `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[ch]}"/>`)).join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="${size}" height="${Math.round(size * H / W)}" shape-rendering="crispEdges" aria-hidden="true">${cells}</svg>`;
}
/** The plot as pixels: a mound of soil (darker once watered today) and whatever's growing in it. */
function plotSvg(pl, { hole = false } = {}) {
  const cells = [], px = (x, y, c) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`), wet = pl && pl.wateredToday;
  const top = wet ? "#85592f" : "#9a6a3c", body = wet ? "#5a3920" : "#6b4426", dark = wet ? "#452b16" : "#523319"; // watered today: a shade darker
  for (let y = 12; y < 18; y++) { const [a, b] = y === 12 ? [8, 23] : y === 13 ? [6, 25] : [4, 27]; for (let x = a; x <= b; x++) px(x, y, y === 12 || (y === 13 && (x < 8 || x > 23)) ? top : (x * 7 + y * 3) % 11 === 0 ? dark : body); }
  if (hole) [[14, 12], [15, 12], [16, 12], [17, 12], [15, 13], [16, 13]].forEach(([x, y]) => px(x, y, "#2e1d10")); // where it came out
  if (wet) [[9, 12], [20, 13], [13, 14], [24, 15]].forEach(([x, y]) => px(x, y, "#7fb6dd"));
  if (pl) {
    const G = "#4f8a3a", L = "#7bb064", stage = pl.ready ? 3 : !pl.water ? 0 : pl.water / pl.need < 0.5 ? 1 : 2;
    if (stage === 0) { px(15, 11, "#c8a46a"); px(16, 11, "#a8844a"); }
    if (stage >= 1) { px(16, 11, G); px(16, 10, G); px(15, 9, L); px(17, 9, G); px(14, 8, L); px(18, 8, G); }
    if (stage >= 2) { for (let y = 5; y <= 9; y++) px(16, y, G); [[13, 7], [12, 6], [19, 7], [20, 6], [14, 5], [18, 5], [15, 4], [17, 4], [16, 3]].forEach(([x, y]) => px(x, y, x < 16 ? L : G)); }
    if (stage === 3) { const c = (CROP[pl.seed] || [0, "#c8a46a"])[1]; for (let x = 14; x <= 18; x++) { px(x, 11, c); if (x > 14 && x < 18) px(x, 12, c); } [[23, 4], [22, 5], [24, 5], [23, 6]].forEach(([x, y]) => px(x, y, "#ffe27a")); }
  }
  return `<svg class="plot-svg" viewBox="0 0 32 18" width="128" height="72" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}
const WORD_OF = (v, id) => (v.special && v.special[id]) || {};
const EFFECT_SAY = { gold: "The pot's turned gold!", rainbow: "The soup's gone rainbow!", acid: "The soup's turned toxic green!", glow: "The soup's glowing!", frost: "The pot's frozen over!", stars: "Stars are twinkling over the pot!", fire: "The fire's roaring!" };
let plotHeld = null; // a crop you've just pulled up, waiting to go in the pot
function plotCard(v) {
  const pl = v.plot, nameOf = (id) => (v.special && v.special[id] ? seedName(id) : SEED_NAME(id));
  let say, btn, art = plotSvg(pl);
  if (plotHeld) { // pulled up: hold it up high; tap it (or the button) to drop it in the pot
    const sp = WORD_OF(v, plotHeld.seed), rare = sp.tier === "rare", nm = potName(plotHeld.key);
    art = `<div class="plot-held${sp.tier ? " special" : ""}${rare ? " rare" : ""}"><button class="held-crop" data-act="plotDrop" aria-label="Drop it in the pot">${cropSvg(plotHeld.seed, 64)}</button>${plotSvg(null, { hole: true })}</div>`;
    say = `${rare ? `<b class="rare-tag">Rare!</b> ` : ""}You pulled up ${esc(nm)}!`;
    btn = `<button class="btn sm primary" data-act="plotDrop">Drop it in the pot</button>`;
  } else if (!pl) {
    say = "An empty plot.";
    btn = plotPicking ? `<span class="small muted">Pick a seed:</span>` : `<button class="btn sm" data-act="potPlant">Plant a seed</button>`;
  } else if (pl.ready) {
    const rare = WORD_OF(v, pl.seed).tier === "rare", nm = esc(pl.crop ? potName(pl.crop) : potName("crop:" + pl.seed));
    say = `${nm[0].toUpperCase() + nm.slice(1)}, ready to pull up!`;
    btn = rare && v.rareToday ? `<span class="small muted">Someone's put a rare one in today. Yours will keep: pull it up tomorrow!</span>` : `<button class="btn sm primary" data-act="plotPull">Pull it up</button>`;
    if (!(rare && v.rareToday)) art = `<button class="plot-tap" data-act="plotPull" aria-label="Pull it up">${art}</button>`;
  } else { say = `${nameOf(pl.seed)} · watered ${pl.water} of ${pl.need} days`; btn = pl.wateredToday ? `<span class="small muted">Watered today</span>` : `<button class="btn sm" data-act="potWater">Water</button>`; }
  const tin = v.tin || [], specials = v.special || {};
  const seeds = !pl && !plotHeld && plotPicking ? `<div class="chips wrap plot-seeds">${tin.map((id) => `<button class="chip on" data-act="potSeed" data-s="${id}">${seedName(id)} · ${specials[id] ? specials[id].days : "?"} days</button>`).join("")}${(v.seeds || []).map((x) => `<button class="chip" data-act="potSeed" data-s="${x.id}">${SEED_NAME(x.id)} · ${x.days} days</button>`).join("")}</div>` : "";
  // the seed tin: up to three seeds a pet found; plant one, or tip it in the pot
  const showTin = tin.length || v.quest || (globalThis.FIHPet && (FIHPet.current() || {}).level >= 10);
  const tinRow = showTin ? `<div class="plot-tin"><span class="small muted">Seed tin</span>${[0, 1, 2].map((i) => tin[i]
    ? `<button class="tin-seed${tinPick === i ? " on" : ""}" data-act="tinPick" data-i="${i}"><i class="swatch" style="background:${SPECIAL_COLOUR[tin[i]] || "#9a6a3c"}"></i>${esc(seedName(tin[i]))}</button>`
    : `<span class="tin-seed empty"></span>`).join("")}</div>${tinPick !== null && tin[tinPick] ? `<div class="row" style="gap:8px;margin-top:8px">${!pl ? `<button class="btn sm" data-act="potSeed" data-s="${tin[tinPick]}">Plant it</button>` : ""}<button class="btn sm" data-act="tinTip" data-s="${tin[tinPick]}">Tip it into the pot</button></div>` : ""}` : "";
  const pend = (v.pending || [])[0], pendRow = pend ? `<div class="tin-pending"><p style="margin:0 0 6px"><b>${esc(seedName(pend))} seed</b> is waiting, but your tin's full. Swap it for:</p>
    <div class="row wrap" style="gap:6px">${tin.map((id) => `<button class="btn sm" data-act="tinSwap" data-s="${pend}" data-o="${id}">${esc(seedName(id))}</button>`).join("")}<button class="btn sm" data-act="tinToss" data-s="${pend}">Throw it in the pot</button></div></div>` : "";
  return `<p class="section-label">Your plot</p><div class="card pot-plot"><div class="row" style="gap:14px;align-items:center"><div class="plot-art">${art}</div><div class="grow"><p style="margin:0 0 6px">${say}</p>${btn}</div></div>${seeds}${tinRow}${pendRow}</div>`;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A little burst of pixels from a point inside an element (dirt, water, confetti). */
function burst(el, colours, n = 10, { x = 0.5, y = 0.7, spread = 46, up = 40 } = {}) {
  if (!el || calm()) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement("i"); b.className = "pix-bit"; b.style.background = colours[i % colours.length];
    b.style.left = `${x * 100}%`; b.style.top = `${y * 100}%`;
    el.appendChild(b);
    const dx = (Math.random() - 0.5) * spread * 2, dy = -up * (0.4 + Math.random());
    b.animate([{ transform: "translate(0,0)" }, { transform: `translate(${dx}px, ${dy}px)`, offset: 0.45 }, { transform: `translate(${dx * 1.3}px, ${dy * 0.2 + 26}px)`, opacity: 0 }], { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => b.remove();
  }
}
async function plotDo(act, seed) {
  if (app.mode === "preview") { toast("Just a preview: nothing grows here"); return; }
  const art = $(".plot-art");
  try {
    if (art && !calm()) { // a moment to see it happen
      if (act === "plant") { art.insertAdjacentHTML("beforeend", `<i class="seed-drop" style="background:${(CROP[seed] || [0, "#c8a46a"])[1]}"></i>`); await wait(480); burst(art, ["#9a6a3c", "#6b4426"], 8, { y: 0.66, spread: 24, up: 16 }); }
      if (act === "water") {
        art.insertAdjacentHTML("beforeend", `<span class="can">${canSvg()}</span>`); await wait(430); // tipped: the sprinkler's now over the middle of the plot
        for (let i = 0; i < 14; i++) {
          const d = document.createElement("i"); d.className = "drop"; d.style.left = `${58 + Math.round(Math.random() * 10)}px`; art.appendChild(d);
          d.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(30px)", opacity: 0.6 }], { duration: 360, easing: "ease-in" }).onfinish = () => d.remove();
          await wait(45);
        }
        await wait(250);
      }
    }
    app.pot = await potCall("api/pot/plot", { act, seed }); plotPicking = false; tinPick = null; potUpdateEntry();
    potSay = act === "plant" ? "Planted." : act === "water" ? "Watered. It'll grow a bit by tomorrow." : "";
    drawPot();
  } catch (e) { toast(e.message); drawPot(); }
}
/** Pull it up: a tug or two, then out it pops, dirt flying. Nothing's sent yet: that's when it lands in the pot. */
async function plotPull() {
  const v = app.pot, pl = v && v.plot; if (!pl || !pl.ready || plotHeld) return;
  if (app.mode === "preview") { toast("Just a preview: nothing grows here"); return; }
  const art = $(".plot-art");
  if (art && !calm()) { art.classList.add("tug"); await wait(620); burst(art, ["#9a6a3c", "#6b4426", "#523319"], 14, { y: 0.62, spread: 40, up: 34 }); }
  plotHeld = { seed: pl.seed, key: pl.crop || "crop:" + pl.seed };
  drawPot();
}
/** Drop it in: up it flies, into the pot, splash. A special one shows what it's done to the pot. */
async function plotDrop() {
  if (!plotHeld || plotDropping) return; plotDropping = true;
  const held = plotHeld, crop = $(".held-crop"), panel = $(".sheet-panel"), v = app.pot, sp = WORD_OF(v, held.seed);
  const send = potCall("api/pot/plot", { act: "harvest" }); send.catch(() => {}); // handled below, after the flight
  try {
    if (crop && panel && !calm()) {
      const from = crop.getBoundingClientRect(), fly = document.createElement("div");
      fly.className = "fly-crop"; fly.innerHTML = cropSvg(held.seed, 64); Object.assign(fly.style, { left: `${from.left}px`, top: `${from.top}px` });
      document.body.appendChild(fly); crop.style.visibility = "hidden";
      panel.scrollTo({ top: 0, behavior: "smooth" });
      for (let i = 0; i < 20 && panel.scrollTop > 2; i++) await wait(40); // aim once the pot's in view
      // aim for the soup: measured from the title above the pot and the middle of the sheet (the pot itself is drawn zoomed, so its own box isn't reliable)
      const title = $(".pot-stage") && $(".pot-stage").previousElementSibling, pr = panel.getBoundingClientRect(), tb = title ? title.getBoundingClientRect().bottom : pr.top + 80;
      const soupY = tb + 8 + ($(".pot-scene.has-pet") ? 48 : 0) + 30, tx = pr.left + pr.width / 2 - 32 - from.left, ty = soupY - 40 - from.top;
      await fly.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${tx * 0.5}px, ${Math.min(ty, 0) - 70}px) scale(1.15) rotate(-12deg)`, offset: 0.45 },
        { transform: `translate(${tx}px, ${ty}px) scale(.45) rotate(10deg)`, opacity: 0.9 }], { duration: 720, easing: "cubic-bezier(.3,.6,.4,1)", fill: "forwards" }).finished;
      fly.remove();
    }
    app.pot = await send; plotHeld = null; potUpdateEntry();
    const word = sp.word && app.pot.adj === sp.word, fx = sp.effect && app.pot.effect === sp.effect;
    potSay = fx ? `${EFFECT_SAY[sp.effect] || "Something's happened to the pot!"} Everyone will see it until Monday.` : word ? `The soup's now "${soupName(app.pot)}"!` : `In ${held.key.startsWith("crop:") ? "goes" : "go"} ${potName(held.key)}, fresh from your plot. Plop.`;
    drawPot(); if (panel) panel.scrollTop = 0;
    const svg = $(".pot-svg"), scene = $(".pot-scene") || $(".pot-stage");
    if (svg) svg.classList.add("plop");
    if (scene && !calm()) {
      scene.insertAdjacentHTML("beforeend", `<i class="pot-ripple"></i>`);
      burst(scene, [potColour(held.key), "#cfe6fb", "#ffffff"], 10, { y: 0.45, spread: 50, up: 30 });
      if (sp.tier) { scene.insertAdjacentHTML("beforeend", `<i class="pot-flash${fx ? " big" : ""}"></i>`); if (svg && fx) svg.classList.add("reveal"); burst(scene, ["#ffe27a", "#e0452a", "#5ab05a", "#4a8ad8", "#d05ad0", "#ffffff"], fx ? 26 : 12, { y: 0.4, spread: 110, up: 80 }); }
      setTimeout(() => document.querySelectorAll(".pot-ripple, .pot-flash").forEach((e) => e.remove()), 1600);
    }
  } catch (e) { toast(e.message); plotHeld = held; drawPot(); }
  plotDropping = false;
}
let plotDropping = false;
/** A little pixel watering can: a handle arching over the top, and a long spout up to a sprinkler head on the right. */
function canSvg() {
  const rows = ["....OOOOOO..........", "...O......O.....RRR.", "...O......O....RrrR.", "..OOOOOOOOOOO..RRR..", ".OLLBBBBBBBBSO.SO...", ".OLBBBBBBBBBSOSO....",
    ".OLBBBBBBBBBSSO.....", ".OLBBBBBBBBBSO......", ".OLBBBBBBBBBSO......", ".OBBBBBBBBBSSO......", "..OOOOOOOOOOO......."];
  const col = { O: "#2f4a5f", B: "#5f97c8", L: "#9cc6e8", S: "#3f6f9a", R: "#2f4a5f", r: "#8fb8d8" };
  return `<svg viewBox="0 0 20 11" width="60" height="33" shape-rendering="crispEdges" aria-hidden="true">${rows.flatMap((r, y) => [...r].map((c, x) => c === "." ? "" : `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[c]}"/>`)).join("")}</svg>`;
}
/** One hand on its own: thrown up in the air as the pet goes in. */
function handSvg(kind) {
  const cells = [], hand = PET_COLOUR[kind] || "#d9a865";
  handCells((x, y, c) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`), 0, 0, hand, lighten(hand));
  return `<svg viewBox="0 0 5 5" width="25" height="25" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}

/** Keep the phone's pet in step with the server's quest: sent off from another phone, or brought home (collected elsewhere, or a lost reply). */
function potSyncAway(v) {
  if (v && globalThis.FIHPet) FIHPet.reset(v.petReset); // everyone's pets were started again: this phone's too
  const p = globalThis.FIHPet && FIHPet.current(); if (!p || !v) return false;
  if (v.quest && !p.away) { FIHPet.setAway(v.quest.until); return true; }
  if (!v.quest && p.away) { FIHPet.setAway(0); return true; }
  return false;
}
/** Keep the little pot on Tonight up to date: fetched quietly in the background, at most every couple of minutes. */
let potFetchedAt = 0;
function potRefreshEntry() {
  if (!["live", "preview"].includes(app.mode) || Date.now() - potFetchedAt < 120000) return;
  potFetchedAt = Date.now();
  potCall("api/pot").then((v) => { app.pot = v; potUpdateEntry(); potSyncAway(v); }).catch(() => { potFetchedAt = 0; });
}
function potUpdateEntry() { const el = $(".pot-entry"); if (el) el.outerHTML = potEntry(true); }
function potEntry(quiet) {
  if (!["live", "preview"].includes(app.mode)) return ""; // the preview shows the real pot, look-only
  if (!quiet) setTimeout(potRefreshEntry, 0);
  const v = app.pot || { top: [], total: 0 };
  // the same card as the shopping list's just above it, so the two line up
  return `<button class="card row pot-entry" data-act="potOpen" aria-label="The communal pot"><span class="icon-btn on pot-box" style="border-radius:14px">${cauldronSvg({ top: v.top, total: v.total, week: "" }, 38)}</span>
    <span class="grow"><b>The communal pot</b><br><span class="small muted">${app.pot ? `${app.pot.total} thing${app.pot.total === 1 ? "" : "s"} in this week's pot` : "Everyone's soup, one ingredient a day"}</span></span>
    <span style="color:var(--accent);font-weight:700">Open</span></button>`;
}

// a one-off note the first time someone opens the pot (remembered on this phone)
function potIntroSeen() { try { return localStorage.getItem("fihPotIntro") === "1"; } catch { return true; } }
let potShowAll = false, potPushing = false;
let potSay = "", potSnacking = false, potSnackDone = false, potSnackT = 0;
/** How the pet is at the pot: asleep on the spoon, too full to move, sneaking handfuls of soup, or stirring (slowly, if it's getting on). */
function potPose(pet) {
  if (pet.mood === "asleep") { potSnackStop(); return "sleepy"; }
  if (pet.stuffed) { potSnackStop(); if (!potSay) potSay = `${pet.name} is so full it can barely move.`; return "stuffed"; }
  if (!potSnacking && !potSnackDone && pet.food < 35) potSnackStart(pet);
  return [potSnacking ? "snack" : "", pet.days >= 15 ? "old" : "", pet.cls === "wizard" ? "wizard" : ""].join(" ");
}
function potSnackStart(pet) {
  potSnacking = true; if (!potSay) potSay = `${pet.name} is sneaking handfuls of soup.`;
  clearInterval(potSnackT);
  potSnackT = setInterval(() => { // each handful fills it up a bit; once it's had enough, it's back to stirring
    if (!app.panel || app.panel.type !== "pot" || $("#sheet").hidden) { potSnackStop(); return; } // the pot's been closed
    if (!$(".pot-scene.snack") || $(".pot-pet.fall")) return;
    if (FIHPet.feed(8) >= 45) { potSnackStop(); potSnackDone = true; potSay = `${pet.name}'s had enough.`; drawPot(); }
  }, 1600);
}
function potSnackStop() { clearInterval(potSnackT); potSnackT = 0; potSnacking = false; }
/** The ways in, best first: a pet caught off guard uses up that moment, and saves the plain push for later. */
function potWays(pet) {
  const used = app.pot.petUsed || (app.pot.petIn ? ["plain"] : []);
  return [pet.mood === "asleep" && "sleepy", potSnacking && "hungry", pet.stuffed && "stuffed", pet.dirty && (!app.pot.total || app.pot.testing) && "mucky", pet.days >= 15 && "old", "plain"].filter((w) => w && !used.includes(w));
}
/** Getting a pet in every way there is unlocks Retro mode in Settings (remembered on this phone once seen). */
const POT_ALL_WAYS = ["plain", "sleepy", "stuffed", "hungry", "old", "mucky"];
function retroUnlocked() {
  try { if (localStorage.getItem("fihRetroKey") === "1" || localStorage.getItem("fihRetro") !== null) return true; } catch { /* fine */ } // already had it: keep it
  const used = app.pot && app.pot.petUsed;
  if (!used || !POT_ALL_WAYS.every((w) => used.includes(w))) return false;
  try { localStorage.setItem("fihRetroKey", "1"); } catch { /* fine */ }
  return true;
}
const POT_NO = {
  today: (n) => `${n} saw what happened earlier. Not today.`,
};
const POT_FELL = {
  sleepy: (n) => `${n} was too sleepy to dodge.`, hungry: (n) => `${n} leaned in a bit too far.`, stuffed: (n) => `${n} was too full to get out of the way.`, mucky: (n) => `${n} went in for a bath while the water was fresh.`,
  old: (n) => `${n} isn't as quick as it used to be.`, plain: (n) => `${n} fell in.`,
};
function drawPot() {
  const v = app.pot; if (!v || app.panel?.type !== "pot") return;
  let pet = app.mode !== "preview" && globalThis.FIHPet && FIHPet.current(); const week = parseISO(v.week); // a new household has no pet yet
  if (potSyncAway(v)) pet = FIHPet.current();
  if (pet && pet.away) pet = null; // out on a quest: not at the pot
  const every = v.top.filter((t) => t.n), top = potShowAll ? every : every.slice(0, 6);
  openSheet(`<p class="eyebrow">Everyone's pot · week of ${week.getDate()} ${week.toLocaleDateString("en-GB", { month: "short" })}</p>
    <h1 class="title" style="font-size:24px">${esc(soupName(v))}</h1>
    ${potIntroSeen() ? "" : `<div class="pot-intro"><b>Everyone's pot</b><span>Everyone using FoodIsHard shares this one pot of soup. Add an ingredient a day and watch it change. It's anonymous, a fresh pot starts every Monday, and it's just for fun: it doesn't touch your meals or shopping.</span><button class="btn sm" data-act="potIntroOk">Got it</button></div>`}
    <div class="pot-stage"><div class="pot-scene${pet ? ` has-pet ${potPose(pet)}` : ""}">${pet ? `<div class="pot-pet-clip"><button class="pot-pet" data-act="potPet" aria-label="${esc(pet.name)}">${FIHPet.svg(pet.kind, pet.mood, 128, pet.dirty, pet.cls)}<span class="pot-hands l">${handSvg(pet.kind)}</span><span class="pot-hands r">${handSvg(pet.kind)}</span>${pet.mood === "asleep" ? FIHPet.zzz(36).replace("pet-zzz", "pot-zzz") : ""}</button></div>${potSnacking ? "" : stirSvg(pet.kind)}${pet.cls === "wizard" ? sparkleSvg() : ""}` : ""}${cauldronSvg(v)}</div></div>
    ${potSay ? `<p class="pot-say">${esc(potSay)}</p>` : ""}
    <p class="muted" style="margin:4px 0 10px">${v.total ? `${v.total} thing${v.total === 1 ? "" : "s"} in the pot from all over FoodIsHard` : "Nothing in it yet. Be the first!"}${v.pets ? `, and ${v.pets} pet${v.pets === 1 ? "" : "s"} fell in` : ""}.</p>
    ${top.length ? `<div class="chips wrap" style="margin-bottom:14px">${top.map((t) => `<span class="chip pot-chip"><i class="swatch" style="background:${potColour(t.k)}"></i>${esc(potName(t.k))} ×${t.n}</span>`).join("")}${every.length > 6 ? `<button class="chip" data-act="potAll">${potShowAll ? "Show fewer" : `Show all ${every.length}`}</button>` : ""}</div>` : ""}
    ${v.doneToday && app.mode !== "preview" ? `<p class="pot-done">You've added something today. Come back tomorrow!</p>`
      : `<div class="own-add"><div class="row" style="gap:8px"><input class="input grow" id="potAdd" placeholder="Add an ingredient: carrots, cheddar, cumin…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Add an ingredient to the pot">
          <button class="btn" data-act="potRandom">Surprise me</button></div><div id="potSug" class="own-sug" hidden></div></div>`}
    ${globalThis.FIHPet && (FIHPet.found() || v.plot || (v.tin || []).length || (v.pending || []).length || v.quest) ? plotCard(v) : ""}
    ${v.past.length ? `<p class="section-label">Served before</p><div class="list">${v.past.map((p) => `<div class="rrow" style="cursor:default"><span class="grow"><b>${esc(soupName(p))}</b><br><span class="small muted">Week of ${parseISO(p.week).getDate()} ${parseISO(p.week).toLocaleDateString("en-GB", { month: "short" })} · ${p.total} thing${p.total === 1 ? "" : "s"}${p.pets ? ` · ${p.pets} pet${p.pets === 1 ? "" : "s"}` : ""}</span></span></div>`).join("")}</div>` : ""}
    <p class="small muted" style="margin-top:14px">Everyone using the app can add to this once a day. New pot every Monday.</p>
    ${app.account && app.account.admin && app.mode === "live" && globalThis.FIHPet ? sandboxHtml(v) : ""}`, { keepScroll: true });
  $("#sheet").classList.add("half"); // a little window from the bottom, not the whole screen: scroll for more
  app.panel = { type: "pot" };
}
async function potCall(path, body) {
  const r = await appFetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(res.error || "Couldn't reach the pot");
  return res;
}
async function potOpen() {
  app.panel = { type: "pot" }; potSay = ""; potSnackStop(); potSnackDone = false; plotHeld = null; // a crop pulled up but not dropped in goes back in the ground (nothing was sent)
  if (!app.pot) openSheet(`<p class="eyebrow">Everyone's pot</p><h1 class="title" style="font-size:24px">Stirring…</h1>`);
  app.panel = { type: "pot" };
  try { app.pot = await potCall("api/pot"); potFetchedAt = Date.now(); potUpdateEntry(); potSyncAway(app.pot); drawPot(); } catch (e) { toast(e.message); }
}
async function potDrop(k) {
  if (app.mode === "preview") { toast("Just a preview: nothing goes in the pot"); return; }
  try { app.pot = await potCall("api/pot", { k }); potFetchedAt = Date.now(); potUpdateEntry(); potSay = `In goes ${potName(k)}. Plop.`; drawPot(); const s = $(".pot-svg"); if (s) s.classList.add("plop"); }
  catch (e) { toast(e.message); }
}
function potSuggestions() {
  const box = $("#potAdd"), sug = $("#potSug"); if (!box || !sug) return;
  const list = typeof ownSuggest === "function" ? ownSuggest(box.value) : [];
  sug.hidden = !list.length;
  sug.innerHTML = list.map((x) => `<button type="button" class="own-sug-row" data-act="potPick" data-k="${x.k}"><b>${esc(x.n)}</b><span class="small muted">${x.close ? "Did you mean?" : ""}</span></button>`).join("");
}
document.addEventListener("input", (e) => { if (e.target.id === "potAdd") potSuggestions(); });

Object.assign(ACTIONS, {
  potOpen: () => potOpen(),
  potAll: () => { potShowAll = !potShowAll; drawPot(); },
  potPlant: () => { plotPicking = true; drawPot(); },
  tinSwap: async (d) => { try { await FIHQuest.resolve(d.s, d.o); potSay = `Swapped: the ${seedName(d.o).toLowerCase()} seed went in the pot.`; drawPot(); } catch (e) { toast(e.message); } },
  tinToss: async (d) => { try { await FIHQuest.resolve(d.s, null); potSay = `In goes ${potName("seed:" + d.s)}. Plop.`; drawPot(); } catch (e) { toast(e.message); } },
  tinPick: (d) => { tinPick = tinPick === +d.i ? null : +d.i; drawPot(); },
  tinTip: async (d) => {
    if (app.mode === "preview") { toast("Just a preview: nothing goes in the pot"); return; }
    try { app.pot = await potCall("api/pot/tin", { seed: d.s }); tinPick = null; potUpdateEntry(); potSay = `In goes ${potName("seed:" + d.s)}. Plop.`; drawPot(); } catch (e) { toast(e.message); }
  },
  potSeed: (d) => plotDo("plant", d.s),
  potWater: () => plotDo("water"),
  plotPull: () => plotPull(),
  plotDrop: () => plotDrop(),
  potIntroOk: () => { try { localStorage.setItem("fihPotIntro", "1"); } catch { /* fine */ } drawPot(); },
  potPick: (d) => potDrop(d.k),
  potRandom: () => { const ks = Object.keys(app.ing.items); potDrop(ks[Math.floor(Math.random() * ks.length)]); },
  potPet: async (d, el) => {
    const pet = globalThis.FIHPet && FIHPet.current(); if (!pet || potPushing) return; // taps during the fall are ignored
    const dodge = (say) => { el.classList.remove("dodge"); void el.offsetWidth; el.classList.add("dodge"); potSay = say; const s = $(".pot-say"); if (s) s.textContent = say; else drawPot(); };
    if (app.pot && app.pot.petToday) return dodge(POT_NO.today(pet.name)); // one a day
    const ways = app.pot ? potWays(pet) : [];
    if (!ways.length) { el.classList.remove("dodge"); void el.offsetWidth; el.classList.add("dodge"); potSay = [`${pet.name} saw what happened last time. Nope.`, `${pet.name} sidesteps you neatly.`, `Not a chance, says ${pet.name}.`][Math.floor(Math.random() * 3)]; const s = $(".pot-say"); if (s) s.textContent = potSay; else drawPot(); return; }
    const why = ways[0]; potSnackStop();
    const face = el.querySelector("svg"); if (face) face.outerHTML = FIHPet.svg(pet.kind, "shocked", 128, false, pet.cls); // !
    el.classList.add("fall"); const st = $(".pot-stir"); if (st) st.remove(); // the spoon goes, the hands go up; in it goes, no questions asked
    potPushing = true;
    const zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })(); // night by this phone's clock
    const send = potCall("api/pot/pet", { kind: pet.kind, why, cls: pet.cls, level: pet.level, tz: zone }); send.catch(() => {});
    setTimeout(async () => {
      const hadKey = retroUnlocked();
      try { app.pot = await send; }
      catch (e) { // the answer didn't come back: ask the pot what actually happened, and go with that
        potPushing = false;
        try { const v = await potCall("api/pot"); app.pot = v; if (v.petToday) { FIHPet.lose(why); potSay = `${pet.name} fell in.`; } else { potSay = ""; toast(e.message); } } catch { toast(e.message); }
        potUpdateEntry(); drawPot(); return;
      }
      potPushing = false;
      if (!app.pot.dodged) FIHPet.lose(why);
      potUpdateEntry();
      potSay = app.pot.today ? POT_NO.today(pet.name) : app.pot.dodged ? `${pet.name} wriggles out just in time.` : `${POT_FELL[why](pet.level >= 20 ? `${pet.title}, level ${pet.level},` : pet.name)} Oops.${pet.level >= 20 ? " The whole pot sparkles for a moment." : ""} Something's sprouting back in the garden…${!hadKey && retroUnlocked() ? " And something new has turned up in Settings." : ""}`;
      drawPot();
      if (!app.pot.dodged && pet.level >= 20) { const sv = $(".pot-svg"); if (sv) sv.classList.add("sparkle"); } // a moment of glory
    }, 900);
  },
});

// ---- admin sandbox: set up a pet, the plot and the pot for testing, without waiting days ----
function sandboxHtml(v) {
  const p = FIHPet.current(), opt = (v, cur, label) => `<option value="${v}"${v === cur ? " selected" : ""}>${label}</option>`;
  return `<div class="pot-sandbox"><p class="eyebrow" style="margin-top:22px">Admin only</p><h2 class="h2" style="margin:0 0 4px">Sandbox</h2>
    ${app.staging ? "" : `<p class="small muted">"No pot limits" and the plot and pot tools are on the test version only.</p>`}
    <label class="row between" style="margin:8px 0${app.staging ? "" : ";display:none"}"><span><b>No pot limits for me</b></span><span class="switch"><input type="checkbox" data-act="sbLimits" ${v.testing ? "checked" : ""}><i></i></span></label>
    <p class="section-label">Pet (this phone)</p>
    <div class="card" style="padding:12px 14px;display:grid;gap:8px">
      <label class="row between">Kind <select class="input" id="sbKind" style="width:auto">${FIHPet.kinds().map((k) => opt(k, p && p.kind, k)).join("")}</select></label>
      <label class="row between">Class <select class="input" id="sbCls" style="width:auto">${opt("", p ? p.cls : "", "none")}${Object.entries(FIHPet.classes()).map(([k, v]) => opt(k, p && p.cls, v)).join("")}</select></label>
      <label class="row between">Level <input class="input" id="sbLevel" type="number" min="1" max="999" value="${p ? p.level : 1}" style="width:90px"></label>
      <label class="row between">Age in days <input class="input" id="sbDays" type="number" min="0" max="999" value="${p ? p.days : 0}" style="width:90px"></label>
      <div class="row wrap" style="gap:8px"><button class="btn sm primary" data-act="sbApply">${p ? "Set" : "Hatch"}</button><button class="btn sm" data-act="sbEgg">Back to an egg</button></div>
    </div>
    <p class="section-label">Mood</p>
    <div class="chips wrap">${["sleepy", "hungry", "stuffed", "mucky", "old", "level10", "reset"].map((w) => `<button class="chip" data-act="sbMood" data-w="${w}">${w === "level10" ? "Level 10" : w[0].toUpperCase() + w.slice(1)}</button>`).join("")}</div>
    ${app.staging ? `<p class="section-label">Plot and pot (test version only)</p>
    <div class="chips wrap"><button class="chip" data-act="sbServer" data-a="grow">Grow my plot now</button><button class="chip" data-act="sbServer" data-a="clearPlot">Clear my plot</button>
      <button class="chip" data-act="sbServer" data-a="emptyPot">Empty this week's pot</button><button class="chip" data-act="sbServer" data-a="forgetMe">Forget my pot history</button></div>`
      : `<p class="small muted" style="margin-top:14px">Plot and pot tools are on the test version only.</p>`}
    <p class="section-label">Quests</p>
    <div class="chips wrap"><button class="chip" data-act="sbQuest" data-a="start">Send on a quest</button>${app.staging ? `<button class="chip" data-act="sbQuest" data-a="questBack">Bring back now</button><button class="chip" data-act="sbQuest" data-a="questReset">Cancel and allow another today</button>` : ""}</div>
    ${app.staging ? `<p class="section-label">Seed tin (test version only)</p>
    <div class="row wrap" style="gap:8px"><select class="input" id="sbSeed" style="width:auto">${Object.keys(SPECIAL_COLOUR).map((k) => `<option value="${k}">${seedName(k)}</option>`).join("")}</select>
      <button class="btn sm" data-act="sbGive">Put in my tin</button><button class="btn sm" data-act="sbServer" data-a="emptyTin">Empty my tin</button></div>` : ""}
    <p class="section-label">Quest odds</p>
    <div class="row wrap" style="gap:8px;align-items:center"><label>Level <input class="input" id="sbOddsLevel" type="number" min="1" max="999" value="${p ? Math.max(10, p.level) : 20}" style="width:80px"></label>
      <select class="input" id="sbOddsCls" style="width:auto">${opt("", "", "no class")}${Object.entries(FIHPet.classes()).map(([k, v]) => opt(k, p && p.cls, v)).join("")}</select>
      <button class="btn sm" data-act="sbOdds">Roll 1,000 quests</button></div>
    <p class="small" id="sbOddsOut" style="margin-top:8px"></p></div>`;
}
/** Redraw the pot after a sandbox change, staying where you'd scrolled to. */
function sbRedraw() { if (app.panel && app.panel.type === "pot") drawPot(); }
Object.assign(ACTIONS, {
  sbApply: () => { FIHPet.sandbox({ kind: $("#sbKind").value, cls: $("#sbCls").value, level: $("#sbLevel").value, days: $("#sbDays").value }); toast("Pet set"); sbRedraw(); },
  sbEgg: () => { FIHPet.sandbox({ egg: true }); toast("Back to an egg"); sbRedraw(); },
  sbMood: (d) => { FIHPet.test(d.w); potSnackStop(); potSnackDone = false; potSay = ""; sbRedraw(); },
  sbLimits: async (d, el) => { try { await accountCall("api/admin/pot-test", { on: el.checked }); app.pot = await potCall("api/pot"); potFetchedAt = Date.now(); toast(el.checked ? "Pot limits off for you" : "Pot limits back on"); sbRedraw(); } catch (e) { toast(e.message); } },
  sbQuest: async (d) => {
    try {
      if (d.a === "start") { const p = FIHPet.current(); if (!p) throw new Error("Hatch a pet first"); const r = await FIHQuest.start(p.level, p.cls); FIHPet.setAway(r.until); toast("Off on a quest"); sbRedraw(); return; }
      const r = await appFetch("api/admin/pot-sandbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: d.a }) }), res = await r.json();
      if (!r.ok) throw new Error(res.error || "Didn't work"); app.pot = res;
      FIHPet.setAway(d.a === "questBack" ? Date.now() - 1 : 0); toast(d.a === "questBack" ? "Back now: open the pet to see what it found" : "Quest cancelled"); sbRedraw();
    } catch (e) { toast(e.message); }
  },
  sbGive: () => ACTIONS.sbServer({ a: "give:" + $("#sbSeed").value }),
  sbOdds: async () => {
    try { const r = await appFetch("api/admin/pot-odds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ level: +$("#sbOddsLevel").value, cls: $("#sbOddsCls").value }) }), res = await r.json();
      if (!r.ok) throw new Error(res.error || "Didn't work");
      const t = res.tally, all = Object.values(t).reduce((a, b) => a + b, 0), pc = (n) => `${Math.round(((n || 0) / 1000) * 1000) / 10}%`;
      $("#sbOddsOut").textContent = `Per quest: ordinary ${pc(t.ordinary)} · name seed ${pc(t.name)} · rare ${pc(t.rare)}${all > 1000 ? ` · ${all - 1000} extra finds` : ""}`;
    } catch (e) { toast(e.message); }
  },
  sbServer: async (d) => {
    if (d.a === "emptyPot" && !(await askConfirm("Empty this week's pot on the test version, for everyone testing?", { ok: "Empty it" }))) return;
    try { const r = await appFetch("api/admin/pot-sandbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: d.a }) }), res = await r.json();
      if (!r.ok) throw new Error(res.error || "Didn't work"); app.pot = res; potFetchedAt = Date.now(); potUpdateEntry(); toast("Done"); sbRedraw(); } catch (e) { toast(e.message); }
  },
});

/** Quests, for the pet's own screen: the server keeps the clock and decides what comes back. */
globalThis.FIHQuest = {
  start: async (level, cls) => { const r = await potCall("api/pot/quest", { act: "start", level, cls }); app.pot = r; potFetchedAt = Date.now(); return { until: r.quest.until }; },
  collect: async () => {
    const r = await potCall("api/pot/quest", { act: "collect" }); app.pot = r; potFetchedAt = Date.now(); potUpdateEntry();
    const pet = FIHPet.current() || { name: "It" }, crop = (id) => ((r.seeds || []).find((x) => x.id === id) || {}).crop;
    // an ordinary find is the veg itself, straight into the pot; a special one is a seed, for the tin
    const veg = r.found.filter((id) => !r.special[id]), seeds = r.found.filter((id) => r.special[id]);
    const bits = [...veg.map((id) => `some ${potName(crop(id) || id)}`), ...seeds.map((id) => `${anA(seedName(id))} ${seedName(id).toLowerCase()} seed`)];
    const list = bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}` : bits[0];
    const after = [veg.length ? (!seeds.length ? " Into the pot they go." : ` The ${potName(crop(veg[0]) || veg[0])} went in the pot.`) : "",
      seeds.length && r.overflow.length < seeds.length ? ` ${seeds.length - r.overflow.length > 1 ? "The seeds are" : "The seed's"} in your seed tin.` : "",
      r.overflow.length ? " Your seed tin's full: choose what to keep." : ""].join("");
    return { say: `${pet.name} found ${list}!${after}` };
  },
  /** A find waiting because the tin was full (shown on the pet's screen and under the plot). */
  pending: () => { const v = app.pot || {}; return (v.pending || []).length ? { seed: v.pending[0], tin: v.tin || [], name: (id) => seedName(id) } : null; },
  resolve: async (seed, out) => { app.pot = await potCall("api/pot/tin", out ? { seed, act: "swap", out } : { seed, act: "toss" }); potFetchedAt = Date.now(); potUpdateEntry(); },
};
