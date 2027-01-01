import type { TransferFact } from "./extract.ts";
import { playerPage, wikitext } from "./photo.ts";

export interface Grund {
  wert: string;
  text: string;
  saison: string;
}

export interface SeasonLine {
  division: string;
  leagueApps: number;
  leagueGoals: number;
  apps: number;
  goals: number;
  asOf: Date;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function seasonOf(now: Date): [number, number] {
  const y = now.getUTCFullYear();
  return now.getUTCMonth() >= 6 ? [y, y + 1] : [y - 1, y];
}

export function updatedDate(text: string): Date | null {
  const a = text.match(/\{\{\s*(?:updated|as of)\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/i);
  if (a) return new Date(Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3])));
  const b = text.match(/\{\{\s*updated\s*\|[^}]*?(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i);
  if (b && MONTHS.includes(b[2].toLowerCase())) return new Date(Date.UTC(Number(b[3]), MONTHS.indexOf(b[2].toLowerCase()), Number(b[1])));
  const c = text.match(/\{\{\s*updated\s*\|[^}]*?([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/i);
  if (c && MONTHS.includes(c[1].toLowerCase())) return new Date(Date.UTC(Number(c[3]), MONTHS.indexOf(c[1].toLowerCase()), Number(c[2])));
  return null;
}

function clean(cell: string): string {
  return cell
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{efn[^{}]*\}\}/gi, "")
    .replace(/\{\{nowrap\|([^{}]*)\}\}/gi, "$1")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .trim();
}

function cells(row: string): string[] {
  const out: string[] = [];
  for (const line of row.split("\n")) {
    const l = line.trim();
    if (!l.startsWith("|") && !l.startsWith("!")) continue;
    for (const raw of l.slice(1).split(/\|\||!!/)) {
      const attr = raw.match(/^\s*((?:rowspan|colspan|style|class)[^|[\]]*)\|(.*)$/i);
      const span = attr ? Number((attr[1].match(/colspan\s*=\s*"?(\d+)/i) ?? [])[1] ?? 1) : 1;
      if (attr && /rowspan/i.test(attr[1])) continue;
      const v = clean(attr ? attr[2] : raw);
      for (let i = 0; i < span; i++) out.push(v);
    }
  }
  return out;
}

export function parseSeason(text: string, now: Date): SeasonLine | null {
  const start = text.search(/==\s*Career statistics\s*==/i);
  if (start < 0) return null;
  const rest = text.slice(start);
  const end = rest.search(/\n===\s*International/i);
  const club = end > 0 ? rest.slice(0, end) : rest.slice(0, 20000);
  const asOf = updatedDate(club);
  if (!asOf) return null;
  const [a, b] = seasonOf(now);
  const label = new RegExp(`(^|[^0-9])${a}[–-](${String(b).slice(2)}|${b})([^0-9]|$)`);
  const rows = club.split(/\n\|-/).filter((r) => r.split("\n").some((l) => /^\s*\|/.test(l) && label.test(clean(l))));
  if (!rows.length) return null;
  const c = cells(rows[rows.length - 1]);
  const at = c.findIndex((x) => label.test(x));
  if (at < 0) return null;
  const after = c.slice(at + 1);
  const division = after[0] ?? "";
  const nums = after.slice(1).map((x) => (/^\d+$/.test(x) ? Number(x) : null));
  if (nums.length < 4 || nums[0] === null || nums[1] === null) return null;
  const apps = nums[nums.length - 2];
  const goals = nums[nums.length - 1];
  if (apps === null || goals === null || apps < nums[0]! || goals < nums[1]!) return null;
  return { division: /^\d/.test(division) ? "" : division, leagueApps: nums[0]!, leagueGoals: nums[1]!, apps, goals, asOf };
}

export function reasons(line: SeasonLine, now: Date, position: string | null = null, maxAgeDays = 14): Grund[] {
  if (now.getTime() - line.asOf.getTime() > maxAgeDays * 86400_000 || line.asOf.getTime() > now.getTime() + 86400_000) return [];
  const [a, b] = seasonOf(now);
  const tag = `${a}/${String(b).slice(2)} · as of ${line.asOf.getUTCDate()} ${SHORT[line.asOf.getUTCMonth()]}`;
  const keeper = /goal ?keeper/i.test(position ?? "");
  const out: Grund[] = [];
  if (!keeper && line.goals >= 3) {
    out.push({ wert: String(line.goals), text: "goals in all competitions", saison: tag });
    if (line.division && line.leagueGoals >= 2) out.push({ wert: String(line.leagueGoals), text: `${line.division} goals`, saison: tag });
    if (line.apps >= 5 && line.goals / line.apps >= 0.5) out.push({ wert: (line.goals / line.apps).toFixed(1), text: "goals per game", saison: tag });
    if (out.length < 2 && line.apps >= 5) out.push({ wert: String(line.apps), text: "appearances, all competitions", saison: tag });
  } else {
    if (line.apps >= 5) out.push({ wert: String(line.apps), text: "appearances, all competitions", saison: tag });
    if (line.division && line.leagueApps >= 5) out.push({ wert: String(line.leagueApps), text: `${line.division} appearances`, saison: tag });
  }
  return out.length >= 2 ? out.slice(0, 3) : [];
}

export function question(f: TransferFact): string {
  const club = f.to_club ?? "them";
  return f.stage === "done" || f.stage === "confirmed" ? `Good signing for ${club}?` : `Would he fit at ${club}?`;
}

export async function seasonReasons(f: TransferFact, now: Date, fetcher: typeof fetch = fetch): Promise<Grund[]> {
  const name = [f.player_first_name, f.player_last_name].filter(Boolean).join(" ").trim();
  if (!name) return [];
  try {
    const page = await playerPage(name, fetcher, [f.from_club ?? "", f.to_club ?? ""], f.age ?? null, now);
    if (!page) return [];
    const line = parseSeason(await wikitext(String(page.title), fetcher), now);
    const out = line ? reasons(line, now, f.position) : [];
    console.log("stats", name, line ? `${line.goals}/${line.apps} ${line.asOf.toISOString().slice(0, 10)}` : "-", out.length);
    return out;
  } catch (error) {
    console.error("stats failed", name, String(error).slice(0, 200));
    return [];
  }
}
