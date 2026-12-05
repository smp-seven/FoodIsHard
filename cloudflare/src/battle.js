/* FoodIsHard: a small extra between household members. Kept in the household's own data: each person's
   card (what their phone shares, by their name) and the challenges between them. The server decides every
   result, so both phones see the same thing and nobody can pick their own outcome. */

export const BATTLE_KINDS = ["choose", "cook"];
const PET_KINDS = ["potato", "carrot", "beetroot", "parsnip", "radish", "strawberry", "apple", "banana", "pear", "orange"];
const CLASSES = ["", "knight", "wizard", "bard", "ranger"];
const OPEN_MAX = 3; // open challenges one person can have out at once
const KEEP_DAYS = 21;

/** A card as a phone sends it, checked and trimmed; null to take it down. */
export function cleanCard(pet) {
  if (pet == null) return null;
  if (typeof pet !== "object" || !PET_KINDS.includes(pet.kind) || !CLASSES.includes(pet.cls || "")) throw new Error("Unknown");
  const name = String(pet.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20);
  const level = Number.isInteger(pet.level) ? Math.max(1, Math.min(100, pet.level)) : 1;
  if (!name) throw new Error("Unknown");
  return { kind: pet.kind, name, level, cls: pet.cls || "" };
}

/** The date a plan day falls on. */
export function dayDate(week, i) {
  const d = new Date(week + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10);
}

/** Hearts a pet starts a fight with: a knight has one more. */
export const hpOf = (p) => (p.cls === "knight" ? 4 : 3);

/** A small rock-paper-scissors edge between classes (the others are even): armour turns arrows, an arrow beats a
    spell being cast, a spell drowns out a song, and a lullaby sends a knight to sleep. */
const BEATS = { knight: "ranger", ranger: "wizard", wizard: "bard", bard: "knight" };
const EDGE = 0.05, VOW = 0.12, AMBUSH = 0.05, LOW_MANA = 0.25, ENCORE_DAYS = 14;

/** Who wins and how it goes. Level and having a class tilt the odds a little; it's mostly luck, so anyone can win.
    The rounds are a script for the phones to draw: the winner lands exactly enough hits (its last one wins), the loser
    a few. Classes add colour without changing who wins: a ranger strikes first, a wizard can block an attack with a
    barrier, a bard can sing the other pet to sleep for a turn, and a knight has an extra heart. rand: Math.random. */
export function rollFight(a, b, rand = Math.random, { ambush = false, lowMana = -1 } = {}) {
  const tilt = Math.max(-0.2, Math.min(0.2, (a.level - b.level) * 0.015)) + (a.cls ? 0.03 : 0) - (b.cls ? 0.03 : 0)
    + (a.vow ? VOW : 0) - (b.vow ? VOW : 0) // a knight who lost last time comes back stronger
    + (BEATS[a.cls] === b.cls ? EDGE : 0) - (BEATS[b.cls] === a.cls ? EDGE : 0)
    + (ambush ? AMBUSH : 0) // the ambusher (always a) catches them off guard
    - (lowMana === 0 ? LOW_MANA : 0) + (lowMana === 1 ? LOW_MANA : 0); // a wizard who turned back time fights on low mana
  const winner = rand() < 0.5 + tilt ? 0 : 1, loser = 1 - winner, pets = [a, b], hp = pets.map(hpOf);
  const rangers = [0, 1].filter((n) => pets[n].cls === "ranger"), opener = rangers.length ? rangers[0] : -1;
  let back = Math.floor(rand() * 3); // the loser's hits: 0 to 2, never enough to win
  if (opener === loser && !back) back = 1;
  const hits = [...Array(hp[loser] - 1).fill(winner), ...Array(back).fill(loser)];
  for (let n = hits.length - 1; n > 0; n--) { const j = Math.floor(rand() * (n + 1)); [hits[n], hits[j]] = [hits[j], hits[n]]; }
  if (opener >= 0) { const j = hits.indexOf(opener); hits.splice(j, 1); hits.unshift(opener); } // the ranger goes first
  hits.push(winner); // the winning blow is always last
  const rounds = [];
  hits.forEach((by, n) => {
    if (n === 0 && opener >= 0) return rounds.push({ by, move: "opener" });
    if (n < hits.length - 1 && rand() < 0.25) rounds.push({ by: rand() < 0.5 ? 0 : 1, move: "miss" }); // a swing and a dodge
    rounds.push({ by, move: pets[by].cls && by !== lowMana && rand() < 0.35 ? "special" : "hit" });
  });
  for (const n of [0, 1]) if (pets[n].cls === "wizard" && n !== lowMana && rand() < 0.7) { // no barrier on low mana // a barrier: the other pet's attack bounces off (not before the ranger's first shot)
    const at = 1 + Math.floor(rand() * (rounds.length - 1)); rounds.splice(at, 0, { by: 1 - n, move: "block" });
  }
  for (const n of [0, 1]) if (pets[n].cls === "bard" && rand() < 0.7) { // a lullaby: the other pet dozes through a turn while the bard hits it
    const spots = rounds.map((r, j) => (j > 0 && r.by === n && (r.move === "hit" || r.move === "special") ? j : -1)).filter((j) => j > 0);
    if (spots.length) { const j = spots[Math.floor(rand() * spots.length)]; rounds.splice(j, 0, { by: n, move: "sleep" }); }
  }
  return { winner, rounds };
}

/** The UK week a time falls in (Monday), for once-a-week abilities. */
function weekOf(today) { const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }

/** Two pets fight over a challenge: the result goes on it, and a knight who loses swears to do better. */
function fightOver(b, cards, rand, now, list = [], today = "", lowMana = -1) {
  const a = cards[b.from], c = cards[b.to];
  if (!a || !c) { b.status = "off"; b.at = now; return; }
  const pets = [a, c].map((x) => ({ kind: x.kind, name: x.name, level: x.level, cls: x.cls, ...(x.vow ? { vow: true } : {}) }));
  const fight = rollFight(pets[0], pets[1], rand, { ambush: !!b.ambush, lowMana });
  if (lowMana >= 0) b.lowMana = lowMana; else delete b.lowMana;
  delete a.vow; delete c.vow; // used up, win or lose
  const loser = fight.winner ? a : c;
  if (loser.cls === "knight") loser.vow = true;
  Object.assign(b, { status: "done", at: now, pets, rounds: fight.rounds, winner: fight.winner ? b.to : b.from });
  // a bard's encore, once a fortnight: a win settles the other question for that day too, unless it's already been fought
  const bard = fight.winner ? c : a, since = (d) => (Date.parse(today + "T12:00:00Z") - Date.parse(d + "T12:00:00Z")) / 864e5;
  if (bard.cls === "bard" && today && (!bard.encored || since(bard.encored) >= ENCORE_DAYS)) {
    const other = b.kind === "choose" ? "cook" : "choose";
    const same = list.filter((x) => x !== b && x.week === b.week && x.i === b.i && x.kind === other);
    if (!same.some((x) => x.status === "done")) {
      same.filter((x) => x.status === "open").forEach((x) => { x.status = "off"; x.at = now; });
      b.encore = true; bard.encored = today;
      list.push({ id: `${b.id}e`, week: b.week, i: b.i, kind: other, from: b.from, to: b.to, status: "done", at: now, winner: b.winner, encoreOf: b.id });
    }
  }
}

/** One change to a household's challenges. state is the household's data; user is the sender's name;
    members: the names of everyone in the household now (a card of anyone who's left is dropped). */
export function battleAct(state, act, body, user, today, members, rand = Math.random) {
  const cards = state.pets || (state.pets = {}), list = state.battles || (state.battles = []);
  for (const n of Object.keys(cards)) if (!members.includes(n)) delete cards[n];
  const now = Math.floor(Date.now() / 1000);
  const find = () => { const b = list.find((x) => x.id === body.id); if (!b) throw new Error("That challenge has gone"); return b; };
  if (act === "card") {
    const card = cleanCard(body.pet);
    if (card) { const was = cards[user] || {}; cards[user] = { ...card, at: now, ...(was.vow && card.cls === "knight" ? { vow: true } : {}), ...(was.ambushed ? { ambushed: was.ambushed } : {}), ...(was.redid ? { redid: was.redid } : {}), ...(was.encored ? { encored: was.encored } : {}) }; }
    else delete cards[user];
  } else if (act === "challenge") {
    const { week, i, kind, to } = body;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(week)) || !Number.isInteger(i) || i < 0 || i > 6 || !BATTLE_KINDS.includes(kind)) throw new Error("Unknown");
    if (dayDate(week, i) < today) throw new Error("That day's been and gone");
    const mine = cards[user];
    if (!mine) throw new Error("You need a pet for that");
    if (typeof to !== "string" || to === user || !cards[to]) throw new Error("They need a pet for that");
    if (list.some((b) => b.week === week && b.i === i && b.kind === kind && (b.status === "open" || b.status === "done"))) throw new Error("That's already been settled");
    if (list.filter((b) => b.from === user && b.status === "open").length >= OPEN_MAX) throw new Error("Wait for an answer first");
    const b = { id: `b${now.toString(36)}${Math.floor(rand() * 1e6).toString(36)}`, week, i, kind, from: user, to, status: "open", at: now };
    if (body.ambush) { // a ranger can jump out without asking, once a week
      if (mine.cls !== "ranger" || mine.ambushed === weekOf(today)) throw new Error("Not this week");
      mine.ambushed = weekOf(today); b.ambush = true;
      list.push(b); fightOver(b, cards, rand, now, list, today);
    } else list.push(b);
  } else if (act === "answer") {
    const b = find();
    if (b.to !== user || b.status !== "open") throw new Error("That challenge has gone");
    if (!body.accept) { b.status = "declined"; b.at = now; }
    else fightOver(b, cards, rand, now, list, today);
  } else if (act === "redo") { // a wizard who lost can turn back time, once a week, before the day's gone
    const b = find(), mine = cards[user];
    if (b.status !== "done" || b.encoreOf || b.winner === user || (b.from !== user && b.to !== user) || b.redone) throw new Error("That can't be redone");
    if (!mine || mine.cls !== "wizard" || mine.redid === weekOf(today) || dayDate(b.week, b.i) < today) throw new Error("Not this week");
    mine.redid = weekOf(today);
    const first = { winner: b.winner, rounds: b.rounds }, chose = b.kind === "choose" || !!b.encore; // did the first winner get to pick the dinner?
    const was = list.find((x) => x.encoreOf === b.id); if (was) list.splice(list.indexOf(was), 1); // a redo undoes an encore too
    delete b.cook; list.forEach((x) => { if (x.encoreOf === b.id) delete x.cook; });
    if (b.encore) { const bd = cards[b.winner]; if (bd && bd.encored === today) delete bd.encored; delete b.encore; } // and gives the bard it back
    fightOver(b, cards, rand, now, list, today, b.from === user ? 0 : 1);
    if (b.status === "done") { b.redone = user; b.first = first; }
    if (b.winner === user && chose) openDay(state, b.week, b.i); // the wizard won it back: whatever was picked for that day goes, and the wizard chooses
  } else if (act === "assign") { // whoever won "who makes/buys dinner" says who's on it: themselves or anyone in the household
    const b = find(), name = String(body.name || "");
    const people = [...members, ...((state.settings && state.settings.people) || []).map((p) => p && p.name).filter(Boolean)];
    if (b.kind !== "cook" || b.status !== "done" || b.winner !== user) throw new Error("That's not yours to choose");
    if (!people.includes(name)) throw new Error("Pick someone in the household");
    b.cook = name;
  } else if (act === "cancel") {
    const b = find();
    if (b.from !== user || b.status !== "open") throw new Error("That challenge has gone");
    list.splice(list.indexOf(b), 1);
  } else throw new Error("Unknown");
  // tidy: days long gone
  const cut = new Date(today + "T12:00:00Z"); cut.setUTCDate(cut.getUTCDate() - KEEP_DAYS); const old = cut.toISOString().slice(0, 10);
  state.battles = list.filter((b) => dayDate(b.week, b.i) >= old).slice(-60);
  state.rev = (state.rev || 0) + 1;
}

/** The test version only: a pretend household member for an admin to battle on one phone. It goes by the name of
    one of the household's grown-ups (so it reads like the real thing), or "Rival". */
export const RIVAL = "Rival";
export const rivalOf = (state) => state.testRival || RIVAL;
export function battleTest(state, act, body, user, today, members) {
  const cards = state.pets || (state.pets = {});
  if (act === "rival") {
    const name = String(body.name || RIVAL).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40) || RIVAL;
    if (name === user || (cards[name] && name !== rivalOf(state))) throw new Error("They've got a real pet: pick someone else"); // a real member is fine on the test version, unless their own phone has a pet here
    const was = rivalOf(state);
    if (was !== name) { delete cards[was]; state.battles = (state.battles || []).filter((b) => b.from !== was && b.to !== was); }
    state.testRival = name;
    cards[name] = { ...cleanCard(body.pet), at: Math.floor(Date.now() / 1000) }; state.rev = (state.rev || 0) + 1; return;
  }
  const RIVAL_NOW = rivalOf(state), all = [...members, RIVAL_NOW];
  if (act === "clear") {
    state.battles = [];
    for (const n of [user, RIVAL_NOW]) if (cards[n]) { delete cards[n].vow; delete cards[n].ambushed; delete cards[n].redid; delete cards[n].encored; }
    state.rev = (state.rev || 0) + 1; return;
  }
  if (!cards[RIVAL_NOW]) throw new Error("Set up the rival first");
  if (act === "challenge") { // the rival challenges (or ambushes) you on the first day it can
    const kind = BATTLE_KINDS.includes(body.kind) ? body.kind : "choose", list = state.battles || [];
    if (body.ambush) { cards[RIVAL_NOW].cls = "ranger"; delete cards[RIVAL_NOW].ambushed; }
    for (let n = 0; n < 14; n++) {
      const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
      const i = ((d.getUTCDay() + 6) % 7 - (+(state.settings && state.settings.weekStartDay) || 0) + 7) % 7; // the household's own week
      const w = new Date(d); w.setUTCDate(w.getUTCDate() - i); const week = w.toISOString().slice(0, 10);
      if (list.some((b) => b.week === week && b.i === i && b.kind === kind && ["open", "done"].includes(b.status))) continue;
      return battleAct(state, "challenge", { week, i, kind, to: user, ambush: !!body.ambush }, RIVAL_NOW, today, all);
    }
    throw new Error("No free days in the next two weeks");
  }
  if (act === "answer") { // the rival answers everything you've sent it
    const open = (state.battles || []).filter((b) => b.to === RIVAL_NOW && b.status === "open");
    if (!open.length) throw new Error("Nothing waiting for the rival");
    for (const b of open) battleAct(state, "answer", { id: b.id, accept: !!body.accept }, RIVAL_NOW, today, all);
    return;
  }
  throw new Error("Unknown");
}

/** Put a day back to empty (no recipe, not a night off), as if nothing had been picked. */
function openDay(state, week, i) {
  const p = state.plans && state.plans[week];
  if (!p || !Array.isArray(p.days) || !p.days[i]) return;
  p.days[i] = { recipe: null, status: "cook", locked: false };
}

/** Someone left or was removed: their card goes (their past results stay, under their name). */
export function battleForget(state, name) { if (state.pets) delete state.pets[name]; }
