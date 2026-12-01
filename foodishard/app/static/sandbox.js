/* FoodIsHard: the admin sandbox at the bottom of the communal pot (admins only; its server tools work on the test version only). */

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
