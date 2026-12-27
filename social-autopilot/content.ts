import type { Stage, TransferFact } from "./extract.ts";
import type { Story } from "./plan.ts";

const STUFE: Record<Stage, string> = {
  rumour: "geruecht",
  negotiation: "verhandlung",
  done: "fix",
  confirmed: "offiziell",
  collapsed: "geplatzt",
};

const STAGE_WORD: Record<Stage, string> = {
  rumour: "Rumour",
  negotiation: "In talks",
  done: "Agreed",
  confirmed: "Official",
  collapsed: "Off",
};

const PALETTE = ["#1C3F8C", "#B3122E", "#0F7A4A", "#5B2A86", "#C25E00", "#0B6E8A", "#3A3F47", "#8A6D00"];

const LEAGUE_TAG: Record<string, string> = {
  "premier league": "#PremierLeague",
  "bundesliga": "#Bundesliga",
  "laliga": "#LaLiga",
  "la liga": "#LaLiga",
  "serie a": "#SerieA",
  "ligue 1": "#Ligue1",
};

export function clubCode(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const filler = ["FC", "SC", "SV", "AC", "AS", "CF", "SK", "VfB", "VfL", "TSV", "AFC", "The", "Club", "de", "of"];
  const meaningful = words.filter((w) => !filler.includes(w));
  const source = meaningful.length > 0 ? meaningful : words;
  if (source.length === 0) return "XXX";
  if (source.length === 1) return source[0].slice(0, 3).toUpperCase().padEnd(3, "X");
  if (source.length === 2) return (source[0][0] + source[1].slice(0, 2)).toUpperCase();
  return source.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
}

export function clubColor(name: string, given: string | null, avoid?: string): string {
  if (given && given !== avoid) return given;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  let c = PALETTE[h % PALETTE.length];
  if (c === avoid) c = PALETTE[(h + 1) % PALETTE.length];
  return c;
}

export function viennaStamp(d: Date): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d).replace(" ", "T");
}

function playerInfo(f: TransferFact): string {
  const parts = [f.position, f.age ? String(f.age) : null].filter(Boolean);
  return parts.join(", ");
}

export function templateData(story: Story, now: Date): Record<string, unknown> {
  const f = story.fact;
  const to = clubColor(f.to_club!, f.to_color);
  const from = clubColor(f.from_club!, f.from_color, to);
  return {
    lang: "en",
    stufe: STUFE[f.stage],
    zeit: viennaStamp(now),
    spieler: { vorname: f.player_first_name ?? "", nachname: f.player_last_name, info: playerInfo(f) },
    von: { kurz: clubCode(f.from_club!), name: f.from_club, farbe: from },
    nach: { kurz: clubCode(f.to_club!), name: f.to_club, farbe: to },
    abloese: f.is_loan ? { mio: null, text: "Loan" } : { mio: f.fee_millions, text: "Reported fee" },
    quelle: { name: story.source, medium: true },
    zusammenfassung: f.summary,
    fussnote: `Reported by ${story.source}. Summary by Mixzone.`,
  };
}

export function hashtags(stories: Story[]): string {
  const league = stories.map((s) => LEAGUE_TAG[(s.fact.league ?? "").toLowerCase()]).find(Boolean);
  return ["#TransferNews", league ?? "#Football", "#Mixzone"].join(" ");
}

function line(s: Story): string {
  const f = s.fact;
  const name = [f.player_first_name, f.player_last_name].filter(Boolean).join(" ");
  const fee = f.is_loan ? "loan" : f.fee_millions ? `€${f.fee_millions}m` : "fee tbc";
  return `${STAGE_WORD[f.stage]}: ${name}, ${f.from_club} to ${f.to_club} (${fee}). Source: ${s.source}.`;
}

export function roundupCaption(stories: Story[], now: Date): string {
  const { hour } = { hour: Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "2-digit", hourCycle: "h23" }).format(now)) };
  const head = hour < 16 ? "Transfer update." : "Evening transfer update.";
  return [
    head,
    `${stories.length} moves you need to know, laid out plainly. Swipe through.`,
    "",
    ...stories.map(line),
    "",
    "Follow for every move this window.",
    "",
    hashtags(stories),
  ].join("\n");
}
