// The directory: who belongs to which household. One Durable Object holds it for the whole
// site, in a small SQLite database, so households and invites survive deploys and never live
// in the repo. Every rule about who may add or remove whom is enforced here.

import { DurableObject } from "cloudflare:workers";
import { parseHouseholds, SPECIAL_SEEDS, rollFind, ukDate } from "./logic.js";

export const LIMITS = { people: 45, perHousehold: 8 }; // Access's free plan allows 50 people

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export function cleanEmail(e) {
  const v = String(e || "").trim().toLowerCase();
  if (!EMAIL.test(v) || v.length > 120) throw new UserError("That doesn't look like an email address");
  return v;
}
export function cleanName(n, what = "name") {
  const v = String(n || "").replace(/[<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!v) throw new UserError(`Please enter a ${what}`);
  return v;
}
/** An error that's safe and useful to show to the person. */
const TERMS_BASE = "2026-11-16"; // the first terms people agreed to; later versions come from the admin's "ask everyone"

export class UserError extends Error {}

const newId = () => [...crypto.getRandomValues(new Uint8Array(9))].map((b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");

/** Seeds for the plot beside the pot: what each grows into (an ingredient the pot knows) and how many watered days it takes. */
export const SEEDS = {
  radish: { crop: "radishes", days: 2 }, spinach: { crop: "spinach", days: 2 }, carrot: { crop: "carrot", days: 3 }, onion: { crop: "onion", days: 3 },
  courgette: { crop: "courgette", days: 3 }, kale: { crop: "kale", days: 3 }, leek: { crop: "leek", days: 4 }, potato: { crop: "potato", days: 4 },
};
export const ALL_SEEDS = { ...SEEDS, ...SPECIAL_SEEDS };
const TIN_MAX = 3, QUEST_MS = 8 * 3600 * 1000;
/** The ways in: plain, or a pet caught off guard (asleep, overstuffed, snacking from the pot, getting on a bit,
 *  or mucky, which only works while the week's pot is still plain water). */
export const POT_MOMENTS = ["plain", "sleepy", "stuffed", "hungry", "old", "mucky"];

export class Directory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS households (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY, household TEXT NOT NULL, name TEXT NOT NULL, added_by TEXT, created INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)");
    // added in 0.9: when each person last used the app (Unix seconds, updated at most hourly)
    const cols = this.sql.exec("PRAGMA table_info(members)").toArray().map((c) => c.name);
    if (!cols.includes("last_seen")) this.sql.exec("ALTER TABLE members ADD COLUMN last_seen INTEGER");
    // which grown-up in the household's "who you cook for" list this account belongs to (their id there), if any
    if (!cols.includes("person")) this.sql.exec("ALTER TABLE members ADD COLUMN person TEXT");
    // added in 0.9.9: the newest admin message each person has dismissed
    if (!cols.includes("notice_seen")) this.sql.exec("ALTER TABLE members ADD COLUMN notice_seen INTEGER");
    // added in 0.11.44: which version of the terms each person agreed to, and when (Unix seconds)
    if (!cols.includes("terms_version")) this.sql.exec("ALTER TABLE members ADD COLUMN terms_version TEXT");
    if (!cols.includes("terms_at")) this.sql.exec("ALTER TABLE members ADD COLUMN terms_at INTEGER");
    // beta: people who joined before agreements started aren't asked until the admin asks everyone
    if (!this.meta("termsFrom")) this.setMeta("termsFrom", String(this.now()));
    // added in 0.11.46: every agreement kept (not just the latest), as a record of who agreed to what and when
    this.sql.exec("CREATE TABLE IF NOT EXISTS terms_log (email TEXT NOT NULL, version TEXT NOT NULL, at INTEGER NOT NULL)");
    // added in 0.9.5: when each recipe rating was left (no contents), so the admin dashboard can
    // say "3 new" without opening every household. The ratings themselves stay in each household.
    this.sql.exec("CREATE TABLE IF NOT EXISTS feedback_log (at INTEGER NOT NULL, household TEXT NOT NULL)");
    // added in 0.11.17: recipe ratings and problem reports are counted separately
    if (!this.sql.exec("PRAGMA table_info(feedback_log)").toArray().some((c) => c.name === "kind")) this.sql.exec("ALTER TABLE feedback_log ADD COLUMN kind TEXT");
    // recipe ratings are anonymous: the log only notes that one was left, not which household left it
    this.sql.exec("UPDATE feedback_log SET household = '' WHERE (kind IS NULL OR kind <> 'problem') AND household <> ''");
    // added in 0.26: the communal pot, shared by everyone and anonymous. It holds only counts. Who has had their go
    // today, and who has sent a pet in, are kept as salted one-way hashes (today's are cleared each day).
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot (week TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (week, k))");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_week (week TEXT PRIMARY KEY, total INTEGER NOT NULL DEFAULT 0, pets INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_turn (tag TEXT PRIMARY KEY, day TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_pet (tag TEXT PRIMARY KEY)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_plot (tag TEXT PRIMARY KEY, seed TEXT NOT NULL, water INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL DEFAULT '')");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_tin (tag TEXT PRIMARY KEY, seeds TEXT NOT NULL DEFAULT '[]')");
    this.sql.exec("CREATE TABLE IF NOT EXISTS pot_quest (tag TEXT PRIMARY KEY, until INTEGER NOT NULL, level INTEGER NOT NULL, cls TEXT NOT NULL DEFAULT '')");
    for (const col of ["adj TEXT", "effect TEXT"]) try { this.sql.exec(`ALTER TABLE pot_week ADD COLUMN ${col}`); } catch { /* already there */ }
    try { this.sql.exec("ALTER TABLE pot_tin ADD COLUMN pending TEXT NOT NULL DEFAULT '[]'"); } catch { /* already there */ }
  }

  // ---- the communal pot ------------------------------------------------------
  async potTag(...parts) {
    let salt = this.meta("potSalt");
    if (!salt) { salt = newId() + newId(); this.setMeta("potSalt", salt); }
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([salt, ...parts].join("|")));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  }
  potDay() { return ukDate(this.now() * 1000); } // UK time, so "come back tomorrow" means after midnight here
  /** The week's Monday (UK): a fresh pot every week. */
  potWeek(at = this.now()) { const d = new Date(ukDate(at * 1000) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
  /** An admin can lift the pot's limits for themselves, to test it. Kept as salted tags, not emails. */
  async potTester(email) { return JSON.parse(this.meta("potTesters") || "[]").includes(await this.potTag("tester", email)); }
  async setPotTester(email, on) {
    const tag = await this.potTag("tester", email), list = JSON.parse(this.meta("potTesters") || "[]").filter((t) => t !== tag);
    if (on) list.push(tag);
    this.setMeta("potTesters", JSON.stringify(list));
  }
  async potView(email, free = false) {
    const week = this.potWeek(), w = this.row("SELECT total, pets, adj, effect FROM pot_week WHERE week = ?", week) || { total: 0, pets: 0 };
    // the biggest ingredients, plus every pet that fell in (they always make the soup's name)
    const withPets = (wk, n) => { const t = this.rows("SELECT k, n FROM pot WHERE week = ? ORDER BY n DESC, k LIMIT ?", wk, n);
      return [...t, ...this.rows("SELECT k, n FROM pot WHERE week = ? AND (k LIKE 'pet:%' OR k LIKE 'crop:%') ORDER BY n DESC, k", wk).filter((p) => !t.some((x) => x.k === p.k))]; }; // pets and grown special crops always show
    const top = withPets(week, 300); // everything this week (the app shows a few, and the rest on request)
    const past = this.rows("SELECT week, total, pets FROM pot_week WHERE week < ? ORDER BY week DESC LIMIT 6", week).map((p) => ({ ...p, top: withPets(p.week, 3) }));
    const turn = this.row("SELECT day FROM pot_turn WHERE tag = ?", await this.potTag("turn", email, this.potDay()));
    const petToday = !free && !!this.row("SELECT day FROM pot_turn WHERE tag = ?", await this.potTag("petday", email, this.potDay()));
    const used = [];
    if (!free) for (const why of POT_MOMENTS) if (this.row("SELECT tag FROM pot_pet WHERE tag = ?", await this.petTag(email, why))) used.push(why);
    const plot = this.row("SELECT seed, water, day FROM pot_plot WHERE tag = ?", await this.potTag("plot", email)), seed = plot && ALL_SEEDS[plot.seed];
    const quest = this.row("SELECT until FROM pot_quest WHERE tag = ?", await this.potTag("quest", email));
    const plotView = plot && seed ? { seed: plot.seed, crop: seed.crop || "", tier: seed.tier || "veg", water: plot.water, need: seed.days, ready: plot.water >= seed.days, wateredToday: plot.day === this.potDay() } : null;
    return { week, total: w.total, pets: w.pets, adj: w.adj || "", effect: w.effect || "", top, past, plot: plotView, seeds: Object.entries(SEEDS).map(([id, x]) => ({ id, crop: x.crop, days: x.days })),
      special: SPECIAL_SEEDS, petReset: +(this.meta("petReset") || 0), tin: await this.tin(email), pending: await this.tinPending(email), rareToday: !free && this.meta("rareDay") === this.potDay() /* someone's put a rare one in today already */, quest: quest ? { until: quest.until } : null, questToday: !free && !!this.row("SELECT day FROM pot_turn WHERE tag = ?", await this.potTag("questday", email, this.potDay())), doneToday: !free && !!turn, petIn: used.includes("plain"), petUsed: used, petToday, ...(free ? { testing: true } : {}) };
  }
  potCount(week, k) {
    this.sql.exec("INSERT INTO pot (week, k, n) VALUES (?, ?, 1) ON CONFLICT(week, k) DO UPDATE SET n = n + 1", week, k);
    this.sql.exec("INSERT INTO pot_week (week, total, pets) VALUES (?, 1, 0) ON CONFLICT(week) DO UPDATE SET total = total + 1", week);
  }
  /** One ingredient a day each. k has already been checked against the catalogue. */
  async potAdd(email, k, free = false) {
    const day = this.potDay(), tag = await this.potTag("turn", email, day);
    this.sql.exec("DELETE FROM pot_turn WHERE day <> ?", day); // yesterday's goes
    if (!free && this.row("SELECT tag FROM pot_turn WHERE tag = ?", tag)) throw new UserError("You've added something today. Come back tomorrow!");
    if (!free) this.sql.exec("INSERT INTO pot_turn (tag, day) VALUES (?, ?)", tag, day);
    const week = this.potWeek(); this.potCount(week, k);
    this.sql.exec("DELETE FROM pot WHERE week < ?", this.potWeek(this.now() - 10 * 7 * 86400)); // keep about ten weeks
    this.sql.exec("DELETE FROM pot_week WHERE week < ?", this.potWeek(this.now() - 10 * 7 * 86400));
    return this.potView(email, free);
  }
  /** Each push is once per person, ever: one plain one, plus one for each moment the pet is off guard. */
  petTag(email, why) { return why === "plain" ? this.potTag("pet", email) : this.potTag("pet", why, email); }
  /** A pet falling in. Every rule about whether it can is here, in order; if any says no, the pet dodges.
   *  night: whether it's night where the person is (the Worker works that out from the connection). */
  async potPet(email, kind, { free = false, why = "plain", night = false, cls = "", level = 1 } = {}) {
    const week = this.potWeek(), day = this.potDay(), w = this.row("SELECT total, pets FROM pot_week WHERE week = ?", week) || { total: 0, pets: 0 };
    const tag = await this.petTag(email, why), todayTag = await this.potTag("petday", email, day);
    this.sql.exec("DELETE FROM pot_turn WHERE day <> ?", day); // yesterday's turns go
    const no = (why) => (free ? null : why);
    const dodge = no(this.row("SELECT tag FROM pot_turn WHERE tag = ?", todayTag) && "today") // one push a day each
      || no(why === "sleepy" && !night && "awake") // only really asleep at night
      || no(why === "mucky" && w.total && "notWater") // a bath only while the pot's still plain water
      || no(this.row("SELECT tag FROM pot_pet WHERE tag = ?", tag) && "used"); // each way in only once, ever
    if (dodge) return { ...(await this.potView(email)), dodged: true, today: dodge === "today" };
    if (!free) { this.sql.exec("INSERT INTO pot_pet (tag) VALUES (?)", tag); this.sql.exec("INSERT INTO pot_turn (tag, day) VALUES (?, ?)", todayTag, day); }
    // how it got in goes in its name, so the soup drops hints; a pet of level 20 or more goes in with its level and class, for all to see
    this.potCount(week, "pet:" + (why === "plain" ? "" : why + "-") + kind + (level >= 20 ? `~${cls}~${level}` : ""));
    this.sql.exec("UPDATE pot_week SET pets = pets + 1 WHERE week = ?", week);
    return this.potView(email, free);
  }

  /** The plot: plant a seed, water it once a day (a missed day just pauses it), and harvest it into the pot as a bonus ingredient. */
  async potPlot(email, act, seed, free = false) {
    const day = this.potDay(), [tag, tinTag] = await Promise.all([this.potTag("plot", email), this.potTag("tin", email)]), plot = this.row("SELECT seed, water, day FROM pot_plot WHERE tag = ?", tag);
    if (act === "plant") {
      if (plot) throw new UserError("Something's already growing there.");
      if (!Object.hasOwn(ALL_SEEDS, seed)) throw new UserError("That isn't a seed we have.");
      if (Object.hasOwn(SPECIAL_SEEDS, seed) && !this.tinTakeSync(tinTag, seed)) throw new UserError("You haven't got that seed."); // found seeds come out of the tin
      this.sql.exec("INSERT INTO pot_plot (tag, seed, water, day) VALUES (?, ?, 0, '')", tag, seed);
    } else if (act === "water") {
      if (!plot) throw new UserError("Plant something first.");
      if (plot.water >= ALL_SEEDS[plot.seed].days) throw new UserError("It's ready to pick.");
      if (!free && plot.day === day) throw new UserError("Already watered today. Come back tomorrow!");
      this.sql.exec("UPDATE pot_plot SET water = water + 1, day = ? WHERE tag = ?", day, tag);
    } else if (act === "harvest") {
      if (!plot || plot.water < ALL_SEEDS[plot.seed].days) throw new UserError("It isn't ready yet.");
      // one rare bloom a day, for everyone: if someone's beaten you to it today, yours waits in the plot until tomorrow
      if (ALL_SEEDS[plot.seed].effect && !free && this.meta("rareDay") === this.potDay()) throw new UserError("Someone's already put a rare one in today. Yours will keep: try again tomorrow!");
      this.sql.exec("DELETE FROM pot_plot WHERE tag = ?", tag);
      const s = ALL_SEEDS[plot.seed], week = this.potWeek(), k = s.crop || "crop:" + plot.seed;
      this.potCount(week, k); // into the pot it goes, on top of the day's ingredient
      if (s.word) this.sql.exec("UPDATE pot_week SET adj = ? WHERE week = ?", s.word, week); // a name seed renames the week's soup…
      if (s.effect) { this.sql.exec("UPDATE pot_week SET effect = ? WHERE week = ?", s.effect, week); this.setMeta("rareDay", this.potDay()); } // …and a rare one changes the pot (the newest bloom wins)
      return { ...(await this.potView(email, free)), harvested: k };
    } else throw new UserError("Unknown");
    return this.potView(email, free);
  }
  /** Admin sandbox (staging): grow your own plot at once, empty this week's pot, or forget your own pot history. */
  async potSandbox(email, act) {
    const tag = await this.potTag("plot", email);
    if (act === "grow") { const plot = this.row("SELECT seed FROM pot_plot WHERE tag = ?", tag); if (plot && ALL_SEEDS[plot.seed]) this.sql.exec("UPDATE pot_plot SET water = ? WHERE tag = ?", ALL_SEEDS[plot.seed].days, tag); }
    else if (act === "questBack") this.sql.exec("UPDATE pot_quest SET until = ? WHERE tag = ?", Date.now(), await this.potTag("quest", email));
    else if (act === "questReset") { this.sql.exec("DELETE FROM pot_quest WHERE tag = ?", await this.potTag("quest", email)); this.sql.exec("DELETE FROM pot_turn WHERE tag = ?", await this.potTag("questday", email, this.potDay())); }
    else if (act.startsWith("give:")) { const id = act.slice(5); if (!SPECIAL_SEEDS[id]) throw new UserError("Unknown"); await this.tinPut(email, [id]); }
    else if (act === "emptyTin") this.sql.exec("DELETE FROM pot_tin WHERE tag = ?", await this.potTag("tin", email));
    else if (act.startsWith("find:")) { const id = act.slice(5); if (!SPECIAL_SEEDS[id]) throw new UserError("Unknown"); await this.tinPut(email, [id]); } // as if a pet brought it back
    else if (act === "clearPlot") this.sql.exec("DELETE FROM pot_plot WHERE tag = ?", tag);
    else if (act === "emptyPot") { const week = this.potWeek(); this.sql.exec("DELETE FROM pot WHERE week = ?", week); this.sql.exec("DELETE FROM pot_week WHERE week = ?", week); }
    else if (act === "forgetMe") {
      for (const why of POT_MOMENTS) this.sql.exec("DELETE FROM pot_pet WHERE tag = ?", await this.petTag(email, why));
      for (const kind of ["turn", "petday"]) this.sql.exec("DELETE FROM pot_turn WHERE tag = ?", await this.potTag(kind, email, this.potDay()));
    } else throw new UserError("Unknown");
    return this.potView(email);
  }

  /** Someone's gone: work out their codes once more and delete everything filed under them
   *  (the pot's counts stay: they were never theirs alone and never said who). */
  async potForget(email) {
    const day = this.potDay(), del = (table, tag) => this.sql.exec(`DELETE FROM ${table} WHERE tag = ?`, tag);
    for (const why of POT_MOMENTS) del("pot_pet", await this.petTag(email, why));
    for (const kind of ["turn", "petday", "questday"]) del("pot_turn", await this.potTag(kind, email, day));
    del("pot_plot", await this.potTag("plot", email)); del("pot_tin", await this.potTag("tin", email)); del("pot_quest", await this.potTag("quest", email));
    const tester = await this.potTag("tester", email), testers = JSON.parse(this.meta("potTesters") || "[]");
    if (testers.includes(tester)) this.setMeta("potTesters", JSON.stringify(testers.filter((t) => t !== tester)));
  }

  /** Admin: start everyone's pets again from nothing. Every pet, plot, seed tin and quest record goes, and today's
   *  push and quest turns; the soup's counts and everything else in the app stay. Phones see the new reset time
   *  next time they look at the pot, and clear their own pets from before it. */
  async petReset() {
    const day = this.potDay();
    for (const t of ["pot_pet", "pot_plot", "pot_tin", "pot_quest"]) this.sql.exec(`DELETE FROM ${t}`);
    for (const m of this.rows("SELECT email FROM members")) for (const kind of ["petday", "questday"]) this.sql.exec("DELETE FROM pot_turn WHERE tag = ?", await this.potTag(kind, m.email, day));
    this.setMeta("petReset", String(Date.now()));
    return { petReset: +this.meta("petReset") };
  }

  // ---- the seed tin: up to three found seeds ----
  // Every change works out the person's codes first (hashing is async), then reads and writes with no await in between,
  // so two requests at once can't both read the old tin and lose or double a seed.
  tinRow(tinTag) { const r = this.row("SELECT seeds, pending FROM pot_tin WHERE tag = ?", tinTag); return { tin: r ? JSON.parse(r.seeds) : [], pending: r ? JSON.parse(r.pending || "[]") : [] }; }
  tinWrite(tinTag, tin, pending) {
    this.sql.exec("INSERT INTO pot_tin (tag, seeds, pending) VALUES (?, ?, ?) ON CONFLICT(tag) DO UPDATE SET seeds = excluded.seeds, pending = excluded.pending", tinTag, JSON.stringify(tin), JSON.stringify(pending));
  }
  async tin(email) { return this.tinRow(await this.potTag("tin", email)).tin; }
  async tinPending(email) { return this.tinRow(await this.potTag("tin", email)).pending; }
  /** Put seeds in the tin; whatever won't fit waits as pending (returned). No awaits: see above. */
  tinPutSync(tinTag, seeds) {
    const { tin, pending } = this.tinRow(tinTag), over = [];
    for (const s of seeds) (tin.length < TIN_MAX ? tin : over).push(s);
    this.tinWrite(tinTag, tin, [...pending, ...over]);
    return over;
  }
  async tinPut(email, seeds) { return this.tinPutSync(await this.potTag("tin", email), seeds); }
  /** Take one seed out of the tin, if it's there. No awaits. */
  tinTakeSync(tinTag, seed) {
    const { tin, pending } = this.tinRow(tinTag), i = tin.indexOf(seed); if (i < 0) return false;
    tin.splice(i, 1); this.tinWrite(tinTag, tin, pending); return true;
  }
  /** Sort out a pending find: swap it for a seed in the tin (that one goes in the pot), or throw the find in the pot. */
  async tinResolve(email, seed, out, free = false) {
    const tinTag = await this.potTag("tin", email);
    const { tin, pending } = this.tinRow(tinTag), i = pending.indexOf(seed);
    if (i < 0) throw new UserError("That isn't waiting.");
    if (out && tin.indexOf(out) < 0) throw new UserError("You haven't got that seed.");
    pending.splice(i, 1);
    if (out) { tin.splice(tin.indexOf(out), 1, seed); this.potCount(this.potWeek(), "seed:" + out); }
    else this.potCount(this.potWeek(), "seed:" + seed);
    this.tinWrite(tinTag, tin, pending);
    return this.potView(email, free);
  }
  /** Tip a seed from the tin into the pot. Only seeds you actually have, so nobody can conjure them. */
  async potDiscard(email, seed, free = false) {
    const tinTag = await this.potTag("tin", email);
    if (!this.tinTakeSync(tinTag, seed)) throw new UserError("You haven't got that seed.");
    this.potCount(this.potWeek(), "seed:" + seed);
    return this.potView(email, free);
  }
  /** Quests: from level 10, once a day; the pet's away for eight hours and comes back with something. */
  async potQuest(email, act, { level = 1, cls = "", free = false } = {}) {
    const day = this.potDay(), [tag, dayTag, tinTag] = await Promise.all([this.potTag("quest", email), this.potTag("questday", email, day), this.potTag("tin", email)]);
    // from here on, no awaits until the answer: the checks and the writes happen together
    if (act === "start") {
      if (level < 10) throw new UserError("Not ready for quests yet.");
      if (this.row("SELECT tag FROM pot_quest WHERE tag = ?", tag)) throw new UserError("Already out on a quest.");
      this.sql.exec("DELETE FROM pot_turn WHERE day <> ?", day);
      if (!free && this.row("SELECT day FROM pot_turn WHERE tag = ?", dayTag)) throw new UserError("One quest a day. Off again tomorrow!");
      this.sql.exec("INSERT INTO pot_quest (tag, until, level, cls) VALUES (?, ?, ?, ?)", tag, Date.now() + QUEST_MS, level, cls);
      if (!free) this.sql.exec("INSERT INTO pot_turn (tag, day) VALUES (?, ?)", dayTag, day);
      return this.potView(email, free);
    }
    if (act === "collect") {
      // taking the quest out is the check: only the request that actually removed it rolls a find
      const q = this.row("DELETE FROM pot_quest WHERE tag = ? AND until <= ? RETURNING level, cls", tag, Date.now());
      if (!q) throw new UserError(this.row("SELECT tag FROM pot_quest WHERE tag = ?", tag) ? "Not back yet." : "Not out on a quest.");
      const found = rollFind({ level: q.level, cls: q.cls, ordinary: Object.keys(SEEDS) });
      const special = found.filter((s) => SPECIAL_SEEDS[s]), plain = found.filter((s) => !SPECIAL_SEEDS[s]);
      const over = this.tinPutSync(tinTag, special); // a full tin: the extra waits for you to choose
      for (const s of plain) this.potCount(this.potWeek(), SEEDS[s].crop); // an ordinary find is the veg itself (you've always got the seeds), straight in the pot
      return { ...(await this.potView(email, free)), found, overflow: over };
    }
    throw new UserError("Unknown");
  }

  // ---- small helpers -------------------------------------------------------
  rows(q, ...args) { return this.sql.exec(q, ...args).toArray(); }
  row(q, ...args) { return this.rows(q, ...args)[0] || null; }
  now() { return Math.floor(Date.now() / 1000); }
  member(email) { return this.row("SELECT m.email, m.name, m.household, h.name AS householdName FROM members m JOIN households h ON h.id = m.household WHERE m.email = ?", email); }
  peopleCount() { return this.row("SELECT COUNT(*) AS n FROM members").n; }
  householdMembers(id) { return this.rows("SELECT email, name, person, added_by AS addedBy, created, last_seen AS lastSeen, terms_version AS termsVersion, terms_at AS termsAt FROM members WHERE household = ? ORDER BY created, email", id); }
  // ---- terms of use: who needs to agree, and the admin's "the terms have changed" request ----
  termsAsk() { return JSON.parse(this.meta("termsAsk") || "null"); }
  termsCurrent() { const a = this.termsAsk(); return a ? a.version : TERMS_BASE; }
  /** What this person needs to agree to, or null. New joiners are asked; people who joined before agreements started
      aren't, until the admin asks everyone (then everyone sees the list of what's changed). */
  termsNeeded(email) {
    const m = this.row("SELECT created, terms_version AS v FROM members WHERE email = ?", email);
    if (!m) return null;
    const ask = this.termsAsk(), version = this.termsCurrent();
    if (m.v === version) return null;
    if (ask) return { version, changes: ask.changes || [] };
    return m.created >= Number(this.meta("termsFrom") || 0) ? { version, changes: [] } : null;
  }
  acceptTerms(email, version) {
    if (version !== this.termsCurrent()) return { error: "The terms have changed since this page opened. Please reload." };
    const at = this.now();
    this.sql.exec("UPDATE members SET terms_version = ?, terms_at = ? WHERE email = ?", version, at, email);
    this.sql.exec("INSERT INTO terms_log (email, version, at) VALUES (?, ?, ?)", email, version, at);
    return { termsNeeded: this.termsNeeded(email) };
  }
  askTerms(changes) {
    const at = this.now();
    this.setMeta("termsAsk", JSON.stringify({ version: `v${at}`, changes, at }));
  }
  termsStats() {
    const version = this.termsCurrent(), r = this.row("SELECT COUNT(*) AS n, SUM(CASE WHEN terms_version = ? THEN 1 ELSE 0 END) AS agreed FROM members", version);
    return { version, agreed: r.agreed || 0, people: r.n || 0, ask: this.termsAsk() };
  }
  household(id) { return this.row("SELECT id, name FROM households WHERE id = ?", id); }
  meta(key) { const r = this.row("SELECT value FROM meta WHERE key = ?", key); return r ? r.value : null; }
  setMeta(key, value) { this.sql.exec("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value); }

  insertHousehold(id, name) { this.sql.exec("INSERT INTO households (id, name, created) VALUES (?, ?, ?)", id, name, this.now()); }
  insertMember(email, household, name, by) {
    if (this.peopleCount() >= LIMITS.people) throw new UserError(`FoodIsHard is full (${LIMITS.people} people, the free sign-in limit)`);
    this.sql.exec("INSERT INTO members (email, household, name, added_by, created) VALUES (?, ?, ?, ?, ?)", email, household, name, by || null, this.now());
  }

  // ---- set-up --------------------------------------------------------------
  /** First run only: bring in the old HOUSEHOLDS setting, so nothing is lost moving to invites. */
  importOnce(householdsSetting) {
    if (this.meta("imported")) return { imported: 0 };
    let n = 0;
    if (householdsSetting) {
      const byEmail = parseHouseholds(householdsSetting);
      for (const [email, m] of Object.entries(byEmail)) {
        if (!this.row("SELECT id FROM households WHERE id = ?", m.household)) this.insertHousehold(m.household, m.household);
        if (!this.member(email)) { this.insertMember(email, m.household, m.name, "import"); n++; }
      }
    }
    this.setMeta("imported", String(this.now()));
    return { imported: n };
  }

  /**
   * Who is this? Returns their membership, or null. Admins don't need a household: an admin
   * with none uses the admin dashboard only. Also records "last active", at most once an hour.
   */
  whoIs(email) {
    const m = this.member(email);
    if (m) {
      const now = this.now();
      this.sql.exec("UPDATE members SET last_seen = ? WHERE email = ? AND (last_seen IS NULL OR last_seen < ?)", now, email, now - 3600);
    }
    return m;
  }

  // ---- for everyone: their own household ------------------------------------
  account(email) {
    const me = this.member(email);
    if (!me) throw new UserError("You're not in a household");
    // household members see each other's name, email and when they last used the app; agreement dates are for the admin only
    const members = this.householdMembers(me.household).map(({ termsVersion, termsAt, ...m }) => m);
    return { me, household: { id: me.household, name: me.householdName, members }, people: this.peopleCount(), limits: LIMITS };
  }

  invite(byEmail, { email, name, person }) {
    const me = this.member(byEmail);
    if (!me) throw new UserError("You're not in a household");
    email = cleanEmail(email); name = cleanName(name);
    const existing = this.member(email);
    if (existing) throw new UserError(existing.household === me.household ? `${email} is already in your household` : `${email} is already in another household`);
    if (this.householdMembers(me.household).length >= LIMITS.perHousehold) throw new UserError(`A household can have up to ${LIMITS.perHousehold} people`);
    this.insertMember(email, me.household, name, byEmail);
    if (person != null) this.link(byEmail, { email, person });
    return this.account(byEmail);
  }

  /** Say which grown-up an account in your household is (person = their id in the household's list), or null for none. */
  link(byEmail, { email, person }) {
    const me = this.member(byEmail), target = this.member(cleanEmail(email));
    if (!me || !target || target.household !== me.household) throw new UserError("You can only do that for people in your household");
    person = person == null || person === "" ? null : String(person);
    if (person != null && !/^[\w-]{1,40}$/.test(person)) throw new UserError("That person isn't right");
    if (person != null) this.sql.exec("UPDATE members SET person = NULL WHERE household = ? AND person = ?", me.household, person); // one account each
    this.sql.exec("UPDATE members SET person = ? WHERE email = ?", person, target.email);
    return this.account(byEmail);
  }

  /** Remove someone from your own household (or yourself, to leave). Admins can remove anyone. */
  async remove(byEmail, email, { admin = false } = {}) {
    email = cleanEmail(email);
    const me = this.member(byEmail), target = this.member(email);
    if (!target) throw new UserError(`${email} isn't in a household`);
    if (!admin && (!me || me.household !== target.household)) throw new UserError("You can only remove people from your own household");
    if (this.householdMembers(target.household).length <= 1) throw new UserError("That's the last person in the household. An admin can delete the household instead.");
    this.sql.exec("DELETE FROM terms_log WHERE email = ?", email); // their agreement record goes with them
    this.sql.exec("DELETE FROM members WHERE email = ?", email);
    await this.potForget(email); // and their pot, pet, plot, tin and quest records
    return { removed: email };
  }

  rename(byEmail, { name, householdName }) {
    const me = this.member(byEmail);
    if (!me) throw new UserError("You're not in a household");
    if (name != null) this.sql.exec("UPDATE members SET name = ? WHERE email = ?", cleanName(name), byEmail);
    if (householdName != null) this.sql.exec("UPDATE households SET name = ? WHERE id = ?", cleanName(householdName, "household name"), me.household);
    return this.account(byEmail);
  }

  // ---- admins only (the Worker checks ADMINS before calling these) ----------
  overview() {
    const households = this.rows("SELECT id, name, created FROM households ORDER BY name COLLATE NOCASE");
    return { households: households.map((h) => ({ ...h, members: this.householdMembers(h.id) })), people: this.peopleCount(), limits: LIMITS, lastSync: JSON.parse(this.meta("lastSync") || "null"), notice: this.noticeStats(), reportBubble: this.reportBubble(), terms: this.termsStats() };
  }

  createHousehold(byEmail, { householdName, email, name }) {
    householdName = cleanName(householdName, "household name"); email = cleanEmail(email); name = cleanName(name);
    if (this.member(email)) throw new UserError(`${email} is already in a household`);
    const id = newId();
    this.insertHousehold(id, householdName);
    try { this.insertMember(email, id, name, byEmail); } catch (err) { this.sql.exec("DELETE FROM households WHERE id = ?", id); throw err; }
    return { id };
  }

  async deleteHousehold(byEmail, id) {
    const h = this.row("SELECT id FROM households WHERE id = ?", id);
    if (!h) throw new UserError("No such household");
    const me = this.member(byEmail);
    if (me && me.household === id) throw new UserError("You can't delete your own household");
    for (const m of this.rows("SELECT email FROM members WHERE household = ?", id)) await this.potForget(m.email);
    this.sql.exec("DELETE FROM terms_log WHERE email IN (SELECT email FROM members WHERE household = ?)", id);
    this.sql.exec("DELETE FROM members WHERE household = ?", id);
    this.sql.exec("DELETE FROM households WHERE id = ?", id);
    return { deleted: id };
  }

  /** Admin: add someone to any household. */
  addMember(byEmail, { household, email, name }) {
    const h = this.household(String(household || ""));
    if (!h) throw new UserError("No such household");
    email = cleanEmail(email); name = cleanName(name);
    const existing = this.member(email);
    if (existing) throw new UserError(`${email} is already in ${existing.householdName}`);
    if (this.householdMembers(h.id).length >= LIMITS.perHousehold) throw new UserError(`A household can have up to ${LIMITS.perHousehold} people`);
    this.insertMember(email, h.id, name, byEmail);
    return { added: email };
  }

  /** Admin: move someone to another household. */
  moveMember(email, household) {
    email = cleanEmail(email);
    const m = this.member(email), h = this.household(String(household || ""));
    if (!m) throw new UserError(`${email} isn't in a household`);
    if (!h) throw new UserError("No such household");
    if (m.household === h.id) throw new UserError(`${m.name} is already in ${h.name}`);
    if (this.householdMembers(m.household).length <= 1) throw new UserError(`${m.name} is the last person in ${m.householdName}. Delete that household instead, or add someone to it first.`);
    if (this.householdMembers(h.id).length >= LIMITS.perHousehold) throw new UserError(`A household can have up to ${LIMITS.perHousehold} people`);
    this.sql.exec("UPDATE members SET household = ? WHERE email = ?", h.id, email);
    return { moved: email };
  }

  /** Admin: rename any household. */
  renameHousehold(id, name) {
    if (!this.household(String(id || ""))) throw new UserError("No such household");
    this.sql.exec("UPDATE households SET name = ? WHERE id = ?", cleanName(name, "household name"), id);
    return { renamed: id };
  }

  /** Admin: stop being in a household (making this an admin-only account). Returns the household to wipe if it's now empty. */
  async leave(email) {
    const m = this.member(email);
    if (!m) throw new UserError("You're not in a household");
    this.sql.exec("DELETE FROM terms_log WHERE email = ?", email); // their agreement record goes with them
    this.sql.exec("DELETE FROM members WHERE email = ?", email);
    await this.potForget(email);
    if (this.householdMembers(m.household).length === 0) {
      this.sql.exec("DELETE FROM households WHERE id = ?", m.household);
      return { left: m.household, deleted: m.household };
    }
    return { left: m.household };
  }

  // ---- the "Report a problem" bubble on every page (beta), switched by the admin ----
  reportBubble() { return this.meta("reportBubble") !== "0"; }
  setReportBubble(on) { this.setMeta("reportBubble", on ? "1" : "0"); }

  // ---- a message from the admin to everyone, shown once each -----------------
  notice() { return JSON.parse(this.meta("notice") || "null"); }
  noticeStats() {
    const n = this.notice();
    if (!n) return null;
    return { ...n, seenBy: this.row("SELECT COUNT(*) AS n FROM members WHERE notice_seen >= ?", n.id).n };
  }
  setNotice(byEmail, text) {
    text = String(text || "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) throw new UserError("Please write a message");
    if (text.length > 400) throw new UserError("Please keep it under 400 characters");
    const prev = this.notice();
    const id = Math.max(this.now(), prev ? prev.id + 1 : 0); // always newer, so everyone sees it
    this.setMeta("notice", JSON.stringify({ id, text, at: this.now() }));
    this.sql.exec("UPDATE members SET notice_seen = ? WHERE email = ?", id, byEmail); // you've seen your own
    return this.noticeStats();
  }
  clearNotice() { this.sql.exec("DELETE FROM meta WHERE key = 'notice'"); return null; }
  /** The message, if this person hasn't dismissed it yet. */
  noticeFor(email) {
    const n = this.notice(), m = n && this.row("SELECT notice_seen AS seen FROM members WHERE email = ?", email);
    if (!n || !m || (m.seen || 0) >= n.id) return null;
    return { id: n.id, text: n.text, at: n.at };
  }
  markNotice(email, id) {
    this.sql.exec("UPDATE members SET notice_seen = ? WHERE email = ? AND (notice_seen IS NULL OR notice_seen < ?)", Number(id) || 0, email, Number(id) || 0);
    return { ok: true };
  }

  // ---- recipe feedback ------------------------------------------------------
  noteFeedback(household, kind = "recipe") {
    const now = this.now();
    const problem = kind === "problem"; // ratings are anonymous, so their log entry has no household
    this.sql.exec("INSERT INTO feedback_log (at, household, kind) VALUES (?, ?, ?)", now, problem ? household : "", problem ? "problem" : "recipe");
    this.sql.exec("DELETE FROM feedback_log WHERE at < ?", now - 400 * 86400);
  }
  /** How many ratings have arrived since this admin last opened the Feedback screen. */
  feedbackNew(email) {
    const seen = Number(this.meta(`feedbackSeen:${email}`) || 0), problemsSeen = Number(this.meta(`problemsSeen:${email}`) || 0);
    const count = (since, problem) => (problem
      ? this.row("SELECT COUNT(*) AS n FROM feedback_log f JOIN households h ON h.id = f.household WHERE f.at > ? AND f.kind = 'problem'", since)
      : this.row("SELECT COUNT(*) AS n FROM feedback_log WHERE at > ? AND (kind IS NULL OR kind <> 'problem')", since)).n;
    return { new: count(seen, false), seen, problems: count(problemsSeen, true), problemsSeen };
  }
  markFeedbackSeen(email, kind) { this.setMeta(`${kind === "problems" ? "problemsSeen" : "feedbackSeen"}:${email}`, String(this.now())); return this.feedbackNew(email); }

  allEmails() { return this.rows("SELECT email FROM members ORDER BY email").map((r) => r.email); }
  recordSync(result) { this.setMeta("lastSync", JSON.stringify({ ...result, at: this.now() })); }
}
