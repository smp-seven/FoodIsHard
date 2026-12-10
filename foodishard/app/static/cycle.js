"use strict";
// "Private for me" in the calendar: a period tracker that lives only on this phone.
//
// Nothing here is ever sent to FoodIsHard's server, not even locked. The dates are kept in this phone's storage.
// To move to a new phone (or in case this one is lost), "Download a backup" makes a locked file: AES-GCM with a
// random 256-bit private code that's shown once to save (the same kind of code as the calendar's). The file can only
// be opened with that code. FoodIsHard never sees the file or the code.
//
// Predictions come from her own dates only (a calendar method): the usual gap between period starts (the median of
// the last six), with a window from the shortest to the longest of those. A gap far longer than usual is taken as
// a period that wasn't logged, not as a cycle.
// Estimated fertile days (off unless she turns them on): ovulation is taken as about 14 days before the next period
// (the NHS gives 10 to 16), and the fertile days as the 5 before it and the day after (sperm can live for days; the egg
// about a day), widened by however much her cycles vary. Dates alone predict ovulation poorly, so it's labelled an
// estimate, and never offered as a way to avoid pregnancy.
// NHS points that are shown when they apply (nhs.uk/conditions/irregular-periods): a gap under 21 or over 35 days,
// a period longer than 7 days, and no period for 3 cycles.
//
// To take it out: delete this file, its <script> line in index.html and its entry in sw.js. calendar.js only calls
// it through `typeof FIHMine`.

const FIHMine = (() => {
  const SLOT = "fihMine", AAD = new TextEncoder().encode("FoodIsHard private v1");
  const NHS = "https://www.nhs.uk/conditions/irregular-periods/";
  // optional day details (only if she turns "Log symptoms, mood and notes" on)
  const FLOW = ["Light", "Medium", "Heavy"];
  const SYM = ["Cramps", "Headache", "Tired", "Bloated", "Tender breasts", "Back pain", "Spots", "Nausea", "Cravings", "Spotting"];
  const MOOD = ["Happy", "Calm", "Low", "Irritable", "Anxious", "Emotional"];
  const cleanLog = (log) => {
    const out = {};
    for (const [d, e] of Object.entries(log && typeof log === "object" ? log : {})) {
      if (!realDate(d) || !e || typeof e !== "object") continue;
      const v = { flow: FLOW.includes(e.flow) ? e.flow : "", sym: (Array.isArray(e.sym) ? e.sym : []).filter((x) => SYM.includes(x)), mood: (Array.isArray(e.mood) ? e.mood : []).filter((x) => MOOD.includes(x)), note: typeof e.note === "string" ? e.note.slice(0, 400) : "" };
      if (v.flow || v.sym.length || v.mood.length || v.note.trim()) out[d] = v;
    }
    return out;
  };
  const day = (d) => iso(d), today = () => iso(new Date());
  const gap = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  const realDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseISO(s)) === s;
  const nice = (s) => { const d = parseISO(s); return `${DOW_LONG[(d.getDay() + 6) % 7].slice(0, 3)} ${d.getDate()} ${CAL_MONTHS[d.getMonth()].slice(0, 3)}`; };

  function load() { try { const x = JSON.parse(localStorage.getItem(SLOT) || "null"); return x && Array.isArray(x.days) ? x : null; } catch { return null; } }
  function save(x) { try { localStorage.setItem(SLOT, JSON.stringify(x)); return true; } catch { toast("This phone couldn't save that."); return false; } }
  const clean = (x) => ({ days: [...new Set((x.days || []).filter(realDate))].sort().slice(-2000), show: x.show !== false, nudge: !!x.nudge, fert: !!x.fert, details: !!x.details, log: cleanLog(x.log),
    code: typeof x.code === "string" && bytesFromCode(x.code) ? x.code : codeFromBytes(crypto.getRandomValues(new Uint8Array(32))), backedUp: +x.backedUp || 0, born: +x.born || Date.now(), cycle: Number.isInteger(x.cycle) && x.cycle >= 15 && x.cycle <= 60 ? x.cycle : 0, len: Number.isInteger(x.len) && x.len >= 1 && x.len <= 10 ? x.len : 0 });

  /** Everything worked out from the logged days. */
  function analyse(days, mine = {}) { // mine: her own usual lengths, if she's set them (cycle, len)
    const runs = [];
    for (const d of [...days].sort()) { const r = runs[runs.length - 1]; if (r && gap(r.end, d) <= 2) r.end = d; else runs.push({ start: d, end: d }); } // a day or two's break is still the same period
    const lens = runs.map((r) => gap(r.start, r.end) + 1);
    const all = runs.slice(1).map((r, i) => gap(runs[i].start, r.start));
    const base = all.filter((g) => g >= 15 && g <= 90), m = base.length ? median(base) : 28;
    const used = all.filter((g) => g >= 15 && g <= Math.max(45, Math.round(m * 1.6))).slice(-6); // much longer than usual: a period that wasn't logged
    const own = Number.isInteger(mine.cycle) && mine.cycle >= 15 && mine.cycle <= 60 ? mine.cycle : 0; // set by her: that wins
    const guess = !own && used.length === 0, typ = own || (guess ? 28 : median(used)), worked = used.length ? median(used) : 0;
    // the window: the shortest to the longest recent gap, but never tighter than 2 days either side (cycles vary) or wider than 7
    const few = used.length < 2;
    const lo = guess ? typ - 4 : few ? typ - 3 : Math.max(typ - 7, Math.min(typ - 2, ...used));
    const hi = guess ? typ + 4 : few ? typ + 3 : Math.min(typ + 7, Math.max(typ + 2, ...used));
    const workedLen = lens.length ? Math.min(10, median(lens.slice(-6))) : 0;
    const plen = Number.isInteger(mine.len) && mine.len >= 1 && mine.len <= 10 ? mine.len : workedLen || 5;
    const t = today(), last = runs[runs.length - 1] || null;
    const out = { runs, used, typ, lo, hi, plen, guess, worked, workedLen, last, now: null, next: null, late: 0, notes: [], fertile: [] };
    if (!last) return out;
    if (gap(last.end, t) <= 1 && gap(last.start, t) < 12) out.now = gap(last.start, t) + 1; // on a period: which day
    const sinceStart = gap(last.start, t), from0 = parseISO(last.start);
    if (out.now && runs.length) { // on a period now: the next one is a whole cycle after this one started
      out.next = { day: iso(addDays(from0, typ)), from: iso(addDays(from0, lo)), to: iso(addDays(from0, hi)) };
    } else {
      out.next = { day: iso(addDays(from0, typ)), from: iso(addDays(from0, lo)), to: iso(addDays(from0, hi)) };
      if (sinceStart > hi) out.late = sinceStart - typ; // past the window and nothing logged
      else if (sinceStart >= typ) out.dueNow = true; // the usual day's been, but it's still within the window
    }
    // estimated fertile days before each of the next three periods (from today on)
    for (let k = 0; k < 3; k++) {
      const start = addDays(parseISO(out.next.day), k * typ), ov = addDays(start, -14);
      const from = iso(addDays(ov, -5 - (typ - lo))), to = iso(addDays(ov, 1 + (hi - typ)));
      if (to >= t && (!out.now || k > 0 || from > t)) out.fertile.push({ from: from < t ? t : from, to, ov: iso(ov), now: from <= t });
    }
    // gentle NHS pointers, only when they apply
    if (used.some((g) => g < 21 || g > 35)) out.notes.push("Some of your cycles are shorter than 21 days or longer than 35. The NHS calls that irregular. It's often nothing to worry about, but it suggests seeing a GP if your periods are irregular.");
    if (lens.slice(-3).some((l) => l > 7)) out.notes.push("A recent period lasted more than 7 days. The NHS suggests seeing a GP if your periods last longer than 7 days.");
    if (sinceStart > typ * 3 + (hi - typ) && runs.length > 1) out.notes.push("Nothing's logged for more than 3 cycles. If you've really missed 3 periods in a row (not just not logged them), the NHS suggests seeing a GP.");
    return out;
  }

  /** What the calendar shows on a day (only on this phone, and only if she's chosen to see it there). */
  let memo = { sig: "", a: null };
  function mark(d) {
    const x = load(); if (!x || x.show === false) return null;
    if (x.days.includes(d)) return "on";
    const sig = `${x.days.join()}|${today()}|${x.cycle || 0}|${x.len || 0}`; if (memo.sig !== sig) memo = { sig, a: analyse(x.days, x) }; // the calendar asks for every day it draws
    return dueRaw(memo.a, d) ? "due" : x.fert && fertRaw(memo.a, d) ? "fert" : null;
  }

  // ---- the sheet ------------------------------------------------------------------------------------------------
  let month = null, busy = false, picked = null; // picked: the day whose details are open (when details are on)
  function statusHtml(x, a) {
    if (!x.days.length) return `<p class="h2" style="margin:0 0 4px">Mark the first day of your last period</p><p class="small muted" style="margin:0">${x.details ? "Tap a day on the calendar below, then tap Period. Do the same for each day you had it." : "Tap each day you had it, on the calendar below."} The more you log, the better the guesses get.</p>`;
    const head = a.now ? `Period: day ${a.now}` : a.late ? `${a.late} day${a.late === 1 ? "" : "s"} later than usual` : a.dueNow ? "Due any day now" : `Next period: around ${nice(a.next.day)}`;
    const inDays = a.next && !a.now && !a.late ? gap(today(), a.next.day) : null;
    const sub = a.now ? `Tap today on the calendar each day it carries on.` : a.late ? `Cycles vary, so this is often nothing. Log it when it starts.`
      : a.dueNow ? `Most likely by ${nice(a.next.to)}. Tap the day it starts on the calendar below.`
      : `${inDays === 0 ? "Today, " : inDays === 1 ? "Tomorrow, " : `In ${inDays} days, `}most likely between ${nice(a.next.from)} and ${nice(a.next.to)}${a.guess ? ". A first guess from a 28-day cycle, until you've logged two periods (or set your usual cycle below)." : "."}`;
    const f = x.fert && a.fertile[0];
    const fl = f ? `<p class="small" style="margin:8px 0 0"><i class="mine-dot fert" aria-hidden="true"></i> Estimated fertile days: <b>${f.now ? (f.to === today() ? "today is likely the last" : `now, until ${nice(f.to)}`) : `${nice(f.from)} to ${nice(f.to)}`}</b>${f.ov >= today() ? `, ovulation most likely around ${nice(f.ov)}` : ""}.</p>` : "";
    return `<p class="h2" style="margin:0 0 4px">${head}</p><p class="small muted" style="margin:0">${sub}</p>${fl}`;
  }
  function gridHtml(x, a) {
    const t = today(), base = month || t.slice(0, 8) + "01", first = parseISO(base), lead = (first.getDay() + 6) % 7, n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < Math.ceil((lead + n) / 7) * 7; i++) {
      const d = addDays(first, i - lead), s = day(d), out = d.getMonth() !== first.getMonth(), on = x.days.includes(s), due = !on && dueRaw(a, s), fert = !on && !due && x.fert && fertRaw(a, s);
      cells.push(`<button class="cal-cell mine-cell ${out ? "out" : ""} ${s === t ? "today" : ""} ${on ? "on" : ""} ${due ? "due" : ""} ${fert ? "fert" : ""} ${x.details && x.log && x.log[s] ? "has" : ""} ${x.details && picked === s ? "picked" : ""}" data-act="mineDay" data-day="${s}" ${s > t ? "disabled" : ""} aria-pressed="${on}" aria-label="${esc(nice(s))}${on ? ", period" : due ? ", predicted" : fert ? ", estimated fertile day" : ""}"><span>${d.getDate()}</span></button>`);
    }
    return `<div class="cal-grid mine-grid"><div class="row between" style="margin-bottom:6px"><button class="icon-btn sm plain" data-act="mineMonth" data-d="-1" aria-label="Previous month">${icon("left", 18)}</button>
      <b class="grow" style="text-align:center">${CAL_MONTHS[first.getMonth()]} ${first.getFullYear()}</b>
      <button class="icon-btn sm plain" data-act="mineMonth" data-d="1" aria-label="Next month">${icon("right", 18)}</button></div>
      <div class="cal-dow">${["M", "T", "W", "T", "F", "S", "S"].map((c) => `<span>${c}</span>`).join("")}</div><div class="cal-cells">${cells.join("")}</div>
      <p class="small muted mine-key"><i class="mine-dot on"></i> Logged <i class="mine-dot due"></i> Predicted${x.fert ? ` <i class="mine-dot fert"></i> Fertile (estimate)` : ""}</p></div>`;
  }
  const dueRaw = (a, s) => {
    if (!a.next || s < today() || a.now && s <= iso(addDays(parseISO(a.last.start), a.plen - 1))) return false;
    for (let k = 0; k < 3; k++) { let st = iso(addDays(parseISO(a.next.day), k * a.typ)); if (k === 0 && st < today()) st = today(); if (gap(st, s) >= 0 && gap(st, s) < a.plen) return true; }
    return false;
  };
  function dayCard(x) {
    if (!x.details || !picked) return "";
    const e = (x.log && x.log[picked]) || {}, on = x.days.includes(picked);
    const chips = (k, list, multi) => `<div class="mine-chips">${list.map((v) => { const sel = multi ? (e[k] || []).includes(v) : e[k] === v; return `<button class="chip sm ${sel ? "on" : ""}" data-act="mineTag" data-k="${k}" data-v="${esc(v)}" aria-pressed="${sel}">${esc(v)}</button>`; }).join("")}</div>`;
    return `<div class="card mine-daycard"><div class="row between"><b>${nice(picked)}</b><button class="icon-btn sm plain" data-act="minePick" data-day="" aria-label="Close this day">${icon("x", 16)}</button></div>
      <button class="chip ${on ? "on" : ""} mine-period" data-act="mineMark" data-day="${picked}" aria-pressed="${on}"><i class="mine-dot on" aria-hidden="true"></i> Period</button>
      ${on ? `<p class="small muted mine-lab">Flow</p>${chips("flow", FLOW, false)}` : ""}
      <p class="small muted mine-lab">Symptoms</p>${chips("sym", SYM, true)}
      <p class="small muted mine-lab">Mood</p>${chips("mood", MOOD, true)}
      <p class="small muted mine-lab">Note</p><textarea class="input" data-mine-note="${picked}" rows="2" maxlength="400" placeholder="Anything else (optional)">${esc(e.note || "")}</textarea></div>`;
  }
  const fertRaw = (a, s) => s >= today() && a.fertile.some((f) => s >= f.from && s <= f.to);
  const ago = (ms) => { const d = Math.floor((Date.now() - ms) / 864e5); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

  function draw() {
    const x = load();
    if (!x) return openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Private for me</h1>
      <p style="margin-top:0">A period tracker that stays on <b>this phone</b>. Nothing about it is sent to FoodIsHard, and nobody else in your household can see it or tell it's turned on.</p>
      <p class="small muted">It guesses your next period from your own dates. It's a guide, not a medical tool, and not a way to avoid pregnancy.</p>
      <button class="btn lg primary" data-act="mineStart" style="margin-top:6px">Turn it on</button>
      <div class="card" style="margin-top:16px;padding:14px 16px"><b>Moving from another phone?</b><p class="small muted" style="margin:4px 0 10px">Open your backup file and enter your private code.</p>
        <label class="small"><b>Your private code</b><input class="input" id="mineCode" placeholder="FIH-…" autocomplete="off" autocapitalize="characters" spellcheck="false" style="font-family:ui-monospace,monospace;margin-top:4px"></label>
        <label class="btn" style="margin-top:8px">Choose the backup file<input type="file" accept=".json,application/json" data-mine-file hidden></label>
        <p class="small" id="mineMsg" style="color:var(--warm);margin:6px 0 0"></p></div>
      <button class="btn" data-close style="margin-top:12px">Not now</button>`), void (app.panel = { type: "mine" });
    const a = analyse(x.days, x), stale = !x.backedUp || Date.now() - x.backedUp > 30 * 864e5;
    const facts = a.used.length ? `From your dates: your cycle is usually <b>${a.worked} days</b>${a.used.length > 1 && Math.min(...a.used) !== Math.max(...a.used) ? ` (${Math.min(...a.used)} to ${Math.max(...a.used)})` : ""}${a.workedLen ? `, and periods usually last <b>${a.workedLen} day${a.workedLen === 1 ? "" : "s"}</b>` : ""}. From your last ${a.used.length} cycle${a.used.length === 1 ? "" : "s"}.` : "";
    const pick = (k, label, lo, hi, worked) => `<label class="row mine-set"><span class="grow"><b>${label}</b><br><span class="small muted">${x[k] ? "Set by you" : worked ? `Worked out from your dates` : "Worked out once you've logged a couple"}</span></span>
      <select class="input" data-mine-set="${k}" style="width:auto"><option value="0">${worked ? `Auto (${worked} days)` : "Auto"}</option>${Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((n) => `<option value="${n}" ${x[k] === n ? "selected" : ""}>${n} day${n === 1 ? "" : "s"}</option>`).join("")}</select></label>`;
    openSheet(`<p class="eyebrow">Calendar · only on this phone</p><h1 class="title" style="font-size:26px">Private for me</h1>
      <div class="card" style="padding:14px 16px;margin-bottom:12px">${statusHtml(x, a)}</div>
      ${gridHtml(x, a)}
      ${dayCard(x)}
      ${facts ? `<p class="small">${facts}</p>` : ""}
      ${a.notes.map((n) => `<p class="small mine-note">${esc(n)} <a href="${NHS}" target="_blank" rel="noopener">NHS: irregular periods</a></p>`).join("")}
      ${stale && x.days.length ? `<p class="small mine-note">${x.backedUp ? `Last backup ${ago(x.backedUp)}.` : "Not backed up yet."} If this phone is lost or reset, a backup is the only way to get your dates back.</p>` : ""}
      <div class="list" style="margin-top:10px">
        ${pick("cycle", "My usual cycle", 20, 45, a.worked)}
        ${pick("len", "My usual period", 1, 10, a.workedLen)}
        <button class="rrow" data-act="mineToggle" data-k="show" aria-pressed="${x.show !== false}"><span class="grow"><b>Show on my calendar</b><br><span class="small muted">Small dots on your days, on this phone only</span></span><span class="tog" aria-hidden="true"></span></button>
        <button class="rrow" data-act="mineToggle" data-k="details" aria-pressed="${!!x.details}"><span class="grow"><b>Log symptoms, mood and notes</b><br><span class="small muted">Optional. Tap a day to add them. Turning it off keeps what you've logged.</span></span><span class="tog" aria-hidden="true"></span></button>
        <button class="rrow" data-act="mineToggle" data-k="fert" aria-pressed="${!!x.fert}"><span class="grow"><b>Estimated fertile days</b><br><span class="small muted">From your dates only. Ovulation varies a lot, so treat it as a rough guide.</span></span><span class="tog" aria-hidden="true"></span></button>
        <button class="rrow" data-act="mineToggle" data-k="nudge" aria-pressed="${!!x.nudge}"><span class="grow"><b>A heads-up on my Today screen</b><br><span class="small muted">A couple of days before, on this phone only</span></span><span class="tog" aria-hidden="true"></span></button>
        <button class="rrow" data-act="mineBackup"><span class="grow"><b>Download a backup</b><br><span class="small muted">A locked file, for a new phone. ${x.backedUp ? `Last one ${ago(x.backedUp)}.` : "None yet."}</span></span><span class="muted">›</span></button>
        <button class="rrow" data-act="mineCode"><span class="grow"><b>Show my private code</b><br><span class="small muted">Opens your backups. Save it in a password manager.</span></span><span class="muted">›</span></button>
        <button class="rrow" data-act="mineOff"><span class="grow"><b>Turn off and delete</b><br><span class="small muted">Deletes your dates from this phone</span></span></button></div>
      <p class="small muted" style="margin-top:12px">🔒 Only on this phone. A guide from your own dates, not a medical tool, and not a way to avoid pregnancy.</p>
      <button class="btn" data-close style="margin-top:6px">Done</button>`, { keepScroll: app.panel && app.panel.type === "mine" });
    app.panel = { type: "mine" };
  }

  // ---- backups: a locked file, opened only with the private code ------------------------------------------------
  async function backup() {
    const x = load(); if (!x || busy) return; busy = true;
    try {
      const key = await importKey(bytesFromCode(x.code)), box = await seal(key, { v: 1, days: x.days, show: x.show, nudge: x.nudge, fert: !!x.fert, details: !!x.details, log: cleanLog(x.log), cycle: x.cycle || 0, len: x.len || 0 }, AAD);
      const text = JSON.stringify({ app: "FoodIsHard", kind: "private", v: 1, made: today(), ...box }), name = `foodishard-private-${today()}.json`;
      const file = new File([text], name, { type: "application/json" });
      let done = false;
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); done = true; } catch (e) { if (e && e.name === "AbortError") return; } }
      if (!done) downloadText(text, name);
      x.backedUp = Date.now(); save(x);
      if (!x.codeSeen) { x.codeSeen = 1; save(x); return showCode(true); }
      toast("Backup made"); draw();
    } finally { busy = false; }
  }
  async function restore(file) {
    const msg = (t) => { const m = document.querySelector("#mineMsg"); if (m) m.textContent = t; };
    const code = (document.querySelector("#mineCode") || {}).value || "", u8 = bytesFromCode(code);
    if (!u8) return msg("Enter your private code first (it starts FIH-).");
    let doc; try { doc = JSON.parse(await file.text()); } catch { return msg("That file isn't a FoodIsHard private backup."); }
    if (!doc || doc.kind !== "private" || !doc.iv || !doc.ct) return msg("That file isn't a FoodIsHard private backup.");
    let got; try { got = await open_(await importKey(u8), doc, AAD); } catch { return msg("That code doesn't open this backup."); }
    const x = clean({ ...got, code: codeFromBytes(u8), backedUp: Date.now(), codeSeen: 1 }); x.codeSeen = 1;
    if (save(x)) { keepStorage(); toast("Your dates are back"); month = null; draw(); render(); }
  }
  function showCode(first) {
    const x = load(); if (!x) return;
    openSheet(`<p class="eyebrow">Private for me</p><h1 class="title" style="font-size:26px">Your private code</h1>
      <p class="muted" style="margin-top:0">${first ? "Your backup is made. " : ""}This code is the only way to open your backups. It's different from the household's calendar code. FoodIsHard can't recover it.</p>
      <p class="cal-code">${codeHtml(x.code)}</p>
      <button class="btn primary" data-act="mineCopy">${icon("copy", 16)}Copy the code</button>
      <p class="small muted">Save it in a password manager, or write it down and keep it somewhere private. Keep it apart from the backup file. ${CLIPBOARD_TIP}</p>
      <button class="btn" data-act="mineOpen" style="margin-top:6px">Done</button>`);
    app.panel = { type: "mineCode" };
  }

  // a day's note: saved when she leaves the box
  document.addEventListener("change", (e) => {
    const el = e.target; if (!el.matches || !el.matches("[data-mine-note]")) return;
    const x = load(), d = el.dataset.mineNote; if (!x || !realDate(d)) return;
    const log = x.log || {}; log[d] = { ...(log[d] || { flow: "", sym: [], mood: [] }), note: el.value.slice(0, 400) };
    x.log = cleanLog(log); save(x);
  });
  // her usual lengths (0: work it out from her dates)
  document.addEventListener("change", (e) => {
    const el = e.target; if (!el.matches || !el.matches("[data-mine-set]")) return;
    const x = load(), k = el.dataset.mineSet, v = parseInt(el.value, 10) || 0; if (!x || !["cycle", "len"].includes(k)) return;
    x[k] = v; if (save(x)) { draw(); render(); }
  });
  // the backup file picker (a change, not a click)
  document.addEventListener("change", (e) => { const el = e.target; if (!el.matches || !el.matches("[data-mine-file]")) return; const f = el.files && el.files[0]; el.value = ""; if (f) restore(f); });

  Object.assign(ACTIONS, {
    mineOpen: () => { month = null; draw(); },
    mineStart: () => { const x = clean({}); if (save(x)) { keepStorage(); draw(); } },
    mineDay: (d) => {
      const x = load(); if (!x || !realDate(d.day) || d.day > today()) return;
      if (x.details) { picked = picked === d.day ? null : d.day; return draw(); } // details on: a tap opens the day
      x.days = x.days.includes(d.day) ? x.days.filter((s) => s !== d.day) : [...x.days, d.day].sort();
      if (save(x)) { draw(); if (app.tab === "life" || app.tab === "tonight") render(); }
    },
    minePick: (d) => { picked = d.day || null; draw(); },
    mineMark: (d) => {
      const x = load(); if (!x || !realDate(d.day) || d.day > today()) return;
      x.days = x.days.includes(d.day) ? x.days.filter((s) => s !== d.day) : [...x.days, d.day].sort();
      if (!x.days.includes(d.day) && x.log && x.log[d.day]) x.log[d.day].flow = ""; // no period, no flow
      x.log = cleanLog(x.log); if (save(x)) { draw(); render(); }
    },
    mineTag: (d) => {
      const x = load(); if (!x || !picked || !["flow", "sym", "mood"].includes(d.k)) return;
      const log = x.log || {}, e = log[picked] || { flow: "", sym: [], mood: [], note: "" };
      if (d.k === "flow") e.flow = e.flow === d.v ? "" : d.v;
      else e[d.k] = (e[d.k] || []).includes(d.v) ? e[d.k].filter((v) => v !== d.v) : [...(e[d.k] || []), d.v];
      log[picked] = e; x.log = cleanLog(log); if (save(x)) draw();
    },
    mineMonth: (d) => { const b = parseISO(month || today().slice(0, 8) + "01"); month = iso(new Date(b.getFullYear(), b.getMonth() + +d.d, 1)); draw(); },
    mineToggle: (d) => { const x = load(); if (!x || !["show", "nudge", "fert", "details"].includes(d.k)) return; x[d.k] = d.k === "show" ? x.show === false : !x[d.k]; if (save(x)) { draw(); render(); } },
    mineBackup: () => backup(),
    mineCode: () => showCode(false),
    mineCopy: async () => { const x = load(); try { await navigator.clipboard.writeText(x.code); toast("Copied"); } catch { toast("Couldn't copy. Select it and copy it by hand."); } },
    mineOff: async () => {
      const x = load(); if (!x) return;
      if (!(await askConfirm(x.days.length ? "Delete your dates from this phone? Your backup files stay wherever you saved them." : "Turn off Private for me on this phone?", { ok: "Delete", danger: true }))) return;
      try { localStorage.removeItem(SLOT); } catch { /* fine */ }
      closeSheet(); render(); toast("Turned off");
    },
  });

  /** The Today screen's heads-up (only if she's asked for it). */
  function todayCard() {
    const x = load(); if (!x || !x.nudge || !x.days.length) return "";
    const a = analyse(x.days, x); if (!a.next || a.now) return "";
    const n = gap(today(), a.next.day);
    if (a.late || n > 2) return "";
    return `<button class="card row mine-today" data-act="mineOpen"><span aria-hidden="true">🌙</span><span class="grow"><b>${a.dueNow ? "Due any day now" : n === 0 ? "Due today" : n === 1 ? "Due tomorrow" : "Due in about 2 days"}</b><br><span class="small muted">Private for me · only on this phone</span></span><span class="muted">›</span></button>`;
  }

  return { on: () => !!load(), mark, todayCard, analyse };
})();
