// FoodIsHard on Cloudflare: one Worker serves the app, and each household's data lives in
// its own Durable Object, so households can never see each other's plans or lists.
// Sign-in is done by Cloudflare Access in front of the Worker; this file double-checks
// the Access token, then looks the person up in the Directory (who's in which household).
//
// Settings (Worker > Settings > Variables and Secrets, never in the repo):
//   ACCESS_TEAM   e.g. "yourteam.cloudflareaccess.com"
//   ACCESS_AUD    the Access application's "Application Audience (AUD) Tag"
//   ADMINS        your email (comma-separate several). Admins invite new households.
//   DATA_REGION   optional: "eu" (default) or "auto"
// Optional, so invites update the sign-in list automatically:
//   CF_ACCOUNT_ID        your Cloudflare account ID
//   CF_API_TOKEN         secret: an API token allowed to edit Access policies
//   ACCESS_POLICY_NAME   defaults to "FoodIsHard people"
// Older set-ups: HOUSEHOLDS (JSON) is imported into the Directory once, then ignored.
// See CLOUDFLARE.md for the full set-up.

import { DurableObject } from "cloudflare:workers";
import "../../foodishard/app/static/ops.js";
import recipes from "../../foodishard/app/data/recipes.json";
import ingredients from "../../foodishard/app/data/ingredients.json";
import defaults from "../../foodishard/app/data/defaults.json";
import lunches from "../../foodishard/app/data/lunches.json";
import {
  verifyAccessToken, withDefaults, prune, validateImport, MAX_STATE_BYTES, ONS_URL, parseOns,
  parseAdmins, syncAccessPolicy, nightIn, validZone, SPECIAL_SEEDS, rollFind, ukDate,
} from "./logic.js";
/** The phone says what level its pet is: believed, up to here (no faking your way to level 9999). */
const LEVEL_MAX = 100;
import { Directory, POT_MOMENTS, SEEDS } from "./directory.js";
import { battleAct, battleForget, battleTest, rivalOf } from "./battle.js";

export { Directory };

const { applyOp, trimChildren } = globalThis.FoodIsHardOps;
const RECIPE_NAMES = { ...Object.fromEntries(recipes.recipes.map((r) => [r.id, r.name])), _problem: "Problem report" };
const DATA = { "recipes.json": recipes, "ingredients.json": ingredients, "defaults.json": defaults, "lunches.json": lunches };
const POLL_SECONDS = 8; // how often open phones check for changes (keeps well inside the free tier)
const WHO_CACHE_MS = 60_000; // remember who's who for a minute, to halve requests

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  // Only the app's own files may run or load, and no other site can show it inside a frame. A safety net
  // in case typed text ever slips through unescaped. (Inline styles are used throughout, so they're allowed.)
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
};
const withSecurityHeaders = (res) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  return out;
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS },
});
const page = (title, body, status) => new Response(
  `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#222"><h1 style="font-size:1.4rem">${title}</h1>${body}</body>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SECURITY_HEADERS } });

// Where data is stored. "eu" (the default) keeps every household's data, and the directory of
// names and emails, in Cloudflare's EU data centres. Set DATA_REGION to "auto" to let
// Cloudflare choose. Decide before real use: changing it later starts everyone afresh.
const region = (env) => (env.DATA_REGION === "auto" ? "auto" : "eu");
const space = (env, ns) => (region(env) === "eu" ? ns.jurisdiction("eu") : ns);
const stub = (env, ns, name) => { const s = space(env, ns); return s.get(s.idFromName(name)); };
const directory = (env) => stub(env, env.DIRECTORY, "directory");
const household = (env, id) => stub(env, env.HOUSEHOLD, id);

let imported = false;
const whoCache = new Map();
export function forgetWho() { whoCache.clear(); imported = false; }

/** Who is this? Returns {email, household, householdName, name, admin} or a Response explaining the problem. */
async function identify(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) {
    return page("Almost there", "<p>FoodIsHard is deployed, but sign-in isn't set up yet. Add <b>ACCESS_TEAM</b>, <b>ACCESS_AUD</b> and <b>ADMINS</b> in the Worker's settings (see CLOUDFLARE.md).</p>", 503);
  }
  let email;
  try {
    email = await verifyAccessToken(request.headers.get("Cf-Access-Jwt-Assertion"), { teamDomain: env.ACCESS_TEAM, aud: env.ACCESS_AUD });
  } catch (err) {
    return page("Please sign in", `<p>Couldn't confirm who you are (${esc(err.message)}). Reload the page to sign in again.</p>`, 401);
  }
  const admin = parseAdmins(env.ADMINS).includes(email);
  const hit = whoCache.get(email);
  if (hit && Date.now() - hit.at < WHO_CACHE_MS) return { ...hit.who, admin };
  const dir = directory(env);
  try {
    if (!imported) { await dir.importOnce(env.HOUSEHOLDS || ""); imported = true; }
  } catch (err) {
    return page("Set-up problem", `<p>The old HOUSEHOLDS setting has a mistake: ${esc(err.message)}</p>`, 500);
  }
  const m = await dir.whoIs(email);
  if (!m && !admin) return page("Not set up yet", `<p>You're signed in as <b>${esc(email)}</b>, but you haven't been added to a household yet. Ask whoever invited you to add this email in FoodIsHard's Settings.</p>`, 403);
  // An admin who isn't in a household gets the admin dashboard only.
  const who = m ? { email, household: m.household, householdName: m.householdName, name: m.name }
    : { email, household: null, householdName: null, name: email.split("@")[0] };
  whoCache.set(email, { who, at: Date.now() });
  return { ...who, admin };
}

/** After anyone joins or leaves: refresh the Access sign-in list and remember how it went. */
async function syncSignIn(env) {
  const dir = directory(env);
  const result = await syncAccessPolicy(env, await dir.allEmails());
  await dir.recordSync(result);
  return result;
}

async function readBody(request) {
  const text = await request.text();
  if (!text || text.length > MAX_STATE_BYTES) throw new Error("bad length");
  return JSON.parse(text);
}

async function api(request, env, who, url) {
  const path = url.pathname, post = request.method === "POST";
  // Only the app itself may make changes: a page on another site can't send JSON here without the
  // browser asking first (which this Worker never agrees to), and its Origin wouldn't match.
  if (post) {
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "Changes must come from the app itself" }, 403);
    if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Expected JSON" }, 415);
  }
  const dir = directory(env);
  const signInInfo = () => ({ manageSignIn: !!(env.CF_API_TOKEN && env.CF_ACCOUNT_ID) });

  // ---- admin-only accounts have no household data ----
  if (!who.household) {
    if (path === "/api/state" && !post) return json({ adminOnly: true, user: who.name, host: "Cloudflare", region: region(env), poll: POLL_SECONDS });
    if (path === "/api/account" && !post) return json({ me: { email: who.email, name: who.name }, household: null, admin: true, ...signInInfo() });
    if (!path.startsWith("/api/admin")) return json({ error: "This is an admin-only account, so it has no household" }, 400);
  }

  // ---- the household's meal-planning data ----
  if (path === "/api/state" && !post) {
    const res = await household(env, who.household).getState(url.searchParams.get("rev"));
    return json(res.unchanged ? { ...res, poll: POLL_SECONDS } : { ...res, user: who.name, host: "Cloudflare", region: region(env), account: true, poll: POLL_SECONDS, termsNeeded: await dir.termsNeeded(who.email), ...(env.STAGING ? { staging: true } : {}) });
  }
  if (path === "/api/terms/accept" && post) {
    // Someone ticked "I agree to the terms of use". Store which version and when.
    const { version } = await readBody(request);
    if (!/^[\w.-]{1,20}$/.test(String(version || ""))) return json({ error: "Unknown terms version" }, 400);
    const res = await dir.acceptTerms(who.email, String(version));
    return json(res, res.error ? 409 : 200);
  }
  // Changing household data needs the current terms agreed (the app shows the agreement screen when it gets a 428)
  const termsBlock = async () => { const need = await dir.termsNeeded(who.email); return need ? json({ error: "Please agree to the terms of use first", termsNeeded: need }, 428) : null; };
  if (path === "/api/op" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const op = await readBody(request);
    const res = await household(env, who.household).op(op, who.name);
    if (op && op.op === "feedback") await dir.noteFeedback(who.household, op.recipe === "_problem" ? "problem" : "recipe");
    return json({ ...res, user: who.name });
  }
  if (path === "/api/import" && post) return (await termsBlock()) || json({ ...(await household(env, who.household).importState(await readBody(request))), user: who.name });

  // ---- the communal pot: one shared, anonymous pot of soup for everyone ----
  const potFree = async () => !!env.STAGING && who.admin && await dir.potTester(who.email); // only ever an admin, only for themselves, and only on the test version (never the real shared pot)
  if (path === "/api/pot" && !post) return json(await dir.potView(who.email, await potFree()));
  if (path === "/api/pot" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const { k } = await readBody(request);
    if (typeof k !== "string" || !Object.hasOwn(ingredients.items, k)) return json({ error: "That isn't something that can go in the pot" }, 400);
    return json(await dir.potAdd(who.email, k, await potFree()));
  }
  if (path === "/api/pot/plot" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const { act, seed } = await readBody(request);
    if (!["plant", "water", "harvest"].includes(act)) return json({ error: "Unknown" }, 400);
    return json(await dir.potPlot(who.email, act, typeof seed === "string" ? seed : "", await potFree()));
  }
  if (path === "/api/pot/tin" && post) { // tip a found seed into the pot
    const blocked = await termsBlock(); if (blocked) return blocked;
    const { seed, act = "tip", out } = await readBody(request);
    if (typeof seed !== "string" || !Object.hasOwn(SPECIAL_SEEDS, seed) || !["tip", "swap", "toss"].includes(act) || (act === "swap" && (typeof out !== "string" || !Object.hasOwn(SPECIAL_SEEDS, out)))) return json({ error: "Unknown" }, 400);
    if (act === "tip") return json(await dir.potDiscard(who.email, seed, await potFree())); // a seed from the tin, into the pot
    return json(await dir.tinResolve(who.email, seed, act === "swap" ? out : null, await potFree())); // a find that didn't fit: swap it in, or toss it in the pot
  }
  if (path === "/api/pot/quest" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const { act, cls = "", level = 1 } = await readBody(request);
    if (!["start", "collect"].includes(act) || !["", "knight", "wizard", "bard", "ranger"].includes(cls) || !Number.isInteger(level) || level < 1 || level > 9999) return json({ error: "Unknown" }, 400);
    return json(await dir.potQuest(who.email, act, { level: Math.min(level, LEVEL_MAX), cls, free: await potFree() }));
  }
  if (path === "/api/pot/pet" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const { kind, why = "plain", cls = "", level = 1, tz } = await readBody(request);
    if (!["potato", "carrot", "beetroot", "parsnip", "radish", "strawberry", "apple", "banana", "pear", "orange"].includes(kind)) return json({ error: "Unknown" }, 400);
    if (!POT_MOMENTS.includes(why) || !["", "knight", "wizard", "bard", "ranger"].includes(cls) || !Number.isInteger(level) || level < 1 || level > 9999) return json({ error: "Unknown" }, 400);
    const zone = typeof tz === "string" && validZone(tz) ? tz : request.cf && request.cf.timezone; // the phone's own clock, so it matches what the pet shows (a VPN won't confuse it)
    return json(await dir.potPet(who.email, kind, { free: await potFree(), why, night: nightIn(zone), cls, level: Math.min(level, LEVEL_MAX) }));
  }

  // ---- a small extra between household members (kept in the household's own data) ----
  if (path === "/api/battle" && post) {
    const blocked = await termsBlock(); if (blocked) return blocked;
    const body = await readBody(request);
    if (!body || !["card", "challenge", "answer", "cancel", "redo", "assign"].includes(body.act)) return json({ error: "Unknown" }, 400);
    const members = (await dir.householdMembers(who.household)).map((m) => m.name);
    try { return json({ ...(await household(env, who.household).battle(body.act, body, who.name, members, ukDate(Date.now()), !!env.STAGING && who.admin)), user: who.name }); }
    catch (err) { return json({ error: String(err.message || err).slice(0, 100) }, 409); }
  }

  if (path === "/api/admin/battle-test" && post) { // the test version only: battle a pretend rival on one phone
    if (!env.STAGING || !who.admin) return json({ error: "Not here" }, 404);
    const body = await readBody(request);
    const members = (await dir.householdMembers(who.household)).map((m) => m.name);
    try { return json({ ...(await household(env, who.household).battleTest(body.act, body, who.name, members, ukDate(Date.now()))), user: who.name }); }
    catch (err) { return json({ error: String(err.message || err).slice(0, 100) }, 409); }
  }

  // ---- a message from the admin, shown once ----
  if (path === "/api/notice" && !post) return json({ notice: await dir.noticeFor(who.email), reportBubble: await dir.reportBubble() });
  if (path === "/api/notice/seen" && post) { const { id } = await readBody(request); return json(await dir.markNotice(who.email, id)); }

  // ---- your household's members ----
  if (path === "/api/account" && !post) return json({ ...(await dir.account(who.email)), admin: who.admin, ...signInInfo() });
  if (path === "/api/account/invite" && post) {
    const body = await readBody(request);
    const acct = await dir.invite(who.email, body);
    whoCache.clear();
    const signIn = await syncSignIn(env);
    return json({ ...acct, admin: who.admin, ...signInInfo(), signIn, invited: String(body.email).trim().toLowerCase() });
  }
  if (path === "/api/account/remove" && post) {
    const { email } = await readBody(request);
    await dir.remove(who.email, email, { admin: who.admin });
    whoCache.clear();
    const signIn = await syncSignIn(env);
    let acct = {};
    try { acct = await dir.account(who.email); } catch { /* removed themselves */ }
    return json({ ...acct, admin: who.admin, ...signInInfo(), signIn });
  }
  if (path === "/api/account/delete" && post) {
    // Delete my account: leave the household (deleting it, and all its data, if I'm the last one),
    // take my name off the household's ticks and notes, and drop my email from the sign-in list.
    const res = await dir.leave(who.email);
    if (res.deleted) await household(env, res.deleted).wipe();
    else {
      const others = (await dir.householdMembers(res.left)).map((m) => m.name);
      if (!others.includes(who.name)) await household(env, res.left).forgetPerson(who.name);
    }
    whoCache.clear();
    const signIn = await syncSignIn(env);
    return json({ deleted: true, householdDeleted: !!res.deleted, stillAdmin: who.admin, signIn });
  }
  if (path === "/api/account/link" && post) return json({ ...(await dir.link(who.email, await readBody(request))), admin: who.admin, ...signInInfo() });
  if (path === "/api/account/rename" && post) {
    const acct = await dir.rename(who.email, await readBody(request));
    whoCache.clear();
    return json({ ...acct, admin: who.admin, ...signInInfo() });
  }

  // ---- admins ----
  if (path.startsWith("/api/admin")) {
    if (!who.admin) return json({ error: "Only admins can do that" }, 403);
    if (path === "/api/admin" && !post) return json({ ...(await dir.overview()), ...signInInfo(), feedback: await dir.feedbackNew(who.email), potTest: await dir.potTester(who.email) });
    if (path === "/api/admin/pot-sandbox" && post) { // testing tools, on the test version only
      if (!env.STAGING) return json({ error: "Only on the test version" }, 403);
      const { act } = await readBody(request);
      if (typeof act !== "string" || !(["grow", "clearPlot", "emptyPot", "forgetMe", "questBack", "questReset", "emptyTin"].includes(act) || /^(give|find):[a-z]+$/.test(act))) return json({ error: "Unknown" }, 400);
      return json(await dir.potSandbox(who.email, act));
    }
    if (path === "/api/admin/pet-reset" && post) return json(await dir.petReset()); // everyone's pets back to the start (live too: it's for releases)
    if (path === "/api/admin/pot-odds" && post) {
      if (!env.STAGING) return json({ error: "Only on the test version" }, 403); // sandbox tools: never on the live app // what a thousand quests would bring back, for a level and class
      const { level = 10, cls = "" } = await readBody(request), tally = {};
      for (let i = 0; i < 1000; i++) for (const s of rollFind({ level: +level || 10, cls, ordinary: Object.keys(SEEDS) })) { const t = SPECIAL_SEEDS[s] ? SPECIAL_SEEDS[s].tier : "ordinary"; tally[t] = (tally[t] || 0) + 1; }
      return json({ level: +level || 10, cls, quests: 1000, tally });
    }
    if (path === "/api/admin/pot-test" && post) {
      if (!env.STAGING) return json({ error: "Only on the test version" }, 403); // sandbox tools: never on the live app
      const { on } = await readBody(request);
      await dir.setPotTester(who.email, on === true);
      return json({ ...(await dir.overview()), ...signInInfo(), potTest: on === true });
    }
    if (path === "/api/admin/feedback" && !post) {
      // Collect every household's recipe ratings. Fine at this size (45 people at most).
      const { households } = await dir.overview();
      const lists = await Promise.all(households.map((h) => household(env, h.id).feedbackList()));
      const items = [], rated = new Set();
      households.forEach((h, i) => {
        for (const [recipe, list] of Object.entries(lists[i] || {})) {
          if (!Array.isArray(list)) continue; // one household's odd data shouldn't break the screen
          for (const f of list) {
            if (!f || typeof f !== "object") continue;
            // Recipe ratings are anonymous: no name or household leaves the household. Problem reports keep
            // them, so the admin can follow up on a bug.
            const problem = recipe === "_problem";
            if (!problem) rated.add(h.id);
            items.push({ household: problem ? h.name : "", recipe, recipeName: RECIPE_NAMES[recipe] || recipe, rating: String(f.rating || ""),
              tags: Array.isArray(f.tags) ? f.tags.map(String) : [], note: String(f.note || ""), at: problem ? Number(f.at) || 0 : Math.floor((Number(f.at) || 0) / 86400) * 86400, by: problem ? String(f.by || "") : "", // ratings: the day only
              ...(problem ? { ref: `${h.id}:${Number(f.at) || 0}` } : {}) });
          }
        }
      });
      items.sort((a, b) => b.at - a.at);
      return json({ items: items.slice(0, 3000), households: rated.size, ...(await dir.feedbackNew(who.email)) });
    }
    if (path === "/api/admin/terms/ask" && post) {
      // "The terms have changed": everyone is asked to agree again on their next visit, with this list of changes
      const { changes } = await readBody(request);
      const list = (Array.isArray(changes) ? changes : []).map((c) => String(c).trim()).filter(Boolean);
      if (!list.length || list.length > 20 || list.some((c) => c.length > 300)) return json({ error: "Add up to 20 changes, each under 300 characters" }, 400);
      await dir.askTerms(list);
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/problem/delete" && post) {
      // Remove one problem report (e.g. a test). ref = "<household id>:<time it was sent>".
      const { ref } = await readBody(request);
      const m = /^([\w-]{1,80}):(\d{1,12})$/.exec(String(ref || ""));
      const { households } = await dir.overview();
      if (!m || !households.some((h) => h.id === m[1])) return json({ error: "not found" }, 404);
      return json(await household(env, m[1]).deleteProblem(Number(m[2])));
    }
    if (path === "/api/admin/notice" && post) {
      const { text } = await readBody(request);
      await dir.setNotice(who.email, text);
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/bubble" && post) {
      const { on } = await readBody(request);
      await dir.setReportBubble(on === true);
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/notice/clear" && post) {
      await dir.clearNotice();
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/feedback/seen" && post) { const { kind } = await readBody(request); return json(await dir.markFeedbackSeen(who.email, kind)); }
    if (path === "/api/admin/household" && post) {
      const created = await dir.createHousehold(who.email, await readBody(request));
      whoCache.clear();
      const signIn = await syncSignIn(env);
      return json({ ...(await dir.overview()), ...signInInfo(), signIn, created: created.id });
    }
    if (path === "/api/admin/delete-household" && post) {
      const { id } = await readBody(request);
      await dir.deleteHousehold(who.email, String(id || ""));
      await household(env, String(id)).wipe();
      whoCache.clear();
      const signIn = await syncSignIn(env);
      return json({ ...(await dir.overview()), ...signInInfo(), signIn });
    }
    const changed = async (extra = {}) => {
      whoCache.clear();
      const signIn = await syncSignIn(env);
      return json({ ...(await dir.overview()), ...signInInfo(), signIn, ...extra });
    };
    if (path === "/api/admin/member" && post) {
      await dir.addMember(who.email, await readBody(request));
      return changed();
    }
    if (path === "/api/admin/move" && post) {
      const { email, household: to } = await readBody(request);
      await dir.moveMember(email, to);
      whoCache.clear();
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/rename-household" && post) {
      const { id, name } = await readBody(request);
      await dir.renameHousehold(id, name);
      whoCache.clear();
      return json({ ...(await dir.overview()), ...signInInfo() });
    }
    if (path === "/api/admin/remove" && post) {
      const { email } = await readBody(request);
      await dir.remove(who.email, email, { admin: true });
      return changed();
    }
    if (path === "/api/admin/leave" && post) {
      const res = await dir.leave(who.email);
      if (res.deleted) await household(env, res.deleted).wipe();
      return changed();
    }
    if (path === "/api/admin/sync" && post) {
      const signIn = await syncSignIn(env);
      return json({ ...(await dir.overview()), ...signInInfo(), signIn });
    }
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/health") return json({ ok: true });

    const who = await identify(request, env);
    if (who instanceof Response) return who;

    const name = path.split("/").pop();
    if (path.startsWith("/data/") && DATA[name]) {
      return new Response(JSON.stringify(DATA[name]), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache", ...SECURITY_HEADERS } });
    }

    if (path.startsWith("/api/")) {
      try {
        return await api(request, env, who, url);
      } catch (err) {
        return json({ error: String(err.message || err).replace(/^Error: /, "") }, 400);
      }
    }

    // The admin sandbox's screen code is for the test version only: the live app gets an empty file (its tools are refused there too).
    if (path === "/sandbox.js" && !env.STAGING) return withSecurityHeaders(new Response("/* test version only */\n", { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } }));
    // Static files (the app itself). Unknown paths fall back to the app shell.
    let asset = await env.ASSETS.fetch(request);
    if (asset.status === 404) asset = await env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
    return withSecurityHeaders(asset);
  },

  /** Weekly: fetch the ONS food price index once and share it with every household; tidy the sign-in list. */
  async scheduled(event, env) {
    const base = ingredients.prices_base_period || "2026 OCT";
    let info;
    try {
      const res = await fetch(ONS_URL, { headers: { "User-Agent": "FoodIsHard (home meal planner)" } });
      if (!res.ok) throw new Error(`ONS ${res.status}`);
      info = { ...parseOns(await res.json(), base), base, error: null };
    } catch (err) {
      info = { error: String(err.message || err).slice(0, 200) };
    }
    info.checked = Math.floor(Date.now() / 1000);
    const dir = directory(env);
    await dir.importOnce(env.HOUSEHOLDS || "");
    const { households } = await dir.overview();
    for (const h of households) await household(env, h.id).setInflation(info);
    if (env.CF_API_TOKEN && env.CF_ACCOUNT_ID) await syncSignIn(env);
  },
};

/** One household's data. Cloudflare runs one copy of this per household, one request at a time. */
export class Household extends DurableObject {
  async load() {
    if (!this.state) {
      this.state = withDefaults(await this.ctx.storage.get("state"), { ...defaults, rev: 0 });
      if (this.state.settings) trimChildren(this.state.settings); // older data with exact birth dates: trimmed when loaded (saved on the next change)
    }
    return this.state;
  }
  async save() {
    prune(this.state);
    await this.ctx.storage.put("state", this.state);
  }
  async getState(rev) {
    const state = await this.load();
    if (rev != null && String(state.rev) === String(rev)) return { unchanged: true, rev: state.rev };
    return { state };
  }
  async op(op, user) {
    const state = await this.load();
    const before = structuredClone(state);
    try {
      applyOp(state, op, user);
      if (JSON.stringify(state).length > MAX_STATE_BYTES) throw new Error("household data is too big");
      await this.save();
    } catch (err) {
      this.state = before;
      throw err;
    }
    return { state };
  }
  async battle(act, body, user, members, today, testing = false) {
    const state = await this.load();
    if (testing) members = [...members, rivalOf(state)]; // the test version's pretend opponent stays
    const before = structuredClone(state);
    try { battleAct(state, act, body, user, today, members); await this.save(); }
    catch (err) { this.state = before; throw err; }
    return { state };
  }
  async battleTest(act, body, user, members, today) {
    const state = await this.load();
    const before = structuredClone(state);
    try { battleTest(state, act, body, user, today, members); await this.save(); }
    catch (err) { this.state = before; throw err; }
    return { state };
  }
  async importState(doc) {
    const incoming = validateImport(doc);
    const current = await this.load();
    const state = withDefaults(structuredClone(incoming), { ...defaults, rev: 0 });
    state.rev = Math.max(current.rev || 0, state.rev || 0) + 1; // phones always see it as new
    if (state.settings) trimChildren(state.settings); // a backup from before 0.11.43 may hold exact birth dates
    this.state = state;
    await this.save();
    return { state };
  }
  async setInflation(info) {
    const state = await this.load();
    if (state.settings.inflation === false) return;
    state.inflation = info.error ? { ...(state.inflation || {}), checked: info.checked, error: info.error } : { ...info };
    state.rev = (state.rev || 0) + 1;
    await this.save();
  }
  /** Recipe ratings and notes, for the admin's Feedback screen. */
  async feedbackList() {
    const state = await this.load();
    return state.feedback || {};
  }
  /** The admin deleted a problem report. Removes the first one sent at that time. */
  async deleteProblem(at) {
    const state = await this.load(), list = state.feedback && state.feedback._problem;
    const i = Array.isArray(list) ? list.findIndex((f) => f && Number(f.at) === at) : -1;
    if (i < 0) return { ok: false };
    list.splice(i, 1);
    if (!list.length) delete state.feedback._problem;
    state.rev = (state.rev || 0) + 1;
    await this.save();
    return { ok: true };
  }
  /** Someone deleted their account: replace their name on ticks, items and notes. */
  async forgetPerson(name) {
    const state = await this.load();
    const walk = (o) => {
      if (!o || typeof o !== "object") return;
      if (o.by === name) o.by = "a former member";
      Object.values(o).forEach(walk);
    };
    walk(state);
    battleForget(state, name);
    state.rev = (state.rev || 0) + 1;
    await this.save();
    return { ok: true };
  }
  /** Called when an admin deletes a household: removes all its data. */
  async wipe() {
    await this.ctx.storage.deleteAll();
    this.state = null;
    return { wiped: true };
  }
}
