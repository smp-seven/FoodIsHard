/* FoodIsHard: a small extra between household members. The server decides every result; this draws it. */
(() => {
  const KINDS = {
    choose: { q: "Who chooses dinner", tag: "chooses", icon: "👑" },
    cook: { q: "Who makes dinner", tag: "cooks", icon: "🍳" },
  };
  const SEEN = "fihBattleSeen", wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const me = () => app.user;
  const list = () => (app.state && app.state.battles) || [];
  const cards = () => (app.state && app.state.pets) || {};
  const pet = () => (globalThis.FIHPet && FIHPet.current && FIHPet.current()) || null;
  const today = () => iso(new Date());
  const dateOf = (b) => iso(addDays(parseISO(b.week), b.i));
  const dayName = (b) => DOW_LONG[mondayIndex(addDays(parseISO(b.week), b.i))];
  const who = (n) => (n === me() ? "You" : n);
  const thisWeek = () => iso(addDays(new Date(), -((new Date().getDay() + 6) % 7)));
  const seenKey = (b) => `${b.id}:${b.status}:${b.redone ? 1 : 0}`;
  const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN) || "[]"); } catch { return []; } };
  const markSeen = (b) => { try { const s = seen().filter((k) => k !== seenKey(b)); s.push(seenKey(b)); localStorage.setItem(SEEN, JSON.stringify(s.slice(-120))); } catch { /* fine */ } };
  const others = () => Object.keys(cards()).filter((n) => n !== me());
  const sheet = (html) => { document.querySelector("#petMini.news")?.remove(); openSheet(html); }; // the corner "!" makes way

  async function call(body) {
    const r = await appFetch("api/battle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const res = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(res.error || "Couldn't reach your household");
    if (res.state && app.mode === "live") { app.state = res.state; store(CACHE_KEY, app.state); }
    return res;
  }

  // ---- this phone's card: what the household sees of its pet ----
  let carding = false, lastTick = 0;
  function publish() {
    if (app.mode !== "live" || carding || !app.state || !me() || app.termsNeeded) return;
    const p = pet(), want = p ? { kind: p.kind, name: p.name, level: p.level, cls: p.cls || "" } : null, have = cards()[me()];
    const same = want ? have && ["kind", "name", "level", "cls"].every((k) => have[k] === want[k]) : !have;
    if (same) return;
    carding = true; call({ act: "card", pet: want }).catch(() => { /* next time */ }).finally(() => { carding = false; });
  }
  function news() {
    if (!pet() || !$("#sheet").hidden) return; // not while something's open
    const s = seen();
    const ask = list().find((b) => b.status === "open" && b.to === me() && dateOf(b) >= today());
    if (ask) return FIHPet.notify(() => openAnswer(ask.id));
    const done = list().find((b) => !b.encoreOf && (b.from === me() || b.to === me()) && ["done", "declined"].includes(b.status) && !s.includes(seenKey(b)) && dateOf(b) >= addDaysIso(-2));
    if (done) FIHPet.notify(() => done.status === "declined" ? openDeclined(done.id) : watch(done.id));
  }
  const addDaysIso = (n) => iso(addDays(new Date(), n));

  // ---- pixel bits for the fight ----
  const PAL = { Y: "#ffd23f", W: "#ffffff", O: "#ff8c1a", P: "#8b5cf6", L: "#c4b5fd", B: "#8a5a2b", G: "#cbd5e1", F: "#e11d48", K: "#1f2937", R: "#e23b3b", r: "#7f1d1d", E: "#c9c9c9", S: "#93c5fd", N: "#16a34a", n: "#0f7a35" };
  const ART = {
    star: ["...Y...", ".Y.Y.Y.", "..YWY..", "YYWWWYY", "..YWY..", ".Y.Y.Y.", "...Y..."],
    pow: ["..O.O..O", "O.OYYO..", ".OYWWYO.", "OYWWWWYO", ".OYWWYO.", "..OYYO.O", "O.O..O..", "....O..."],
    bolt: ["..P..", ".PLP.", "PLWLP", ".PLP.", "..P.."],
    twinkle: [".L.", "LWL", ".L."],
    arrow: ["F.......G.", "FBBBBBBBGG", "F.......G."],
    note: ["..KKK", "..K.K", "..K.K", "KKK.K", "KKKKK", "KKK.."],
    note2: ["..K..", "..KK.", "..K.K", "KKK..", "KKK..", "....."],
    slash: [".....WW", "....WS.", "...WS..", "..WS...", ".WS....", "WS.....", "S......"],
    leaf: [".N.", "NnN", ".n."],
    heart: [".R.R.", "RRRRR", "RRRRR", ".RRR.", "..R.."],
    heartOff: [".E.E.", "EEEEE", "EEEEE", ".EEE.", "..E.."],
    whoosh: ["W.W.W", ".....", "W.W.W"],
    cloud: ["...WWW....", ".WWWWWWW..", "WWWWWWWWWW", ".WWWWWWWW."],
  };
  const art = (name, s = 4, cls = "") => {
    const g = ART[name], w = g[0].length, h = g.length;
    const rects = g.flatMap((row, y) => [...row].map((c, x) => (PAL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[c]}"/>` : ""))).join("");
    return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w * s}" height="${h * s}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  };
  const sprite = (p, mood) => FIHPet.svg(p.kind, mood, 84, false, p.cls);
  const MOVES = {
    knight: (a) => `${a} charges in with a sword swipe!`,
    wizard: (a) => `${a} casts a sparkle bolt!`,
    bard: (a) => `${a} plays a power chord!`,
    ranger: (a) => `${a} fires an arrow!`,
  };
  const HITS = [(a, d) => `${a} bonks ${d}!`, (a, d) => `${a} gives ${d} a shove!`, (a, d) => `${a} headbutts ${d}!`, (a, d) => `${a} body-slams ${d}!`];

  // ---- the fight ----
  let playing = 0;
  function arenaHtml(b) {
    const hearts = (n) => `<span class="bt-hp" data-hp>${[0, 1, 2].map(() => `<i class="on">${art("heart", 3)}</i>`).join("")}</span>`;
    const side = (n) => { const p = b.pets[n], owner = n ? b.to : b.from;
      return `<div class="bt-side ${n ? "bt-r" : "bt-l"}" data-side="${n}"><div class="bt-pet" data-pet><div class="bt-flip">${sprite(p, "happy")}</div></div>
        ${hearts()}<b class="bt-name">${esc(p.name)}</b><span class="small muted">${esc(who(owner))}${p.cls ? ` · ${esc(p.cls[0].toUpperCase() + p.cls.slice(1))}` : ""}</span></div>`; };
    return `<p class="eyebrow">Pet battle · ${esc(dayName(b))}</p><h1 class="title" style="font-size:22px;margin-bottom:10px">${KINDS[b.kind].q}</h1>
      <div class="bt-arena" data-arena><span class="bt-cloud" style="left:8%;top:6px">${art("cloud", 3)}</span><span class="bt-cloud" style="left:58%;top:14px;animation-delay:-6s">${art("cloud", 2)}</span>${side(0)}<div class="bt-vs" data-vs>VS</div>${side(1)}<div class="bt-fx" data-fx></div><div class="bt-ground"></div></div>
      <p class="bt-say" data-say aria-live="polite">&nbsp;</p><div data-end></div>
      <button class="pet-link bt-skip" data-act="battleSkip">Skip</button>`;
  }
  async function watch(id) {
    let b = list().find((x) => x.id === id); if (b && b.encoreOf) b = list().find((x) => x.id === b.encoreOf); // an encore replays the fight it came from
    if (!b || b.status !== "done" || !b.rounds) return;
    closeMenus && closeMenus();
    markSeen(b);
    const run = ++playing;
    sheet(arenaHtml(b));
    const box = $("#sheetBody");
    const q = (s) => box.querySelector(s), live = () => run === playing && q("[data-arena]");
    const say = (t) => { const el = q("[data-say]"); if (el) el.textContent = t; };
    const side = (n) => q(`[data-side="${n}"]`), petEl = (n) => side(n).querySelector("[data-pet]");
    const face = (n, mood) => { const f = petEl(n).querySelector(".bt-flip"); if (f) f.innerHTML = sprite(b.pets[n], mood); };
    const hp = [3, 3];
    const dir = (n) => (n ? -1 : 1);
    const span = () => { const a = petEl(0).getBoundingClientRect(), c = petEl(1).getBoundingClientRect(); return c.left - a.left; };
    const anim = (el, frames, ms, o = {}) => el && el.animate ? el.animate(frames, { duration: ms, easing: "ease-out", ...o }).finished.catch(() => {}) : wait(ms);
    const fx = (html, n, { x = 0, y = 0 } = {}) => { // an effect placed over one side's pet
      const layer = q("[data-fx]"), el = document.createElement("div"); el.className = "bt-fxi"; el.innerHTML = html;
      const a = q("[data-arena]").getBoundingClientRect(), p = petEl(n).getBoundingClientRect();
      el.style.left = `${p.left - a.left + p.width / 2 + x}px`; el.style.top = `${p.top - a.top + p.height / 2 + y}px`;
      layer.appendChild(el); return el;
    };
    const fly = async (html, from, ms, { arc = 0, spin = false, y = 0 } = {}) => { // from one pet to the other
      const el = fx(html, from, { y }), d = span() * dir(from);
      await anim(el, [{ transform: `translate(-50%,-50%)` }, { transform: `translate(calc(-50% + ${d / 2}px), calc(-50% - ${arc}px))${spin ? " rotate(180deg)" : ""}` }, { transform: `translate(calc(-50% + ${d}px),-50%)${spin ? " rotate(360deg)" : ""}` }], ms, { easing: "linear" });
      el.remove();
    };
    const boom = async (n, big) => {
      const el = fx(art(big ? "pow" : "star", big ? 6 : 5), n, { y: -6 });
      face(n, "shocked");
      await Promise.all([
        anim(el, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.2)", opacity: 1, offset: 0.4 }, { transform: "translate(-50%,-50%) scale(1.4)", opacity: 0 }], 420),
        anim(petEl(n), [{ transform: "translateX(0)", filter: "brightness(3)" }, { transform: `translateX(${-dir(n) * 10}px) rotate(${-dir(n) * 8}deg)`, filter: "brightness(1)", offset: 0.3 }, { transform: `translateX(${dir(n) * 4}px)` }, { transform: "translateX(0)" }], 420),
      ]);
      el.remove();
      hp[n] = Math.max(0, hp[n] - 1);
      const h = side(n).querySelectorAll("[data-hp] i")[hp[n]];
      if (h) { await anim(h, [{ transform: "scale(1)" }, { transform: "scale(1.5) translateY(-6px)", opacity: 0.4 }, { transform: "scale(1)", opacity: 1 }], 260); h.classList.remove("on"); h.innerHTML = art("heartOff", 3); }
      face(n, hp[n] ? "happy" : "sad");
    };
    const lunge = (n, far = 34) => anim(petEl(n), [{ transform: "translateX(0)" }, { transform: `translateX(${dir(n) * far}px) translateY(-6px)`, offset: 0.45 }, { transform: "translateX(0)" }], 360);
    const skip = () => { // straight to the end
      if (!live()) return; playing++; q("[data-fx]").innerHTML = "";
      const w = b.winner === b.from ? 0 : 1;
      [0, 1].forEach((n) => { const left = n === w ? Math.max(1, hp[n]) : 0; side(n).querySelectorAll("[data-hp] i").forEach((h, k) => { h.classList.toggle("on", k < left); h.innerHTML = art(k < left ? "heart" : "heartOff", 3); }); });
      finish(b, w, true);
    };
    app.battleSkip = skip;

    // the start: a rewind if a wizard turned back time, a knight's determination, an ambush or a squaring up
    const a0 = b.pets[0], a1 = b.pets[1];
    if (b.redone) {
      const wiz = b.pets[b.redone === b.from ? 0 : 1];
      say(`${wiz.name} turns back time!`);
      await anim(q("[data-arena]"), [{ filter: "hue-rotate(0) saturate(1)" }, { filter: "hue-rotate(200deg) saturate(2)", offset: 0.5 }, { filter: "hue-rotate(360deg) saturate(1)" }], 1100);
      for (let k = 0; k < 6 && live(); k++) { const t = fx(art("twinkle", 4), k % 2, { x: (k * 17) % 40 - 20, y: -30 + (k * 11) % 30 }); anim(t, [{ opacity: 1 }, { opacity: 0, transform: "translate(-50%,-80%)" }], 500).then(() => t.remove()); await wait(90); }
      if (!live()) return; await wait(300);
    }
    if (b.ambush) {
      say(`Ambush! ${a0.name} leaps out of the bushes!`);
      petEl(0).style.opacity = "0";
      for (let k = 0; k < 5; k++) { const l = fx(art("leaf", 4), 0, { x: k * 9 - 18, y: -40 }); anim(l, [{ transform: "translate(-50%,-50%) rotate(0)" }, { transform: `translate(calc(-50% + ${k * 6 - 12}px), 30px) rotate(${180 + k * 40}deg)`, opacity: 0 }], 900).then(() => l.remove()); }
      petEl(0).style.opacity = "";
      await anim(petEl(0), [{ transform: "translateY(-90px)" }, { transform: "translateY(0)", offset: 0.6 }, { transform: "translateY(-10px)", offset: 0.8 }, { transform: "translateY(0)" }], 700, { easing: "ease-in" });
      face(1, "shocked"); await wait(500); face(1, "happy");
    } else {
      say(`${a0.name} and ${a1.name} square up…`);
      await Promise.all([
        anim(petEl(0), [{ transform: "translateX(-80px)", opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], 500),
        anim(petEl(1), [{ transform: "translateX(80px)", opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], 500),
      ]);
      await anim(q("[data-vs]"), [{ transform: "scale(0)" }, { transform: "scale(1.5)", offset: 0.6 }, { transform: "scale(1)" }], 400);
    }
    for (const n of [0, 1]) if (b.pets[n].vow && live()) {
      petEl(n).classList.add("bt-vow"); say(`${b.pets[n].name} is determined after last time!`); await wait(900);
    }
    await wait(500);

    for (const [k, r] of b.rounds.entries()) {
      if (!live()) return;
      const at = r.by, df = 1 - at, A = b.pets[at], D = b.pets[df];
      if (r.move === "miss") {
        say(`${A.name} swings… ${D.name} dodges!`);
        await Promise.all([lunge(at, 26), anim(petEl(df), [{ transform: "translateY(0)" }, { transform: "translateY(-34px)", offset: 0.4 }, { transform: "translateY(0)" }], 420, { easing: "ease-in-out" })]);
        const w = fx(art("whoosh", 4), df, { x: -dir(df) * 30 }); await anim(w, [{ opacity: 1 }, { opacity: 0 }], 300); w.remove();
      } else if (r.move === "special") {
        say(MOVES[A.cls](A.name));
        if (A.cls === "wizard") {
          await anim(petEl(at), [{ transform: "translateY(0)" }, { transform: "translateY(-14px)" }, { transform: "translateY(0)" }], 300);
          const trail = [0, 1, 2].map((t) => wait(t * 90).then(() => fly(art("twinkle", 3), at, 520, { arc: 10 + t * 6, y: -8 })));
          await Promise.all([fly(art("bolt", 6), at, 520, { arc: 18, spin: true, y: -8 }), ...trail]);
        } else if (A.cls === "ranger") {
          await anim(petEl(at), [{ transform: "translateX(0)" }, { transform: `translateX(${-dir(at) * 12}px)` }, { transform: "translateX(0)" }], 260);
          const flip = at ? `<div style="transform:scaleX(-1)">${art("arrow", 4)}</div>` : art("arrow", 4);
          await fly(flip, at, 300, { arc: 6, y: -6 });
        } else if (A.cls === "bard") {
          const sway = anim(petEl(at), [{ transform: "rotate(0)" }, { transform: "rotate(-8deg)" }, { transform: "rotate(8deg)" }, { transform: "rotate(0)" }], 600);
          await Promise.all([sway, fly(art("note", 4), at, 650, { arc: 30 }), wait(150).then(() => fly(art("note2", 4), at, 650, { arc: 14, y: -14 })), wait(300).then(() => fly(art("note", 3), at, 650, { arc: 40, y: 6 }))]);
          await anim(petEl(df), [{ transform: "rotate(0)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-10deg)" }, { transform: "rotate(0)" }], 400);
        } else { // knight
          await anim(petEl(at), [{ transform: "translateX(0)" }, { transform: `translateX(${dir(at) * (span() * dir(at) - 60)}px)`, offset: 0.55 }, { transform: "translateX(0)" }], 620, { easing: "ease-in-out" })
            .then(() => {}); const s = fx(at ? `<div style="transform:scaleX(-1)">${art("slash", 7)}</div>` : art("slash", 7), df, { x: -dir(at) * 6, y: -10 });
          await anim(s, [{ opacity: 1, transform: "translate(-50%,-50%) scale(.6)" }, { opacity: 0, transform: "translate(-50%,-50%) scale(1.3)" }], 360); s.remove();
        }
        anim(q("[data-arena]"), [{ transform: "translate(0,0)" }, { transform: "translate(-4px,2px)" }, { transform: "translate(4px,-2px)" }, { transform: "translate(-2px,1px)" }, { transform: "translate(0,0)" }], 300); // the whole arena shakes
        await boom(df, true);
      } else {
        say(HITS[(k + at) % HITS.length](A.name, D.name));
        await lunge(at); await boom(df, false);
      }
      await wait(380);
    }
    if (!live()) return;
    if (b.encore) { // the bard takes a bow and plays again
      const w = b.winner === b.from ? 0 : 1;
      say(`Encore! ${b.pets[w].name} plays another!`);
      const notes = [0, 1, 2, 3, 4].map((k) => wait(k * 120).then(() => { const n = fx(art(k % 2 ? "note2" : "note", 4), w, { x: (k - 2) * 14, y: -30 });
        return anim(n, [{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: `translate(calc(-50% + ${(k - 2) * 10}px), -140%)`, opacity: 0 }], 900).then(() => n.remove()); }));
      await Promise.all([anim(petEl(w), [{ transform: "rotate(0)" }, { transform: "rotate(-10deg)" }, { transform: "rotate(10deg)" }, { transform: "rotate(-10deg)" }, { transform: "rotate(0)" }], 900), ...notes]);
      if (!live()) return;
    }
    finish(b, b.winner === b.from ? 0 : 1, false);
  }
  function finish(b, w, fast) {
    const box = $("#sheetBody"); if (!box.querySelector("[data-arena]")) return;
    const q = (s) => box.querySelector(s), l = 1 - w;
    const set = (n, mood) => { const f = q(`[data-side="${n}"] .bt-flip`); if (f) f.innerHTML = sprite(b.pets[n], mood); };
    set(w, "happy"); set(l, "sad");
    const wp = q(`[data-side="${w}"] [data-pet]`); if (wp) { wp.classList.add("bt-win"); }
    q(`[data-side="${l}"] [data-pet]`)?.classList.add("bt-lose");
    if (!fast) for (let k = 0; k < 10; k++) { // a little confetti
      const c = document.createElement("i"); c.className = "bt-conf"; c.style.left = `${(w ? 70 : 10) + Math.random() * 20}%`; c.style.background = ["#ffd23f", "#e23b3b", "#16a34a", "#8b5cf6", "#3b82f6"][k % 5]; c.style.animationDelay = `${k * 40}ms`;
      q("[data-fx]").appendChild(c);
    }
    const winner = b.pets[w], who2 = b.winner === me() ? "You" : b.winner;
    q("[data-say]").textContent = `${winner.name} wins!`;
    q(".bt-skip")?.remove();
    const day = dayName(b), future = dateOf(b) >= today();
    const you = b.winner === me();
    const line = b.encore ? `${who2} ${you ? "choose and make" : "chooses and makes"} ${day}'s dinner.`
      : b.kind === "choose" ? `${who2} ${you ? "choose" : "chooses"} ${day}'s dinner.` : `${who2} ${you ? "make" : "makes"} ${day}'s dinner.`;
    const mine = cards()[me()] || {};
    const canRedo = future && b.winner !== me() && (b.from === me() || b.to === me()) && !b.redone && mine.cls === "wizard" && mine.redid !== thisWeek();
    const btns = [];
    if ((b.kind === "choose" || b.encore) && b.winner === me() && future) btns.push(`<button class="btn primary" data-act="battleChoose" data-id="${b.id}">Choose the dinner</button>`, `<button class="btn" data-act="battleTakeaway" data-id="${b.id}">Takeaway</button>`);
    if (canRedo) btns.push(`<button class="btn" data-act="battleRedo" data-id="${b.id}">✨ Turn back time</button>`);
    btns.push(`<button class="btn ${btns.length ? "ghost" : "primary"}" data-close>Done</button>`);
    q("[data-end]").innerHTML = `<p style="text-align:center;margin:0 0 12px"><b>${esc(line)}</b></p><div class="row wrap" style="gap:8px;justify-content:center">${btns.join("")}</div>`;
  }

  // ---- sheets ----
  function openStart(i) {
    const week = app.weekStart, opp = others(), p = pet(), mine = cards()[me()] || {};
    if (!p || !opp.length) return;
    const taken = (k) => list().some((b) => b.week === week && b.i === i && b.kind === k && ["open", "done"].includes(b.status));
    if (!opp.includes(app.battleTo)) app.battleTo = opp[0];
    const canAmbush = mine.cls === "ranger" && mine.ambushed !== thisWeek();
    const vs = cards()[app.battleTo];
    sheet(`<p class="eyebrow">Pet battle</p><h1 class="title" style="font-size:24px">${DOW_LONG[mondayIndex(addDays(parseISO(week), i))]}</h1>
      <div class="bt-pair">${sprite({ kind: p.kind, cls: p.cls }, "happy")}<b class="bt-vs-s">VS</b><div class="bt-flip">${sprite(vs, "happy")}</div></div>
      ${opp.length > 1 ? `<div class="chips wrap" style="justify-content:center;margin-bottom:10px">${opp.map((n) => `<button class="chip ${n === app.battleTo ? "on" : ""}" data-act="battleTo" data-n="${esc(n)}" data-i="${i}">${esc(cards()[n].name)} (${esc(n)})</button>`).join("")}</div>`
        : `<p class="muted" style="text-align:center;margin:0 0 10px">${esc(p.name)} vs ${esc(vs.name)} (${esc(app.battleTo)})</p>`}
      ${canAmbush ? `<label class="row bt-amb"><input type="checkbox" id="btAmbush"> <span>🌿 Ambush</span></label>` : ""}
      <div class="list">${Object.entries(KINDS).map(([k, v]) => `<button class="rrow" data-act="battleSend" data-k="${k}" data-i="${i}" ${taken(k) ? "disabled" : ""}><span class="grow"><b>${v.icon} ${v.q}</b>${taken(k) ? `<br><span class="small muted">Already settled</span>` : ""}</span><span class="muted">›</span></button>`).join("")}</div>`);
  }
  function openAnswer(id) {
    const b = list().find((x) => x.id === id), p = pet();
    if (!b || b.status !== "open" || b.to !== me()) return;
    if (!p) return toast("You need a pet for that");
    const them = cards()[b.from] || { kind: "potato", name: "?" };
    sheet(`<p class="eyebrow">Pet battle · ${esc(dayName(b))}</p><h1 class="title" style="font-size:24px">A challenge!</h1>
      <div class="bt-pair">${sprite(them, "happy")}<b class="bt-vs-s">VS</b><div class="bt-flip">${sprite({ kind: p.kind, cls: p.cls }, "happy")}</div></div>
      <p style="text-align:center">${esc(b.from)}'s ${esc(them.name)} challenges ${esc(p.name)}: <b>${KINDS[b.kind].q.toLowerCase()} on ${esc(dayName(b))}?</b></p>
      <div class="row" style="gap:8px;justify-content:center"><button class="btn primary lg" data-act="battleAnswer" data-id="${b.id}" data-yes="1">Accept</button><button class="btn lg" data-act="battleAnswer" data-id="${b.id}" data-yes="">Not this time</button></div>`);
  }
  function openDeclined(id) {
    const b = list().find((x) => x.id === id); if (!b) return; markSeen(b);
    const them = cards()[b.to];
    sheet(`<p class="eyebrow">Pet battle · ${esc(dayName(b))}</p><h1 class="title" style="font-size:24px">Not this time</h1>
      <div class="bt-pair">${them ? `<div class="bt-flip">${sprite(them, "ok")}</div>` : ""}</div>
      <p style="text-align:center">${esc(b.to)}${them ? `'s ${esc(them.name)}` : ""} turned down the challenge.</p><button class="btn block" data-close>OK</button>`);
  }

  // ---- what the week shows ----
  function tags(week, i) {
    const bs = list().filter((b) => b.week === week && b.i === i);
    if (!bs.length) return "";
    return `<div class="bt-tags">${bs.map((b) => {
      if (b.status === "done") return `<button class="pill accent bt-tag" data-act="battleWatch" data-id="${b.encoreOf || b.id}">${KINDS[b.kind].icon} ${esc(who(b.winner))} ${b.winner === me() ? KINDS[b.kind].tag.replace(/s$/, "") : KINDS[b.kind].tag}</button>`;
      if (b.status !== "open" || dateOf(b) < today()) return "";
      if (b.to === me()) return `<button class="pill warn bt-tag" data-act="battleOpen" data-id="${b.id}">⚔️ Challenge from ${esc(b.from)}</button>`;
      if (b.from === me()) return `<button class="pill bt-tag" data-act="battleCancel" data-id="${b.id}">⚔️ Waiting for ${esc(b.to)}</button>`;
      return "";
    }).join("")}</div>`;
  }
  function can(week, i) {
    if (!pet() || !cards()[me()] || !others().length) return false;
    if (iso(addDays(parseISO(week), i)) < today()) return false;
    return Object.keys(KINDS).some((k) => !list().some((b) => b.week === week && b.i === i && b.kind === k && ["open", "done"].includes(b.status)));
  }

  globalThis.FIHBattle = {
    tags, can,
    menu: (i) => (can(app.weekStart, i) ? [["battleStart", "Pet battle…", "people", `data-i="${i}"`]] : []),
    tick: () => { const t = Date.now(); if (t - lastTick < 2000) return; lastTick = t; try { publish(); news(); } catch (e) { console.warn(e); } },
  };

  Object.assign(ACTIONS, {
    battleStart: (d) => { closeMenus(); openStart(+d.i); },
    battleTo: (d) => { app.battleTo = d.n; openStart(+d.i); },
    battleSend: async (d) => {
      const ambush = !!document.querySelector("#btAmbush:checked");
      try {
        const res = await call({ act: "challenge", week: app.weekStart, i: +d.i, kind: d.k, to: app.battleTo, ambush });
        if (ambush) { const b = res.state.battles.slice().reverse().find((x) => x.week === app.weekStart && x.i === +d.i && x.kind === d.k); if (b) return watch(b.id, { fresh: true }); }
        closeSheet(); render(); toast(`Challenge sent to ${app.battleTo}`);
      } catch (e) { toast(e.message); }
    },
    battleOpen: (d) => openAnswer(d.id),
    battleAnswer: async (d) => {
      try { await call({ act: "answer", id: d.id, accept: !!d.yes }); render(); }
      catch (e) { closeSheet(); return toast(e.message); }
      if (d.yes) watch(d.id, { fresh: true }); else { closeSheet(); toast("Maybe another time"); }
    },
    battleCancel: async (d) => {
      if (!(await askConfirm("Call off this challenge?", { ok: "Call it off" }))) return;
      try { await call({ act: "cancel", id: d.id }); render(); } catch (e) { toast(e.message); }
    },
    battleWatch: (d) => watch(d.id),
    battleSkip: () => app.battleSkip && app.battleSkip(),
    battleRedo: async (d) => {
      try { await call({ act: "redo", id: d.id }); render(); watch(d.id, { fresh: true }); } catch (e) { toast(e.message); }
    },
    battleChoose: (d) => { const b = list().find((x) => x.id === d.id); if (!b) return; closeSheet(); app.weekStart = b.week; app.tab = "week"; render(); openPicker(b.i); },
    battleTakeaway: (d) => { const b = list().find((x) => x.id === d.id); if (!b) return; closeSheet(); dayUpdate(b.i, { status: "skip", note: "Takeaway", recipe: null }, b.week); toast(`${dayName(b)}: takeaway`); },
  });
})();
