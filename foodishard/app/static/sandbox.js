/* FoodIsHard: the admin sandbox at the bottom of the communal pot. Admins only, and only on the test version (the server refuses its tools anywhere else). */

// ---- admin sandbox: set up a pet, the plot and the pot for testing, without waiting days ----
function sandboxHtml(v) {
  const p = FIHPet.current(), opt = (v, cur, label) => `<option value="${v}"${v === cur ? " selected" : ""}>${label}</option>`;
  return `<div class="pot-sandbox"><p class="eyebrow" style="margin-top:22px">Admin only</p><h2 class="h2" style="margin:0 0 4px">Sandbox</h2>
    <label class="row between" style="margin:8px 0"><span><b>No pot limits for me</b></span><span class="switch"><input type="checkbox" data-act="sbLimits" ${v.testing ? "checked" : ""}><i></i></span></label>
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
    ${app.staging ? battleSandbox(opt) : ""}
    <p class="section-label">Quest odds</p>
    <div class="row wrap" style="gap:8px;align-items:center"><label>Level <input class="input" id="sbOddsLevel" type="number" min="1" max="999" value="${p ? Math.max(10, p.level) : 20}" style="width:80px"></label>
      <select class="input" id="sbOddsCls" style="width:auto">${opt("", "", "no class")}${Object.entries(FIHPet.classes()).map(([k, v]) => opt(k, p && p.cls, v)).join("")}</select>
      <button class="btn sm" data-act="sbOdds">Roll 1,000 quests</button></div>
    <p class="small" id="sbOddsOut" style="margin-top:8px"></p></div>`;
}
/** Pet battles on one phone (test version only): a pretend household member, "Rival". */
function battleSandbox(opt) {
  const rn = app.state.testRival || "Rival", r = ((app.state && app.state.pets) || {})[rn];
  const real = new Set(((app.account && app.account.household && app.account.household.members) || []).map((m) => m.name)); // real members battle from their own phones
  const names = [...new Set([...household().adults.map((p) => p.name).filter((n) => n && n !== app.user && !real.has(n)), "Rival"])];
  return `<p class="section-label">Pet battles (test version only)</p>
    <div class="card" style="padding:12px 14px;display:grid;gap:8px">
      <label class="row between">Who <select class="input" id="sbRName" style="width:auto">${names.map((n) => opt(n, rn, esc(n))).join("")}</select></label>
      <label class="row between">Pet <select class="input" id="sbRKind" style="width:auto">${FIHPet.kinds().map((k) => opt(k, r ? r.kind : "carrot", k)).join("")}</select></label>
      <label class="row between">Class <select class="input" id="sbRCls" style="width:auto">${opt("", r ? r.cls : "", "none")}${Object.entries(FIHPet.classes()).map(([k, v]) => opt(k, r && r.cls, v)).join("")}</select></label>
      <label class="row between">Level <input class="input" id="sbRLevel" type="number" min="1" max="100" value="${r ? r.level : 10}" style="width:90px"></label>
      <button class="btn sm primary" data-act="sbRival">${r ? "Update the rival" : "Add a rival"}</button>
      ${r ? `<p class="small muted" style="margin:0">Challenge ${esc(rn)} from any day in the week, or:</p>
      <div class="chips wrap"><button class="chip" data-act="sbBattle" data-a="challenge" data-k="choose">They challenge me: chooses</button><button class="chip" data-act="sbBattle" data-a="challenge" data-k="cook">They challenge me: on dinner</button>
        <button class="chip" data-act="sbBattle" data-a="ambush">They ambush me</button><button class="chip" data-act="sbBattle" data-a="answer" data-y="1">They accept mine</button><button class="chip" data-act="sbBattle" data-a="decline">They turn mine down</button>
        <button class="chip" data-act="sbBattle" data-a="clear">Clear all battles</button></div>` : ""}
    </div>`;
}
/** Redraw the pot after a sandbox change, staying where you'd scrolled to. */
function sbRedraw() { if (app.panel && app.panel.type === "pot") drawPot(); }
async function sbBattleCall(body) {
  const r = await appFetch("api/admin/battle-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), res = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(res.error || "Didn't work");
  app.state = res.state; store(CACHE_KEY, app.state); return res.state;
}
Object.assign(ACTIONS, {
  sbRival: async () => {
    try { await sbBattleCall({ act: "rival", name: $("#sbRName").value, pet: { kind: $("#sbRKind").value, name: "Rival", level: Math.max(1, Math.min(100, +$("#sbRLevel").value || 1)), cls: $("#sbRCls").value } }); toast(`${$("#sbRName").value} is ready`); sbRedraw(); }
    catch (e) { toast(e.message); }
  },
  sbBattle: async (d) => {
    try {
      const st = await sbBattleCall(d.a === "challenge" ? { act: "challenge", kind: d.k } : d.a === "ambush" ? { act: "challenge", kind: "cook", ambush: true }
        : d.a === "answer" ? { act: "answer", accept: true } : d.a === "decline" ? { act: "answer", accept: false } : { act: "clear" });
      sbRedraw();
      if (d.a === "clear") return toast("Battles cleared, and once-a-week abilities reset");
      if (d.a === "decline") return toast("Turned down");
      const b = d.a === "answer" ? st.battles.filter((x) => x.from === app.user && x.status === "done").pop() : st.battles[st.battles.length - 1];
      if (d.a === "challenge") return toast("Challenge sent: watch for the corner, or close this"); // the usual way in, like a real challenge
      if (b) ACTIONS.battleWatch({ id: b.id });
    } catch (e) { toast(e.message); }
  },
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
