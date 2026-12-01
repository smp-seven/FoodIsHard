/* FoodIsHard: quests. The server keeps the clock and decides what comes back; this keeps the phone's pet in step. */

/** Keep the phone's pet in step with the server's quest: sent off from another phone, or brought home (collected elsewhere, or a lost reply). */
function potSyncAway(v) {
  if (v && petCan("reset")) FIHPet.reset(v.petReset); // everyone's pets were started again: this phone's too
  const p = globalThis.FIHPet && FIHPet.current(); if (!p || !v) return false;
  if (!petCan("setAway")) return false;
  if (v.quest && !p.away) { FIHPet.setAway(v.quest.until); return true; }
  if (!v.quest && p.away) { FIHPet.setAway(0); return true; }
  return false;
}

/** Quests, for the pet's own screen: the server keeps the clock and decides what comes back. */
globalThis.FIHQuest = {
  start: async (level, cls) => { const r = await potCall("api/pot/quest", { act: "start", level, cls }); app.pot = r; potFetchedAt = Date.now(); return { until: r.quest.until }; },
  collect: async () => {
    const r = await potCall("api/pot/quest", { act: "collect" }); app.pot = r; potFetchedAt = Date.now(); potUpdateEntry();
    const pet = FIHPet.current() || { name: "It" }, crop = (id) => ((r.seeds || []).find((x) => x.id === id) || {}).crop;
    // an ordinary find is the veg itself, straight into the pot; a special one is a seed, for the tin
    const veg = r.found.filter((id) => !r.special[id]), seeds = r.found.filter((id) => r.special[id]);
    const bits = [...veg.map((id) => `some ${potName(crop(id) || id)}`), ...seeds.map((id) => `${anA(seedName(id))} ${seedName(id).toLowerCase()} seed`)];
    const list = bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}` : bits[0];
    const after = [veg.length ? (!seeds.length ? " Into the pot they go." : ` The ${potName(crop(veg[0]) || veg[0])} went in the pot.`) : "",
      seeds.length && r.overflow.length < seeds.length ? ` ${seeds.length - r.overflow.length > 1 ? "The seeds are" : "The seed's"} in your seed tin.` : "",
      r.overflow.length ? " Your seed tin's full: choose what to keep." : ""].join("");
    return { say: `${pet.name} found ${list}!${after}` };
  },
  /** A find waiting because the tin was full (shown on the pet's screen and under the plot). */
  pending: () => { const v = app.pot || {}; return (v.pending || []).length ? { seed: v.pending[0], tin: v.tin || [], name: (id) => seedName(id) } : null; },
  resolve: async (seed, out) => { app.pot = await potCall("api/pot/tin", out ? { seed, act: "swap", out } : { seed, act: "toss" }); potFetchedAt = Date.now(); potUpdateEntry(); },
};
