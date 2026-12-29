import type { State, Story } from "./plan.ts";

interface Team {
  strTeam?: string;
  strTeamAlternate?: string;
  strSport?: string;
  strBadge?: string;
  strGender?: string;
}

const YOUTH = /\b(women|womens|ladies|feminin|femenino|u\d{2}|ii|b|reserves?|youth|academy)\b/i;
const NOISE = /\b(fc|afc|cf|sc|ac|bsc|sv|ssc|ss|cd|ud|rc|as|sk|fk|nk|bk|if|ik|calcio|club|de|futbol|football)\b/g;
const RETRY_MS = 7 * 86400_000;

export function crestKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function core(name: string): string {
  return crestKey(name).replace(NOISE, " ").replace(/\s+/g, " ").trim();
}

export function pickTeam(name: string, teams: Team[]): string | null {
  const soccer = teams.filter((t) => t.strSport === "Soccer" && t.strBadge);
  const want = core(name);
  const adult = soccer.filter((t) => t.strGender !== "Female" && (!YOUTH.test(t.strTeam ?? "") || YOUTH.test(name)));
  const names = (t: Team) => [t.strTeam ?? "", ...(t.strTeamAlternate ?? "").split(",")].map(core).filter(Boolean);
  const exact = adult.find((t) => names(t).includes(want));
  const hit = exact ?? adult.find((t) => names(t).some((n) => n.includes(want) || want.includes(n)));
  return hit?.strBadge ?? null;
}

export function crestFinder(fetcher: typeof fetch = fetch, key = "123") {
  return async (name: string): Promise<string | null> => {
    const queries = [...new Set([name.trim(), core(name)].filter((q) => q.length >= 3))];
    for (const q of queries) {
      const url = `https://www.thesportsdb.com/api/v1/json/${key}/searchteams.php?t=${encodeURIComponent(q)}`;
      const res = await fetcher(url);
      if (!res.ok) throw new Error(`crest ${res.status}`);
      const body = await res.json().catch(() => null) as { teams?: Team[] | null } | null;
      const badge = pickTeam(name, body?.teams ?? []);
      if (badge) return `${badge}/small`;
    }
    return null;
  };
}

export async function attachCrests(state: State, stories: Story[], find: (name: string) => Promise<string | null>, now = new Date()): Promise<void> {
  state.crests ??= {};
  for (const s of stories) {
    for (const side of ["from", "to"] as const) {
      const name = side === "from" ? s.fact.from_club : s.fact.to_club;
      if (!name) continue;
      const k = crestKey(name);
      const known = state.crests[k];
      const stale = known && known.url === null && now.getTime() - new Date(known.at).getTime() > RETRY_MS;
      if (!known || stale) {
        try {
          state.crests[k] = { url: await find(name), at: now.toISOString() };
        } catch (error) {
          console.error("crest lookup failed", name, String(error));
          continue;
        }
      }
      s.crests = { ...s.crests, [side]: state.crests[k].url };
    }
  }
}
