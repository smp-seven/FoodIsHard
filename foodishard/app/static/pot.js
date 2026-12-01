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
const potName = (k) => (k.startsWith("pet:") ? ((b) => { const w = [b.how, b.level ? `level ${b.level}` : "", b.cls, "pet"].filter(Boolean).join(" "); return `${anA(w)} ${w} ${b.kind}`; })(petBits(k)) : ((app.ing.items[k] || {}).n || k).replace(/\s*\(.*\)/, "").toLowerCase());
// What colour a thing turns the soup: by what it is where we can tell, otherwise by its aisle
const POT_WORD_COLOUR = [[/tomato|pepper|chilli|paprika|harissa|ketchup|radish|strawberr|raspberr|cherr/, "#c8412c"], [/beetroot|red cabbage|plum|blueberr|blackberr/, "#7a2a4f"],
  [/carrot|squash|sweet potato|orange|mango|apricot|turmeric|curry|lentil/, "#e08a2c"], [/spinach|kale|pea|bean|herb|basil|coriander|parsley|mint|broccoli|courgette|cabbage|leek|pesto|lettuce|rocket|cucumber|lime|edamame|green/, "#6aa84f"],
  [/chickpea|cannellini|butter bean|haricot|hummus|houmous|tahini|oat|rice|pasta|noodle|flour|bread|potato|parsnip|onion|garlic|tofu|cauliflower|couscous/, "#e3cc98"],
  [/cheese|cheddar|mozzarella|cream|milk|yoghurt|butter|mascarpone|ricotta|paneer|halloumi|feta/, "#f3e6be"], [/mushroom|cumin|cinnamon|soy|miso|chocolate|cocoa|coffee|marmite|gravy/, "#7a5232"]];
const potColour = (k) => {
  if (k.startsWith("pet:")) { const { how, kind } = petBits(k); return how === "dirty" ? "#8a6a44" : PET_COLOUR[kind] || "#d9a865"; } // a dirty one's muddy
  const m = app.ing.items[k] || {}, n = (m.n || "").toLowerCase(), hit = POT_WORD_COLOUR.find(([re]) => re.test(n));
  return hit ? hit[1] : POT_AISLE_COLOUR[m.a] || "#a08060";
};
const hashOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** This week's soup, named after what's in it (the same name for everyone). */
function soupName(v) {
  if (!v.total) return "An empty pot";
  // the two biggest ingredients, plus any pets that fell in (however few): they always make the name
  const h = hashOf(v.week), pets = [...new Set(v.top.filter((t) => t.k.startsWith("pet:")).map((t) => petWord(t.k)))].slice(0, 2);
  const names = [...v.top.filter((t) => !t.k.startsWith("pet:")).slice(0, 2).map((t) => potName(t.k)), ...pets];
  const top = names.length > 2 ? [names.slice(0, -1).join(", "), names[names.length - 1]] : names;
  const adj = ["Hearty", "Mysterious", "Bubbling", "Questionable", "Golden", "Rustic", "Chaotic", "Velvety", "Bold", "Suspicious"][h % 10];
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
  const W = 48, H = 36, soup = mixColour(v.top), cells = [];
  const px = (x, y, c, cls = "") => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"${cls ? ` class="${cls}"` : ""}/>`);
  for (let y = 12; y < 33; y++) for (let x = 4; x < 44; x++) { // the body: a wide bowl
    const dx = (x + 0.5 - 24) / 20, dy = (y + 0.5 - 12) / 21;
    if (dx * dx + dy * dy > 1) continue;
    const edge = ((x - 0.5 - 24) / 20) ** 2 + dy * dy > 1 || ((x + 1.5 - 24) / 20) ** 2 + dy * dy > 1 || dx * dx + ((y + 1.5 - 12) / 21) ** 2 > 1;
    // Rounded shading: rings of light around a point on the upper left, dithered where they meet, and a curved glint
    const d = Math.hypot(dx + 0.38, (dy - 0.22) * 1.15) + (((x + y) & 1) ? 0.04 : -0.04);
    const g = Math.hypot(dx + 0.5, dy - 0.32), glint = g > 0.16 && g < 0.24 && dx < -0.44 && dy < 0.46 && dy > 0.2;
    px(x, y, edge ? "#1c1f22" : glint ? "#8a939a" : d < 0.32 ? "#525a61" : d < 0.62 ? "#41474d" : d < 0.92 ? "#33383d" : "#272b2f");
  }
  for (let x = 3; x < 45; x++) { px(x, 11, x === 3 || x === 44 ? "#1c1f22" : "#4a5157"); px(x, 12, "#1c1f22"); } // rim
  const lighter = "#" + [1, 3, 5].map((i) => Math.min(255, parseInt(soup.slice(i, i + 2), 16) + 28).toString(16).padStart(2, "0")).join("");
  for (let x = 5; x < 43; x++) px(x, 10, soup); // the soup, mounded a little above the rim
  for (let x = 8; x < 40; x++) px(x, 9, x % 6 === 1 ? lighter : soup);
  for (let x = 13; x < 35; x++) px(x, 8, x % 5 === 0 ? lighter : soup);
  [[1, 15], [1, 16], [2, 14], [2, 17], [46, 15], [46, 16], [45, 14], [45, 17]].forEach(([x, y]) => px(x, y, "#5a6168")); // handles
  [[13, 33], [14, 34], [34, 33], [33, 34], [23, 33], [24, 33]].forEach(([x, y]) => px(x, y, "#5a6168")); // legs
  for (let x = 12; x < 37; x++) if ((x * 5) % 7 < 3) px(x, 35, x % 2 ? "#e0702a" : "#f2b33a", "flame"); // a little fire
  const chunks = v.total ? v.top.slice(0, 4).map((t) => potColour(t.k)) : ["#cfe6fb"]; // empty: just a few bubbles in the water
  [[11, 8], [19, 7], [28, 7], [36, 8], [15, 9], [32, 9]].forEach(([x, y], i) => { const c = chunks[i % Math.max(1, chunks.length)] || "#fff"; px(x, y, c, `bub b${i % 3}`); px(x + 1, y, c, `bub b${i % 3}`); });
  [[18, 4], [24, 2], [30, 4], [21, 0], [27, 1]].forEach(([x, y], i) => { px(x, y, "#ffffff", `steam s${i % 3}`); px(x + 1, y, "#ffffff", `steam s${i % 3}`); });
  return `<svg class="pot-svg" viewBox="0 0 ${W} ${H}" width="${w}" height="${Math.round(w * H / W)}" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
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
let plotPicking = false;
const SEED_NAME = (id) => id[0].toUpperCase() + id.slice(1);
/** The plot as pixels: a mound of soil (darker once watered today) and whatever's growing in it. */
function plotSvg(pl) {
  const cells = [], px = (x, y, c) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`), wet = pl && pl.wateredToday;
  const top = wet ? "#6a4426" : "#9a6a3c", body = wet ? "#4a2f1a" : "#6b4426", dark = wet ? "#3a2414" : "#523319";
  for (let y = 12; y < 18; y++) { const [a, b] = y === 12 ? [8, 23] : y === 13 ? [6, 25] : [4, 27]; for (let x = a; x <= b; x++) px(x, y, y === 12 || (y === 13 && (x < 8 || x > 23)) ? top : (x * 7 + y * 3) % 11 === 0 ? dark : body); }
  if (wet) [[9, 12], [20, 13], [13, 14], [24, 15]].forEach(([x, y]) => px(x, y, "#7fb6dd"));
  if (pl) {
    const G = "#4f8a3a", L = "#7bb064", stage = pl.ready ? 3 : !pl.water ? 0 : pl.water / pl.need < 0.5 ? 1 : 2;
    if (stage === 0) { px(15, 11, "#c8a46a"); px(16, 11, "#a8844a"); }
    if (stage >= 1) { px(16, 11, G); px(16, 10, G); px(15, 9, L); px(17, 9, G); px(14, 8, L); px(18, 8, G); }
    if (stage >= 2) { for (let y = 5; y <= 9; y++) px(16, y, G); [[13, 7], [12, 6], [19, 7], [20, 6], [14, 5], [18, 5], [15, 4], [17, 4], [16, 3]].forEach(([x, y]) => px(x, y, x < 16 ? L : G)); }
    if (stage === 3) { const c = potColour(pl.crop); for (let x = 14; x <= 18; x++) { px(x, 11, c); if (x > 14 && x < 18) px(x, 12, c); } px(23, 4, "#ffe27a"); px(22, 5, "#ffe27a"); px(24, 5, "#ffe27a"); px(23, 6, "#ffe27a"); }
  }
  return `<svg class="plot-svg" viewBox="0 0 32 18" width="144" height="81" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}
function plotCard(v) {
  const pl = v.plot;
  let say, btn;
  if (!pl) {
    say = "An empty plot.";
    btn = plotPicking ? `<span class="small muted">Pick a seed:</span>` : `<button class="btn sm" data-act="potPlant">Plant a seed</button>`;
  } else if (pl.ready) { say = `${esc(potName(pl.crop))[0].toUpperCase() + esc(potName(pl.crop)).slice(1)}, ready to pick!`; btn = `<button class="btn sm primary" data-act="potHarvest">Harvest into the pot</button>`; }
  else { say = `${SEED_NAME(pl.seed)} · watered ${pl.water} of ${pl.need} days`; btn = pl.wateredToday ? `<span class="small muted">Watered today</span>` : `<button class="btn sm" data-act="potWater">Water</button>`; }
  const seeds = !pl && plotPicking ? `<div class="chips wrap plot-seeds">${(v.seeds || []).map((x) => `<button class="chip" data-act="potSeed" data-s="${x.id}">${SEED_NAME(x.id)} · ${x.days} days</button>`).join("")}</div>` : "";
  return `<p class="section-label">Your plot</p><div class="card pot-plot"><div class="row" style="gap:14px;align-items:center">${plotSvg(pl)}<div class="grow"><p style="margin:0 0 6px">${say}</p>${btn}</div></div>${seeds}</div>`;
}
async function plotDo(act, seed) {
  if (app.mode === "preview") { toast("Just a preview: nothing grows here"); return; }
  try {
    app.pot = await potCall("api/pot/plot", { act, seed }); plotPicking = false; potUpdateEntry();
    potSay = act === "harvest" ? `In go ${potName(app.pot.harvested)}, fresh from your plot. Plop.` : act === "plant" ? "Planted." : "";
    drawPot(); if (act === "harvest") { const sv = $(".pot-svg"); if (sv) sv.classList.add("plop"); }
  } catch (e) { toast(e.message); }
}
/** One hand on its own: thrown up in the air as the pet goes in. */
function handSvg(kind) {
  const cells = [], hand = PET_COLOUR[kind] || "#d9a865";
  handCells((x, y, c) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`), 0, 0, hand, lighten(hand));
  return `<svg viewBox="0 0 5 5" width="25" height="25" shape-rendering="crispEdges" aria-hidden="true">${cells.join("")}</svg>`;
}

/** Keep the little pot on Tonight up to date: fetched quietly in the background, at most every couple of minutes. */
let potFetchedAt = 0;
function potRefreshEntry() {
  if (!["live", "preview"].includes(app.mode) || Date.now() - potFetchedAt < 120000) return;
  potFetchedAt = Date.now();
  potCall("api/pot").then((v) => { app.pot = v; potUpdateEntry(); }).catch(() => { potFetchedAt = 0; });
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
  const pet = app.mode !== "preview" && globalThis.FIHPet && FIHPet.current(), week = parseISO(v.week); // a new household has no pet yet
  const top = v.top.filter((t) => t.n).slice(0, 6);
  openSheet(`<p class="eyebrow">Everyone's pot · week of ${week.getDate()} ${week.toLocaleDateString("en-GB", { month: "short" })}</p>
    <h1 class="title" style="font-size:24px">${esc(soupName(v))}</h1>
    ${potIntroSeen() ? "" : `<div class="pot-intro"><b>Everyone's pot</b><span>Everyone using FoodIsHard shares this one pot of soup. Add an ingredient a day and watch it change. It's anonymous, a fresh pot starts every Monday, and it's just for fun: it doesn't touch your meals or shopping.</span><button class="btn sm" data-act="potIntroOk">Got it</button></div>`}
    <div class="pot-stage"><div class="pot-scene${pet ? ` has-pet ${potPose(pet)}` : ""}">${pet ? `<div class="pot-pet-clip"><button class="pot-pet" data-act="potPet" aria-label="${esc(pet.name)}">${FIHPet.svg(pet.kind, pet.mood, 128, pet.dirty, pet.cls)}<span class="pot-hands l">${handSvg(pet.kind)}</span><span class="pot-hands r">${handSvg(pet.kind)}</span>${pet.mood === "asleep" ? FIHPet.zzz(36).replace("pet-zzz", "pot-zzz") : ""}</button></div>${potSnacking ? "" : stirSvg(pet.kind)}${pet.cls === "wizard" ? sparkleSvg() : ""}` : ""}${cauldronSvg(v)}</div></div>
    ${v.testing && pet ? `<div class="chips wrap" style="justify-content:center;margin:4px 0 8px">${["sleepy", "hungry", "stuffed", "mucky", "old", "level10", "reset"].map((w) => `<button class="chip" data-act="potTest" data-w="${w}">${w === "level10" ? "Level 10" : w[0].toUpperCase() + w.slice(1)}</button>`).join("")}</div>` : ""}
    ${potSay ? `<p class="pot-say">${esc(potSay)}</p>` : ""}
    <p class="muted" style="margin:4px 0 10px">${v.total ? `${v.total} thing${v.total === 1 ? "" : "s"} in the pot from all over FoodIsHard` : "Nothing in it yet. Be the first!"}${v.pets ? `, and ${v.pets} pet${v.pets === 1 ? "" : "s"} fell in` : ""}.</p>
    ${top.length ? `<div class="chips wrap" style="margin-bottom:14px">${top.map((t) => `<span class="chip pot-chip"><i class="swatch" style="background:${potColour(t.k)}"></i>${esc(potName(t.k))} ×${t.n}</span>`).join("")}</div>` : ""}
    ${v.doneToday && app.mode !== "preview" ? `<p class="pot-done">You've added something today. Come back tomorrow!</p>`
      : `<div class="own-add"><div class="row" style="gap:8px"><input class="input grow" id="potAdd" placeholder="Add an ingredient: carrots, cheddar, cumin…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Add an ingredient to the pot">
          <button class="btn" data-act="potRandom">Surprise me</button></div><div id="potSug" class="own-sug" hidden></div></div>`}
    ${plotCard(v)}
    ${v.past.length ? `<p class="section-label">Served before</p><div class="list">${v.past.map((p) => `<div class="rrow" style="cursor:default"><span class="grow"><b>${esc(soupName(p))}</b><br><span class="small muted">Week of ${parseISO(p.week).getDate()} ${parseISO(p.week).toLocaleDateString("en-GB", { month: "short" })} · ${p.total} thing${p.total === 1 ? "" : "s"}${p.pets ? ` · ${p.pets} pet${p.pets === 1 ? "" : "s"}` : ""}</span></span></div>`).join("")}</div>` : ""}
    <p class="small muted" style="margin-top:14px">Everyone using the app can add to this once a day. New pot every Monday.</p>`, { keepScroll: true });
  app.panel = { type: "pot" };
}
async function potCall(path, body) {
  const r = await appFetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(res.error || "Couldn't reach the pot");
  return res;
}
async function potOpen() {
  app.panel = { type: "pot" }; potSay = ""; potSnackStop(); potSnackDone = false;
  if (!app.pot) openSheet(`<p class="eyebrow">Everyone's pot</p><h1 class="title" style="font-size:24px">Stirring…</h1>`);
  app.panel = { type: "pot" };
  try { app.pot = await potCall("api/pot"); potFetchedAt = Date.now(); potUpdateEntry(); drawPot(); } catch (e) { toast(e.message); }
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
  potPlant: () => { plotPicking = true; drawPot(); },
  potSeed: (d) => plotDo("plant", d.s),
  potWater: () => plotDo("water"),
  potHarvest: () => plotDo("harvest"),
  potIntroOk: () => { try { localStorage.setItem("fihPotIntro", "1"); } catch { /* fine */ } drawPot(); },
  potTest: (d) => { FIHPet.test(d.w); potSnackStop(); potSnackDone = false; potSay = ""; drawPot(); }, // only shown while an admin has the pot's limits off
  potPick: (d) => potDrop(d.k),
  potRandom: () => { const ks = Object.keys(app.ing.items); potDrop(ks[Math.floor(Math.random() * ks.length)]); },
  potPet: async (d, el) => {
    const pet = globalThis.FIHPet && FIHPet.current(); if (!pet) return;
    const dodge = (say) => { el.classList.remove("dodge"); void el.offsetWidth; el.classList.add("dodge"); potSay = say; const s = $(".pot-say"); if (s) s.textContent = say; else drawPot(); };
    if (app.pot && app.pot.petToday) return dodge(POT_NO.today(pet.name)); // one a day
    const ways = app.pot ? potWays(pet) : [];
    if (!ways.length) { el.classList.remove("dodge"); void el.offsetWidth; el.classList.add("dodge"); potSay = [`${pet.name} saw what happened last time. Nope.`, `${pet.name} sidesteps you neatly.`, `Not a chance, says ${pet.name}.`][Math.floor(Math.random() * 3)]; const s = $(".pot-say"); if (s) s.textContent = potSay; else drawPot(); return; }
    const why = ways[0]; potSnackStop();
    const face = el.querySelector("svg"); if (face) face.outerHTML = FIHPet.svg(pet.kind, "shocked", 128, false, pet.cls); // !
    el.classList.add("fall"); const st = $(".pot-stir"); if (st) st.remove(); // the spoon goes, the hands go up; in it goes, no questions asked
    setTimeout(async () => {
      const hadKey = retroUnlocked();
      try { app.pot = await potCall("api/pot/pet", { kind: pet.kind, why, cls: pet.cls, level: pet.level }); } catch (e) { toast(e.message); return; }
      if (!app.pot.dodged) FIHPet.lose(why);
      potUpdateEntry();
      potSay = app.pot.today ? POT_NO.today(pet.name) : app.pot.dodged ? `${pet.name} wriggles out just in time.` : `${POT_FELL[why](pet.level >= 20 ? `${pet.title}, level ${pet.level},` : pet.name)} Oops.${pet.level >= 20 ? " The whole pot sparkles for a moment." : ""} Something's sprouting back in the garden…${!hadKey && retroUnlocked() ? " And something new has turned up in Settings." : ""}`;
      drawPot();
      if (!app.pot.dodged && pet.level >= 20) { const sv = $(".pot-svg"); if (sv) sv.classList.add("sparkle"); } // a moment of glory
    }, 900);
  },
});

// ---- admin sandbox: set up a pet, the plot and the pot for testing, without waiting days ----
function openPetSandbox() {
  const p = FIHPet.current(), opt = (v, cur, label) => `<option value="${v}"${v === cur ? " selected" : ""}>${label}</option>`;
  openSheet(`<p class="eyebrow">Admin</p><h1 class="title" style="font-size:24px">Pet and pot sandbox</h1>
    <p class="section-label">Pet (this phone)</p>
    <div class="card" style="padding:12px 14px;display:grid;gap:8px">
      <label class="row between">Kind <select class="input" id="sbKind" style="width:auto">${FIHPet.kinds().map((k) => opt(k, p && p.kind, k)).join("")}</select></label>
      <label class="row between">Class <select class="input" id="sbCls" style="width:auto">${opt("", p ? p.cls : "", "none")}${Object.entries(FIHPet.classes()).map(([k, v]) => opt(k, p && p.cls, v)).join("")}</select></label>
      <label class="row between">Level <input class="input" id="sbLevel" type="number" min="1" max="999" value="${p ? p.level : 1}" style="width:90px"></label>
      <label class="row between">Age in days <input class="input" id="sbDays" type="number" min="0" max="999" value="${p ? p.days : 0}" style="width:90px"></label>
      <div class="row wrap" style="gap:8px"><button class="btn sm primary" data-act="sbApply">${p ? "Set" : "Hatch"}</button><button class="btn sm" data-act="sbEgg">Back to an egg</button></div>
    </div>
    <p class="section-label">Mood</p>
    <div class="chips wrap">${["sleepy", "hungry", "stuffed", "mucky", "old", "reset"].map((w) => `<button class="chip" data-act="sbMood" data-w="${w}">${w[0].toUpperCase() + w.slice(1)}</button>`).join("")}</div>
    ${app.staging ? `<p class="section-label">Plot and pot (test version only)</p>
    <div class="chips wrap"><button class="chip" data-act="sbServer" data-a="grow">Grow my plot now</button><button class="chip" data-act="sbServer" data-a="clearPlot">Clear my plot</button>
      <button class="chip" data-act="sbServer" data-a="emptyPot">Empty this week's pot</button><button class="chip" data-act="sbServer" data-a="forgetMe">Forget my pot history</button></div>`
      : `<p class="small muted" style="margin-top:14px">Plot and pot tools are on the test version only.</p>`}
    <p class="small muted" style="margin-top:14px">Quests will appear here once they're built.</p>`);
}
Object.assign(ACTIONS, {
  petSandbox: () => openPetSandbox(),
  sbApply: () => { FIHPet.sandbox({ kind: $("#sbKind").value, cls: $("#sbCls").value, level: $("#sbLevel").value, days: $("#sbDays").value }); toast("Pet set"); openPetSandbox(); },
  sbEgg: () => { FIHPet.sandbox({ egg: true }); toast("Back to an egg"); openPetSandbox(); },
  sbMood: (d) => { FIHPet.test(d.w); toast(`Pet: ${d.w}`); },
  sbServer: async (d) => {
    if (d.a === "emptyPot" && !(await askConfirm("Empty this week's pot on the test version, for everyone testing?", { ok: "Empty it" }))) return;
    try { const r = await appFetch("api/admin/pot-sandbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: d.a }) }), res = await r.json();
      if (!r.ok) throw new Error(res.error || "Didn't work"); app.pot = res; potFetchedAt = Date.now(); potUpdateEntry(); toast("Done"); } catch (e) { toast(e.message); }
  },
});
