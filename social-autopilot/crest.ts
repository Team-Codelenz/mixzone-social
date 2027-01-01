import { isFreeAgent } from "./extract.ts";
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
const VERSION = 2;
const GAP_MS = 2200;

const ALIAS: Record<string, string> = {
  "wolves": "Wolverhampton Wanderers",
  "wolverhampton": "Wolverhampton Wanderers",
  "west ham": "West Ham United",
  "spurs": "Tottenham Hotspur",
  "tottenham": "Tottenham Hotspur",
  "man united": "Manchester United",
  "man utd": "Manchester United",
  "manchester utd": "Manchester United",
  "man city": "Manchester City",
  "newcastle": "Newcastle United",
  "brighton": "Brighton and Hove Albion",
  "brighton hove albion": "Brighton and Hove Albion",
  "forest": "Nottingham Forest",
  "nottm forest": "Nottingham Forest",
  "leeds": "Leeds United",
  "psg": "Paris Saint Germain",
  "paris sg": "Paris Saint Germain",
  "paris saint germain": "Paris Saint Germain",
  "inter": "Inter Milan",
  "internazionale": "Inter Milan",
  "inter milano": "Inter Milan",
  "milan": "AC Milan",
  "bayern": "Bayern Munich",
  "bayern munchen": "Bayern Munich",
  "dortmund": "Borussia Dortmund",
  "bvb": "Borussia Dortmund",
  "leipzig": "RB Leipzig",
  "leverkusen": "Bayer Leverkusen",
  "atletico": "Atletico Madrid",
  "atletico de madrid": "Atletico Madrid",
  "barca": "Barcelona",
  "sporting": "Sporting CP",
  "sporting lisbon": "Sporting CP",
  "al hilal": "Al Hilal SFC",
  "al nassr": "Al Nassr",
  "al ittihad": "Al Ittihad Jeddah",
  "al ahli": "Al Ahli Saudi",
};

const TEAM: Record<string, string> = {
  "Al Hilal SFC": "Al-Hilal",
  "Al Ittihad Jeddah": "Al-Ittihad",
  "Al Ahli Saudi": "Al-Ahli",
};

let last = 0;
async function gap(): Promise<void> {
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
}

export function crestKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function core(name: string): string {
  return crestKey(name).replace(NOISE, " ").replace(/\s+/g, " ").trim();
}

export function aliasFor(name: string): string | null {
  return ALIAS[core(name)] ?? ALIAS[crestKey(name)] ?? null;
}

export function pickTeam(name: string, teams: Team[], alias: string | null = aliasFor(name)): string | null {
  const soccer = teams.filter((t) => t.strSport === "Soccer" && t.strBadge);
  const want = core(alias ? TEAM[alias] ?? alias : name);
  const adult = soccer.filter((t) => t.strGender !== "Female" && (!YOUTH.test(t.strTeam ?? "") || YOUTH.test(name)));
  const names = (t: Team) => [t.strTeam ?? "", ...(t.strTeamAlternate ?? "").split(",")].map(core).filter(Boolean);
  const exact = adult.find((t) => names(t).includes(want));
  const hit = exact ?? (alias ? undefined : adult.find((t) => names(t).some((n) => n.startsWith(`${want} `))));
  return hit?.strBadge ?? null;
}

export function crestFinder(fetcher: typeof fetch = fetch, key = "123") {
  return async (name: string): Promise<string | null> => {
    const alias = aliasFor(name);
    const queries = alias ? [alias] : [...new Set([name.trim(), core(name)].filter((q) => q.length >= 3))];
    for (const q of queries) {
      const url = `https://www.thesportsdb.com/api/v1/json/${key}/searchteams.php?t=${encodeURIComponent(q)}`;
      let body: { teams?: Team[] | null } | null = null;
      for (let attempt = 0; ; attempt++) {
        if (fetcher === fetch) await gap();
        const res = await fetcher(url);
        const text = await res.text();
        try {
          body = res.ok ? JSON.parse(text) : null;
        } catch {
          body = null;
        }
        if (body) break;
        if (attempt >= 3) throw new Error(`crest ${res.status}`);
        if (fetcher === fetch) await new Promise((r) => setTimeout(r, 8000));
      }
      const badge = pickTeam(name, body?.teams ?? [], alias);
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
      if (!name || isFreeAgent(name)) continue;
      const k = crestKey(name);
      const known = state.crests[k];
      const stale = known && (known.v !== VERSION || (known.url === null && now.getTime() - new Date(known.at).getTime() > RETRY_MS));
      if (!known || stale) {
        try {
          state.crests[k] = { url: await find(name), at: now.toISOString(), v: VERSION };
        } catch (error) {
          console.error("crest lookup failed", name, String(error));
          continue;
        }
      }
      s.crests = { ...s.crests, [side]: state.crests[k].url };
    }
  }
}
