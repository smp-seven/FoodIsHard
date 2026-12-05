// Tests for the Cloudflare version, run with plain Node (no Cloudflare account needed):
//   node --no-warnings cloudflare/test.mjs
// A small loader stands in for the Workers runtime ("cloudflare:workers", JSON modules),
// fake Durable Objects keep data in memory (the Directory uses Node's built-in SQLite),
// and a fake Cloudflare API stands in for the Access policy.
import { register } from "node:module";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";

register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "cloudflare:workers") return { url: "fake:cloudflare-workers", shortCircuit: true };
  return next(spec, ctx);
}
export async function load(url, ctx, next) {
  if (url === "fake:cloudflare-workers") return { format: "module", shortCircuit: true, source: "export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }" };
  if (url.endsWith(".json")) {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(new URL(url), "utf8");
    return { format: "module", shortCircuit: true, source: "export default " + text };
  }
  return next(url, ctx);
}`));

const worker = await import("./src/index.js");
const logic = await import("./src/logic.js");
const battle = await import("./src/battle.js");
const { LIMITS } = await import("./src/directory.js");
const { Household, Directory } = worker;

// ---- fake Access: our own RSA key pair standing in for Cloudflare's -------------------
const TEAM = "test-team.cloudflareaccess.com", AUD = "aud-123";
const keyPair = () => crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pair = await keyPair();
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256" };
const b64u = (buf) => Buffer.from(buf).toString("base64url");
async function token(claims, { kid = "k1", key = pair.privateKey } = {}) {
  const h = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const p = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: now + 3600, iat: now, ...claims }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(sig)}`;
}

// ---- fake Cloudflare API (one reusable Access policy) and ONS --------------------------
const policy = {
  id: "pol-1", name: "FoodIsHard people", decision: "allow", created_at: "x", reusable: true,
  include: [{ email: { email: "admin@example.com" } }, { github_organization: { name: "keep-me" } }], exclude: [], require: [], session_duration: "730h",
};
let apiCalls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (url.includes("ons.gov.uk")) return new Response(JSON.stringify({ months: [{ date: "2026 OCT", value: "200" }, { date: "2026 NOV", value: "203" }] }));
  if (url.startsWith("https://api.cloudflare.com/client/v4/accounts/acc-1/access/policies")) {
    apiCalls.push({ method: init.method || "GET", url });
    assert.equal(init.headers.Authorization, "Bearer tok-1");
    if ((init.method || "GET") === "GET") return new Response(JSON.stringify({ success: true, result: [{ id: "other", name: "Something else", include: [] }, structuredClone(policy)] }));
    if (init.method === "PUT" && url.endsWith("/pol-1")) {
      const body = JSON.parse(init.body);
      assert.ok(!("id" in body) && !("created_at" in body), "read-only fields removed");
      Object.assign(policy, body);
      return new Response(JSON.stringify({ success: true, result: policy }));
    }
  }
  return new Response("nope", { status: 404 });
};
const policyEmails = () => policy.include.filter((r) => r.email).map((r) => r.email.email).sort();

// ---- fake Durable Objects and static assets ----------------------------------------
function sqlStorage() {
  const db = new DatabaseSync(":memory:");
  return {
    exec(q, ...args) {
      const stmt = db.prepare(q);
      const rows = /^\s*select|\breturning\b/i.test(q) ? stmt.all(...args).map((r) => ({ ...r })) : (stmt.run(...args), []); // like Cloudflare: SELECT and RETURNING give rows
      return { toArray: () => rows, one: () => rows[0] };
    },
  };
}
const jurisdictions = [];
function namespace(Cls, env) {
  const objects = new Map();
  return {
    idFromName: (n) => n,
    jurisdiction(j) { jurisdictions.push(j); return this; },
    get(id) {
      if (!objects.has(id)) {
        const store = new Map();
        const ctx = { storage: {
          get: async (k) => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); },
          deleteAll: async () => store.clear(), sql: sqlStorage(), _store: store,
        } };
        const obj = new Cls(ctx, env);
        // most tests act as people who joined before terms agreements began; the terms test opts in with ASK_NEW_JOINERS
        if (Cls === Directory && !env.ASK_NEW_JOINERS) obj.setMeta("termsFrom", "99999999999");
        objects.set(id, obj);
      }
      return objects.get(id);
    },
    objects,
  };
}
function makeEnv(extra = {}) {
  const env = {
    ACCESS_TEAM: TEAM, ACCESS_AUD: AUD, ADMINS: "Admin@example.com",
    ASSETS: { fetch: async (req) => (["/index.html", "/core.js"].includes(new URL(req.url).pathname) ? new Response("asset " + new URL(req.url).pathname) : new Response("", { status: 404 })) },
    ...extra,
  };
  env.HOUSEHOLD = namespace(Household, env);
  env.DIRECTORY = namespace(Directory, env);
  worker.forgetWho();
  return env;
}
let env = makeEnv({
  HOUSEHOLDS: JSON.stringify({ smiths: { "alex@example.com": "Alex", "Sam@Example.com": "Sam" }, patels: { "priya@example.com": "Priya" } }),
});

const call = async (path, { email, method, body, tok, e = env, extraHeaders = {} } = {}) => {
  const headers = body ? { "Content-Type": "application/json", ...extraHeaders } : { ...extraHeaders };
  if (tok !== undefined) headers["Cf-Access-Jwt-Assertion"] = tok;
  else if (email) headers["Cf-Access-Jwt-Assertion"] = await token({ email });
  const res = await worker.default.fetch(new Request("https://foodishard.example.workers.dev" + path, { method: method || (body ? "POST" : "GET"), headers, body: body && JSON.stringify(body) }), e);
  const type = res.headers.get("Content-Type") || "";
  return { status: res.status, body: type.includes("json") ? await res.json() : await res.text() };
};
const state = async (email) => (await call("/api/state", { email })).body.state;

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok -", name); };

// ---------------------------------------------------------------- sign-in
await test("health check needs no sign-in", async () => {
  assert.equal((await call("/api/health")).status, 200);
});
await test("no token: asked to sign in, nothing served", async () => {
  for (const p of ["/api/state", "/", "/data/recipes.json", "/api/account", "/api/admin"]) assert.equal((await call(p)).status, 401, p);
});
await test("forged, expired and wrong-app tokens are refused", async () => {
  const other = await keyPair();
  assert.equal((await call("/api/state", { tok: await token({ email: "alex@example.com" }, { key: other.privateKey }) })).status, 401);
  assert.equal((await call("/api/state", { tok: await token({ email: "alex@example.com", exp: 1 }) })).status, 401);
  assert.equal((await call("/api/state", { tok: await token({ email: "alex@example.com", aud: ["someone-else"] }) })).status, 401);
  assert.equal((await call("/api/state", { tok: await token({ email: "admin@example.com", iss: "https://evil.cloudflareaccess.com" }) })).status, 401);
  assert.equal((await call("/api/state", { tok: "garbage" })).status, 401);
});
await test("missing settings: explains set-up instead of serving", async () => {
  const r = await worker.default.fetch(new Request("https://x.workers.dev/"), { ...env, ACCESS_AUD: "" });
  assert.equal(r.status, 503);
});
await test("signed in but not in a household: polite 403", async () => {
  const r = await call("/api/state", { email: "stranger@example.com" });
  assert.equal(r.status, 403); assert.match(r.body, /haven't been added to a household/);
});

// ---------------------------------------------------------------- households & data
await test("old HOUSEHOLDS setting is imported once; app files served to members", async () => {
  assert.equal((await call("/", { email: "alex@example.com" })).body, "asset /index.html");
  const recipes = (await call("/data/recipes.json", { email: "sam@example.com" })).body;
  assert.ok(recipes.recipes.length >= 45 && recipes.themes.length >= 20);
});
await test("new household starts from defaults; names and host come through", async () => {
  const r = await call("/api/state", { email: "alex@example.com" });
  assert.equal(r.body.user, "Alex"); assert.equal(r.body.poll, 8); assert.equal(r.body.host, "Cloudflare");
  assert.equal(r.body.state.rev, 0);
  assert.equal(r.body.region, "eu");
  assert.ok(jurisdictions.length > 0 && jurisdictions.every((j) => j === "eu"), "data kept in the EU");
});
await test("ops are shared within a household (email case ignored)", async () => {
  await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { dislikes: "olives" } } });
  await call("/api/op", { email: "sam@example.com", body: { op: "check", week: "2026-11-09", key: "rice", field: "done", value: true } });
  const s = await state("SAM@example.com");
  assert.equal(s.settings.dislikes, "olives"); assert.equal(s.checks["2026-11-09"].rice.by, "Sam");
});
await test("terms of use: new joiners must agree before changing anything; the admin can ask everyone again", async () => {
  const e = makeEnv({ ASK_NEW_JOINERS: "1", HOUSEHOLDS: JSON.stringify({ smiths: { "alex@example.com": "Alex" } }) });
  const c = (path, o = {}) => call(path, { ...o, e });
  const need = (await c("/api/state", { email: "alex@example.com" })).body.termsNeeded;
  assert.ok(need && need.version); assert.deepEqual(need.changes, []);
  // the server refuses changes until they've agreed
  assert.equal((await c("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { dislikes: "olives" } } })).status, 428);
  assert.equal((await c("/api/import", { email: "alex@example.com", body: {} })).status, 428);
  assert.equal((await c("/api/terms/accept", { email: "alex@example.com", body: { version: "bad version!" } })).status, 400);
  assert.equal((await c("/api/terms/accept", { email: "alex@example.com", body: { version: "1999-01-01" } })).status, 409);
  assert.equal((await c("/api/terms/accept", { email: "alex@example.com", body: { version: need.version } })).body.termsNeeded, null);
  assert.equal((await c("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { dislikes: "olives" } } })).status, 200);
  // members don't see each other's agreement dates
  assert.ok((await c("/api/account", { email: "alex@example.com" })).body.household.members.every((m) => !("termsVersion" in m) && !("termsAt" in m)));
  // only the admin can ask, and it needs a list of changes
  assert.equal((await c("/api/admin/terms/ask", { email: "alex@example.com", body: { changes: ["x"] } })).status, 403);
  assert.equal((await c("/api/admin/terms/ask", { email: "admin@example.com", body: { changes: [] } })).status, 400);
  assert.equal((await c("/api/admin/terms/ask", { email: "admin@example.com", body: { changes: ["Added a section about little ones"] } })).body.terms.agreed, 0);
  const again = (await c("/api/state", { email: "alex@example.com" })).body.termsNeeded;
  assert.deepEqual(again.changes, ["Added a section about little ones"]); assert.notEqual(again.version, need.version);
  assert.equal((await c("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { dislikes: "x" } } })).status, 428);
  await c("/api/terms/accept", { email: "alex@example.com", body: { version: again.version } });
  const m = (await c("/api/admin", { email: "admin@example.com" })).body.households.flatMap((h) => h.members).find((x) => x.email === "alex@example.com");
  assert.equal(m.termsVersion, again.version); assert.ok(m.termsAt);
});
await test("a quick lunch on a day is checked before it's saved", async () => {
  const day = (lunch) => call("/api/op", { email: "alex@example.com", body: { op: "day", week: "2026-11-16", i: 2, day: { recipe: null, status: "cook", lunch } } });
  assert.equal((await day({ t: "wrap", main: "halloumi", with: ["spinach"], n: 1 })).status, 200);
  assert.equal((await day({ t: "wrap", main: "halloumi", n: 5 })).status, 400);
  assert.equal((await day({ t: "wrap", main: "halloumi", with: ["a", "b", "c", "d"] })).status, 400);
  assert.equal((await day({ t: "wrap", main: "halloumi", sneaky: true })).status, 400);
  assert.equal((await day(null)).status, 200);
});
await test("exact birth dates are trimmed by the server, whatever sends them", async () => {
  await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { children: [{ id: "c1", name: "", born: "2026-01-24", due: "2026-02-13", stage: "smooth", portion: 0.25 }] } } });
  assert.deepEqual((await state("alex@example.com")).settings.children[0], { id: "c1", name: "", born: "2026-01", stage: "smooth", portion: 0.25, early: 3 });
  await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { children: [] } } });
});
await test("a household cooks for at most 10 grown-ups and 10 little ones", async () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, portion: 1 }));
  assert.equal((await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { people: many(10) } } })).status, 200);
  assert.equal((await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { people: many(11) } } })).status, 400);
  assert.equal((await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { children: many(11) } } })).status, 400);
  assert.equal((await state("alex@example.com")).settings.people.length, 10);
  await call("/api/op", { email: "alex@example.com", body: { op: "settings", patch: { people: many(2) } } });
});
await test("households can't see each other's data", async () => {
  const p = await state("priya@example.com");
  assert.equal(p.settings.dislikes, ""); assert.deepEqual(p.checks, {});
});
await test("bad ops are rejected and don't corrupt state", async () => {
  assert.equal((await call("/api/op", { email: "alex@example.com", body: { op: "explode" } })).status, 400);
  assert.equal((await state("alex@example.com")).settings.dislikes, "olives");
});
await test("unchanged rev returns a tiny reply", async () => {
  const rev = (await state("alex@example.com")).rev;
  assert.equal((await call(`/api/state?rev=${rev}`, { email: "alex@example.com" })).body.unchanged, true);
});

// ---------------------------------------------------------------- admin gets a household
await test("an admin with no household gets the dashboard only", async () => {
  const r = await call("/api/account", { email: "admin@example.com" });
  assert.equal(r.status, 200); assert.equal(r.body.admin, true); assert.equal(r.body.household, null);
  assert.equal(r.body.manageSignIn, false);
  const st = await call("/api/state", { email: "admin@example.com" });
  assert.equal(st.body.adminOnly, true); assert.ok(!st.body.state);
  assert.equal((await call("/api/op", { email: "admin@example.com", body: { op: "settings", patch: {} } })).status, 400);
  assert.equal((await call("/api/account/invite", { email: "admin@example.com", body: { email: "z@example.com", name: "Z" } })).status, 400);
  assert.equal((await call("/api/admin", { email: "admin@example.com" })).status, 200);
});
await test("last active is recorded, at most hourly", async () => {
  const before = (await call("/api/admin", { email: "admin@example.com" })).body.households.flatMap((h) => h.members).find((m) => m.email === "alex@example.com");
  assert.ok(before.lastSeen > 0, "alex has used the app");
  const dir = env.DIRECTORY.get("directory");
  dir.sql.exec("UPDATE members SET last_seen = 100 WHERE email = ?", "alex@example.com");
  worker.forgetWho();
  await call("/api/state", { email: "alex@example.com" });
  const after = dir.rows("SELECT last_seen FROM members WHERE email = ?", "alex@example.com")[0].last_seen;
  assert.ok(after > 100, "old timestamp refreshed");
  dir.sql.exec("UPDATE members SET last_seen = ? WHERE email = ?", after - 60, "alex@example.com");
  worker.forgetWho();
  await call("/api/state", { email: "alex@example.com" });
  assert.equal(dir.rows("SELECT last_seen FROM members WHERE email = ?", "alex@example.com")[0].last_seen, after - 60, "not rewritten within the hour");
  const never = (await call("/api/admin", { email: "admin@example.com" })).body.households.flatMap((h) => h.members).find((m) => m.email === "sam@example.com");
  assert.ok(never.lastSeen > 0);
});
await test("non-admins can't use admin endpoints", async () => {
  assert.equal((await call("/api/admin", { email: "alex@example.com" })).status, 403);
  assert.equal((await call("/api/admin/household", { email: "alex@example.com", body: { householdName: "X", email: "x@y.zz", name: "X" } })).status, 403);
  assert.equal((await call("/api/admin/delete-household", { email: "alex@example.com", body: { id: "patels" } })).status, 403);
  assert.equal((await call("/api/account", { email: "alex@example.com" })).body.admin, false);
});

// ---------------------------------------------------------------- invites (no API token: manual)
await test("without an API token, invites still work and say sign-in is manual", async () => {
  const r = await call("/api/account/invite", { email: "priya@example.com", body: { email: "Dev@Example.com ", name: "Dev" } });
  assert.equal(r.status, 200); assert.equal(r.body.signIn.manual, true); assert.equal(r.body.invited, "dev@example.com");
  assert.equal(r.body.household.members.length, 2);
  const s = await call("/api/state", { email: "dev@example.com" });
  assert.equal(s.status, 200); assert.equal(s.body.user, "Dev");
});

// ---------------------------------------------------------------- invites with automatic sign-in list
env = makeEnv({ CF_ACCOUNT_ID: "acc-1", CF_API_TOKEN: "tok-1" });
await test("admin invites a new household; sign-in list updated, other rules kept", async () => {
  apiCalls = [];
  const r = await call("/api/admin/household", { email: "admin@example.com", body: { householdName: "The Joneses", email: "jo@example.com", name: "Jo" } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.signIn.ok, true);
  assert.deepEqual(policyEmails(), ["admin@example.com", "jo@example.com"]);
  assert.ok(policy.include.some((x) => x.github_organization), "non-email rule kept");
  assert.equal(policy.session_duration, "730h");
  assert.equal(r.body.households.length, 1);
  await call("/api/admin/household", { email: "admin@example.com", body: { householdName: "The Browns", email: "bob@example.com", name: "Bob" } });
  assert.equal((await call("/api/state", { email: "jo@example.com" })).status, 200);
});
await test("a member invites their partner, who can then sign in to the same household", async () => {
  await call("/api/op", { email: "jo@example.com", body: { op: "settings", patch: { dislikes: "mushrooms" } } });
  const r = await call("/api/account/invite", { email: "jo@example.com", body: { email: "chris@example.com", name: "Chris" } });
  assert.equal(r.status, 200); assert.equal(r.body.signIn.ok, true);
  assert.deepEqual(policyEmails(), ["admin@example.com", "bob@example.com", "chris@example.com", "jo@example.com"]);
  assert.equal((await state("chris@example.com")).settings.dislikes, "mushrooms");
});
await test("accounts can be linked to a grown-up in their own household only, one account each", async () => {
  let r = await call("/api/account/link", { email: "jo@example.com", body: { email: "jo@example.com", person: "p0" } });
  assert.equal(r.status, 200); assert.equal(r.body.household.members.find((m) => m.email === "jo@example.com").person, "p0");
  r = await call("/api/account/link", { email: "jo@example.com", body: { email: "chris@example.com", person: "p0" } }); // moves the link
  const ms = r.body.household.members;
  assert.equal(ms.find((m) => m.email === "chris@example.com").person, "p0"); assert.equal(ms.find((m) => m.email === "jo@example.com").person, null);
  assert.equal((await call("/api/account/link", { email: "jo@example.com", body: { email: "bob@example.com", person: "p1" } })).status, 400); // another household
  assert.equal((await call("/api/account/link", { email: "jo@example.com", body: { email: "chris@example.com", person: "<b>" } })).status, 400);
  r = await call("/api/account/link", { email: "jo@example.com", body: { email: "chris@example.com", person: null } });
  assert.equal(r.body.household.members.find((m) => m.email === "chris@example.com").person, null);
});
await test("nobody can invite themselves into someone else's household", async () => {
  // a body naming another household is ignored: invites always go to your own
  const browns = (await call("/api/account", { email: "bob@example.com" })).body.household.id;
  const r = await call("/api/account/invite", { email: "jo@example.com", body: { email: "pat@example.com", name: "Pat", household: browns } });
  assert.equal(r.status, 200);
  const pat = await call("/api/account", { email: "pat@example.com" });
  assert.equal(pat.body.household.id, r.body.household.id);
  assert.notEqual(pat.body.household.id, browns);
  // and someone already in a household can't be pulled into another
  const again = await call("/api/account/invite", { email: "bob@example.com", body: { email: "jo@example.com", name: "Jo" } });
  assert.equal(again.status, 400); assert.match(again.body.error, /already in another household/);
});
await test("bad invites are refused", async () => {
  assert.match((await call("/api/account/invite", { email: "jo@example.com", body: { email: "not-an-email", name: "X" } })).body.error, /email/);
  assert.match((await call("/api/account/invite", { email: "jo@example.com", body: { email: "x@example.com", name: "  " } })).body.error, /name/);
  assert.match((await call("/api/account/invite", { email: "jo@example.com", body: { email: "chris@example.com", name: "C" } })).body.error, /already in your household/);
});
await test("you can only remove people from your own household", async () => {
  const r = await call("/api/account/remove", { email: "jo@example.com", body: { email: "bob@example.com" } });
  assert.equal(r.status, 400); assert.match(r.body.error, /own household/);
  assert.equal((await call("/api/admin/remove", { email: "jo@example.com", body: { email: "bob@example.com" } })).status, 403);
});
await test("removing a partner takes them off the sign-in list and locks them out", async () => {
  const r = await call("/api/account/remove", { email: "jo@example.com", body: { email: "pat@example.com" } });
  assert.equal(r.status, 200); assert.ok(!policyEmails().includes("pat@example.com"));
  assert.equal((await call("/api/state", { email: "pat@example.com" })).status, 403);
});
await test("the last person in a household can't be removed (admins delete households instead)", async () => {
  await call("/api/account/remove", { email: "jo@example.com", body: { email: "chris@example.com" } });
  const r = await call("/api/admin/remove", { email: "admin@example.com", body: { email: "jo@example.com" } });
  assert.equal(r.status, 400); assert.match(r.body.error, /last person/);
});
await test("people can rename themselves and their household", async () => {
  const r = await call("/api/account/rename", { email: "jo@example.com", body: { name: "Joanna", householdName: "Jones family" } });
  assert.equal(r.body.me.name, "Joanna"); assert.equal(r.body.household.name, "Jones family");
  assert.equal((await call("/api/state", { email: "jo@example.com" })).body.user, "Joanna");
});
await test("household size and site-wide limits hold", async () => {
  const saved = { ...LIMITS };
  LIMITS.perHousehold = 2;
  await call("/api/account/invite", { email: "jo@example.com", body: { email: "kim@example.com", name: "Kim" } });
  assert.match((await call("/api/account/invite", { email: "jo@example.com", body: { email: "lee@example.com", name: "Lee" } })).body.error, /up to 2 people/);
  LIMITS.perHousehold = saved.perHousehold; LIMITS.people = 3;
  assert.match((await call("/api/account/invite", { email: "jo@example.com", body: { email: "lee@example.com", name: "Lee" } })).body.error, /is full/);
  Object.assign(LIMITS, saved);
});
await test("admin can add, move, rename and remove across households", async () => {
  const ov = (await call("/api/admin", { email: "admin@example.com" })).body;
  const browns = ov.households.find((h) => h.members.some((m) => m.email === "bob@example.com"));
  const jones = ov.households.find((h) => h.members.some((m) => m.email === "jo@example.com"));
  let r = await call("/api/admin/member", { email: "admin@example.com", body: { household: browns.id, email: "amy@example.com", name: "Amy" } });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(policyEmails().includes("amy@example.com"));
  assert.match((await call("/api/admin/member", { email: "admin@example.com", body: { household: browns.id, email: "jo@example.com", name: "Jo" } })).body.error, /already in/);
  assert.match((await call("/api/admin/member", { email: "admin@example.com", body: { household: "nope", email: "q@example.com", name: "Q" } })).body.error, /No such household/);
  r = await call("/api/admin/move", { email: "admin@example.com", body: { email: "amy@example.com", household: jones.id } });
  assert.equal(r.status, 200);
  assert.equal((await call("/api/account", { email: "amy@example.com" })).body.household.id, jones.id);
  assert.match((await call("/api/admin/move", { email: "admin@example.com", body: { email: "bob@example.com", household: jones.id } })).body.error, /last person/);
  r = await call("/api/admin/rename-household", { email: "admin@example.com", body: { id: browns.id, name: "Brown family" } });
  assert.ok(r.body.households.some((h) => h.name === "Brown family"));
  r = await call("/api/admin/remove", { email: "admin@example.com", body: { email: "amy@example.com" } });
  assert.equal(r.status, 200); assert.ok(!policyEmails().includes("amy@example.com"));
  assert.equal((await call("/api/state", { email: "amy@example.com" })).status, 403);
  for (const p of ["/api/admin/member", "/api/admin/move", "/api/admin/rename-household", "/api/admin/leave"])
    assert.equal((await call(p, { email: "jo@example.com", body: {} })).status, 403, p);
});
await test("an admin in a household can leave it to become admin-only", async () => {
  await call("/api/admin/household", { email: "admin@example.com", body: { householdName: "Home", email: "admin@example.com", name: "Admin" } });
  const home = (await call("/api/account", { email: "admin@example.com" })).body.household;
  assert.ok(home && home.name === "Home");
  assert.match((await call("/api/admin/delete-household", { email: "admin@example.com", body: { id: home.id } })).body.error, /your own/);
  await call("/api/op", { email: "admin@example.com", body: { op: "settings", patch: { dislikes: "x" } } });
  const r = await call("/api/admin/leave", { email: "admin@example.com", body: {} });
  assert.equal(r.status, 200); assert.ok(!r.body.households.some((h) => h.id === home.id));
  assert.equal(env.HOUSEHOLD.objects.get(home.id).ctx.storage._store.size, 0, "empty household's data wiped");
  assert.equal((await call("/api/state", { email: "admin@example.com" })).body.adminOnly, true);
  assert.ok(policyEmails().includes("admin@example.com"), "admins can always sign in");
});
await test("deleting a household wipes its data and locks its members out", async () => {
  const ov = (await call("/api/admin", { email: "admin@example.com" })).body;
  const jones = ov.households.find((h) => h.members.some((m) => m.email === "jo@example.com"));
  const r = await call("/api/admin/delete-household", { email: "admin@example.com", body: { id: jones.id } });
  assert.equal(r.status, 200); assert.equal(r.body.households.length, 1);
  assert.deepEqual(policyEmails(), ["admin@example.com", "bob@example.com"]);
  assert.equal((await call("/api/state", { email: "jo@example.com" })).status, 403);
  assert.equal(env.HOUSEHOLD.objects.get(jones.id).ctx.storage._store.size, 0, "household data wiped");
});
await test("sync leaves an up-to-date list alone and reports problems clearly", async () => {
  apiCalls = [];
  const r = await call("/api/admin/sync", { email: "admin@example.com", body: {} });
  assert.equal(r.body.signIn.changed, false); assert.ok(!apiCalls.some((c) => c.method === "PUT"));
  const bad = await logic.syncAccessPolicy({ CF_ACCOUNT_ID: "acc-1", CF_API_TOKEN: "tok-1", ACCESS_POLICY_NAME: "Missing" }, ["a@b.co"]);
  assert.equal(bad.ok, false); assert.match(bad.message, /Couldn't find/);
  assert.equal((await call("/api/admin", { email: "admin@example.com" })).body.lastSync.ok, true);
});

// ---------------------------------------------------------------- backups, inflation, housekeeping
await test("export from one household imports into another; junk is refused", async () => {
  const mine = await state("bob@example.com");
  mine.settings.dislikes = "capers";
  env = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "a@example.com": "A" } }) });
  const r = await call("/api/import", { email: "a@example.com", body: { foodishard: 1, state: mine } });
  assert.equal(r.status, 200); assert.equal(r.body.state.settings.dislikes, "capers"); assert.ok(r.body.state.rev > 0);
  assert.equal((await call("/api/import", { email: "a@example.com", body: { hello: "world" } })).status, 400);
  assert.equal((await call("/api/import", { email: "a@example.com", body: { settings: { people: [] }, plans: [] } })).status, 400);
});
await test("weekly ONS check reaches every household that hasn't switched it off", async () => {
  env = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "a@example.com": "A" }, b: { "b@example.com": "B" } }) });
  await call("/api/op", { email: "b@example.com", body: { op: "settings", patch: { inflation: false } } });
  await worker.default.scheduled({}, env);
  assert.equal((await state("a@example.com")).inflation.factor, 1.015);
  assert.ok(!((await state("b@example.com")).inflation || {}).factor);
});
await test("old weeks are pruned: lists after 8 weeks, plans after a year", async () => {
  const s = { checks: { "2026-09-07": {}, "2026-09-21": {}, "2026-11-09": {} }, extras: { "2026-09-07": [] }, shopFor: {},
    plans: { "2025-10-27": {}, "2025-11-17": {}, "2026-09-07": {} } };
  logic.prune(s, new Date("2026-11-10"));
  assert.deepEqual(Object.keys(s.checks), ["2026-09-21", "2026-11-09"]); assert.deepEqual(Object.keys(s.extras), []);
  assert.deepEqual(Object.keys(s.plans), ["2025-11-17", "2026-09-07"]);
});
await test("recipe feedback: admins see every household's, with a new count; others can't", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex" }, b: { "priya@example.com": "Priya" } }) });
  const c = (p, o = {}) => call(p, { e, ...o });
  const before = (await c("/api/admin", { email: "admin@example.com" })).body.feedback;
  assert.equal(before.new, 0);
  const rid = (await import("../foodishard/app/data/recipes.json", { with: { type: "json" } })).default.recipes[0];
  assert.equal((await c("/api/op", { email: "alex@example.com", body: { op: "feedback", recipe: rid.id, rating: "loved", tags: ["Too spicy"], note: "lovely" } })).status, 200);
  assert.equal((await c("/api/op", { email: "priya@example.com", body: { op: "feedback", recipe: rid.id, rating: "never" } })).status, 200);
  assert.equal((await c("/api/admin", { email: "admin@example.com" })).body.feedback.new, 2);
  assert.equal((await c("/api/admin/feedback", { email: "alex@example.com" })).status, 403);
  const r = (await c("/api/admin/feedback", { email: "admin@example.com" })).body;
  const mine = r.items.filter((i) => i.recipe === rid.id && (i.note === "lovely" || i.rating === "never"));
  assert.equal(mine.length, 2);
  const alex = mine.find((i) => i.note === "lovely");
  assert.equal(alex.recipeName, rid.name); assert.deepEqual(alex.tags, ["Too spicy"]);
  assert.equal(alex.by, ""); assert.equal(alex.household, ""); assert.equal(alex.householdId, undefined); // recipe ratings are anonymous
  assert.equal(r.households, 2);
  assert.equal(r.new, 2);
  assert.equal((await c("/api/admin/feedback/seen", { email: "admin@example.com", body: {} })).body.new, 0);
  assert.equal((await c("/api/admin", { email: "admin@example.com" })).body.feedback.new, 0);
  assert.equal((await c("/api/admin/feedback/seen", { email: "alex@example.com", body: {} })).status, 403);
  // problem reports are counted on their own, and reading one list doesn't mark the other as read
  await c("/api/op", { email: "alex@example.com", body: { op: "feedback", recipe: "_problem", rating: "problem", tags: [], note: "list froze" } });
  await c("/api/op", { email: "priya@example.com", body: { op: "feedback", recipe: rid.id, rating: "fine" } });
  let f = (await c("/api/admin", { email: "admin@example.com" })).body.feedback;
  assert.equal(f.problems, 1); const recipesNew = f.new;
  const rep = (await c("/api/admin/feedback", { email: "admin@example.com" })).body.items.find((i) => i.recipe === "_problem");
  assert.equal(rep.recipeName, "Problem report"); assert.equal(rep.note, "list froze"); assert.equal(rep.by, "Alex"); assert.ok(rep.household); // reports keep names
  assert.ok(rep.ref); assert.equal(alex.ref, undefined); // only problem reports can be deleted
  assert.equal((await c("/api/admin/problem/delete", { email: "alex@example.com", body: { ref: rep.ref } })).status, 403);
  assert.equal((await c("/api/admin/problem/delete", { email: "admin@example.com", body: { ref: "nope:1" } })).status, 404);
  assert.equal((await c("/api/admin/problem/delete", { email: "admin@example.com", body: { ref: rep.ref } })).body.ok, true);
  assert.equal((await c("/api/admin/feedback", { email: "admin@example.com" })).body.items.some((i) => i.recipe === "_problem"), false);
  assert.ok((await c("/api/admin/feedback", { email: "admin@example.com" })).body.items.some((i) => i.recipe !== "_problem"), "ratings untouched");
  f = (await c("/api/admin/feedback/seen", { email: "admin@example.com", body: { kind: "problems" } })).body;
  assert.equal(f.problems, 0); assert.equal(f.new, recipesNew);
});
const space = (ns) => ns.jurisdiction("eu");
await test("delete my account: leaves the household, scrubs the name; the last one out deletes it", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex", "sam@example.com": "Sam" }, b: { "priya@example.com": "Priya" } }) });
  const c = (p, o = {}) => call(p, { e, ...o });
  await c("/api/op", { email: "alex@example.com", body: { op: "feedback", recipe: "x", rating: "fine" } });
  await c("/api/op", { email: "sam@example.com", body: { op: "feedback", recipe: "x", rating: "loved" } });
  const r = await c("/api/account/delete", { email: "alex@example.com", body: {} });
  assert.equal(r.status, 200); assert.equal(r.body.householdDeleted, false);
  assert.equal((await c("/api/state", { email: "alex@example.com" })).status, 403);
  const s = (await c("/api/state", { email: "sam@example.com" })).body.state;
  assert.deepEqual(s.feedback.x.map((f) => f.by), ["a former member", "Sam"]);
  await c("/api/op", { email: "priya@example.com", body: { op: "extra_add", week: "2026-11-09", item: { id: "i1", name: "Milk" } } });
  const hh = space(e.HOUSEHOLD).get(space(e.HOUSEHOLD).idFromName("b"));
  assert.equal((await hh.getState()).state.extras["2026-11-09"].length, 1);
  const r2 = await c("/api/account/delete", { email: "priya@example.com", body: {} });
  assert.equal(r2.body.householdDeleted, true);
  const ov = (await c("/api/admin", { email: "admin@example.com" })).body;
  assert.equal(ov.households.length, 1); assert.equal(ov.people, 1);
  // the old household's storage is wiped
  assert.equal(((await hh.getState()).state.extras || {})["2026-11-09"], undefined);
  assert.equal((await c("/api/account/delete", { email: "nobody@example.com", body: {} })).status, 403);
});
await test("life is hard: routines sync with who did them, undo removes only that tick, odd changes are refused", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex", "sam@example.com": "Sam" } }) });
  const op = (email, body) => call("/api/op", { e, email, body });
  assert.equal((await op("alex@example.com", { op: "chore_add", item: { id: "dog", name: "Feed the dog", emoji: "🦴", timing: "ampm" } })).status, 200);
  await op("alex@example.com", { op: "chore_done", id: "dog", key: "t1" });
  await op("sam@example.com", { op: "chore_done", id: "dog", key: "t2" });
  await op("alex@example.com", { op: "chore_done", id: "dog", key: "t1", undo: true });
  let s = (await call("/api/state", { e, email: "sam@example.com" })).body.state;
  assert.deepEqual(s.chores[0].log.map((x) => x.by), ["Sam"]);
  for (const bad of [{ op: "chore_add", item: { id: "x", name: "" } }, { op: "chore_add", item: { id: "x", name: "Bins", timing: "hourly" } },
    { op: "chore_update", id: "dog", patch: { log: [] } }, { op: "chore_add", item: { id: "x", name: "Bins", timing: "days", days: [9] } }])
    assert.equal((await op("alex@example.com", bad)).status, 400, JSON.stringify(bad));
  await call("/api/account/delete", { e, email: "sam@example.com", body: {} });
  s = (await call("/api/state", { e, email: "alex@example.com" })).body.state;
  assert.equal(s.chores[0].log[0].by, "a former member");
  assert.throws(() => logic.validateImport({ settings: { people: [] }, chores: {} }), /chores/);
});
await test("communal pot: one ingredient a day each from the catalogue, one pet ever each, and nobody is named", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "ana@example.com": "Ana" }, b: { "ben@example.com": "Ben" } }) });
  const pot = (email, body, path = "/api/pot") => call(path, { e, email, ...(body ? { body } : {}) });
  let v = (await pot("ana@example.com")).body;
  assert.equal(v.total, 0); assert.equal(v.doneToday, false); assert.equal(v.petIn, false);
  assert.equal((await pot("ana@example.com", { k: "onion" })).status, 200);
  const again = await pot("ana@example.com", { k: "chickpeas" });
  assert.equal(again.status, 400); assert.match(again.body.error, /tomorrow/);
  for (const k of ["__proto__", "constructor", "chicken", 5]) assert.equal((await pot("ben@example.com", { k })).status, 400);
  v = (await pot("ben@example.com", { k: "onion" })).body;
  assert.equal(v.total, 2); assert.deepEqual(v.top, [{ k: "onion", n: 2 }]); assert.equal(v.doneToday, true);
  assert.equal((await pot("ben@example.com", { kind: "dragon" }, "/api/pot/pet")).status, 400);
  v = (await pot("ben@example.com", { kind: "carrot" }, "/api/pot/pet")).body;
  assert.equal(v.pets, 1); assert.equal(v.petIn, true); assert.ok(v.top.some((t) => t.k === "pet:carrot"));
  v = (await pot("ben@example.com", { kind: "potato" }, "/api/pot/pet")).body;
  assert.equal(v.dodged, true); assert.equal(v.pets, 1); // only ever once each
  v = (await pot("ana@example.com")).body;
  assert.equal(v.petIn, false); assert.equal(v.doneToday, true);
  assert.ok(!JSON.stringify(v).includes("@")); // the pot never shows who
  assert.equal((await pot("ana@example.com", { kind: "strawberry" }, "/api/pot/pet")).body.pets, 2); // fruit pets too
});
await test("communal pot: one extra push for each moment a pet is off guard, each once ever", async () => {
  const realNow = Date.now, monday = Date.parse("2026-11-30T12:00:00Z"), onDay = (i) => { Date.now = () => monday + i * 86400000; };
  onDay(0);
  try {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "ana@example.com": "Ana", "ben@example.com": "Ben", ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`p${i}@example.com`, `P${i}`])) } }) });
  const push = (email, why) => call("/api/pot/pet", { e, email, body: { kind: "carrot", ...(why ? { why } : {}) } }).then((r) => r.body);
  assert.equal((await call("/api/pot/pet", { e, email: "ana@example.com", body: { kind: "carrot", why: "bribed" } })).status, 400);
  await call("/api/pot", { e, email: "ben@example.com", body: { k: "onion" } });
  assert.equal((await push("ana@example.com", "mucky")).dodged, true); // only while the pot is plain water
  const e2 = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "cat@example.com": "Cat" } }) });
  const m = (await call("/api/pot/pet", { e: e2, email: "cat@example.com", body: { kind: "pear", why: "mucky" } })).body;
  assert.equal(m.dodged, undefined); assert.ok(m.top.some((t) => t.k === "pet:mucky-pear")); // the soup knows how it got in
  assert.equal((await push("ana@example.com", "hungry")).dodged, undefined);
  let v = await push("ana@example.com", "stuffed"); assert.equal(v.today, true); // one push a day each
  for (const [i, why] of [[1, "stuffed"], [2, "old"], [3, "hungry"], [3, "plain"]]) {
    onDay(i);
    v = await push("ana@example.com", why);
    assert.equal(v.dodged, why === "hungry" ? true : undefined, why); // each way in only once, ever
  }
  onDay(4); v = await push("ana@example.com", "sleepy"); assert.equal(v.dodged, true); // tests run without a night-time connection
  assert.equal(v.petIn, true); // one push, one moment: the rest were still there
  assert.deepEqual(v.petUsed.sort(), ["hungry", "old", "plain", "stuffed"]);
  assert.equal(v.pets, 4);
  // no weekly limit: plenty of others can still get theirs in
  onDay(5);
  for (let i = 0; i < 6; i++) assert.equal((await call("/api/pot/pet", { e, email: `p${i}@example.com`, body: { kind: "pear" } })).body.dodged, undefined);
  v = (await call("/api/pot/pet", { e, email: "ben@example.com", body: { kind: "pear" } })).body; assert.equal(v.dodged, undefined); assert.equal(v.pets, 11);
  assert.equal(logic.nightIn("Europe/London", new Date("2026-11-30T23:30:00Z")), true);
  assert.equal(logic.nightIn("Europe/London", new Date("2026-11-30T15:00:00Z")), false);
  assert.equal(logic.nightIn("Asia/Tokyo", new Date("2026-11-30T15:00:00Z")), true); // midnight in Tokyo
  assert.equal(logic.nightIn("Not/AZone", new Date("2026-11-30T12:00:00Z")), false);
  } finally { Date.now = realNow; }
});

await test("the plot: plant, water once a day, harvest into the pot; the sandbox is admin- and staging-only", async () => {
  const realNow = Date.now, monday = Date.parse("2026-11-30T12:00:00Z"), onDay = (i) => { Date.now = () => monday + i * 86400000; };
  onDay(0);
  try {
    const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "ana@example.com": "Ana", "admin@example.com": "Ada" } }) });
    const plot = (body, email = "ana@example.com") => call("/api/pot/plot", { e, email, body });
    assert.equal((await plot({ act: "water" })).status, 400); // nothing planted
    assert.equal((await plot({ act: "plant", seed: "triffid" })).status, 400);
    let v = (await plot({ act: "plant", seed: "radish" })).body;
    assert.deepEqual([v.plot.seed, v.plot.water, v.plot.need, v.plot.ready], ["radish", 0, 2, false]);
    assert.ok(v.seeds.length >= 6 && !JSON.stringify(v).includes("@"));
    assert.equal((await plot({ act: "plant", seed: "carrot" })).status, 400); // one thing at a time
    assert.equal((await plot({ act: "harvest" })).status, 400); // not ready
    v = (await plot({ act: "water" })).body; assert.equal(v.plot.water, 1); assert.equal(v.plot.wateredToday, true);
    assert.equal((await plot({ act: "water" })).status, 400); // once a day
    onDay(3); // missed days just wait
    v = (await plot({ act: "water" })).body; assert.equal(v.plot.ready, true);
    const before = v.total;
    v = (await plot({ act: "harvest" })).body;
    assert.equal(v.harvested, "radishes"); assert.equal(v.plot, null); assert.equal(v.total, before + 1); assert.ok(v.top.some((t) => t.k === "radishes"));
    assert.equal((await call("/api/pot", { e, email: "ana@example.com", body: { k: "onion" } })).status, 200); // still gets the day's ingredient too
    // the sandbox: not for non-admins, and only on the test version
    assert.equal((await call("/api/admin/pot-sandbox", { e, email: "ana@example.com", body: { act: "emptyPot" } })).status, 403);
    assert.equal((await call("/api/admin/pot-sandbox", { e, email: "admin@example.com", body: { act: "emptyPot" } })).status, 403);
    const st = makeEnv({ STAGING: "1", HOUSEHOLDS: JSON.stringify({ a: { "admin@example.com": "Ada" } }) });
    await call("/api/pot/plot", { e: st, email: "admin@example.com", body: { act: "plant", seed: "potato" } });
    v = (await call("/api/admin/pot-sandbox", { e: st, email: "admin@example.com", body: { act: "grow" } })).body; assert.equal(v.plot.ready, true);
    await call("/api/pot", { e: st, email: "admin@example.com", body: { k: "onion" } });
    v = (await call("/api/admin/pot-sandbox", { e: st, email: "admin@example.com", body: { act: "emptyPot" } })).body; assert.equal(v.total, 0);
    v = (await call("/api/admin/pot-sandbox", { e: st, email: "admin@example.com", body: { act: "forgetMe" } })).body; assert.equal(v.doneToday, false);
  } finally { Date.now = realNow; }
});
await test("quests, the seed tin and special seeds: nothing can be conjured, and one rare bloom a day", async () => {
  const realNow = Date.now, monday = Date.parse("2026-11-30T12:00:00Z"), at = (ms) => { Date.now = () => monday + ms; }, H = 3600000;
  at(0);
  try {
    const e = makeEnv({ STAGING: "1", HOUSEHOLDS: JSON.stringify({ a: { "ana@example.com": "Ana", "ben@example.com": "Ben", "admin@example.com": "Ada" } }) });
    const q = (body, email = "ana@example.com") => call("/api/pot/quest", { e, email, body }), plot = (body, email = "ana@example.com") => call("/api/pot/plot", { e, email, body });
    assert.equal((await q({ act: "start", level: 9 })).status, 400); // level 10 first
    assert.equal((await q({ act: "start", level: 12, cls: "thief" })).status, 400);
    let v = (await q({ act: "start", level: 12, cls: "ranger" })).body; assert.ok(v.quest.until > Date.now()); assert.equal(v.questToday, true);
    assert.equal((await q({ act: "start", level: 12 })).status, 400); // already out
    assert.equal((await q({ act: "collect" })).status, 400); // not back yet
    at(8 * H + 1000);
    v = (await q({ act: "collect" })).body; assert.ok(v.found.length >= 1); assert.equal(v.quest, null);
    assert.equal((await q({ act: "start", level: 12 })).status, 400); // once a day
    // the tin: only what you've got, at most three
    assert.equal((await call("/api/pot/tin", { e, email: "ben@example.com", body: { seed: "goldheart" } })).status, 400); // can't conjure
    assert.equal((await plot({ act: "plant", seed: "goldheart" }, "ben@example.com")).status, 400);
    const give = (s, email = "admin@example.com") => call("/api/admin/pot-sandbox", { e, email, body: { act: "give:" + s } });
    assert.equal((await give("goldheart", "ben@example.com")).status, 403); // the sandbox is for admins
    for (const s of ["goldheart", "prismpea", "moonbean", "toxiccap"]) await give(s);
    v = (await call("/api/pot", { e, email: "admin@example.com" })).body; assert.deepEqual(v.tin, ["goldheart", "prismpea", "moonbean"]); // full at three
    assert.deepEqual(v.pending, ["toxiccap"]); // the fourth waits for a choice
    assert.equal((await call("/api/pot/tin", { e, email: "admin@example.com", body: { seed: "starseed", act: "toss" } })).status, 400); // not waiting
    assert.equal((await call("/api/pot/tin", { e, email: "admin@example.com", body: { seed: "toxiccap", act: "swap", out: "starseed" } })).status, 400); // not in the tin
    v = (await call("/api/pot/tin", { e, email: "admin@example.com", body: { seed: "toxiccap", act: "swap", out: "moonbean" } })).body;
    assert.deepEqual(v.tin, ["goldheart", "prismpea", "toxiccap"]); assert.deepEqual(v.pending, []); assert.ok(v.top.some((t) => t.k === "seed:moonbean")); // the old one went in the pot
    v = (await call("/api/pot/tin", { e, email: "admin@example.com", body: { seed: "toxiccap" } })).body;
    assert.deepEqual(v.tin, ["goldheart", "prismpea"]); assert.ok(v.top.some((t) => t.k === "seed:toxiccap"));
    // a rare bloom changes the pot for everyone; only one a day
    v = (await plot({ act: "plant", seed: "goldheart" }, "admin@example.com")).body; assert.equal(v.plot.need, 30); assert.deepEqual(v.tin, ["prismpea"]);
    await call("/api/admin/pot-sandbox", { e, email: "admin@example.com", body: { act: "grow" } });
    v = (await plot({ act: "harvest" }, "admin@example.com")).body; assert.equal(v.effect, "gold");
    v = (await call("/api/pot", { e, email: "ana@example.com" })).body; assert.equal(v.effect, "gold");
    await give("toxiccap", "admin@example.com");
    v = (await plot({ act: "plant", seed: "prismpea" }, "admin@example.com")).body; await call("/api/admin/pot-sandbox", { e, email: "admin@example.com", body: { act: "grow" } });
    const again = await plot({ act: "harvest" }, "admin@example.com"); assert.equal(again.status, 400); assert.match(again.body.error, /tomorrow/);
    at(26 * H); v = (await plot({ act: "harvest" }, "admin@example.com")).body; assert.equal(v.effect, "rainbow"); // the next day: the newest wins
    // a name seed renames the week's soup
    v = (await plot({ act: "plant", seed: "toxiccap" }, "admin@example.com")).body; assert.equal(v.plot.tier, "rare");
    await call("/api/admin/pot-sandbox", { e, email: "admin@example.com", body: { act: "clearPlot" } });
    await give("cloudberry"); await plot({ act: "plant", seed: "cloudberry" }, "admin@example.com"); await call("/api/admin/pot-sandbox", { e, email: "admin@example.com", body: { act: "grow" } });
    v = (await plot({ act: "harvest" }, "admin@example.com")).body; assert.equal(v.adj, "Fluffy");
    // the odds, for tuning
    const odds = (await call("/api/admin/pot-odds", { e, email: "admin@example.com", body: { level: 30, cls: "wizard" } })).body; // (e is the test version)
    assert.ok(odds.tally.rare > 100 && odds.tally.rare < 300, JSON.stringify(odds));
    assert.equal(((await call("/api/admin/pot-odds", { e, email: "admin@example.com", body: { level: 15 } })).body.tally.rare || 0), 0); // none before 20
    assert.ok(!JSON.stringify(v).includes("@"));
  } finally { Date.now = realNow; }
});
await test("communal pot: an admin can lift the limits for themselves only, only on the test version, and nobody else can", async () => {
  const live = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "admin@example.com": "Ada" } }) });
  assert.equal((await call("/api/admin/pot-test", { e: live, email: "admin@example.com", body: { on: true } })).status, 403); // the sandbox isn't on the live app
  assert.equal((await call("/api/admin/pot-odds", { e: live, email: "admin@example.com", body: { level: 30 } })).status, 403);
  await call("/api/pot", { e: live, email: "admin@example.com", body: { k: "onion" } });
  assert.equal((await call("/api/pot", { e: live, email: "admin@example.com", body: { k: "leek" } })).status, 400); // never on the real shared pot
  const e = makeEnv({ STAGING: "1", HOUSEHOLDS: JSON.stringify({ a: { "admin@example.com": "Ada", "ana@example.com": "Ana" } }) });
  const pot = (email, body, path = "/api/pot") => call(path, { e, email, ...(body ? { body } : {}) });
  assert.equal((await pot("ana@example.com", { on: true }, "/api/admin/pot-test")).status, 403);
  assert.equal((await pot("admin@example.com", { on: true }, "/api/admin/pot-test")).status, 200);
  assert.equal((await call("/api/admin", { e, email: "admin@example.com" })).body.potTest, true);
  for (const kind of ["carrot", "pear", "potato"]) assert.equal((await pot("admin@example.com", { kind }, "/api/pot/pet")).body.dodged, undefined);
  assert.equal((await pot("admin@example.com", { k: "onion" })).status, 200);
  const v = (await pot("admin@example.com", { k: "leek" })).body;
  assert.equal(v.pets, 3); assert.equal(v.total, 5); assert.equal(v.doneToday, false); assert.equal(v.petIn, false);
  assert.equal((await pot("ana@example.com", { kind: "apple" }, "/api/pot/pet")).body.pets, 4);
  assert.equal((await pot("ana@example.com", { kind: "apple" }, "/api/pot/pet")).body.dodged, true); // still once for everyone else
  await pot("admin@example.com", { on: false }, "/api/admin/pot-test");
  assert.equal((await pot("admin@example.com")).body.doneToday, false); // switching back on doesn't count the test turns
  await pot("admin@example.com", { k: "onion" });
  assert.equal((await pot("admin@example.com", { k: "onion" })).status, 400);
});

await test("communal pot: levels capped at 100, the phone's time zone for night, UK days, and everything forgotten when you leave", async () => {
  const realNow = Date.now; Date.now = () => Date.parse("2026-11-30T23:30:00Z"); // 11:30pm in London, 8:30am in Tokyo
  try {
    const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "ana@example.com": "Ana", "ben@example.com": "Ben" } }) });
    let v = (await call("/api/pot/pet", { e, email: "ana@example.com", body: { kind: "pear", level: 9999, cls: "wizard" } })).body;
    assert.ok(v.top.some((t) => t.k === "pet:pear~wizard~100"), JSON.stringify(v.top)); // claimed 9999, counted as 100
    assert.equal((await call("/api/pot/pet", { e, email: "ben@example.com", body: { kind: "pear", why: "sleepy", tz: "Asia/Tokyo" } })).body.dodged, true); // it's morning there
    assert.equal((await call("/api/pot/pet", { e, email: "ben@example.com", body: { kind: "pear", why: "sleepy", tz: "Europe/London" } })).body.dodged, undefined); // night here
    assert.equal((await call("/api/pot/pet", { e, email: "ben@example.com", body: { kind: "pear", why: "sleepy", tz: "Not/A_Zone" } })).status, 200); // a made-up zone is ignored
    assert.equal(logic.ukDate(Date.parse("2026-07-01T23:30:00Z")), "2026-07-02"); // half past midnight in a British summer is already tomorrow here
    assert.equal(logic.ukDate(Date.parse("2026-12-01T23:30:00Z")), "2026-12-01");
    // leaving takes your codes with you; the pot's counts stay
    await call("/api/pot/plot", { e, email: "ana@example.com", body: { act: "plant", seed: "carrot" } });
    const dir = e.DIRECTORY.get("directory"), count = (t) => dir.sql.exec(`SELECT COUNT(*) AS n FROM ${t}`).toArray()[0].n;
    assert.equal(count("pot_plot"), 1); assert.equal(count("pot_pet"), 2); // one push each (one a day)
    const before = (await call("/api/pot", { e, email: "ben@example.com" })).body.total;
    await call("/api/account/delete", { e, email: "ana@example.com", body: {} });
    assert.equal(count("pot_plot"), 0); // Ana's plot went with her
    assert.equal(count("pot_pet"), 1); // only Ben's is left
    assert.equal((await call("/api/pot", { e, email: "ben@example.com" })).body.total, before);
  } finally { Date.now = realNow; }
});

await test("quests and the seed tin hold up when two requests arrive at once", async () => {
  const realNow = Date.now, start = Date.parse("2026-11-30T12:00:00Z"); Date.now = () => start;
  try {
    const e = makeEnv({ STAGING: "1", HOUSEHOLDS: JSON.stringify({ a: { "admin@example.com": "Ada" } }) });
    const me = (path, body) => call(path, { e, email: "admin@example.com", body });
    await me("/api/pot/quest", { act: "start", level: 30, cls: "bard" });
    Date.now = () => start + 9 * 3600000;
    const both = await Promise.all([me("/api/pot/quest", { act: "collect" }), me("/api/pot/quest", { act: "collect" })]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]); // collected once, not twice
    await me("/api/admin/pot-sandbox", { act: "emptyTin" });
    await Promise.all([me("/api/admin/pot-sandbox", { act: "find:goldheart" }), me("/api/admin/pot-sandbox", { act: "find:moonbean" })]);
    assert.equal((await me("/api/pot")).body.tin.length, 2); // neither find lost
    const tips = await Promise.all([me("/api/pot/tin", { seed: "goldheart" }), me("/api/pot/tin", { seed: "goldheart" })]);
    assert.deepEqual(tips.map((r) => r.status).sort(), [200, 400]); // one seed, tipped once
    assert.equal((await me("/api/pot")).body.top.filter((t) => t.k === "seed:goldheart").reduce((a, t) => a + t.n, 0), 1);
  } finally { Date.now = realNow; }
});

await test("an admin can reset everyone's pets: pets, plots, tins and quests go; the soup stays", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "admin@example.com": "Ada", "ana@example.com": "Ana" } }) });
  const as = (email, path, body) => call(path, { e, email, ...(body ? { body } : {}) });
  await as("ana@example.com", "/api/pot", { k: "onion" });
  await as("ana@example.com", "/api/pot/pet", { kind: "pear" });
  await as("ana@example.com", "/api/pot/plot", { act: "plant", seed: "carrot" });
  assert.equal((await as("ana@example.com", "/api/admin/pet-reset", {})).status, 403); // admins only
  const r = (await as("admin@example.com", "/api/admin/pet-reset", {})).body; assert.ok(r.petReset > 0);
  const v = (await as("ana@example.com", "/api/pot")).body;
  assert.equal(v.plot, null); assert.equal(v.petIn, false); assert.equal(v.petToday, false); assert.equal(v.petReset, r.petReset); // all gone, and phones are told when
  assert.equal(v.doneToday, true); assert.ok(v.total >= 2); // the day's ingredient and the soup stay
});

await test("your own meals: well-formed only, capped, and deleting one takes it off the plan", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "own@example.com": "Ola" } }) });
  const op = (body) => call("/api/op", { e, email: "own@example.com", body });
  const meal = { id: "own-abc123", name: "Gran's lasagne", serves: 4, time: 75, items: [{ k: "onion", q: 2 }, { t: "Beef mince", a: "500 g" }], notes: "Bake it." };
  assert.equal((await op({ op: "own_add", item: meal })).status, 200);
  for (const bad of [{ ...meal, id: "x" }, { ...meal, name: "" }, { ...meal, serves: 0 }, { ...meal, items: [{ k: "Onion!", q: 1 }] }, { ...meal, items: [{ t: "x".repeat(61) }] },
    { ...meal, items: Array.from({ length: 41 }, () => ({ k: "onion" })) }, { ...meal, items: [{ k: "onion", t: "both" }] }, { ...meal, notes: "x".repeat(3001) }])
    assert.equal((await op({ op: "own_add", item: { ...bad, id: bad.id === "x" ? "x" : "own-bad999" } })).status, 400, JSON.stringify(bad).slice(0, 80));
  await op({ op: "own_update", id: "own-abc123", item: { ...meal, name: "Gran's best lasagne", extra: "dropped" } });
  let s = (await call("/api/state", { e, email: "own@example.com" })).body.state;
  assert.equal(s.ownMeals.length, 1); assert.equal(s.ownMeals[0].name, "Gran's best lasagne"); assert.equal(s.ownMeals[0].extra, undefined);
  await op({ op: "plan", week: "2026-11-30", plan: { days: [{ status: "cook", recipe: "own-abc123" }, { status: "cook", recipe: "dhal-spinach" }] } });
  await op({ op: "own_remove", id: "own-abc123" });
  s = (await call("/api/state", { e, email: "own@example.com" })).body.state;
  assert.equal(s.ownMeals.length, 0); assert.equal(s.plans["2026-11-30"].days[0].recipe, null); assert.equal(s.plans["2026-11-30"].days[1].recipe, "dhal-spinach");
  assert.throws(() => logic.validateImport({ settings: { people: [] }, ownMeals: [{ ...meal, items: "nope" }] }), /ownMeals/);
  assert.deepEqual(logic.validateImport({ settings: { people: [] }, ownMeals: [{ ...meal, sneaky: 1 }] }).ownMeals[0].sneaky, undefined);
});

await test("calendar: the server only ever holds locked events, refuses anything readable, and keeps households apart", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex", "sam@example.com": "Sam" }, b: { "priya@example.com": "Priya" } }) });
  const op = (email, body) => call("/api/op", { e, email, body });
  const blob = { iv: "AAAAAAAAAAAAAAAA", ct: "c2VjcmV0c2VjcmV0c2VjcmV0c2VjcmV0" };
  assert.equal((await op("alex@example.com", { op: "event_add", item: { id: "e1", enc: blob }, cal: "abc123" })).status, 400); // no calendar set up yet
  assert.equal((await op("alex@example.com", { op: "cal_setup", calendar: { id: "abc123", check: blob } })).status, 200);
  assert.equal((await op("alex@example.com", { op: "event_add", item: { id: "e1", enc: blob } })).status, 400); // must say which calendar
  assert.equal((await op("alex@example.com", { op: "event_add", item: { id: "e1", enc: blob }, cal: "abc123" })).status, 200);
  let s = (await call("/api/state", { e, email: "sam@example.com" })).body.state;
  assert.equal(s.events.length, 1); assert.deepEqual(Object.keys(s.events[0].enc).sort(), ["ct", "iv"]);
  for (const bad of [{ op: "event_add", item: { id: "x", title: "Swimming", date: "2026-12-01" } }, // readable: refused
    { op: "event_add", item: { id: "x", enc: { iv: "AAAAAAAAAAAAAAAA", ct: "c2VjcmV0c2VjcmV0c2VjcmV0", title: "Swimming" } } },
    { op: "event_add", item: { id: "x", enc: { iv: "short", ct: "c2VjcmV0c2VjcmV0c2VjcmV0" } } },
    { op: "event_update", id: "e1", enc: { iv: "AAAAAAAAAAAAAAAA", ct: "not base64!!" } },
    { op: "cal_setup", calendar: { id: "x", check: blob } }])
    assert.equal((await op("alex@example.com", bad)).status, 400, JSON.stringify(bad));
  await op("sam@example.com", { op: "cal_setup", calendar: { id: "other1", check: blob } }); // can't replace the calendar by accident
  assert.equal((await call("/api/state", { e, email: "alex@example.com" })).body.state.calendar.id, "abc123");
  assert.equal(((await call("/api/state", { e, email: "priya@example.com" })).body.state.events || []).length, 0); // other households see nothing
  assert.equal((await op("sam@example.com", { op: "cal_setup", fresh: true, calendar: { id: "fresh1", check: blob } })).status, 400); // must say what it replaces
  await op("sam@example.com", { op: "cal_setup", fresh: true, replaces: "nottheone", calendar: { id: "fresh0", check: blob } }); // a stale reset: ignored
  assert.equal((await call("/api/state", { e, email: "alex@example.com" })).body.state.events.length, 1);
  await op("sam@example.com", { op: "cal_setup", fresh: true, replaces: "abc123", calendar: { id: "fresh1", check: blob } }); // starting again wipes the events
  s = (await call("/api/state", { e, email: "alex@example.com" })).body.state;
  assert.equal(s.calendar.id, "fresh1"); assert.equal(s.events.length, 0); assert.ok(s.calendar.at > 0);
  // a phone that was offline with the old calendar's key: refused (so the phone can say so), not stored unreadable
  const late = await op("alex@example.com", { op: "event_add", item: { id: "late", enc: blob }, cal: "abc123" });
  assert.equal(late.status, 400); assert.match(JSON.stringify(late.body), /replaced/);
  await op("alex@example.com", { op: "event_add", item: { id: "ok", enc: blob }, cal: "fresh1" });
  assert.equal((await op("alex@example.com", { op: "event_update", id: "ok", enc: { iv: "BBBBBBBBBBBBBBBB", ct: blob.ct }, cal: "abc123" })).status, 400);
  s = (await call("/api/state", { e, email: "alex@example.com" })).body.state;
  assert.deepEqual(s.events.map((x) => x.id), ["ok"]); assert.equal(s.events[0].enc.iv, blob.iv);
  // a backup is rebuilt from exactly the locked fields, so nothing readable can be imported
  const imp = logic.validateImport({ settings: { people: [] }, calendar: { id: "fresh1", check: { ...blob, note: "hi" }, name: "Our plans" },
    events: [{ id: "a", enc: { ...blob, title: "Swimming" }, title: "Swimming", at: 5 }] });
  assert.deepEqual(imp.calendar, { id: "fresh1", check: blob }); assert.deepEqual(imp.events, [{ id: "a", enc: blob, at: 5 }]);
  assert.throws(() => logic.validateImport({ settings: { people: [] }, events: [{ id: "a", enc: blob }] }), /events/); // events but no calendar
  assert.throws(() => logic.validateImport({ settings: { people: [] }, calendar: { id: "X!", check: blob } }), /calendar/);
  assert.throws(() => logic.validateImport({ settings: { people: [] }, events: [{ id: "x", title: "readable" }] }), /events/);
});
await test("admin message: everyone sees it once, until they dismiss it; a new one shows again", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex", "admin@example.com": "Me" }, b: { "priya@example.com": "Priya" } }) });
  const c = (p, o = {}) => call(p, { e, ...o });
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.notice, null);
  assert.equal((await c("/api/admin/notice", { email: "alex@example.com", body: { text: "hi" } })).status, 403);
  assert.equal((await c("/api/admin/notice", { email: "admin@example.com", body: { text: "  " } })).status, 400);
  const ov = (await c("/api/admin/notice", { email: "admin@example.com", body: { text: "New recipes are in!" } })).body;
  assert.equal(ov.notice.text, "New recipes are in!"); assert.equal(ov.notice.seenBy, 1);
  assert.equal((await c("/api/notice", { email: "admin@example.com" })).body.notice, null); // the sender has seen it
  const n = (await c("/api/notice", { email: "alex@example.com" })).body.notice;
  assert.equal(n.text, "New recipes are in!");
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.notice.id, n.id); // still there until dismissed
  await c("/api/notice/seen", { email: "alex@example.com", body: { id: n.id } });
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.notice, null);
  assert.equal((await c("/api/admin", { email: "admin@example.com" })).body.notice.seenBy, 2);
  await c("/api/admin/notice", { email: "admin@example.com", body: { text: "Another one" } });
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.notice.text, "Another one");
  await c("/api/admin/notice/clear", { email: "admin@example.com", body: {} });
  assert.equal((await c("/api/notice", { email: "priya@example.com" })).body.notice, null);
  assert.equal((await c("/api/admin", { email: "admin@example.com" })).body.notice, null);
  // the 💬 report button: on by default, only the admin can switch it, everyone sees the change
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.reportBubble, true);
  assert.equal((await c("/api/admin/bubble", { email: "alex@example.com", body: { on: false } })).status, 403);
  assert.equal((await c("/api/admin/bubble", { email: "admin@example.com", body: { on: false } })).body.reportBubble, false);
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.reportBubble, false);
  await c("/api/admin/bubble", { email: "admin@example.com", body: { on: true } });
  assert.equal((await c("/api/notice", { email: "alex@example.com" })).body.reportBubble, true);
});
await test("security: crafted keys are refused and can't touch shared objects", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex" } }) });
  const c = (p, o = {}) => call(p, { e, ...o });
  for (const body of [
    { op: "shop_for", week: "__proto__", key: "polluted", shop: "evil" },
    { op: "check", week: "2026-11-09", key: "__proto__", field: "done", value: true },
    { op: "pref", recipe: "constructor", patch: { fav: true } },
    { op: "settings", patch: { ["__proto__"]: { polluted: "evil" } } },
    { op: "trip", week: "2026-11-09", keys: ["ok", "prototype"] },
    { op: "day", week: "2026-11-09", i: "__proto__", day: {} },
    { op: "check", week: "2026-11-09", key: "i:x", field: "__proto__", value: true },
  ]) assert.equal((await c("/api/op", { email: "alex@example.com", body })).status, 400, JSON.stringify(body));
  assert.equal(({}).polluted, undefined);
  for (const body of [
    { op: "pref", recipe: "toString", patch: { fav: true } },
    { op: "extra_add", week: "2026-11-09", item: { id: "a", name: "x".repeat(500) } },
    { op: "feedback", recipe: "r", rating: "fine", tags: ["y".repeat(100)] },
  ]) assert.equal((await c("/api/op", { email: "alex@example.com", body })).status, 400, JSON.stringify(body).slice(0, 60));
  assert.equal((await c("/api/op", { email: "alex@example.com", body: { op: "check", week: "2026-11-09", key: "i:x", field: "done", value: true } })).status, 200);
});
await test("security: changes must come as JSON from the app's own site", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ a: { "alex@example.com": "Alex" } }) });
  const c = (p, o = {}) => call(p, { e, ...o });
  const body = { email: "evil@example.com", name: "Evil" };
  assert.equal((await c("/api/account/invite", { email: "alex@example.com", body, extraHeaders: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await c("/api/account/invite", { email: "alex@example.com", body, extraHeaders: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await c("/api/account", { email: "alex@example.com" })).body.household.members.length, 1);
  assert.equal((await c("/api/account/invite", { email: "alex@example.com", body: { email: "sam@example.com", name: "Sam" }, extraHeaders: { Origin: "https://foodishard.example.workers.dev" } })).status, 200);
});
await test("security: tokens without the right issuer are refused; responses forbid framing", async () => {
  assert.equal((await call("/api/state", { tok: await token({ email: "alex@example.com", iss: undefined }) })).status, 401);
  const res = await worker.default.fetch(new Request("https://foodishard.example.workers.dev/api/health"), env);
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");
});
await test("DATA_REGION=auto lets Cloudflare choose", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ z: { "z@example.com": "Z" } }), DATA_REGION: "auto" });
  jurisdictions.length = 0;
  const r = await call("/api/state", { email: "z@example.com", e });
  assert.equal(r.body.region, "auto"); assert.equal(jurisdictions.length, 0);
});
await test("a broken old HOUSEHOLDS setting is reported, not half-imported", async () => {
  const e = makeEnv({ HOUSEHOLDS: "{not json" });
  assert.equal((await call("/api/state", { email: "admin@example.com", e })).status, 500);
  assert.throws(() => logic.parseHouseholds({ a: { "x@y.z": "X" }, b: { "X@y.z": "X2" } }), /more than one household/);
});

await test("pet battles: cards, challenge, accept or decline, one per day and kind, result decided on the server", async () => {
  const e = makeEnv({ HOUSEHOLDS: JSON.stringify({ h: { "alex@example.com": "Alex", "sam@example.com": "Sam" }, o: { "zed@example.com": "Zed" } }) });
  const c = (email, body) => call("/api/battle", { e, email, body });
  const week = "2030-01-07";
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Sam" })).status, 409); // no pet yet
  assert.equal((await c("alex@example.com", { act: "card", pet: { kind: "potato", name: "Pip", level: 12, cls: "wizard" } })).status, 200);
  assert.equal((await c("alex@example.com", { act: "card", pet: { kind: "dragonfruit", name: "X", level: 1 } })).status, 409);
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Sam" })).status, 409); // Sam has no pet
  await c("sam@example.com", { act: "card", pet: { kind: "pear", name: "Nana<b>", level: 999, cls: "" } });
  await c("zed@example.com", { act: "card", pet: { kind: "apple", name: "Zz", level: 3 } });
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Zed" })).status, 409); // not in the household
  assert.equal((await c("alex@example.com", { act: "challenge", week: "2020-01-06", i: 2, kind: "choose", to: "Sam" })).status, 409); // a day gone by
  let r = await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Sam" });
  assert.equal(r.status, 200);
  assert.equal(r.body.state.pets.Sam.name, "Nanab"); assert.equal(r.body.state.pets.Sam.level, 100); assert.ok(!r.body.state.pets.Zed);
  const id = r.body.state.battles[0].id;
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Sam" })).status, 409); // already one
  assert.equal((await c("alex@example.com", { act: "answer", id, accept: true })).status, 409); // only Sam can answer
  r = await c("sam@example.com", { act: "answer", id, accept: true });
  const b = r.body.state.battles.find((x) => x.id === id);
  assert.equal(b.status, "done"); assert.ok(["Alex", "Sam"].includes(b.winner));
  const last = b.rounds[b.rounds.length - 1], winIdx = b.winner === "Alex" ? 0 : 1, lands = (r, n) => r.filter((x) => ["hit", "special", "opener"].includes(x.move) && x.by === n).length;
  assert.equal(last.by, winIdx); assert.equal(lands(b.rounds, winIdx), battle.hpOf(b.pets[1 - winIdx]));
  assert.ok(lands(b.rounds, 1 - winIdx) < battle.hpOf(b.pets[winIdx]));
  assert.equal((await c("sam@example.com", { act: "answer", id, accept: true })).status, 409); // settled
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "choose", to: "Sam" })).status, 409); // settled for that day
  { // the winner of "who makes/buys" picks who's on dinner
    const s5 = { pets: { A: { kind: "potato", name: "A", level: 100, cls: "" }, B: { kind: "pear", name: "B", level: 1, cls: "" } }, battles: [], settings: { people: [{ name: "Ann" }, { name: "Gran" }] } };
    battle.battleAct(s5, "challenge", { week, i: 3, kind: "cook", to: "B" }, "A", "2029-12-31", ["A", "B"]);
    battle.battleAct(s5, "answer", { id: s5.battles[0].id, accept: true }, "B", "2029-12-31", ["A", "B"]);
    const bt = s5.battles[0], win = bt.winner, lose = win === "A" ? "B" : "A";
    assert.throws(() => battle.battleAct(s5, "assign", { id: bt.id, name: "Gran" }, lose, "2029-12-31", ["A", "B"]));
    assert.throws(() => battle.battleAct(s5, "assign", { id: bt.id, name: "Stranger" }, win, "2029-12-31", ["A", "B"]));
    battle.battleAct(s5, "assign", { id: bt.id, name: "Gran" }, win, "2029-12-31", ["A", "B"]); assert.equal(bt.cook, "Gran");
    battle.battleAct(s5, "assign", { id: bt.id, name: lose }, win, "2029-12-31", ["A", "B"]); assert.equal(bt.cook, lose);
  }
  { // a wizard who turns back time and wins clears the dinner the first winner picked; losing the redo leaves it
    const run = (rand) => {
      const s = { pets: { A: { kind: "potato", name: "A", level: 12, cls: "ranger" }, W: { kind: "pear", name: "W", level: 12, cls: "wizard" } }, battles: [],
        plans: { [week]: { days: [null, null, null, { recipe: "saag-paneer", status: "cook", locked: false }, null, null, null] } } };
      battle.battleAct(s, "challenge", { week, i: 3, kind: "choose", to: "W", ambush: true }, "A", "2029-12-31", ["A", "W"]);
      const bt = s.battles[0]; if (bt.winner !== "A") return null; // only the case where the ranger won first
      battle.battleAct(s, "redo", { id: bt.id }, "W", "2029-12-31", ["A", "W"], rand);
      return { s, bt };
    };
    let cleared = 0, kept = 0;
    for (let n = 0; n < 200 && !(cleared && kept); n++) {
      const r = run(Math.random); if (!r) continue;
      const day = r.s.plans[week].days[3];
      if (r.bt.winner === "W") { assert.equal(day.recipe, null); assert.equal(day.status, "cook"); cleared++; }
      else { assert.equal(day.recipe, "saag-paneer"); kept++; }
    }
    assert.ok(cleared && kept, `cleared ${cleared}, kept ${kept}`);
  }
  r = await c("alex@example.com", { act: "challenge", week, i: 2, kind: "cook", to: "Sam" });
  const id2 = r.body.state.battles.find((x) => x.kind === "cook").id;
  r = await c("sam@example.com", { act: "answer", id: id2, accept: false });
  assert.equal(r.body.state.battles.find((x) => x.id === id2).status, "declined");
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 2, kind: "cook", to: "Sam" })).status, 200); // a declined one can be asked again
  const st = (await call("/api/state", { e, email: "alex@example.com" })).body.state;
  assert.equal(st.battles.length, 3);
  // abilities: Alex's wizard can redo a lost fight once a week; a ranger ambushes without an answer, once a week; a knight who loses comes back stronger
  const lostBy = (name) => st.battles.find((x) => x.status === "done" && x.winner !== name);
  if (lostBy("Alex")) {
    const red = await c("alex@example.com", { act: "redo", id: lostBy("Alex").id });
    assert.equal(red.status, 200); const rb = red.body.state.battles.find((x) => x.id === lostBy("Alex").id);
    assert.equal(rb.redone, "Alex"); assert.ok(rb.first);
  }
  assert.equal((await c("sam@example.com", { act: "redo", id: st.battles[0].id })).status, 409); // Sam's no wizard
  assert.equal((await c("alex@example.com", { act: "challenge", week, i: 4, kind: "cook", to: "Sam", ambush: true })).status, 409); // Alex's no ranger
  await c("sam@example.com", { act: "card", pet: { kind: "pear", name: "Nana", level: 20, cls: "ranger" } });
  r = await c("sam@example.com", { act: "challenge", week, i: 5, kind: "cook", to: "Alex", ambush: true });
  assert.equal(r.status, 200); assert.equal(r.body.state.battles.find((x) => x.i === 5).status, "done");
  assert.equal((await c("sam@example.com", { act: "challenge", week, i: 6, kind: "cook", to: "Alex", ambush: true })).status, 409); // once a week
  for (let n = 0; n < 20; n++) { // a bard's win settles both questions for the day
    const s3 = { pets: { A: { kind: "potato", name: "A", level: 5, cls: "bard" }, B: { kind: "pear", name: "B", level: 5, cls: "" } }, battles: [] };
    battle.battleAct(s3, "challenge", { week, i: 1, kind: "cook", to: "B" }, "A", "2029-12-31", ["A", "B"]);
    battle.battleAct(s3, "challenge", { week, i: 1, kind: "choose", to: "A" }, "B", "2029-12-31", ["A", "B"]);
    battle.battleAct(s3, "answer", { id: s3.battles[0].id, accept: true }, "B", "2029-12-31", ["A", "B"]);
    const won = s3.battles[0].winner === "A", other = s3.battles.filter((x) => x.kind === "choose");
    assert.equal(!!s3.battles[0].encore, won);
    if (won) { assert.equal(other.find((x) => x.encoreOf).winner, "A"); assert.equal(other.find((x) => !x.encoreOf).status, "off"); }
    else assert.equal(other.length, 1);
  }
  { // a bard's encore comes round once a fortnight
    const s4 = { pets: { A: { kind: "potato", name: "A", level: 100, cls: "bard" }, B: { kind: "pear", name: "B", level: 1, cls: "" } }, battles: [] };
    const fight = (i, today) => { battle.battleAct(s4, "challenge", { week, i, kind: "cook", to: "B" }, "A", today, ["A", "B"]); const b = s4.battles[s4.battles.length - 1]; battle.battleAct(s4, "answer", { id: b.id, accept: true }, "B", today, ["A", "B"]); return b; };
    const enc = []; for (const [i, d] of [[0, "2030-01-01"], [1, "2030-01-02"], [2, "2030-01-03"]]) { const b = fight(i, d); if (b.winner === "A") enc.push([d, !!b.encore]); }
    assert.ok(enc.filter((x) => x[1]).length <= 1, JSON.stringify(enc));
    if (enc.length) assert.equal(enc[0][1], true);
  }
  const cards = { A: { kind: "potato", name: "A", level: 5, cls: "knight" }, B: { kind: "pear", name: "B", level: 5, cls: "" } };
  for (let n = 0; n < 20; n++) {
    const s2 = { pets: structuredClone(cards), battles: [] };
    battle.battleAct(s2, "challenge", { week, i: 1, kind: "cook", to: "B" }, "A", "2029-12-31", ["A", "B"]);
    battle.battleAct(s2, "answer", { id: s2.battles[0].id, accept: true }, "B", "2029-12-31", ["A", "B"]);
    assert.equal(!!s2.pets.A.vow, s2.battles[0].winner === "B"); // swore to do better only after losing
  }
  // the fight itself: always three winning hits with the last one winning, whatever the luck
  const CL = ["", "knight", "wizard", "bard", "ranger"];
  for (let n = 0; n < 2000; n++) { // every pairing of classes: right number of hits, the winner lands the last, class moves where they should be
    const p = [{ level: 1 + (n % 50), cls: CL[n % 5] }, { level: 100 - (n % 70), cls: CL[Math.floor(n / 5) % 5] }];
    const f = battle.rollFight(p[0], p[1]), r = f.rounds, lands = (k) => r.filter((x) => ["hit", "special", "opener"].includes(x.move) && x.by === k).length;
    const lastHit = [...r].reverse().find((x) => x.move !== "block");
    assert.equal(lastHit.by, f.winner); assert.ok(["hit", "special", "opener"].includes(lastHit.move));
    assert.equal(lands(f.winner), battle.hpOf(p[1 - f.winner])); assert.ok(lands(1 - f.winner) < battle.hpOf(p[f.winner]));
    if (p.some((x) => x.cls === "ranger")) assert.equal(r[0].move, "opener"); else assert.ok(!r.some((x) => x.move === "opener"));
    r.forEach((x, j) => { if (x.move === "sleep") { assert.equal(p[x.by].cls, "bard"); assert.equal(r[j + 1].by, x.by); } if (x.move === "block") assert.equal(p[1 - x.by].cls, "wizard"); });
    assert.ok(r.length <= 14, String(r.length));
  }
  { // before abilities, classes are even overall, with a small rock-paper-scissors edge one way round each link
    const CLS = ["knight", "wizard", "bard", "ranger"], rate = {};
    for (const x of CLS) for (const y of CLS) if (x !== y) {
      let w = 0; for (let n = 0; n < 4000; n++) if (!battle.rollFight({ level: 20, cls: x }, { level: 20, cls: y }).winner) w++;
      rate[x + ">" + y] = w / 4000;
    }
    for (const x of CLS) { const o = CLS.filter((y) => y !== x).reduce((t, y) => t + rate[x + ">" + y], 0) / 3; assert.ok(o > 0.47 && o < 0.53, `${x} ${o}`); }
    for (const k of ["knight>ranger", "ranger>wizard", "wizard>bard", "bard>knight"]) assert.ok(rate[k] > 0.51, k);
    // abilities: an ambusher gets a small edge; a wizard on low mana a big handicap; a knight's comeback a boost
    const share = (a, b, o, n = 6000) => { let w = 0; for (let k = 0; k < n; k++) if (!battle.rollFight(a, b, Math.random, o).winner) w++; return w / n; };
    assert.ok(Math.abs(share({ level: 20, cls: "" }, { level: 20, cls: "" }, { ambush: true }) - 0.55) < 0.03);
    assert.ok(Math.abs(share({ level: 20, cls: "wizard" }, { level: 20, cls: "wizard" }, { lowMana: 0 }) - 0.25) < 0.03);
    assert.ok(Math.abs(share({ level: 20, cls: "knight", vow: true }, { level: 20, cls: "knight" }) - 0.62) < 0.03);
    for (let k = 0; k < 300; k++) { const f = battle.rollFight({ level: 9, cls: "wizard" }, { level: 9, cls: "bard" }, Math.random, { lowMana: 0 }); assert.ok(!f.rounds.some((r) => (r.by === 0 && r.move === "special") || (r.by === 1 && r.move === "block"))); } // no magic on low mana
  }
  let low = 0; for (let n = 0; n < 2000; n++) if (battle.rollFight({ level: 1, cls: "" }, { level: 100, cls: "bard" }).winner === 0) low++;
  assert.ok(low > 400 && low < 800, String(low)); // the underdog still wins about a quarter of the time
});

await test("test version: an admin's pretend opponent keeps its pet while the admin's phone checks in, and can be challenged", async () => {
  const e = makeEnv({ STAGING: "1", HOUSEHOLDS: JSON.stringify({ h: { "admin@example.com": "Ann" } }) });
  const c = (path, body) => call(path, { e, email: "admin@example.com", body });
  const week = "2030-01-07";
  // an opponent set up before it had a name of its own (older test data) still counts
  await c("/api/battle", { act: "card", pet: { kind: "potato", name: "Pip", level: 12, cls: "ranger" } });
  let r = await c("/api/admin/battle-test", { act: "rival", name: "Rival", pet: { kind: "pear", name: "x", level: 9, cls: "" } });
  assert.equal(r.status, 200);
  for (let n = 0; n < 3; n++) r = await c("/api/battle", { act: "card", pet: { kind: "potato", name: "Pip", level: 13 + n, cls: "ranger" } });
  assert.ok(r.body.state.pets.Rival, "kept");
  r = await c("/api/battle", { act: "challenge", week, i: 2, kind: "cook", to: "Rival", ambush: true });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state.battles[0].status, "done");
  r = await c("/api/admin/battle-test", { act: "rival", name: "Bob", pet: { kind: "carrot", name: "x", level: 9, cls: "bard" } });
  assert.ok(r.body.state.pets.Bob && !r.body.state.pets.Rival);
  r = await c("/api/battle", { act: "card", pet: { kind: "potato", name: "Pip", level: 20, cls: "ranger" } });
  assert.ok(r.body.state.pets.Bob, "a named one is kept too");
  assert.equal((await c("/api/admin/battle-test", { act: "rival", name: "Ann", pet: { kind: "carrot", name: "x", level: 9 } })).status, 409); // yourself
  // and never on the live version
  const live = makeEnv({ HOUSEHOLDS: JSON.stringify({ h: { "admin@example.com": "Ann" } }) });
  assert.equal((await call("/api/admin/battle-test", { e: live, email: "admin@example.com", body: { act: "clear" } })).status, 404);
});

await test("sandbox: on the live app the screen code isn't sent and every sandbox tool is refused, even for an admin", async () => {
  const H = JSON.stringify({ h: { "admin@example.com": "Ann" } }), live = makeEnv({ HOUSEHOLDS: H }), st = makeEnv({ STAGING: "1", HOUSEHOLDS: H });
  const file = async (e) => (await call("/sandbox.js", { e, email: "admin@example.com" })).body;
  assert.equal(await file(live), "/* test version only */\n");
  assert.notEqual(await file(st), "/* test version only */\n");
  for (const [path, body] of [["/api/admin/pot-sandbox", { act: "emptyPot" }], ["/api/admin/pot-odds", { level: 20 }], ["/api/admin/pot-test", { on: true }], ["/api/admin/battle-test", { act: "clear" }]]) {
    const st2 = (await call(path, { e: live, email: "admin@example.com", body })).status;
    assert.ok(st2 === 403 || st2 === 404, `${path} gave ${st2}`);
  }
  // the pretend opponent isn't kept on the live app: a card for someone not in the household is dropped
  await call("/api/battle", { e: live, email: "admin@example.com", body: { act: "card", pet: { kind: "potato", name: "Pip", level: 12, cls: "" } } });
  const r = await call("/api/battle", { e: live, email: "admin@example.com", body: { act: "challenge", week: "2030-01-07", i: 2, kind: "cook", to: "Rival" } });
  assert.equal(r.status, 409);
});

console.log(`\n${passed} tests passed`);
