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

/** Who wins and how it goes: a few rounds, the winner landing the last of three hits. Level and having a class
    tilt the odds a little; it's mostly luck, so anyone can win. rand is Math.random (tests pass their own). */
export function rollFight(a, b, rand = Math.random) {
  const tilt = Math.max(-0.2, Math.min(0.2, (a.level - b.level) * 0.015)) + (a.cls ? 0.03 : 0) - (b.cls ? 0.03 : 0)
    + (a.vow ? 0.12 : 0) - (b.vow ? 0.12 : 0); // a knight who lost last time comes back stronger
  const winner = rand() < 0.5 + tilt ? 0 : 1, loser = 1 - winner;
  const hits = [winner, winner];
  const back = Math.floor(rand() * 3); for (let n = 0; n < back; n++) hits.push(loser);
  for (let n = hits.length - 1; n > 0; n--) { const j = Math.floor(rand() * (n + 1)); [hits[n], hits[j]] = [hits[j], hits[n]]; }
  hits.push(winner); // the winning blow is always last
  const pets = [a, b], rounds = [];
  hits.forEach((by, n) => {
    if (n < hits.length - 1 && rand() < 0.35) rounds.push({ by: rand() < 0.5 ? 0 : 1, move: "miss" }); // a swing and a dodge
    rounds.push({ by, move: pets[by].cls && rand() < 0.35 ? "special" : "hit" });
  });
  return { winner, rounds };
}

/** The UK week a time falls in (Monday), for once-a-week abilities. */
function weekOf(today) { const d = new Date(today + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }

/** Two pets fight over a challenge: the result goes on it, and a knight who loses swears to do better. */
function fightOver(b, cards, rand, now) {
  const a = cards[b.from], c = cards[b.to];
  if (!a || !c) { b.status = "off"; b.at = now; return; }
  const pets = [a, c].map((x) => ({ kind: x.kind, name: x.name, level: x.level, cls: x.cls, ...(x.vow ? { vow: true } : {}) }));
  const fight = rollFight(pets[0], pets[1], rand);
  delete a.vow; delete c.vow; // used up, win or lose
  const loser = fight.winner ? a : c;
  if (loser.cls === "knight") loser.vow = true;
  Object.assign(b, { status: "done", at: now, pets, rounds: fight.rounds, winner: fight.winner ? b.to : b.from });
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
    if (card) { const was = cards[user] || {}; cards[user] = { ...card, at: now, ...(was.vow && card.cls === "knight" ? { vow: true } : {}), ...(was.ambushed ? { ambushed: was.ambushed } : {}), ...(was.redid ? { redid: was.redid } : {}) }; }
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
      fightOver(b, cards, rand, now);
    }
    list.push(b);
  } else if (act === "answer") {
    const b = find();
    if (b.to !== user || b.status !== "open") throw new Error("That challenge has gone");
    if (!body.accept) { b.status = "declined"; b.at = now; }
    else fightOver(b, cards, rand, now);
  } else if (act === "redo") { // a wizard who lost can turn back time, once a week, before the day's gone
    const b = find(), mine = cards[user];
    if (b.status !== "done" || b.winner === user || (b.from !== user && b.to !== user) || b.redone) throw new Error("That can't be redone");
    if (!mine || mine.cls !== "wizard" || mine.redid === weekOf(today) || dayDate(b.week, b.i) < today) throw new Error("Not this week");
    mine.redid = weekOf(today);
    const first = { winner: b.winner, rounds: b.rounds };
    fightOver(b, cards, rand, now);
    if (b.status === "done") { b.redone = user; b.first = first; }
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

/** Someone left or was removed: their card goes (their past results stay, under their name). */
export function battleForget(state, name) { if (state.pets) delete state.pets[name]; }
