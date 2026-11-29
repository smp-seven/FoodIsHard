// Life is hard's home: a flat, stylised fridge door. Things are stuck on it with magnets: the calendar, tonight's
// dinner, the routines still to do, notes and a to-do list. Tap one and the door zooms into it; the handle opens the
// fridge, which leads to the recipes. Uses helpers from core.js, ui.js and calendar.js.

/** What the calendar page on the door says: the next few things on, or why it can't say. */
function fridgeCalendar() {
  const st = calState(), today = isoDay(new Date()), tomorrow = isoDay(addDays(new Date(), 1));
  if (st === "none") return `<span class="fr-cal-msg">Set up your family calendar</span>`;
  if (st === "locked" || st === "mismatch") return `<span class="fr-cal-msg">🔒 Locked on this phone</span>`;
  if (st === "opening") return `<span class="fr-cal-msg">…</span>`;
  const up = [...eventsOn(today).map((e) => ({ e, when: "" })), ...eventsOn(tomorrow).map((e) => ({ e, when: "Tomorrow" }))].slice(0, 3);
  if (!up.length) return `<span class="fr-cal-msg">Nothing on today</span>`;
  return up.map(({ e, when }) => { const l = eventLook(e);
    return `<span class="fr-ev"><i style="background:${l.stripes ? l.stripes[0] : l.bg}"></i><span>${when ? `<b>${when}</b> ` : e.allDay ? "" : `<b>${esc(e.start)}</b> `}${esc(e.title)}</span></span>`; }).join("");
}
function viewFridge(top) {
  const now = new Date(), today = isoDay(now), dinner = dinnerOn(today);
  const list = chores(), left = list.filter((c) => !choreStatus(c).done).length;
  const routines = !list.length ? `<b class="fr-big">+</b><span>Routines</span>`
    : left ? `<b class="fr-big">${left}</b><span>routine${left === 1 ? "" : "s"} left</span>` : `<b class="fr-big">✓</b><span>All done</span>`;
  return `${top}
    <div class="fridge-wrap"><div class="fridge" id="fridge">
      <div class="fr-inside" aria-hidden="true"><i class="fr-shelf" style="top:30%"></i><i class="fr-shelf" style="top:58%"></i>
        <i class="fr-food fr-milk"></i><i class="fr-food fr-jar"></i><i class="fr-food fr-apple"></i><i class="fr-food fr-cheese"></i></div>
      <div class="fr-freezer">
        <button class="fr-handle fr-handle-top" data-act="fridgeOpen" aria-label="Open the fridge: recipes"></button>
        <button class="fr-item fr-dinner" data-act="fridgeGo" data-key="dinner" aria-label="Tonight's dinner: ${esc(dinner ? dinner.name : "nothing planned")}">
          <i class="fr-magnet" style="background:#e4572e"></i><span class="fr-label">Tonight</span><b>${esc(dinner ? dinner.name : "Nothing planned yet")}</b></button>
        <button class="fr-item fr-routines" data-act="fridgeGo" data-key="routines" aria-label="Routines">${routines}</button>
      </div>
      <div class="fr-door">
        <button class="fr-handle fr-handle-main" data-act="fridgeOpen" aria-label="Open the fridge: recipes"></button>
        <button class="fr-item fr-cal" data-act="fridgeGo" data-key="calendar" aria-label="Calendar">
          <i class="fr-magnet" style="background:#3d7dd8"></i>
          <span class="fr-cal-head">${CAL_MONTHS[now.getMonth()]}</span>
          <span class="fr-cal-day"><b>${now.getDate()}</b><span>${DOW_LONG[(now.getDay() + 6) % 7]}</span></span>
          <span class="fr-cal-list">${fridgeCalendar()}</span></button>
        <button class="fr-item fr-notes" data-act="fridgeSoon" data-what="Notes" aria-label="Notes (coming soon)">
          <span class="fr-note n1">Notes</span><span class="fr-note n2">coming soon</span></button>
        <button class="fr-item fr-todo" data-act="fridgeSoon" data-what="The to-do list" aria-label="To-do list (coming soon)">
          <i class="fr-magnet" style="background:#2ea86a"></i><span class="fr-label">To do</span>
          <span class="fr-lines"><i></i><i></i><i></i></span><span class="fr-soon">coming soon</span></button>
      </div>
      <i class="fr-foot l" aria-hidden="true"></i><i class="fr-foot r" aria-hidden="true"></i>
    </div></div>
    <p class="small muted" style="text-align:center;margin:10px 0 0">Tap anything on the fridge. The handle opens it.</p>`;
}

const reducedMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
/** Zoom the door into an item, then do `then` (show that part). */
function fridgeZoom(el, then) {
  const fr = $("#fridge");
  if (!fr || !el || reducedMotion()) return then();
  const a = fr.getBoundingClientRect(), b = el.getBoundingClientRect();
  fr.style.transformOrigin = `${b.left + b.width / 2 - a.left}px ${b.top + b.height / 2 - a.top}px`;
  fr.classList.add("fr-zooming");
  setTimeout(then, 300);
}
/** Coming back to the fridge: start zoomed into the part you came from, and ease back out. */
function fridgeZoomOut() {
  const key = app.fridgeFrom; app.fridgeFrom = null;
  const fr = $("#fridge"), el = key && fr && fr.querySelector(`[data-key="${key}"]`);
  if (!el || reducedMotion()) return;
  const a = fr.getBoundingClientRect(), b = el.getBoundingClientRect();
  fr.style.transformOrigin = `${b.left + b.width / 2 - a.left}px ${b.top + b.height / 2 - a.top}px`;
  fr.classList.add("fr-zoomed"); void fr.offsetWidth; // start from the zoomed-in position…
  requestAnimationFrame(() => fr.classList.remove("fr-zoomed")); // …and ease out to the whole door
}

Object.assign(ACTIONS, {
  fridgeGo: (d, el) => {
    const btn = el || document.querySelector(`[data-key="${d.key}"]`);
    fridgeZoom(btn, () => {
      if (d.key === "dinner") { const t = dinnerOn(isoDay(new Date())); if (t) return ACTIONS.calDinner({ week: t.week, i: t.i }); return go("week"); }
      app.lifeView = d.key; app.fridgeFrom = d.key; render(); scrollTo(0, 0);
    });
  },
  fridgeBack: () => { app.lifeView = "fridge"; render(); scrollTo(0, 0); requestAnimationFrame(fridgeZoomOut); },
  fridgeOpen: () => {
    const fr = $("#fridge");
    if (!fr || reducedMotion()) return go("recipes");
    fr.classList.add("fr-open"); setTimeout(() => go("recipes"), 650);
  },
  fridgeSoon: (d) => toast(`${d.what} is coming soon`),
});
