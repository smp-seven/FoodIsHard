// "Your meals": a household's own dinners. Each one is turned into an ordinary recipe when the app draws, so the
// week, shopping list, portions, budget and allergy checks all work on it unchanged. Ingredients picked from the
// catalogue are priced and sorted into aisles; ones typed in go on the list under Other, without a price.
// They're never picked by "Choose for me": that stays the app's own, balanced choice.

const OWN_FAMILY = { id: "own", name: "Your meal", plural: "Your meals", another: "Another" };
/** The unit an own meal's ingredient is counted in behind the scenes: the pack's unit, so it can be priced
    (cupboard and spice-rack things keep their spoon, like in the app's recipes). */
function ownUnit(k) { const m = app.ing.items[k]; if (!m) return ""; return m.c ? (m.u != null ? m.u : (m.pk && m.pk[1]) || "") : (m.pk ? m.pk[1] || "" : m.u || ""); }
const UNIT_NAMES = { "": "each", g: "g", kg: "kg", ml: "ml", l: "litres", tsp: "tsp", tbsp: "tbsp", tin: "tins", slices: "slices", pack: "packs" };
const TYPED_UNITS = ["", "g", "kg", "ml", "l", "tsp", "tbsp", "tin", "pack"]; // for typed-in ingredients
const TO_SMALL = { kg: ["g", 1000], l: ["ml", 1000] }; // kg and litres are kept as g and ml, so amounts add up on the list
/** Grams in one of a unit, for this ingredient (0 if we can't tell). Spoons of a liquid count as 5 and 15 ml. */
function gramsPer(k, u) {
  const m = app.ing.items[k] || {}, g = +m.g || 0;
  switch (u) {
    case "g": case "ml": return 1;
    case "kg": case "l": return 1000;
    case "tsp": return m.u === "tsp" ? g : m.u === "tbsp" ? g / 3 : 5;
    case "tbsp": return m.u === "tbsp" ? g : m.u === "tsp" ? g * 3 : 15;
    default: return g; // each, tins, slices
  }
}
/** The units you can type an amount in, the usual one first. */
function ownUnits(k) {
  const m = app.ing.items[k] || {}, base = ownUnit(k), out = [base];
  const add = (...us) => us.forEach((u) => { if (!out.includes(u) && gramsPer(k, u)) out.push(u); });
  if (base === "ml") add("l", "tsp", "tbsp");
  else if (base === "tsp" || base === "tbsp" || m.c) add("tsp", "tbsp", "g");
  else add("g", "kg");
  if (base === "g") add("kg");
  return out;
}
/** An amount in one unit, in another (null if it can't be converted). */
function convertQty(k, q, from, to) {
  if ((from || "") === (to || "")) return q;
  const a = gramsPer(k, from || ""), b = gramsPer(k, to || "");
  return a && b ? (q * a) / b : null;
}
/** A catalogue ingredient for a typed name, allowing for plurals ("onion" → Onions). */
function ownMatch(name) {
  const n = String(name || "").trim();
  return n ? catalogueMatch(n) || catalogueMatch(n + "s") || catalogueMatch(n.replace(/e?s$/i, "")) : null;
}
const ownTextKey = (t) => "own_" + (String(t).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "item");

/** Own meals as recipes. Typed-in ingredients get a stand-in catalogue entry (app.ownIng), read by ingMeta. */
function ownRecipes() {
  app.ownIng = {};
  if (app.famById) app.famById.own = OWN_FAMILY;
  return (app.state.ownMeals || []).map((m) => {
    const serves = m.serves || 1;
    const ingredients = m.items.map((x) => {
      if (x.k != null) {
        if (!app.ing.items[x.k]) return null; // no longer in the catalogue
        const u = ownUnit(x.k), q = x.q != null ? convertQty(x.k, x.q, x.u || u, u) : null;
        return { k: x.k, q: q != null ? q / serves : null, ...(u ? { u } : {}) };
      }
      const k = ownTextKey(x.t), known = ownMatch(x.t), was = app.ownIng[k];
      const amounts = [...new Set([...(was ? was.amounts : []), x.q == null ? x.a : null].filter(Boolean))]; // older meals: amount as written
      app.ownIng[k] = { n: x.t, a: known ? app.ing.items[known].a : "other", s: "any", own: true, amounts, note: amounts.join("; ") || null };
      if (x.q == null) return { k, q: null, amount: x.a || "" };
      const [u, times] = TO_SMALL[x.u] || [x.u || "", 1];
      return { k, q: (x.q * times) / serves, ...(u ? { u } : {}) };
    }).filter(Boolean);
    const steps = String(m.notes || "").split(/\n+/).map((t) => t.trim()).filter(Boolean).map((t) => ({ t }));
    return { id: m.id, own: true, name: m.name, blurb: "", time: m.time || 30, family: "own", cuisine: "", tags: [], ingredients, steps, baby: {}, serves };
  });
}
const ownUnpriced = (r) => r.ingredients.filter((i) => ingMeta(i.k).own).length;
const unpricedText = (n) => (n ? ` (+${n} not priced)` : "");

// ---- The meal ----
function openOwnMeal(id, { pickDay = null, keepScroll = false } = {}) {
  const r = app.byId[id]; if (!r) return;
  const factor = factorFor(id), blocked = blockedBy(r), cost = recipeCost(r), typed = ownUnpriced(r);
  const ings = effectiveIngredients(r).map((i) => {
    const m = ingMeta(i.k);
    const amt = i.q != null ? fmtQty(i.q * factor, i.u) : m.own ? (i.amount || "") : "some";
    const forAll = m.own && i.q == null && amt && r.serves !== factor ? ` <span class="small">(for ${r.serves})</span>` : ""; // older typed amounts: for the whole recipe, as written
    return `<li><span>${esc(m.n)}${m.own ? ` <span class="pill">Not priced</span>` : ""}</span><span class="muted" style="white-space:nowrap">${esc(amt)}${forAll}</span></li>`;
  }).join("");
  const dayOpts = DOW_LONG.map((_, i) => { const d = addDays(parseISO(app.weekStart), i); return `<option value="${i}">${DOW_LONG[mondayIndex(d)]} ${d.getDate()}</option>`; }).join("");
  const steps = visibleSteps(r);
  openSheet(`<p class="eyebrow">Your meal</p>
    <h1 class="title" style="font-size:27px">${esc(r.name)}</h1>
    ${blocked.length ? `<p class="pill warm" style="white-space:normal;padding:8px 12px">Contains ${esc(blocked.join(", ").toLowerCase())}, so it's hidden from your plans.</p>` : ""}
    <div class="row wrap" style="gap:6px;margin:8px 0 12px"><span class="pill">${r.time} min</span><span class="pill">${money(cost)} a portion${unpricedText(typed)}</span></div>
    <div class="tiles" style="margin-bottom:${typed ? 4 : 12}px">${household().adults.map((pp, idx) => `<button class="tile card" style="background:var(--surface)" data-act="macros" data-id="${id}" data-who="${idx}"><span class="k muted"><span>${esc(pp.name)}</span><span>›</span></span><span class="v">${kcalFor(r, pp.portion).toLocaleString("en-GB")} kcal</span></button>`).join("")}</div>
    ${typed ? `<p class="small muted" style="margin:0 0 12px">Estimated from the listed ingredients: typed-in ones aren't counted.</p>` : ""}
    <div class="row wrap" style="margin-bottom:6px">
      ${pickDay != null ? `<button class="btn primary" data-act="put" data-id="${id}" data-i="${pickDay}">Use for this day</button>`
        : steps.length ? `<button class="btn primary" data-act="cook" data-id="${id}">${icon("play", 16)}Cook</button>` : ""}
      <button class="btn" data-act="ownEdit" data-id="${id}">${icon("edit", 16)}Edit</button>
      ${pickDay == null ? `<select class="input" style="width:auto;min-height:44px" data-set="putDay" data-id="${id}"><option value="">Add to this week…</option>${dayOpts}</select>` : ""}
    </div>
    <p class="section-label">Ingredients · for ${niceNumber(factor)} portions</p>
    <div class="card"><ul class="ing-list">${ings || `<li><span class="muted">No ingredients added</span></li>`}</ul></div>
    ${typed ? `<p class="small muted">Typed-in ingredients go on your shopping list under Other, with their amounts as you wrote them. We can't price them or check them for allergies.</p>` : ""}
    ${kids().length ? `<p class="section-label">Little ones</p><div class="stack" style="gap:8px">${kidNotes(r, { withRules: true })}</div>` : ""}
    ${steps.length ? `<p class="section-label">Method</p><ol class="steps">${steps.map((s) => `<li>${esc(s.t)}</li>`).join("")}</ol>` : ""}`, { keepScroll });
  app.panel = { type: "ownMeal", id };
}

// ---- Adding and editing ----
function ownDraftFrom(form) { // keep what's been typed when the panel redraws
  const d = app.ownDraft; if (!d || !form) return;
  const v = (n) => { const el = form.elements[n]; return el ? el.value : ""; };
  d.name = v("name"); d.serves = v("serves"); d.time = v("time"); d.notes = v("notes");
  d.items.forEach((x, i) => { x.q = v("q" + i); if (form.elements["u" + i]) x.u = v("u" + i); });
}
function openOwnEditor() {
  const d = app.ownDraft;
  const rows = d.items.map((x, i) => {
    const del = `<button type="button" class="btn sm ghost" data-act="ownDel" data-n="${i}" aria-label="Remove">✕</button>`;
    if (x.k != null) {
      const m = ingMeta(x.k);
      const units = ownUnits(x.k), cur = x.u != null && units.includes(x.u) ? x.u : units[0];
      return `<li class="own-row"><span class="grow">${esc(m.n)}</span><input class="input own-q" name="q${i}" inputmode="decimal" value="${esc(x.q ?? "")}" placeholder="${m.c ? "to taste" : "amount"}" aria-label="Amount of ${esc(m.n)}">
        ${units.length > 1 ? `<select class="input own-u" name="u${i}" aria-label="Unit">${units.map((u) => `<option value="${u}"${u === cur ? " selected" : ""}>${UNIT_NAMES[u] ?? u}</option>`).join("")}</select>` : `<span class="small muted own-u">${UNIT_NAMES[cur] ?? cur}</span>`}${del}</li>`;
    }
    const cur = TYPED_UNITS.includes(x.u) ? x.u : "";
    return `<li class="own-row"><span class="grow">${esc(x.t)}<br><span class="small muted">Not priced${x.q == null && x.a ? ` · was "${esc(x.a)}"` : ""}</span></span><input class="input own-q" name="q${i}" inputmode="decimal" value="${esc(x.q ?? "")}" placeholder="amount" aria-label="Amount of ${esc(x.t)}">
      <select class="input own-u" name="u${i}" aria-label="Unit">${TYPED_UNITS.map((u) => `<option value="${u}"${u === cur ? " selected" : ""}>${UNIT_NAMES[u]}</option>`).join("")}</select>${del}</li>`;
  }).join("");
  openSheet(`<p class="eyebrow">Your meals</p><h1 class="title" style="font-size:26px">${d.id ? "Edit your meal" : d.from ? "Make it your own" : "Add your own meal"}</h1>
    ${d.from ? `<p class="own-copy-note small">A copy of <b>${esc(d.from)}</b> to change however you like; the original stays as it is. If you change the main ingredient, check the cooking times: meat and fish must be cooked right through.</p>` : ""}
    <form data-form="ownMeal" class="stack" style="gap:12px">
      <label class="stack" style="gap:4px"><b>Name</b><input class="input" name="name" maxlength="80" required value="${esc(d.name)}" placeholder="e.g. Gran's lasagne" autocomplete="off"></label>
      <div class="row" style="gap:10px">
        <label class="stack grow" style="gap:4px"><b>Serves</b><input class="input" name="serves" type="number" min="1" max="20" inputmode="numeric" value="${esc(d.serves)}"></label>
        <label class="stack grow" style="gap:4px"><b>Minutes</b><input class="input" name="time" type="number" min="1" max="600" inputmode="numeric" value="${esc(d.time)}" placeholder="30"></label></div>
      <div><b>Ingredients</b> <span class="small muted">for the whole recipe</span>
        <ul class="ing-list own-list">${rows || `<li class="muted small">None yet</li>`}</ul>
        <div class="own-add"><div class="row" style="gap:8px"><input class="input grow" id="ownAdd" placeholder="Add: onions, chopped tomatoes, lasagne sheets…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Add an ingredient" aria-controls="ownSug" aria-autocomplete="list">
          <button type="button" class="btn" data-act="ownAddIng">Add</button></div>
          <div id="ownSug" class="own-sug" role="listbox" hidden></div></div>
        <p class="small muted" style="margin:6px 0 0">Pick from the list to get a price and allergy checks. Anything else, like meat or a particular brand, goes on your list under Other.</p></div>
      ${nudges().includes("allergies") ? `<p class="small own-allergy-hint">Any allergies at home? Set them in Settings and we'll check your own meals for them too. <button type="button" class="linkish" data-act="ownAllergies">Set allergies</button></p>` : ""}
      <label class="stack" style="gap:4px"><b>Method</b> <span class="small muted">Optional. One step per line.</span><textarea class="input" name="notes" rows="4" maxlength="3000">${esc(d.notes || "")}</textarea></label>
      <button class="btn lg primary">Save</button>
      ${d.id ? `<button type="button" class="btn ghost" data-act="ownDelete" data-id="${d.id}" style="color:var(--warm)">Delete this meal</button>` : ""}
    </form>`, { keepScroll: true });
  app.panel = { type: "ownEdit" };
}
function startOwnEditor(id, pickDay = null) {
  if (!id && app.ownDraft && app.ownDraft.resume) { app.ownDraft.resume = false; if (pickDay != null) app.ownDraft.pickDay = pickDay; return openOwnEditor(); } // back from setting allergies
  const m = id && (app.state.ownMeals || []).find((x) => x.id === id);
  app.ownDraft = m ? { id: m.id, name: m.name, serves: m.serves, time: m.time || "", notes: m.notes || "", items: clone(m.items), pickDay }
    : { id: null, name: "", serves: Math.max(1, Math.round(household().factor || 4)), time: "", notes: "", items: [], pickDay };
  openOwnEditor();
}
// ---- "Make it my own": copy one of the app's recipes into Your meals to change freely ----
// The app's recipe stays exactly as it is (its steps, timings and little ones' notes are written for its own
// ingredients); the copy is the household's, stamped "User created" like any other own meal.
function copyRecipe(id) {
  const r = app.byId[id]; if (!r || r.own) return;
  const serves = Math.max(1, Math.min(20, Math.round(household().factor || 4)));
  const nice = (q, u) => (u === "g" || u === "ml" ? Math.max(5, Math.round(q / 5) * 5) : Math.round(q * 100) / 100);
  const items = effectiveIngredients(r).slice(0, 40).filter((i) => app.ing.items[i.k]).map((i) => { // as you'd cook it: swaps and allergy changes included
    if (i.q == null) return { k: i.k, q: "" };
    const base = ownUnit(i.k), units = ownUnits(i.k), u = i.u || "";
    if (u === base || units.includes(u)) return { k: i.k, q: String(nice(i.q * serves, u)), ...(u !== base ? { u } : {}) };
    const q = convertQty(i.k, i.q * serves, u, base);
    return { k: i.k, q: q != null ? String(nice(q, base)) : "" };
  });
  const notes = r.steps.filter((st) => !st.baby).map((st) => scaleStep(st.t, serves).replace(/\s*\[\[.*?\]\]/g, "").trim()).filter(Boolean).join("\n").slice(0, 3000);
  app.ownDraft = { id: null, name: `${r.name} (my version)`.slice(0, 80), serves, time: r.time || "", notes, items, pickDay: null, from: r.name };
  openOwnEditor();
}

// ---- Picking an ingredient: suggestions as you type, forgiving typos ----
const lev = (a, b) => { // how many letters apart two words are
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity); // swapped letters count once
  return d[a.length][b.length];
};
/** Catalogue matches for what's typed, best first. close: a near miss (a typo), not a real match. */
function ownSuggest(text) {
  const n = String(text || "").toLowerCase().trim().replace(/\s+/g, " ");
  if (n.length < 2) return [];
  const out = [], entries = Object.entries(app.ing.items);
  for (const [k, m] of entries) {
    const name = m.n.toLowerCase(), words = name.split(/[^a-z]+/).filter(Boolean);
    const s = name.startsWith(n) ? 0 : words.some((w) => w.startsWith(n)) ? 1 : name.includes(n) ? 2 : null;
    if (s != null) out.push({ k, n: m.n, s, close: false });
  }
  if (!out.length && n.length >= 4) for (const [k, m] of entries) { // nothing matches: a typo? compare with each word's start
    const words = m.n.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    const d = Math.min(...words.map((w) => Math.min(lev(w.slice(0, n.length), n), lev(w.slice(0, n.length + 1), n), lev(w, n))));
    if (d <= (n.length >= 7 ? 2 : 1)) out.push({ k, n: m.n, s: 3 + d, close: true });
  }
  return out.sort((a, b) => a.s - b.s || a.n.length - b.n.length || a.n.localeCompare(b.n)).slice(0, 7);
}
function ownShowSuggestions() {
  const box = $("#ownAdd"), sug = $("#ownSug"); if (!box || !sug) return;
  const text = box.value.trim(), list = ownSuggest(text);
  if (!text) { sug.hidden = true; sug.innerHTML = ""; return; }
  const aisle = (k) => (app.ing.aisles.find((a) => a.id === app.ing.items[k].a) || {}).name || "";
  sug.innerHTML = `${list.length && list[0].close ? `<p class="small muted own-sug-note">Did you mean…</p>` : ""}${list.map((x) => `<button type="button" class="own-sug-row" role="option" data-act="ownPick" data-k="${x.k}"><b>${esc(x.n)}</b><span class="small muted">${esc(aisle(x.k))}</span></button>`).join("")}
    <button type="button" class="own-sug-row own-sug-typed" role="option" data-act="ownPick" data-k=""><span>Add "<b>${esc(text.slice(0, 60))}</b>" as typed</span><span class="small muted">Not priced</span></button>`;
  sug.hidden = false;
}
function ownAddItem(k, text) {
  const box = $("#ownAdd"); if (box) ownDraftFrom(box.form);
  const d = app.ownDraft;
  if (d.items.length >= 40) { toast("That's the most ingredients a meal can have"); return; }
  if (k) { if (!d.items.some((x) => x.k === k)) d.items.push({ k, q: "" }); }
  else if (text) d.items.push({ t: (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 60), q: "", u: "" }); // "lasagne sheets" → "Lasagne sheets"
  openOwnEditor(); setTimeout(() => { const b = $("#ownAdd"); if (b) b.focus(); }, 30);
}
/** Enter or Add: an exact or obvious match is added; a near miss waits for you to pick; anything else is added as typed. */
function ownAddFromBox() {
  const box = $("#ownAdd"), text = box ? box.value.trim() : "";
  if (!text) return false;
  const exact = ownMatch(text), list = ownSuggest(text);
  if (exact) ownAddItem(exact);
  else if (list.length && !list[0].close && list.length === 1) ownAddItem(list[0].k);
  else if (list.length) { ownShowSuggestions(); const s = $("#ownSug"); if (s) { s.classList.remove("nudge"); void s.offsetWidth; s.classList.add("nudge"); } }
  else ownAddItem(null, text);
  return true;
}
document.addEventListener("input", (e) => { if (e.target.id === "ownAdd") ownShowSuggestions(); });
document.addEventListener("focusout", (e) => { if (e.target.id === "ownAdd") setTimeout(() => { const s = $("#ownSug"); if (s && !s.contains(document.activeElement)) s.hidden = true; }, 200); });
document.addEventListener("focusin", (e) => { if (e.target.id === "ownAdd" && e.target.value.trim()) ownShowSuggestions(); });

Object.assign(ACTIONS, {
  ownNew: (d) => startOwnEditor(null, d.i != null && d.i !== "" ? +d.i : null),
  ownCopy: (d) => copyRecipe(d.id),
  ownEdit: (d) => startOwnEditor(d.id),
  ownAddIng: () => ownAddFromBox(),
  ownAllergies: (d, el) => { // the household hasn't said yet: take them to the allergy box (what's typed so far is kept)
    ownDraftFrom(el.closest("form")); if (!app.ownDraft.id) app.ownDraft.resume = true; closeSheet({ navigating: true }); go("settings");
    toast("Your meal is kept: carry on from \"Add your own meal\"");
    setTimeout(() => { const f = $(".nudge-field"); if (f) f.scrollIntoView({ block: "center", behavior: "smooth" }); }, 150);
  },
  ownPick: (d) => { const box = $("#ownAdd"); ownAddItem(d.k || null, d.k ? null : box ? box.value.trim() : ""); },
  ownDel: (d, el) => { ownDraftFrom(el.form); app.ownDraft.items.splice(+d.n, 1); openOwnEditor(); },
  ownDelete: async (d) => {
    const m = (app.state.ownMeals || []).find((x) => x.id === d.id); if (!m) return;
    if (!(await askConfirm(`Delete "${m.name}"? It'll also come off any day it's planned for.`, { ok: "Delete", danger: true }))) return;
    send({ op: "own_remove", id: m.id }); app.ownDraft = null; closeSheet(); toast("Deleted");
  },
});
globalThis.FORMS = Object.assign(globalThis.FORMS || {}, {
  ownMeal: (f) => {
    if (document.activeElement && document.activeElement.id === "ownAdd" && ownAddFromBox()) return; // Enter in the add box adds
    ownDraftFrom(f);
    const d = app.ownDraft, num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) && n > 0 ? n : null; };
    const item = {
      id: d.id || "own-" + (uid() + uid()).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16).padEnd(6, "0"),
      name: d.name.trim().slice(0, 80), serves: Math.min(20, Math.max(1, Math.round(num(d.serves) || 1))),
      ...(num(d.time) ? { time: Math.min(600, Math.round(num(d.time))) } : {}), ...(d.notes.trim() ? { notes: d.notes.trim().slice(0, 3000) } : {}),
      items: d.items.map((x) => (x.k != null ? { k: x.k, ...(num(x.q) ? { q: Math.min(100000, num(x.q)) } : {}), ...(x.u != null && x.u !== ownUnit(x.k) && ownUnits(x.k).includes(x.u) ? { u: x.u } : {}) }
        : { t: x.t, ...(num(x.q) ? { q: Math.min(100000, num(x.q)), ...(x.u ? { u: x.u } : {}) } : x.a && x.a.trim() ? { a: x.a.trim().slice(0, 30) } : {}) })),
    };
    if (!item.name) return toast("Give it a name");
    if (!FoodIsHardOps.ownMealOk(item)) return toast("Something in that meal doesn't look right");
    send(d.id ? { op: "own_update", id: d.id, item } : { op: "own_add", item });
    const pick = d.pickDay; app.ownDraft = null;
    if (pick != null) { dayUpdate(pick, { recipe: item.id, status: "cook", note: null }); closeSheet(); toast(`${item.name} added`); }
    else { render(); openOwnMeal(item.id); toast("Saved"); }
  },
});
