/* FoodIsHard: the plot under the communal pot, and the seed tin.
   Plant a seed, water it once a day, pull it up and drop it in the pot. Uses the pot's helpers (pot.js loads first). */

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
    if ((act === "plant" || act === "water") && petCan("xp")) FIHPet.xp(act);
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
    if (petCan("xp")) FIHPet.xp("harvest");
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

Object.assign(ACTIONS, {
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
});
