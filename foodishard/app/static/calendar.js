// Life is hard's calendar: shared household events, with each person's colour, and the week's dinners shown quietly.
// Uses the app's helpers from core.js and ui.js. Events are changed with event_add/update/remove (see ops.js).

// ---- Smart colours --------------------------------------------------------------------------------------------
// Each person picks a colour. Colours are mixed by hue at a fixed lightness and vividness (OKLCH), so two people's
// colours blend cleanly (red + blue → purple, blue + green → teal) instead of going muddy like paint. Mixes that
// would land in the dull olive/mustard zone are lifted to a clear gold with dark text. Colours too far apart to blend
// well (like red and green), and three or more people, show as stripes of each person's colour instead.
const CAL_COLOURS = [["red", "Red", 27], ["orange", "Orange", 55], ["green", "Green", 145], ["teal", "Teal", 185],
  ["sky", "Sky", 230], ["blue", "Blue", 262], ["purple", "Purple", 305], ["pink", "Pink", 350]];
const CAL_HUE = Object.fromEntries(CAL_COLOURS.map(([k, , h]) => [k, h]));
function oklchHex(L, C, h) {
  for (let c = C; c >= 0; c -= 0.005) { // reduce vividness until it fits on a screen
    const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (rgb.every((x) => x >= -0.0005 && x <= 1.0005)) {
      return "#" + rgb.map((x) => { const v = Math.min(1, Math.max(0, x)); const g = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(g * 255).toString(16).padStart(2, "0"); }).join("");
    }
  }
  return "#777777";
}
function hueLook(h) {
  const gold = h >= 65 && h <= 115; // where a mid-tone would look olive: make it a clear gold with dark text
  return { bg: oklchHex(gold ? 0.82 : 0.6, 0.15, h), fg: gold ? "#2b2410" : "#ffffff" };
}
/** Everyone the calendar can be for: grown-ups then little ones, each with a colour (picked, or given in turn). */
function calPeople() {
  const s = settings(), list = [...(s.people || []), ...(s.childrenOn ? s.children || [] : [])];
  return list.map((p, i) => ({ id: p.id, name: p.name || "Little one", colour: CAL_HUE[p.colour] != null ? p.colour : CAL_COLOURS[(i * 3) % CAL_COLOURS.length][0] }));
}
function mixHues(hs) { // two hues: the midpoint the short way round the wheel; null if they're too far apart to blend
  const [a, b] = hs, d = ((b - a + 540) % 360) - 180;
  return Math.abs(d) > 140 ? null : (a + d / 2 + 360) % 360;
}
/** How an event looks: { bg, fg } or { stripes: [hex…] } */
function eventLook(ev) {
  if (CAL_HUE[ev.colour] != null) return hueLook(CAL_HUE[ev.colour]);
  const ppl = calPeople(), hues = [...new Set((ev.who || []).map((id) => ppl.find((p) => p.id === id)).filter(Boolean).map((p) => CAL_HUE[p.colour]))];
  if (!hues.length) return hueLook(CAL_HUE.blue);
  if (hues.length === 1) return hueLook(hues[0]);
  const m = hues.length === 2 ? mixHues(hues) : null;
  return m == null ? { stripes: hues.map((h) => hueLook(h).bg) } : hueLook(m);
}

// ---- Dates and repeats -----------------------------------------------------------------------------------------
const CAL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const isoDay = (d) => iso(d);
function occursOn(ev, day) { // day: "YYYY-MM-DD"
  if (day < ev.date || (ev.until && day > ev.until) || (ev.skip && ev.skip.includes(day))) return false;
  if (day === ev.date) return true;
  const a = parseISO(ev.date), b = parseISO(day), days = Math.round((b - a) / 86400000);
  switch (ev.repeat) {
    case "weekly": return days % 7 === 0;
    case "fortnightly": return days % 14 === 0;
    case "monthly": return a.getDate() === b.getDate();
    case "yearly": return a.getDate() === b.getDate() && a.getMonth() === b.getMonth();
    default: return false;
  }
}
function eventsOn(day) {
  return calList().filter((e) => occursOn(e, day))
    .sort((x, y) => (y.allDay - x.allDay) || (x.start || "").localeCompare(y.start || "") || x.title.localeCompare(y.title));
}
function dayTitle(day) {
  const d = parseISO(day), today = isoDay(new Date()), tomorrow = isoDay(addDays(new Date(), 1));
  const long = `${DOW_LONG[(d.getDay() + 6) % 7]} ${d.getDate()} ${CAL_MONTHS[d.getMonth()]}`;
  return day === today ? `<b class="cal-today">Today</b> · ${long}` : day === tomorrow ? `Tomorrow · ${long}` : long;
}
/** The dinner planned for a day, if there is one: shown quietly under that day. */
function dinnerOn(day) {
  try {
    const d = parseISO(day), ws = iso(weekStartFor(d, +settings().weekStartDay || 0)), i = Math.round((d - parseISO(ws)) / 86400000);
    const p = (app.state.plans || {})[ws]; if (!p) return null;
    const dd = planFor(ws)[i]; const r = dd && dd.status === "cook" && dd.recipe && app.byId[dd.recipe];
    return r ? { week: ws, i, name: r.name } : null;
  } catch { return null; }
}

/** List (day by day) or Month (a full month grid). Each phone remembers its own choice. */
function calViewMode() { if (app.calView == null) { try { app.calView = localStorage.getItem("fihCalView") === "month" ? "month" : "list"; } catch { app.calView = "list"; } } return app.calView; }

/** Whether to list days with nothing planned. Each phone remembers its own choice (it's a matter of taste). */
function calShowEmpty() { try { return localStorage.getItem("fihCalEmpty") !== "0"; } catch { return true; } }

/** Shopping on this day, from Settings → Schedule: the first shop on the day the week starts, and the second shop
    when shopping twice a week. Shown quietly like dinner, and it counts as something planned. */
function shopOn(day) {
  try {
    const st = settings(), d = parseISO(day), dow = (d.getDay() + 6) % 7, start = +st.weekStartDay || 0;
    const week = iso(weekStartFor(d, start));
    if (dow === start) return { week, label: st.twoShops ? "First shop" : "Shopping day" };
    if (st.twoShops && dow === shop2Day()) return { week, label: `${DOW_LONG[dow]} shop` };
  } catch {}
  return null;
}

// ---- The calendar view ---------------------------------------------------------------------------------------
function viewCalendar() {
  const st = calState();
  if (st === "none") return calSetupView();
  if (st === "locked" || st === "mismatch") return calLockedView(st === "mismatch");
  if (st === "opening") return `<div class="empty"><p class="muted">Unlocking the calendar…</p></div>`;
  return calViewMode() === "month" ? monthView() : listView();
}
const calSwitch = (month) => `<div class="seg cal-seg" role="tablist" aria-label="Calendar view"><button role="tab" aria-selected="${!month}" class="${month ? "" : "on"}" data-act="calView" data-v="list">List</button><button role="tab" aria-selected="${month}" class="${month ? "on" : ""}" data-act="calView" data-v="month">Month</button></div>`;
function dayBlock(day, today) { // one day's events, shopping and dinner, with a + to add to it
  const evs = eventsOn(day), dinner = dinnerOn(day), shop = shopOn(day), mine = typeof FIHMine !== "undefined" ? FIHMine.mark(day) : null;
  return `<div class="cal-day ${day === today ? "is-today" : ""}" id="cal-${day}"><div class="cal-day-head"><span class="grow">${dayTitle(day)}</span><button class="cal-day-add" data-act="calAddOn" data-day="${day}" aria-label="Add an event on ${esc(dayTitle(day).replace(/<[^>]+>/g, ""))}">${icon("plus", 16)}</button></div>
      ${evs.map((e) => eventCard(e, day)).join("") || (shop ? "" : `<p class="small muted cal-free">Nothing planned</p>`)}
      ${shop ? `<button class="cal-dinner" data-act="calShop" data-week="${shop.week}">🛒 ${esc(shop.label)}</button>` : ""}
      ${dinner ? `<button class="cal-dinner" data-act="calDinner" data-week="${dinner.week}" data-i="${dinner.i}">🍽 ${esc(dinner.name)}</button>` : ""}
      ${mine ? `<button class="cal-dinner cal-mine" data-act="mineOpen"><i class="mine-dot ${mine}" aria-hidden="true"></i> ${mine === "on" ? "Period" : mine === "due" ? "Period may start" : "Fertile (estimate)"} <span class="small muted">· only you</span></button>` : ""}</div>`;
}
const mineDot = (day) => { const m = typeof FIHMine !== "undefined" ? FIHMine.mark(day) : null; return m ? `<i class="mine-dot ${m}" aria-hidden="true"></i>` : ""; };
function listView() {
  const today = isoDay(new Date()), from = app.calFrom || today, days = app.calDays || 45;
  const rows = [], showEmpty = calShowEmpty();
  for (let n = 0; n < days; n++) {
    const day = isoDay(addDays(parseISO(from), n));
    // "Empty days" off: only days with something planned (and the day picked from the month, so the jump lands somewhere)
    if (!showEmpty && !eventsOn(day).length && !shopOn(day) && !(typeof FIHMine !== "undefined" && FIHMine.mark(day)) && !(n === 0 && from !== today)) continue;
    rows.push(dayBlock(day, today));
  }
  const d0 = parseISO(from);
  return `<div class="cal-top">
      <button class="cal-month" data-act="calGrid" aria-expanded="${!!app.calGridOpen}">${CAL_MONTHS[d0.getMonth()]}${d0.getFullYear() !== new Date().getFullYear() ? ` ${d0.getFullYear()}` : ""} <span aria-hidden="true">${app.calGridOpen ? "▴" : "▾"}</span></button>
      <span class="grow"></span>
      ${from !== today ? `<button class="btn sm" data-act="calToday">Today</button>` : ""}
      <button class="btn sm primary" data-act="calAdd">${icon("plus", 16)}Add</button>
      <button class="icon-btn sm plain" data-act="calMenu" aria-label="Calendar options">${icon("dots", 20)}</button></div>
    ${app.calGridOpen ? monthGrid() : ""}
    <div class="cal-sub">${calSwitch(false)}<span class="grow"></span>
      <button class="cal-empty" data-act="calEmpty" aria-pressed="${showEmpty}">Show empty days <span class="tog" aria-hidden="true"></span></button></div>
    <div class="cal-list">${rows.join("") || `<p class="muted cal-none">Nothing planned in these ${days} days.</p>`}</div>
    <div style="text-align:center;margin:14px 0"><button class="btn sm" data-act="calMore">Show later dates</button></div>`;
}
function eventCard(ev, day) {
  const look = eventLook(ev), ppl = calPeople();
  const names = (ev.who || []).map((id) => (ppl.find((p) => p.id === id) || {}).name).filter(Boolean);
  const style = look.stripes ? "" : `background:${look.bg};color:${look.fg}`;
  const stripes = look.stripes ? `<span class="ev-stripes" style="background:linear-gradient(to bottom,${look.stripes.map((c, i, a) => `${c} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(",")})"></span>` : "";
  return `<div class="cal-row"><div class="cal-time">${ev.allDay ? "All day" : `${esc(ev.start || "")}${ev.end ? `<br><span class="muted">${esc(ev.end)}</span>` : ""}`}</div>
    <button class="ev ${look.stripes ? "ev-multi" : ""}" style="${style}" data-act="calEdit" data-id="${esc(ev.id)}" data-day="${day}">${stripes}<span class="ev-body"><b>${esc(ev.title)}</b>${ev.repeat && ev.repeat !== "none" ? ` <span class="ev-rep" title="Repeats">↻</span>` : ""}
      ${names.length ? `<span class="ev-who">${icon("people", 14)} ${esc(names.join(", "))}</span>` : ""}${ev.note ? `<span class="ev-note">${esc(ev.note)}</span>` : ""}</span></button></div>`;
}
function monthGrid() {
  const base = app.calMonth ? parseISO(app.calMonth) : parseISO((app.calFrom || isoDay(new Date())).slice(0, 8) + "01");
  const first = new Date(base.getFullYear(), base.getMonth(), 1), lead = (first.getDay() + 6) % 7, today = isoDay(new Date());
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(first, i - lead), day = isoDay(d), evs = eventsOn(day), inMonth = d.getMonth() === first.getMonth();
    const dots = evs.slice(0, 3).map((e) => { const l = eventLook(e); return `<i style="background:${l.stripes ? l.stripes[0] : l.bg}"></i>`; }).join("");
    cells.push(`<button class="cal-cell ${inMonth ? "" : "out"} ${day === today ? "today" : ""} ${day === app.calFrom ? "picked" : ""}" data-act="calJump" data-day="${day}" aria-label="${d.getDate()} ${CAL_MONTHS[d.getMonth()]}${evs.length ? `, ${evs.length} event${evs.length === 1 ? "" : "s"}` : ""}"><span>${d.getDate()}</span><span class="cal-dots">${dots}</span></button>`);
  }
  return `<div class="cal-grid"><div class="row between" style="margin-bottom:6px">
      <button class="icon-btn sm plain" data-act="calMonthMove" data-d="-1" aria-label="Previous month">${icon("left", 18)}</button>
      <b>${CAL_MONTHS[first.getMonth()]} ${first.getFullYear()}</b>
      <button class="icon-btn sm plain" data-act="calMonthMove" data-d="1" aria-label="Next month">${icon("right", 18)}</button></div>
    <div class="cal-dow">${["M", "T", "W", "T", "F", "S", "S"].map((x) => `<span>${x}</span>`).join("")}</div>
    <div class="cal-cells">${cells.join("")}</div>
    <p class="small muted" style="margin:6px 0 0;text-align:center">Tap a day to see it, or press and hold to add to it</p></div>`;
}

// ---- The month view: the whole month at once, with each day's events as coloured bars --------------------------
function monthView() {
  const today = isoDay(new Date()), sel = app.calSel || today;
  const base = parseISO(app.calMon || sel.slice(0, 8) + "01"), first = new Date(base.getFullYear(), base.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7, inMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), weeks = Math.ceil((lead + inMonth) / 7);
  const cells = [];
  for (let n = 0; n < weeks * 7; n++) {
    const d = addDays(first, n - lead), day = isoDay(d), evs = eventsOn(day), out = d.getMonth() !== first.getMonth(), shop = shopOn(day);
    const bars = evs.slice(0, evs.length > 3 ? 2 : 3).map((e) => {
      const l = eventLook(e), bg = l.stripes ? `linear-gradient(to right,${l.stripes.map((c, i, a) => `${c} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(",")})` : l.bg;
      return `<span class="mev" style="background:${bg};color:${l.stripes ? "#fff" : l.fg}">${esc(e.title)}</span>`;
    }).join("");
    const label = `${DOW_LONG[(d.getDay() + 6) % 7]} ${d.getDate()} ${CAL_MONTHS[d.getMonth()]}${evs.length ? `, ${evs.length} event${evs.length === 1 ? "" : "s"}` : ""}`;
    cells.push(`<button class="cal-cell mcell ${out ? "out" : ""} ${day === today ? "today" : ""} ${day === sel ? "picked" : ""}" data-act="calSel" data-day="${day}" aria-label="${esc(label)}" aria-pressed="${day === sel}"><span class="mnum"><b>${d.getDate()}</b>${mineDot(day)}${shop ? `<i class="mshop" aria-hidden="true">🛒</i>` : ""}</span>${bars}${evs.length > 3 ? `<span class="mmore" aria-hidden="true">+${evs.length - 2}</span>` : ""}</button>`);
  }
  const thisMonth = isoDay(first).slice(0, 7) === today.slice(0, 7);
  return `<div class="cal-top">
      <h2 class="cal-month" style="margin:0">${CAL_MONTHS[first.getMonth()]}${first.getFullYear() !== new Date().getFullYear() ? ` ${first.getFullYear()}` : ""}</h2>
      <span class="grow"></span>
      ${!thisMonth || sel !== today ? `<button class="btn sm" data-act="calMonToday">Today</button>` : ""}
      <button class="btn sm primary" data-act="calAddSel">${icon("plus", 16)}Add</button>
      <button class="icon-btn sm plain" data-act="calMenu" aria-label="Calendar options">${icon("dots", 20)}</button></div>
    <div class="cal-sub">${calSwitch(true)}<span class="grow"></span>
      <button class="icon-btn sm plain" data-act="calMonGo" data-d="-1" aria-label="Previous month">${icon("left", 20)}</button>
      <button class="icon-btn sm plain" data-act="calMonGo" data-d="1" aria-label="Next month">${icon("right", 20)}</button></div>
    <div class="cal-mgrid" id="calMGrid"><div class="cal-dow">${["M", "T", "W", "T", "F", "S", "S"].map((x) => `<span>${x}</span>`).join("")}</div>
      <div class="cal-mcells">${cells.join("")}</div></div>
    <div class="cal-list">${dayBlock(sel, today)}</div>`;
}

// ---- Adding and changing an event -----------------------------------------------------------------------------
function openEvent(id, day, onDay = null) { // onDay: which time of a repeating event was tapped
  const ev = calList().find((e) => e.id === id) || { date: day || app.calFrom || isoDay(new Date()), allDay: false, start: "", end: "", who: [], colour: "", repeat: "none", until: "", note: "" };
  const ppl = calPeople(), editing = !!ev.id;
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">${editing ? "Change event" : "New event"}</h1>
    <form data-form="event" class="stack" data-id="${esc(ev.id || "")}">
      <input class="input" name="title" required maxlength="120" placeholder="What's happening?" value="${esc(ev.title || "")}" autocomplete="off">
      <label class="stack" style="gap:4px"><span class="small muted">Date</span><input class="input" type="date" name="date" required value="${esc(ev.date)}"></label>
      <label class="row" style="gap:10px"><input type="checkbox" class="check-input" name="allDay" ${ev.allDay ? "checked" : ""} data-hides=".ev-times"><span>All day</span></label>
      <div class="row ev-times" style="gap:10px" ${ev.allDay ? "hidden" : ""}>
        <label class="stack grow" style="gap:4px"><span class="small muted">Starts</span><input class="input" type="time" name="start" value="${esc(ev.start || "")}"></label>
        <label class="stack grow" style="gap:4px"><span class="small muted">Ends</span><input class="input" type="time" name="end" value="${esc(ev.end || "")}"></label></div>
      <div class="stack" style="gap:6px"><span class="small muted">Who's going</span>
        <div class="chips wrap">${ppl.map((p) => `<label class="chip pick ev-pick"><input type="checkbox" name="who" value="${esc(p.id)}" ${(ev.who || []).includes(p.id) ? "checked" : ""}><i class="swatch" style="background:${hueLook(CAL_HUE[p.colour]).bg}"></i>${esc(p.name)}</label>`).join("")}</div></div>
      <div class="stack" style="gap:6px"><span class="small muted">Colour</span>
        <div class="chips wrap"><label class="chip pick ev-pick"><input type="radio" name="colour" value="" ${ev.colour ? "" : "checked"}>From who's going</label>
        ${CAL_COLOURS.map(([k, n, h]) => `<label class="chip pick ev-pick" title="${n}"><input type="radio" name="colour" value="${k}" ${ev.colour === k ? "checked" : ""}><i class="swatch" style="background:${hueLook(h).bg}"></i>${n}</label>`).join("")}</div></div>
      <label class="stack" style="gap:4px"><span class="small muted">Repeats</span><select class="input" name="repeat" data-shows=".ev-until">
        ${[["none", "Doesn't repeat"], ["weekly", "Every week"], ["fortnightly", "Every two weeks"], ["monthly", "Every month"], ["yearly", "Every year"]].map(([v, t]) => `<option value="${v}" ${ev.repeat === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label class="stack ev-until" style="gap:4px" ${ev.repeat && ev.repeat !== "none" ? "" : "hidden"}><span class="small muted">Until (optional)</span><input class="input" type="date" name="until" value="${esc(ev.until || "")}"></label>
      <textarea class="input" name="note" maxlength="500" rows="2" placeholder="Note (optional)">${esc(ev.note || "")}</textarea>
      <div class="row" style="gap:8px"><button class="btn lg primary grow">${editing ? "Save" : "Add"}</button>
        ${editing ? `<button type="button" class="btn lg" style="color:var(--warm)" data-act="calDelete" data-id="${esc(ev.id)}" data-day="${esc(onDay || "")}">${icon("trash", 16)}Delete</button>` : ""}</div>
      ${editing && ev.repeat !== "none" ? `<p class="small muted" style="margin:0">Changes apply to every time it repeats.</p>` : ""}
    </form>`);
  app.panel = { type: "event", id: ev.id };
}
function saveEvent(f, val) {
  const fd = new FormData(f), id = f.dataset.id;
  const fields = { title: val("title").trim(), date: val("date"), allDay: !!fd.get("allDay"), start: fd.get("allDay") ? "" : val("start"), end: fd.get("allDay") ? "" : val("end"),
    who: fd.getAll("who"), colour: fd.get("colour") || "", repeat: val("repeat") || "none", until: val("repeat") === "none" ? "" : val("until"), note: val("note").trim() };
  if (!fields.title || !fields.date) return;
  const evId = id || uid();
  calLock(cleanEvent(fields), evId).then(({ enc, cal }) => { // cal: which calendar it's locked for, so the server can refuse a replaced one
    if (id) send({ op: "event_update", id, enc, cal }); else send({ op: "event_add", item: { id: evId, enc }, cal });
    closeSheet(); app.calFrom = app.calFrom && fields.date < app.calFrom ? fields.date : app.calFrom; render();
    toast(id ? "Saved" : "Added");
  }).catch(() => toast("Couldn't lock that event. Try again."));
}

// ---- Actions ----------------------------------------------------------------------------------------------------
Object.assign(ACTIONS, {
  lifeView: (d) => { app.lifeView = d.v; try { localStorage.setItem("fihLifeView", d.v); } catch { /* fine */ } render(); scrollTo(0, 0); },
  calView: (d) => { app.calView = d.v === "month" ? "month" : "list"; try { localStorage.setItem("fihCalView", app.calView); } catch { /* fine */ }
    if (app.calView === "month") { app.calSel = app.calFrom || null; app.calMon = null; } app.calGridOpen = false; render(); },
  calSel: (d) => { app.calSel = d.day; const mon = d.day.slice(0, 8) + "01"; if (app.calMon && app.calMon !== mon) app.calMon = mon; render(); },
  calMonGo: (d) => { const b = parseISO(app.calMon || (app.calSel || isoDay(new Date())).slice(0, 8) + "01"), m = new Date(b.getFullYear(), b.getMonth() + +d.d, 1);
    app.calMon = isoDay(m); const today = isoDay(new Date()); app.calSel = app.calMon.slice(0, 7) === today.slice(0, 7) ? today : app.calMon; render(); },
  calMonToday: () => { app.calMon = null; app.calSel = null; render(); },
  calAddSel: () => openEvent(null, app.calSel || isoDay(new Date())),
  calGrid: () => { app.calGridOpen = !app.calGridOpen; app.calMonth = null; render(); },
  calMonthMove: (d) => { const b = app.calMonth ? parseISO(app.calMonth) : parseISO((app.calFrom || isoDay(new Date())).slice(0, 8) + "01"); app.calMonth = isoDay(new Date(b.getFullYear(), b.getMonth() + +d.d, 1)); render(); },
  calJump: (d) => { app.calFrom = d.day; app.calGridOpen = false; app.calMonth = null; render(); scrollTo(0, 0); },
  calToday: () => { app.calFrom = null; app.calGridOpen = false; render(); scrollTo(0, 0); },
  calEmpty: () => { try { localStorage.setItem("fihCalEmpty", calShowEmpty() ? "0" : "1"); } catch {} render(); },
  calMore: () => { app.calDays = (app.calDays || 45) + 60; render(); },
  calAdd: () => openEvent(null, app.calFrom),
  calAddOn: (d) => openEvent(null, d.day), // the + beside a day: a new event already on that date
  calEdit: (d) => openEvent(d.id, null, d.day),
  calDelete: async (d) => {
    const ev = calList().find((e) => e.id === d.id); if (!ev) return;
    if (ev.repeat && ev.repeat !== "none" && d.day) { // a repeating event: just this time, this and later ones, or all of them
      const nice = (() => { const x = parseISO(d.day); return `${DOW_LONG[(x.getDay() + 6) % 7]} ${x.getDate()} ${CAL_MONTHS[x.getMonth()]}`; })();
      openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:24px">Delete "${esc(ev.title)}"</h1>
        <div class="stack" style="gap:8px;margin-top:12px">
          <button class="btn lg block" data-act="calDelWhich" data-id="${esc(ev.id)}" data-day="${d.day}" data-w="one">Only ${esc(nice)}</button>
          ${d.day > ev.date ? `<button class="btn lg block" data-act="calDelWhich" data-id="${esc(ev.id)}" data-day="${d.day}" data-w="on">${esc(nice)} and after</button>` : ""}
          <button class="btn lg block danger" data-act="calDelWhich" data-id="${esc(ev.id)}" data-day="${d.day}" data-w="all">Every time</button>
          <button class="btn lg block" data-act="calEdit" data-id="${esc(ev.id)}" data-day="${d.day}">Cancel</button></div>`);
      return;
    }
    if (!(await askConfirm(ev.repeat && ev.repeat !== "none" ? `Delete "${ev.title}"? It repeats, so every time goes.` : `Delete "${ev.title}"?`, { ok: "Delete", danger: true }))) return;
    send({ op: "event_remove", id: d.id }); closeSheet(); toast("Deleted");
  },
  calDelWhich: (d) => {
    const ev = calList().find((e) => e.id === d.id); if (!ev) return closeSheet();
    if (d.w === "all" || (d.w === "on" && d.day <= ev.date)) { send({ op: "event_remove", id: ev.id }); closeSheet(); return toast("Deleted"); }
    const { id, ...fields } = ev;
    if (d.w === "one") fields.skip = [...(ev.skip || []), d.day];
    else fields.until = isoDay(addDays(parseISO(d.day), -1));
    calLock(cleanEvent(fields), id).then(({ enc, cal }) => { send({ op: "event_update", id, enc, cal }); closeSheet(); render(); toast("Deleted"); })
      .catch(() => toast("Couldn't change that event. Try again."));
  },
  calShop: (d) => { // open the Shop tab on that week's list, if it's one the Shop tab can show
    const n = Math.round((parseISO(d.week) - parseISO(currentWeek())) / (7 * 86400000));
    if (n >= 0 && n <= SHOP_AHEAD) { app.shopAhead = n; app.tab = "shop"; } // already "on" Shop, so the hash change keeps this week
    go("shop");
  },
  calDinner: (d) => { app.weekStart = d.week; go("week"); setTimeout(() => { const el = document.querySelector(`.day[data-day="${d.i}"]`); if (el) el.scrollIntoView({ block: "center" }); }, 80); },
});
globalThis.FORMS = Object.assign(globalThis.FORMS || {}, { event: saveEvent });

// Pull down at the top of the calendar to see the month (not while a panel is open over it)
(function calPull() {
  let y0 = null;
  addEventListener("touchstart", (e) => { y0 = app.tab === "life" && app.lifeView === "calendar" && calViewMode() === "list" && scrollY <= 0 && !app.calGridOpen && $("#sheet").hidden ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchmove", (e) => { if (y0 != null && e.touches[0].clientY - y0 > 70) { y0 = null; app.calGridOpen = true; render(); } }, { passive: true });
})();

// Swipe the month view's grid left or right for the next or previous month
(function calSwipe() {
  let x0 = null, y0 = 0;
  addEventListener("touchstart", (e) => { x0 = e.target.closest && e.target.closest("#calMGrid") ? e.touches[0].clientX : null; y0 = x0 == null ? 0 : e.touches[0].clientY; }, { passive: true });
  addEventListener("touchend", (e) => {
    if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) ACTIONS.calMonGo({ d: dx < 0 ? "1" : "-1" });
  }, { passive: true });
})();

// Press and hold a day in the month grid to add an event on it (a quick tap still jumps to that day)
(function calLongPress() {
  let timer = null, fired = false, x0 = 0, y0 = 0;
  const cancel = () => { clearTimeout(timer); timer = null; };
  addEventListener("pointerdown", (e) => {
    const cell = e.target.closest && e.target.closest(".cal-cell"); if (!cell) return;
    fired = false; x0 = e.clientX; y0 = e.clientY; cancel();
    timer = setTimeout(() => { timer = null; fired = true; try { navigator.vibrate && navigator.vibrate(15); } catch { /* fine */ } openEvent(null, cell.dataset.day); }, 500);
  });
  addEventListener("pointermove", (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
  addEventListener("pointerup", cancel); addEventListener("pointercancel", cancel);
  addEventListener("click", (e) => { // the tap that ends a long press shouldn't also jump to the day
    if (fired && e.target.closest && e.target.closest(".cal-cell")) { e.stopPropagation(); e.preventDefault(); }
    fired = false;
  }, true);
  addEventListener("contextmenu", (e) => { if (e.target.closest && e.target.closest(".cal-cell")) e.preventDefault(); }); // no phone menu on hold
})();

// ---- End-to-end encryption --------------------------------------------------------------------------------------
// The household's calendar key is made on the phone that sets the calendar up and never leaves the household's phones.
// It's kept on each phone (localStorage), and shown as a calendar code to save in a password manager. Another phone
// gets it by scanning a QR code of the code inside the app, or by typing or pasting it. There are no join links:
// a link would pass through the sign-in page, and on an iPhone it would open in Safari rather than the installed app.
// The server only ever gets { iv, ct } blobs (AES-GCM, 256-bit), plus a "check" blob so a phone can tell a right code
// from a wrong one. Each blob is bound to its calendar and event (additional data), so the server can't move one
// event's lock onto another. Locked text is padded to steps of 256 bytes, so its size gives little away.
// A phone never deletes its code by itself: only "Lock this phone" and signing out do.
const CAL_CHECK = "FoodIsHard calendar v1";
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O or U to mix up
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function codeFromBytes(u8) {
  let bits = "", out = ""; u8.forEach((b) => { bits += b.toString(2).padStart(8, "0"); });
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return "FIH-" + out.match(/.{1,4}/g).join("-");
}
function bytesFromCode(code) {
  // spaces, dashes, line breaks and case don't matter (it's often pasted from a password manager)
  const s = String(code || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^FIH/, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 52 || /[U]/.test(s)) return null;
  let bits = ""; for (const c of s) { const v = B32.indexOf(c); if (v < 0) return null; bits += v.toString(2).padStart(5, "0"); }
  const out = new Uint8Array(32); for (let i = 0; i < 32; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}
async function importKey(u8) { return crypto.subtle.importKey("raw", u8, "AES-GCM", false, ["encrypt", "decrypt"]); }
const calAad = (calId, what) => new TextEncoder().encode(`FoodIsHard calendar|${calId}|${what}`);
async function seal(key, obj, ad) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), txt = JSON.stringify(obj), n = new TextEncoder().encode(txt).length;
  const padded = txt + " ".repeat((256 - (n % 256)) % 256); // JSON ignores trailing spaces
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ad }, key, new TextEncoder().encode(padded)));
  return { iv: b64(iv), ct: b64(ct) };
}
async function open_(key, blob, ad) {
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(blob.iv), additionalData: ad }, key, unb64(blob.ct))));
}
const keySlot = (id) => `fihCal:${id}`;
function savedCode() { try { return app.state.calendar ? localStorage.getItem(keySlot(app.state.calendar.id)) : null; } catch { return null; } }
const checkSig = (c) => `${c.id}:${c.check.ct}`;
function keepStorage() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch { /* fine */ } } // ask the browser not to clear it

/** "none" (no calendar yet), "locked" (no code on this phone), "mismatch" (this phone's code doesn't open it), "opening", "open" */
function calState() {
  const c = app.state.calendar;
  if (!c) return "none";
  if (!savedCode()) return "locked";
  if (app.calBad === checkSig(c)) return "mismatch";
  const sig = c.id + "|" + (app.state.events || []).map((e) => `${e.id}:${e.enc.iv}`).join(",");
  if (!app.cal || app.cal.sig !== sig) { calRefresh(sig); return app.cal && app.cal.id === c.id ? "open" : "opening"; }
  return "open";
}
let calBusy = null;
function calRefresh(sig) { // unlock any new or changed events, then draw again
  if (calBusy === sig) return; calBusy = sig;
  (async () => {
    const c = app.state.calendar, u8 = bytesFromCode(savedCode());
    let key;
    try { key = await importKey(u8); await open_(key, c.check, calAad(c.id, "check")); } catch {
      // Keep the code (it may be right and the calendar damaged, or a backup may bring its calendar back): just say so.
      app.calBad = checkSig(c); app.cal = null; calBusy = null; render(); return;
    }
    const prev = app.cal && app.cal.id === c.id ? app.cal.byIv : {}, byIv = {}, list = [];
    for (const e of app.state.events || []) {
      let ev = prev[e.enc.iv];
      if (!ev) { try { ev = cleanEvent(await open_(key, e.enc, calAad(c.id, e.id))); } catch { ev = null; } }
      if (ev) { byIv[e.enc.iv] = ev; list.push({ ...ev, id: e.id }); }
    }
    app.cal = { id: c.id, key, sig, byIv, list }; calBusy = null;
    if (app.tab === "life") render();
  })().catch(() => { calBusy = null; });
}
function calList() { return (app.cal && app.state.calendar && app.cal.id === app.state.calendar.id && app.cal.list) || []; }
/** Lock an event's fields for this calendar and this event id. */
async function calLock(fields, evId) {
  if (!app.cal) throw new Error("locked");
  return { enc: await seal(app.cal.key, fields, calAad(app.cal.id, evId)), cal: app.cal.id };
}
/** Whatever comes out of a locked event is checked here, since the server can't. */
function cleanEvent(x) {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const realDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoDay(parseISO(s)) === s;
  if (!x || typeof x !== "object" || !realDate(x.date) || !String(x.title || "").trim()) throw new Error("bad event");
  const allDay = !!x.allDay, start = !allDay && time.test(x.start || "") ? x.start : "", end = start && time.test(x.end || "") && x.end > start ? x.end : "";
  return { title: String(x.title).trim().slice(0, 120), date: x.date, allDay, start, end,
    who: Array.isArray(x.who) ? x.who.filter((w) => typeof w === "string").slice(0, 20) : [],
    colour: CAL_HUE[x.colour] != null ? x.colour : "", repeat: ["weekly", "fortnightly", "monthly", "yearly"].includes(x.repeat) ? x.repeat : "none",
    until: realDate(x.until) ? x.until : "", note: String(x.note || "").slice(0, 500),
    skip: Array.isArray(x.skip) ? [...new Set(x.skip.filter(realDate))].sort().slice(-150) : [] }; // single days taken out of a repeating event
}
async function unlockWith(code) {
  const u8 = bytesFromCode(code), c = app.state.calendar;
  if (!u8 || !c) return "That doesn't look like a calendar code.";
  try { await open_(await importKey(u8), c.check, calAad(c.id, "check")); } catch { return "That code is for a different calendar."; }
  try { localStorage.setItem(keySlot(c.id), codeFromBytes(u8)); } catch { return "This phone couldn't save the code."; }
  app.calBad = null; app.cal = null; keepStorage(); render(); return "";
}
/** Setting up and starting again go straight to the server and wait for its answer, so a code is only shown once it's
    really the household's. (Offline, or if another phone got there first, nothing is shown as saved.) */
async function calServerOp(op) {
  if (app.mode !== "live") { applyLocal(op); return; }
  if (navigator.onLine === false) throw new Error("offline");
  await flushQueue(); // anything already waiting goes first
  const r = await appFetch("api/op", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(op) });
  if (!r.ok) throw new Error(String(r.status));
  app.state = (await r.json()).state; store(CACHE_KEY, app.state);
}
/** When anyone last changed the calendar (seconds), so a locked phone can be told someone still has it. */
function calLastUsed() {
  const c = app.state.calendar; if (!c) return 0;
  return Math.max(c.at || 0, ...(app.state.events || []).map((e) => e.at || 0));
}
function agoText(sec) {
  const days = Math.floor((Date.now() / 1000 - sec) / 86400);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 60 ? `${days} days ago` : "a while ago";
}
const isIosTab = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
  && !(navigator.standalone || matchMedia("(display-mode: standalone)").matches);
const canScan = () => "BarcodeDetector" in globalThis && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

// ---- Setting up, unlocking and sharing ---------------------------------------------------------------------------
function calSetupView() {
  return `<div class="card cal-intro"><p class="h2" style="margin-top:0">A calendar for your household</p>
    <p>Share plans, appointments and birthdays with everyone at home, in each person's own colour, with that night's dinner alongside.</p>
    <p><b>It's private by design.</b> Your calendar is locked on your phones before it's sent, so FoodIsHard can't read it. Not your events, times, places or who's going.</p>
    <p>That also means <b>we can't help if you lose the calendar code</b>. You'll be shown it once it's set up: save it somewhere safe, like a password manager.</p>
    <label class="row" style="gap:10px;align-items:flex-start"><input type="checkbox" class="check-input" data-enables="calGo">
      <span>I understand that FoodIsHard can't read our calendar, so it can't recover it if we lose the code.</span></label>
    <button class="btn lg primary" id="calGo" data-act="calSetup" disabled style="margin-top:12px">Set up our calendar</button></div>`;
}
function calLockedView(mismatch) {
  const last = calLastUsed();
  return `<div class="card cal-intro"><p class="h2" style="margin-top:0">${mismatch ? "This phone's code doesn't open the calendar" : "Unlock the calendar on this phone"}</p>
    ${mismatch ? `<p>The calendar code saved on this phone doesn't match your household's calendar. Someone may have started a new one. Ask them for the new code, or to add this phone.</p>`
      : `<p>Your household's calendar is locked, so only your household's phones can read it.</p>`}
    ${isIosTab() ? `<p class="small" style="color:var(--warm)"><b>You're in Safari, not the FoodIsHard app.</b> An iPhone keeps the two apart, so unlock the calendar in the app on your home screen instead, or it'll be locked again there.</p>` : ""}
    <p class="small"><b>Easiest:</b> on a phone that already has it, open Calendar → ⋯ → <b>Add a phone</b>${canScan() ? ", then scan its QR code here." : ", and type or paste the code it shows below."}</p>
    ${canScan() ? `<button class="btn primary" data-act="calScan" style="margin-bottom:12px">${icon("camera", 16)}Scan the QR code</button>` : ""}
    <form data-form="calUnlock" class="stack" style="gap:8px"><span class="small"><b>${canScan() ? "Or type or paste" : "Type or paste"} the calendar code:</b></span>
      <input class="input" name="code" placeholder="FIH-…" autocomplete="off" autocapitalize="characters" spellcheck="false" style="font-family:ui-monospace,monospace">
      <button class="btn ${canScan() ? "" : "primary"}">Unlock</button><p class="small" id="calUnlockMsg" style="color:var(--warm);margin:0"></p></form>
    <div class="small muted" style="margin-top:16px">Lost the code, and no phone has it?
      ${last ? `<p class="small" style="margin:6px 0">Someone's phone last changed the calendar <b>${agoText(last)}</b>. If it's still unlocked there, ask them to add this phone instead.</p>` : ""}
      <button class="btn sm ghost" data-act="calStartAgain">Start a new calendar</button></div></div>`;
}
/** The code, breaking across lines only between its groups of four (so it's easy to read out or type) */
const codeHtml = (code) => esc(code || "").split("-").map((g) => `<span>${g}</span>`).join("-<wbr>");
const CLIPBOARD_TIP = "Copying puts it on this phone's clipboard, and some phones keep a clipboard history, so paste it straight in.";
function showCalCode(first) {
  const code = savedCode();
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Your calendar code</h1>
    <p class="muted" style="margin-top:0">This unlocks your calendar on another phone, or this one if it's reset. ${first ? "Save it now: " : ""}FoodIsHard can't recover it for you.</p>
    <p class="cal-code" id="calCode">${codeHtml(code)}</p>
    <div class="row" style="gap:8px"><button class="btn primary grow" data-act="calCopy">${icon("copy", 16)}Copy the code</button></div>
    <p class="small muted">Paste it into a password manager like Bitwarden, or write it down and keep it somewhere safe. ${CLIPBOARD_TIP}</p>
    ${first ? `<label class="row" style="gap:10px;margin-top:10px"><input type="checkbox" class="check-input" data-enables="calSaved"><span>I've saved the code somewhere safe</span></label>
      <button class="btn lg primary" id="calSaved" data-close disabled style="margin-top:10px">Done</button>` : `<button class="btn" data-close style="margin-top:10px">Done</button>`}`);
  app.panel = { type: "calCode" };
}
function showAddPhone() {
  const code = savedCode();
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Add a phone</h1>
    <p class="muted" style="margin-top:0">On the other phone, sign in to FoodIsHard and open Life is hard → Calendar. On Android, tap <b>Scan the QR code</b> and point it here.</p>
    <div class="cal-qr">${qrSvg(code, 240)}</div>
    <p class="muted">On an iPhone, which can't scan inside the app, type or paste this code instead:</p>
    <p class="cal-code">${codeHtml(code)}</p>
    <div class="row" style="gap:8px">${navigator.share ? `<button class="btn grow" data-act="calShare">${icon("share", 16)}Send the code</button>` : ""}
      <button class="btn grow" data-act="calCopy">${icon("copy", 16)}Copy</button></div>
    <p class="small muted">Anyone with this code can read your calendar, so only share it with your household, in person or in a private message. ${CLIPBOARD_TIP}</p>
    <button class="btn" data-close style="margin-top:6px">Done</button>`);
  app.panel = { type: "calAddPhone" };
}
function showCalMenu() {
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Calendar options</h1>
    <div class="list">
      <button class="rrow" data-act="calAddPhone"><span class="grow"><b>Add a phone</b><br><span class="small muted">A QR code for someone else in your household</span></span><span class="muted">›</span></button>
      <button class="rrow" data-act="calShowCode"><span class="grow"><b>Show the calendar code</b><br><span class="small muted">To save in a password manager</span></span><span class="muted">›</span></button>
      <button class="rrow" data-act="calColours"><span class="grow"><b>Everyone's colours</b></span><span class="muted">›</span></button>
      ${typeof FIHMine !== "undefined" ? `<button class="rrow" data-act="mineOpen"><span class="grow"><b>Private for me</b><br><span class="small muted">Only on this phone</span></span><span class="muted">›</span></button>` : ""}
      <button class="rrow" data-act="calForget"><span class="grow"><b>Lock this phone</b><br><span class="small muted">Removes the code from this phone. Make sure it's saved, or another phone has it.</span></span></button></div>
    <p class="small muted" style="margin-top:12px">🔒 Your calendar is locked on your phones before it's sent. FoodIsHard can see that events exist and when they change, but not what they say.</p>
    <button class="btn" data-close style="margin-top:6px">Done</button>`);
  app.panel = { type: "calMenu" };
}
function showColours() {
  const ppl = calPeople();
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Everyone's colours</h1>
    <p class="muted" style="margin-top:0">Events take the colour of who's going. Two people's colours blend; three or more show as stripes.</p>
    ${ppl.map((p) => `<div class="stack" style="gap:6px;margin-bottom:12px"><b>${esc(p.name)}</b><div class="chips wrap">${CAL_COLOURS.map(([k, n, h]) => `<button class="chip pick ${p.colour === k ? "on" : ""}" data-act="calPersonColour" data-id="${esc(p.id)}" data-k="${k}" title="${n}" aria-pressed="${p.colour === k}"><i class="swatch" style="background:${hueLook(h).bg}"></i>${n}</button>`).join("")}</div></div>`).join("")}
    <button class="btn" data-close>Done</button>`);
  app.panel = { type: "calColours" };
}
/** Scan another phone's QR code with this phone's camera (Android; iPhones' browsers can't read QR codes in a page). */
async function calScan() {
  let det = null;
  try { if ((await BarcodeDetector.getSupportedFormats()).includes("qr_code")) det = new BarcodeDetector({ formats: ["qr_code"] }); } catch { /* not supported */ }
  if (!det) return toast("This phone can't scan here. Type or paste the code instead.");
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
  catch { return toast("Couldn't use the camera. Type or paste the code instead."); }
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Scan the QR code</h1>
    <p class="muted" style="margin-top:0">On the phone that has the calendar: Calendar → ⋯ → Add a phone.</p>
    <video id="calCam" class="cal-cam" playsinline muted></video><button class="btn" data-close style="margin-top:10px">Cancel</button>`);
  app.panel = { type: "calScan" };
  const v = $("#calCam"), stop = () => stream.getTracks().forEach((t) => t.stop());
  v.srcObject = stream; v.play().catch(() => {});
  const tick = async () => {
    if (!v.isConnected || $("#sheet").hidden) return stop();
    try {
      const hit = (await det.detect(v)).map((c) => c.rawValue).find((t) => bytesFromCode(t));
      if (hit) { stop(); closeSheet(); const msg = await unlockWith(hit); toast(msg || "Calendar unlocked on this phone"); return; }
    } catch { /* not ready yet */ }
    setTimeout(tick, 250);
  };
  tick();
}
Object.assign(ACTIONS, {
  calSetup: async () => {
    if (app.state.calendar) return render();
    const btn = $("#calGo"); if (btn) btn.disabled = true;
    const u8 = crypto.getRandomValues(new Uint8Array(32)), code = codeFromBytes(u8), id = (uid() + uid()).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    const check = await seal(await importKey(u8), CAL_CHECK, calAad(id, "check"));
    try { localStorage.setItem(keySlot(id), code); } catch { if (btn) btn.disabled = false; return toast("This phone couldn't save the calendar code."); }
    try { await calServerOp({ op: "cal_setup", calendar: { id, check } }); }
    catch { try { localStorage.removeItem(keySlot(id)); } catch { /* fine */ } if (btn) btn.disabled = false; return toast("Setting up the calendar needs a connection. Try again when you've got signal."); }
    if (!app.state.calendar || app.state.calendar.id !== id) { // someone else's phone set one up first
      try { localStorage.removeItem(keySlot(id)); } catch { /* fine */ }
      render(); return toast("Someone in your household has just set up the calendar. Ask them to add this phone.");
    }
    app.calBad = null; keepStorage(); render(); showCalCode(true);
  },
  calStartAgain: async () => {
    const old = app.state.calendar; if (!old) return render();
    const last = calLastUsed();
    if (!(await askConfirm(`Start a new calendar? Every event in your household's calendar will be deleted for good, and phones that had it will need the new code.${last ? ` Someone's phone last changed it ${agoText(last)}: if it's still unlocked there, ask them to add this phone instead.` : ""}`, { ok: "Delete and start again", danger: true }))) return;
    const u8 = crypto.getRandomValues(new Uint8Array(32)), code = codeFromBytes(u8), id = (uid() + uid()).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    const check = await seal(await importKey(u8), CAL_CHECK, calAad(id, "check"));
    try { localStorage.setItem(keySlot(id), code); } catch { return toast("This phone couldn't save the calendar code."); }
    try { await calServerOp({ op: "cal_setup", fresh: true, replaces: old.id, calendar: { id, check } }); }
    catch { try { localStorage.removeItem(keySlot(id)); } catch { /* fine */ } return toast("Starting again needs a connection. Try again when you've got signal."); }
    if (!app.state.calendar || app.state.calendar.id !== id) { // the calendar changed meanwhile (another phone): nothing was replaced
      try { localStorage.removeItem(keySlot(id)); } catch { /* fine */ }
      render(); return toast("The calendar changed on another phone while you were doing that, so nothing was deleted. Have another look.");
    }
    app.cal = null; app.calBad = null; keepStorage(); render(); showCalCode(true);
  },
  calMenu: () => showCalMenu(),
  calAddPhone: () => showAddPhone(),
  calShowCode: () => showCalCode(false),
  calColours: () => showColours(),
  calScan: () => calScan(),
  calPersonColour: (d) => {
    const s = settings(), patch = {};
    for (const f of ["people", "children"]) { const list = clone(s[f] || []); const p = list.find((x) => x.id === d.id); if (p) { p.colour = d.k; patch[f] = list; } }
    send({ op: "settings", patch }); showColours();
  },
  calForget: async () => {
    if (!(await askConfirm("Lock the calendar on this phone? This removes its code from this phone. To unlock it again you'll need the code, or another phone that has it. If no other phone has it and nobody saved the code, your calendar can't be opened again by anyone.", { ok: "Lock this phone", danger: true }))) return;
    try { localStorage.removeItem(keySlot(app.state.calendar.id)); } catch { /* fine */ }
    app.cal = null; app.calBad = null; closeSheet(); render();
  },
  calCopy: async () => {
    try { await navigator.clipboard.writeText(savedCode()); toast("Copied"); } catch { toast("Couldn't copy. Select it and copy it by hand."); }
  },
  calShare: async () => { try { await navigator.share({ text: savedCode() }); } catch { /* cancelled */ } },
});
globalThis.FORMS = Object.assign(globalThis.FORMS || {}, {
  calUnlock: async (f, val) => { const msg = await unlockWith(val("code")); if (msg) { const m = f.querySelector("#calUnlockMsg"); if (m) m.textContent = msg; } else toast("Calendar unlocked"); },
});

// Small form behaviours, wired here because the app's security policy (rightly) blocks scripts written into the page
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.enables) { const b = document.getElementById(el.dataset.enables); if (b) b.disabled = !el.checked; }
  if (el.dataset.hides) { const t = el.form && el.form.querySelector(el.dataset.hides); if (t) t.hidden = el.checked; }
  if (el.dataset.shows) { const t = el.form && el.form.querySelector(el.dataset.shows); if (t) t.hidden = el.value === "none"; }
});
