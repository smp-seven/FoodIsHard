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
  if (day < ev.date || (ev.until && day > ev.until)) return false;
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
  if (st === "locked") return calLockedView();
  if (st === "opening") return `<div class="empty"><p class="muted">Unlocking the calendar…</p></div>`;
  const today = isoDay(new Date()), from = app.calFrom || today, days = app.calDays || 45;
  const rows = [], showEmpty = calShowEmpty();
  for (let n = 0; n < days; n++) {
    const day = isoDay(addDays(parseISO(from), n)), evs = eventsOn(day), dinner = dinnerOn(day), shop = shopOn(day);
    // "Empty days" off: only days with something planned (and the day picked from the month, so the jump lands somewhere)
    if (!evs.length && !shop && !showEmpty && !(n === 0 && from !== today)) continue;
    rows.push(`<div class="cal-day ${day === today ? "is-today" : ""}" id="cal-${day}"><div class="cal-day-head">${dayTitle(day)}</div>
      ${evs.map(eventCard).join("") || (shop ? "" : `<p class="small muted cal-free">Nothing planned</p>`)}
      ${shop ? `<button class="cal-dinner" data-act="calShop" data-week="${shop.week}">🛒 ${esc(shop.label)}</button>` : ""}
      ${dinner ? `<button class="cal-dinner" data-act="calDinner" data-week="${dinner.week}" data-i="${dinner.i}">🍽 ${esc(dinner.name)}</button>` : ""}</div>`);
  }
  const d0 = parseISO(from);
  return `<div class="cal-top">
      <button class="cal-month" data-act="calGrid" aria-expanded="${!!app.calGridOpen}">${CAL_MONTHS[d0.getMonth()]}${d0.getFullYear() !== new Date().getFullYear() ? ` ${d0.getFullYear()}` : ""} <span aria-hidden="true">${app.calGridOpen ? "▴" : "▾"}</span></button>
      <span class="grow"></span>
      ${from !== today ? `<button class="btn sm" data-act="calToday">Today</button>` : ""}
      <button class="btn sm primary" data-act="calAdd">${icon("plus", 16)}Add</button>
      <button class="icon-btn sm plain" data-act="calMenu" aria-label="Calendar options">${icon("dots", 20)}</button></div>
    ${app.calGridOpen ? monthGrid() : ""}
    <div class="cal-sub"><p class="cal-pull small muted grow">${app.calGridOpen ? "" : `<span aria-hidden="true">Tap or pull down for the whole month</span>`}</p>
      <button class="cal-empty" data-act="calEmpty" aria-pressed="${showEmpty}">Empty days <span class="tog" aria-hidden="true"></span></button></div>
    <div class="cal-list">${rows.join("") || `<p class="muted cal-none">Nothing planned in these ${days} days.</p>`}</div>
    <div style="text-align:center;margin:14px 0"><button class="btn sm" data-act="calMore">Show later dates</button></div>`;
}
function eventCard(ev) {
  const look = eventLook(ev), ppl = calPeople();
  const names = (ev.who || []).map((id) => (ppl.find((p) => p.id === id) || {}).name).filter(Boolean);
  const style = look.stripes ? "" : `background:${look.bg};color:${look.fg}`;
  const stripes = look.stripes ? `<span class="ev-stripes" style="background:linear-gradient(to bottom,${look.stripes.map((c, i, a) => `${c} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(",")})"></span>` : "";
  return `<div class="cal-row"><div class="cal-time">${ev.allDay ? "All day" : `${esc(ev.start || "")}${ev.end ? `<br><span class="muted">${esc(ev.end)}</span>` : ""}`}</div>
    <button class="ev ${look.stripes ? "ev-multi" : ""}" style="${style}" data-act="calEdit" data-id="${esc(ev.id)}">${stripes}<span class="ev-body"><b>${esc(ev.title)}</b>${ev.repeat && ev.repeat !== "none" ? ` <span class="ev-rep" title="Repeats">↻</span>` : ""}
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
    <div class="cal-cells">${cells.join("")}</div></div>`;
}

// ---- Adding and changing an event -----------------------------------------------------------------------------
function openEvent(id, day) {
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
        ${editing ? `<button type="button" class="btn lg" style="color:var(--warm)" data-act="calDelete" data-id="${esc(ev.id)}">${icon("trash", 16)}Delete</button>` : ""}</div>
      ${editing && ev.repeat !== "none" ? `<p class="small muted" style="margin:0">Changes apply to every time it repeats.</p>` : ""}
    </form>`);
  app.panel = { type: "event", id: ev.id };
}
function saveEvent(f, val) {
  const fd = new FormData(f), id = f.dataset.id;
  const fields = { title: val("title").trim(), date: val("date"), allDay: !!fd.get("allDay"), start: fd.get("allDay") ? "" : val("start"), end: fd.get("allDay") ? "" : val("end"),
    who: fd.getAll("who"), colour: fd.get("colour") || "", repeat: val("repeat") || "none", until: val("repeat") === "none" ? "" : val("until"), note: val("note").trim() };
  if (!fields.title || !fields.date) return;
  calLock(cleanEvent(fields)).then((enc) => {
    const cal = app.cal.id; // which calendar it's locked for, so the server can drop it if that calendar's been replaced
    if (id) send({ op: "event_update", id, enc, cal }); else send({ op: "event_add", item: { id: uid(), enc }, cal });
    closeSheet(); app.calFrom = app.calFrom && fields.date < app.calFrom ? fields.date : app.calFrom; render();
    toast(id ? "Saved" : "Added");
  }).catch(() => toast("Couldn't lock that event. Try again."));
}

// ---- Actions ----------------------------------------------------------------------------------------------------
Object.assign(ACTIONS, {
  lifeView: (d) => { app.lifeView = d.v; try { localStorage.setItem("fihLifeView", d.v); } catch { /* fine */ } render(); scrollTo(0, 0); },
  calGrid: () => { app.calGridOpen = !app.calGridOpen; app.calMonth = null; render(); },
  calMonthMove: (d) => { const b = app.calMonth ? parseISO(app.calMonth) : parseISO((app.calFrom || isoDay(new Date())).slice(0, 8) + "01"); app.calMonth = isoDay(new Date(b.getFullYear(), b.getMonth() + +d.d, 1)); render(); },
  calJump: (d) => { app.calFrom = d.day; app.calGridOpen = false; app.calMonth = null; render(); scrollTo(0, 0); },
  calToday: () => { app.calFrom = null; app.calGridOpen = false; render(); scrollTo(0, 0); },
  calEmpty: () => { try { localStorage.setItem("fihCalEmpty", calShowEmpty() ? "0" : "1"); } catch {} render(); },
  calMore: () => { app.calDays = (app.calDays || 45) + 60; render(); },
  calAdd: () => openEvent(null, app.calFrom),
  calEdit: (d) => openEvent(d.id),
  calDelete: async (d) => {
    const ev = calList().find((e) => e.id === d.id); if (!ev) return;
    if (!(await askConfirm(ev.repeat && ev.repeat !== "none" ? `Delete "${ev.title}"? It repeats, so every time goes.` : `Delete "${ev.title}"?`, { ok: "Delete", danger: true }))) return;
    send({ op: "event_remove", id: d.id }); closeSheet(); toast("Deleted");
  },
  calShop: (d) => { // open the Shop tab on that week's list, if it's one the Shop tab can show
    const n = Math.round((parseISO(d.week) - parseISO(currentWeek())) / (7 * 86400000));
    if (n >= 0 && n <= SHOP_AHEAD) { app.shopAhead = n; app.tab = "shop"; } // already "on" Shop, so the hash change keeps this week
    go("shop");
  },
  calDinner: (d) => { app.weekStart = d.week; go("week"); setTimeout(() => { const el = document.querySelector(`.day[data-day="${d.i}"]`); if (el) el.scrollIntoView({ block: "center" }); }, 80); },
});
globalThis.FORMS = Object.assign(globalThis.FORMS || {}, { event: saveEvent });

// Pull down at the top of the calendar to see the month
(function calPull() {
  let y0 = null;
  addEventListener("touchstart", (e) => { y0 = app.tab === "life" && app.lifeView === "calendar" && scrollY <= 0 && !app.calGridOpen && $("#sheet").hidden ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchmove", (e) => { if (y0 != null && e.touches[0].clientY - y0 > 70) { y0 = null; app.calGridOpen = true; render(); } }, { passive: true });
})();

// ---- End-to-end encryption --------------------------------------------------------------------------------------
// The household's calendar key is made on the phone that sets the calendar up and never leaves the household's phones:
// it's kept on each phone (localStorage), shared phone-to-phone by QR code or link (in the part of a link a browser
// never sends to a server), and shown as a calendar code to save in a password manager. The server only ever gets
// { iv, ct } blobs (AES-GCM, 256-bit), plus a "check" blob so a phone can tell a right code from a wrong one.
const CAL_CHECK = "FoodIsHard calendar v1";
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: no I, L, O or U to mix up
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function codeFromBytes(u8) {
  let bits = "", out = ""; u8.forEach((b) => { bits += b.toString(2).padStart(8, "0"); });
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return "FIH-" + out.match(/.{1,4}/g).join("-");
}
function bytesFromCode(code) {
  const s = String(code || "").toUpperCase().replace(/^FIH/, "").replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 52 || /[U]/.test(s)) return null;
  let bits = ""; for (const c of s) { const v = B32.indexOf(c); if (v < 0) return null; bits += v.toString(2).padStart(5, "0"); }
  const out = new Uint8Array(32); for (let i = 0; i < 32; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}
async function importKey(u8) { return crypto.subtle.importKey("raw", u8, "AES-GCM", false, ["encrypt", "decrypt"]); }
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
  return { iv: b64(iv), ct: b64(ct) };
}
async function open_(key, blob) { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(blob.iv) }, key, unb64(blob.ct)))); }
const keySlot = (id) => `fihCal:${id}`;
function savedCode() { try { return app.state.calendar ? localStorage.getItem(keySlot(app.state.calendar.id)) : null; } catch { return null; } }

/** Codes for calendars this household has since replaced ("Start a new calendar") are no use: tidy them away. */
function forgetOldCodes(id) {
  try { Object.keys(localStorage).filter((k) => k.startsWith("fihCal:") && k !== keySlot(id)).forEach((k) => localStorage.removeItem(k)); } catch { /* fine */ }
}
/** "none" (no calendar yet), "locked" (no key on this phone), "opening" (unlocking), "open" */
function calState() {
  const c = app.state.calendar;
  if (!c) return "none";
  if (!savedCode()) { forgetOldCodes(c.id); return app.pendingCalCode ? "opening" : "locked"; }
  const sig = c.id + "|" + (app.state.events || []).map((e) => `${e.id}:${e.enc.iv}`).join(",");
  if (!app.cal || app.cal.sig !== sig) { calRefresh(sig); return app.cal && app.cal.id === c.id ? "open" : "opening"; }
  return "open";
}
let calBusy = null;
function calRefresh(sig) { // unlock any new or changed events, then draw again
  if (calBusy === sig) return; calBusy = sig;
  (async () => {
    const c = app.state.calendar, u8 = bytesFromCode(savedCode());
    try { await open_(await importKey(u8), c.check); } catch { try { localStorage.removeItem(keySlot(c.id)); } catch { /* fine */ } app.cal = null; calBusy = null; toast("This phone's calendar code didn't match. Unlock it again."); render(); return; }
    const key = await importKey(u8), prev = app.cal && app.cal.id === c.id ? app.cal.byIv : {}, byIv = {}, list = [];
    for (const e of app.state.events || []) {
      let ev = prev[e.enc.iv];
      if (!ev) { try { ev = cleanEvent(await open_(key, e.enc)); } catch { ev = null; } }
      if (ev) { byIv[e.enc.iv] = ev; list.push({ ...ev, id: e.id }); }
    }
    app.cal = { id: c.id, key, sig, byIv, list }; calBusy = null;
    if (app.tab === "life") render();
  })().catch(() => { calBusy = null; });
}
function calList() { return (app.cal && app.state.calendar && app.cal.id === app.state.calendar.id && app.cal.list) || []; }
async function calLock(fields) { if (!app.cal) throw new Error("locked"); return seal(app.cal.key, fields); }
/** Whatever comes out of a locked event is checked here, since the server can't. */
function cleanEvent(x) {
  const date = /^\d{4}-\d{2}-\d{2}$/, time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!x || typeof x !== "object" || !date.test(x.date || "") || !String(x.title || "").trim()) throw new Error("bad event");
  const allDay = !!x.allDay, start = !allDay && time.test(x.start || "") ? x.start : "", end = start && time.test(x.end || "") && x.end > start ? x.end : "";
  return { title: String(x.title).trim().slice(0, 120), date: x.date, allDay, start, end,
    who: Array.isArray(x.who) ? x.who.filter((w) => typeof w === "string").slice(0, 20) : [],
    colour: CAL_HUE[x.colour] != null ? x.colour : "", repeat: ["weekly", "fortnightly", "monthly", "yearly"].includes(x.repeat) ? x.repeat : "none",
    until: date.test(x.until || "") ? x.until : "", note: String(x.note || "").slice(0, 500) };
}
async function unlockWith(code) {
  const u8 = bytesFromCode(code), c = app.state.calendar;
  if (!u8 || !c) return "That doesn't look like a calendar code.";
  try { await open_(await importKey(u8), c.check); } catch { return "That code is for a different calendar."; }
  try { localStorage.setItem(keySlot(c.id), codeFromBytes(u8)); } catch { return "This phone couldn't save the code."; }
  app.cal = null; render(); return "";
}
function joinLink() { return `${location.origin}${location.pathname}#calkey=${savedCode()}`; }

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
function calLockedView() {
  return `<div class="card cal-intro"><p class="h2" style="margin-top:0">Unlock the calendar on this phone</p>
    <p>Your household's calendar is locked, so only your household's phones can read it.</p>
    <p class="small"><b>Easiest:</b> on a phone that already has it, open Calendar → ⋯ → <b>Add a phone</b>, and scan the QR code with this phone's camera.</p>
    <form data-form="calUnlock" class="stack" style="gap:8px"><span class="small"><b>Or type the calendar code:</b></span>
      <input class="input" name="code" placeholder="FIH-…" autocomplete="off" autocapitalize="characters" spellcheck="false" style="font-family:ui-monospace,monospace">
      <button class="btn primary">Unlock</button><p class="small" id="calUnlockMsg" style="color:var(--warm);margin:0"></p></form>
    <p class="small muted" style="margin-top:16px">Lost the code, and no phone has it? <button class="btn sm ghost" data-act="calStartAgain">Start a new calendar</button></p></div>`;
}
function showCalCode(first) {
  const code = savedCode();
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Your calendar code</h1>
    <p class="muted" style="margin-top:0">This unlocks your calendar on another phone, or this one if it's reset. ${first ? "Save it now: " : ""}FoodIsHard can't recover it for you.</p>
    <p class="cal-code" id="calCode">${esc(code)}</p>
    <div class="row" style="gap:8px"><button class="btn primary grow" data-act="calCopy" data-what="code">${icon("copy", 16)}Copy the code</button></div>
    <p class="small muted">Paste it into a password manager like Bitwarden, or write it down and keep it somewhere safe.</p>
    ${first ? `<label class="row" style="gap:10px;margin-top:10px"><input type="checkbox" class="check-input" data-enables="calSaved"><span>I've saved the code somewhere safe</span></label>
      <button class="btn lg primary" id="calSaved" data-close disabled style="margin-top:10px">Done</button>` : `<button class="btn" data-close style="margin-top:10px">Done</button>`}`);
  app.panel = { type: "calCode" };
}
function showAddPhone() {
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Add a phone</h1>
    <p class="muted" style="margin-top:0">Scan this with the other phone's camera, then open the link. They'll need to be signed in to FoodIsHard as part of your household.</p>
    <div class="cal-qr">${qrSvg(joinLink(), 240)}</div>
    <button class="btn" data-act="calCopy" data-what="link">${icon("copy", 16)}Copy the link instead</button>
    <p class="small muted">Anyone with this link or QR code can read your calendar, so only share it with your household, in person or in a private message.</p>
    <button class="btn" data-close style="margin-top:6px">Done</button>`);
  app.panel = { type: "calAddPhone" };
}
function showCalMenu() {
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Calendar options</h1>
    <div class="list">
      <button class="rrow" data-act="calAddPhone"><span class="grow"><b>Add a phone</b><br><span class="small muted">A QR code for someone else in your household</span></span><span class="muted">›</span></button>
      <button class="rrow" data-act="calShowCode"><span class="grow"><b>Show the calendar code</b><br><span class="small muted">To save in a password manager</span></span><span class="muted">›</span></button>
      <button class="rrow" data-act="calColours"><span class="grow"><b>Everyone's colours</b></span><span class="muted">›</span></button>
      <button class="rrow" data-act="calForget"><span class="grow"><b>Lock this phone</b><br><span class="small muted">Removes the code from this phone. You'll need it, or another phone, to unlock it again.</span></span></button></div>
    <p class="small muted" style="margin-top:12px">🔒 Your calendar is locked on your phones before it's sent. FoodIsHard can see that events exist and when they change, but not what they say.</p>
    <button class="btn" data-close style="margin-top:6px">Done</button>`);
  app.panel = { type: "calMenu" };
}
function showColours() {
  const s = settings(), ppl = calPeople();
  openSheet(`<p class="eyebrow">Calendar</p><h1 class="title" style="font-size:26px">Everyone's colours</h1>
    <p class="muted" style="margin-top:0">Events take the colour of who's going. Two people's colours blend; three or more show as stripes.</p>
    ${ppl.map((p) => `<div class="stack" style="gap:6px;margin-bottom:12px"><b>${esc(p.name)}</b><div class="chips wrap">${CAL_COLOURS.map(([k, n, h]) => `<button class="chip pick ${p.colour === k ? "on" : ""}" data-act="calPersonColour" data-id="${esc(p.id)}" data-k="${k}" title="${n}" aria-pressed="${p.colour === k}"><i class="swatch" style="background:${hueLook(h).bg}"></i>${n}</button>`).join("")}</div></div>`).join("")}
    <button class="btn" data-close>Done</button>`);
  app.panel = { type: "calColours" };
}
Object.assign(ACTIONS, {
  calSetup: async () => {
    if (app.state.calendar) return render();
    const u8 = crypto.getRandomValues(new Uint8Array(32)), code = codeFromBytes(u8), id = (uid() + uid()).toLowerCase().replace(/[^a-z0-9]/g, "");
    const check = await seal(await importKey(u8), CAL_CHECK);
    try { localStorage.setItem(keySlot(id), code); } catch { return toast("This phone couldn't save the calendar code."); }
    send({ op: "cal_setup", calendar: { id, check } }); render(); showCalCode(true);
  },
  calStartAgain: async () => {
    if (!(await askConfirm("Start a new calendar? Every event in your household's calendar will be deleted, and phones that had it will need the new code.", { ok: "Delete and start again", danger: true }))) return;
    const u8 = crypto.getRandomValues(new Uint8Array(32)), code = codeFromBytes(u8), id = (uid() + uid()).toLowerCase().replace(/[^a-z0-9]/g, "");
    const check = await seal(await importKey(u8), CAL_CHECK);
    try { localStorage.setItem(keySlot(id), code); } catch { return; }
    send({ op: "cal_setup", fresh: true, calendar: { id, check } }); app.cal = null; render(); showCalCode(true);
  },
  calMenu: () => showCalMenu(),
  calAddPhone: () => showAddPhone(),
  calShowCode: () => showCalCode(false),
  calColours: () => showColours(),
  calPersonColour: (d) => {
    const s = settings(), patch = {};
    for (const f of ["people", "children"]) { const list = clone(s[f] || []); const p = list.find((x) => x.id === d.id); if (p) { p.colour = d.k; patch[f] = list; } }
    send({ op: "settings", patch }); showColours();
  },
  calForget: async () => {
    if (!(await askConfirm("Lock the calendar on this phone? You'll need the calendar code, or another phone's QR code, to unlock it again.", { ok: "Lock it" }))) return;
    try { localStorage.removeItem(keySlot(app.state.calendar.id)); } catch { /* fine */ }
    app.cal = null; closeSheet(); render();
  },
  calCopy: async (d) => {
    const text = d.what === "link" ? joinLink() : savedCode();
    try { await navigator.clipboard.writeText(text); toast("Copied"); } catch { toast("Couldn't copy. Select it and copy it by hand."); }
  },
});
globalThis.FORMS = Object.assign(globalThis.FORMS || {}, {
  calUnlock: async (f, val) => { const msg = await unlockWith(val("code")); if (msg) { const m = f.querySelector("#calUnlockMsg"); if (m) m.textContent = msg; } else toast("Calendar unlocked"); },
});
// A join link (#calkey=…) opened on this phone: unlock with it once the household's data has loaded, then forget the link.
// Checked on load and whenever the address changes (the app may already be open when the link is followed).
function calJoinLink() {
  const m = /[#&]calkey=([A-Za-z0-9-]+)/.exec(location.hash);
  if (!m) return;
  app.pendingCalCode = m[1];
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* fine */ }
  const tryIt = async () => {
    if (!app.state) return setTimeout(tryIt, 400);
    const code = app.pendingCalCode; app.pendingCalCode = null;
    if (!app.state.calendar) { toast("That calendar link is for a calendar this household doesn't have."); return render(); }
    const msg = await unlockWith(code);
    toast(msg || "Calendar unlocked on this phone"); app.lifeView = "calendar"; if (!msg) go("life"); else render();
  };
  setTimeout(tryIt, 300);
}
calJoinLink();
addEventListener("hashchange", calJoinLink);

// Small form behaviours, wired here because the app's security policy (rightly) blocks scripts written into the page
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.enables) { const b = document.getElementById(el.dataset.enables); if (b) b.disabled = !el.checked; }
  if (el.dataset.hides) { const t = el.form && el.form.querySelector(el.dataset.hides); if (t) t.hidden = el.checked; }
  if (el.dataset.shows) { const t = el.form && el.form.querySelector(el.dataset.shows); if (t) t.hidden = el.value === "none"; }
});
