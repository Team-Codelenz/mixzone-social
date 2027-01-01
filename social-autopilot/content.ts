import { isFreeAgent, type Stage, type TransferFact } from "./extract.ts";
import type { BestXi, Countdown, DeadlineDay, Line, Spenders, Story, WindowOpen } from "./plan.ts";
import type { Photo } from "./photo.ts";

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
    von: isFreeAgent(f.from_club) ? FA_BOX : { kurz: clubCode(f.from_club!), name: f.from_club, farbe: from, wappen: story.crests?.from ?? null },
    nach: { kurz: clubCode(f.to_club!), name: f.to_club, farbe: to, wappen: story.crests?.to ?? null },
    abloese: f.is_loan ? { mio: null, text: "Loan" } : isFreeAgent(f.from_club) && !f.fee_millions ? { mio: null, text: "Free" } : { mio: f.fee_millions, text: "Reported fee" },
    quelle: { name: story.source, medium: true },
    zusammenfassung: f.summary,
    fussnote: `Reported by ${story.source}. Summary by Mixzone.`,
  };
}

const CLUB_TAG: Record<string, string> = {
  "arsenal": "#Arsenal",
  "chelsea": "#ChelseaFC",
  "liverpool": "#LFC",
  "manchester city": "#ManCity",
  "manchester united": "#MUFC",
  "tottenham hotspur": "#COYS",
  "tottenham": "#COYS",
  "newcastle united": "#NUFC",
  "aston villa": "#AVFC",
  "real madrid": "#RealMadrid",
  "barcelona": "#FCBarcelona",
  "fc barcelona": "#FCBarcelona",
  "atletico madrid": "#AtleticoMadrid",
  "bayern munich": "#FCBayern",
  "fc bayern munich": "#FCBayern",
  "bayern": "#FCBayern",
  "borussia dortmund": "#BVB",
  "bayer leverkusen": "#Bayer04",
  "paris saint germain": "#PSG",
  "psg": "#PSG",
  "juventus": "#Juventus",
  "inter milan": "#Inter",
  "inter": "#Inter",
  "ac milan": "#ACMilan",
  "milan": "#ACMilan",
  "napoli": "#Napoli",
  "as roma": "#ASRoma",
  "roma": "#ASRoma",
  "al nassr": "#AlNassr",
  "al hilal": "#AlHilal",
  "al ittihad": "#AlIttihad",
};

function clubKey(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function clubTag(name: string | null): string | null {
  if (!name || isFreeAgent(name)) return null;
  const known = CLUB_TAG[clubKey(name)];
  if (known) return known;
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["FC", "AFC", "CF", "SC", "AC", "The"].includes(w));
  const tag = words.join("");
  return tag.length >= 3 ? `#${tag}` : null;
}

export function hashtags(stories: Story[]): string {
  const league = stories.map((s) => LEAGUE_TAG[(s.fact.league ?? "").toLowerCase()]).find(Boolean);
  const clubs = stories.flatMap((s) => [clubTag(s.fact.to_club), clubTag(s.fact.from_club)]).filter((t): t is string => !!t);
  const player = stories.length === 1 ? playerTag(stories[0].fact.player_first_name, stories[0].fact.player_last_name) : null;
  const tags = [...[...new Set(clubs)].slice(0, 2), player, league, "#TransferNews", "#TransferWindow"].filter((t): t is string => !!t);
  return [...[...new Set(tags)].slice(0, 4), "#foryou"].join(" ");
}

export function playerTag(first: string | null, last: string | null): string | null {
  const name = `${first ?? ""}${last ?? ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/ø/g, "o").replace(/ł/g, "l").replace(/ß/g, "ss").replace(/[^A-Za-z0-9]/g, "");
  return name.length >= 3 ? `#${name}` : null;
}

function searchLine(stories: Story[]): string {
  const clubs = [...new Set(stories.flatMap((s) => [s.fact.to_club, s.fact.from_club]).filter((c): c is string => !!c && !isFreeAgent(c)))].slice(0, 4);
  return clubs.map((c) => `${c} transfer news`).join(" · ");
}

function fullName(f: TransferFact): string {
  return [f.player_first_name, f.player_last_name].filter(Boolean).join(" ");
}

function line(s: Story): string {
  const f = s.fact;
  const fee = f.is_loan ? "loan" : f.fee_millions ? `€${f.fee_millions}m` : "fee tbc";
  return `${STAGE_WORD[f.stage]}: ${fullName(f)}, ${isFreeAgent(f.from_club) ? "free agent" : f.from_club} to ${f.to_club} (${fee}). Source: ${s.source}.`;
}

function hook(s: Story): string {
  const f = s.fact;
  const name = fullName(f);
  const from = isFreeAgent(f.from_club) ? " as a free agent" : f.from_club ? ` from ${f.from_club}` : "";
  if (f.stage === "confirmed") return `Official: ${name} joins ${f.to_club}${from}.`;
  if (f.stage === "done") return `Agreed: ${name} to ${f.to_club}${from}.`;
  if (f.stage === "negotiation") return `${name} to ${f.to_club}: talks underway${f.from_club ? ` with ${f.from_club}` : ""}.`;
  if (f.stage === "collapsed") return `${name} to ${f.to_club} is off.`;
  return `${name} to ${f.to_club}? Rumour reported by ${s.source}.`;
}

function fanOf(club: string | null): string {
  if (!club) return "a mate who follows the window";
  return `${/^[aeiou]/i.test(club) ? "an" : "a"} ${club} fan`;
}

function question(s: Story): string {
  const f = s.fact;
  if (f.stage === "collapsed") return `Where should ${f.player_last_name} go next?\nSend this to ${fanOf(isFreeAgent(f.from_club) ? f.to_club : f.from_club ?? f.to_club)}.`;
  if (f.stage === "rumour") return `Would you want ${f.player_last_name} at ${f.to_club}?\nSend this to ${fanOf(f.to_club)}.`;
  return `Good move for ${f.to_club}?\nSend this to ${fanOf(f.to_club)}.`;
}

export function photoFirst<T>(items: T[], has: (t: T) => boolean): T[] {
  const i = items.findIndex(has);
  return i <= 0 ? items : [items[i], ...items.slice(0, i), ...items.slice(i + 1)];
}

const FOLLOW = "Follow @mixzone_transfer for every move this window.";

export function singleCaption(s: Story): string {
  const f = s.fact;
  const fee = f.is_loan ? "Loan deal." : f.fee_millions ? `Reported fee: €${f.fee_millions}m.` : "";
  return [
    hook(s),
    searchLine([s]),
    "",
    [f.summary, fee].filter(Boolean).join(" "),
    `Reported by ${s.source}. Summary by Mixzone.`,
    "",
    question(s),
    FOLLOW,
    "",
    hashtags([s]),
  ].join("\n");
}

export function roundupCaption(stories: Story[], now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", hour: "2-digit", hourCycle: "h23" }).format(now));
  const top = stories[0];
  const more = stories.length - 1;
  const head = `Rumours of the day: ${hook(top)}${more > 0 ? ` Plus ${more} more ${more === 1 ? "story" : "stories"} ${hour < 16 ? "this morning" : "today"}.` : ""}`;
  return [
    head,
    searchLine(stories),
    "",
    "Swipe through, every rumour and every round of talks laid out plainly.",
    "",
    ...stories.map(line),
    "",
    "Which one would you want at your club?",
    "Send this to a mate who follows the window.",
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}

export function coverData(stories: Story[], now: Date): Record<string, unknown> {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(now);
  return {
    lang: "en",
    datum,
    zeile1: "Rumours",
    zeile2: "of the day.",
    unterzeile: `${stories.length} ${stories.length === 1 ? "move" : "moves"} in the works. Nothing done yet.`,
    wisch: "Swipe for every rumour",
    moves: stories.map((s) => ({ name: fullName(s.fact), nach: s.fact.to_club, stufe: STUFE[s.fact.stage] })),
  };
}

export function dailyCoverData(stories: Story[], now: Date): Record<string, unknown> {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(now);
  return {
    lang: "en",
    datum,
    zeile1: "Today's",
    zeile2: "transfer news.",
    unterzeile: `${stories.length} moves today: rumours, talks and done deals.`,
    wisch: "Swipe for every move",
    moves: stories.map((s) => ({ name: fullName(s.fact), nach: s.fact.to_club, stufe: STUFE[s.fact.stage] })),
  };
}

export function dailyCaption(stories: Story[], now: Date): string {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "long" }).format(now);
  return [
    `Today's transfer news, ${datum}: ${hook(stories[0])}${stories.length > 1 ? ` Plus ${stories.length - 1} more.` : ""}`,
    searchLine(stories),
    "",
    "Every rumour, every round of talks and every done deal of the day, laid out plainly.",
    "",
    ...stories.map(line),
    "",
    "Which move is the biggest of the day?",
    "Send this to a mate who follows the window.",
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}

export function followData(): Record<string, unknown> {
  return {
    lang: "en",
    zeile1: "Every move.",
    zeile2: "Plainly.",
    text: "Rumours, talks and done deals. Laid out the same way, every day.",
    handle: "@mixzone_transfer",
    aufruf: "Follow so you never miss a move.",
  };
}

function context(s: Story): string | null {
  const text = (s.fact.summary ?? "").trim();
  if (!text) return null;
  const first = text.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? text;
  return first.length <= 160 ? first : `${first.slice(0, 157).replace(/\s+\S*$/, "")}…`;
}

export function reelData(stories: Story[], now: Date): Record<string, unknown> {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(now);
  return {
    datum,
    hookless: true,
    v2: true,
    noFollow: now.getTime() < Date.UTC(2026, 11, 31, 23),
    moves: stories.map((s) => {
      const d = templateData(s, now);
      return { stufe: d.stufe, spieler: d.spieler, von: d.von, nach: d.nach, abloese: d.abloese, quelle: s.source, kontext: context(s), warum: s.fact.angle ?? null };
    }),
  };
}

const ALARM: Record<string, string> = {
  confirmed: "🚨✅ OFFICIAL: DONE DEAL",
  done: "🚨🤝 BREAKING: DEAL AGREED",
  negotiation: "🚨 BREAKING: TALKS UNDERWAY",
  collapsed: "🚨❌ BREAKING: DEAL OFF",
  rumour: "🚨👀 TRANSFER RUMOUR",
};

export function alarm(s: Story): string {
  return ALARM[s.fact.stage] ?? ALARM.rumour;
}

export function reelCaption(stories: Story[]): string {
  return [
    alarm(stories[0]),
    hook(stories[0]),
    searchLine(stories),
    "",
    ...stories.map(line),
    "",
    question(stories[0]),
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}

export function withCredits(caption: string, photos: (Photo | null)[]): string {
  const lines = [...new Set(photos.filter((p): p is Photo => p !== null).map((p) => p.caption))];
  if (!lines.length) return caption;
  const rows = caption.split("\n");
  const last = rows.length - 1;
  if (rows[last].startsWith("#")) return [...rows.slice(0, last), ...lines, "", rows[last]].join("\n");
  return [caption, "", ...lines].join("\n");
}

export function recapCaption(stories: Story[], now: Date): string {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "long" }).format(now);
  return [
    `Done deals of the day, ${datum}: ${stories.length} transfers agreed or official.`,
    searchLine(stories),
    "",
    ...stories.map(line),
    "",
    "Which deal wins the day?",
    "Save this post and send it to a mate who follows the window.",
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}

export function recapCoverData(stories: Story[], now: Date): Record<string, unknown> {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(now);
  return {
    lang: "en",
    datum,
    zeile1: "Done deals",
    zeile2: "of the day.",
    unterzeile: `${stories.length} ${stories.length === 1 ? "transfer" : "transfers"} agreed or official today.`,
    wisch: "Swipe for every deal",
    moves: stories.map((s) => ({ name: fullName(s.fact), nach: s.fact.to_club, stufe: STUFE[s.fact.stage] })),
  };
}

export function windowCaption(name: string, stories: Story[]): string {
  return [
    `Biggest deals of the ${name}: the top ${stories.length} transfers by reported fee.`,
    searchLine(stories),
    "",
    ...stories.map((s, i) => `${i + 1}. ${fullName(s.fact)}: ${s.fact.from_club} to ${s.fact.to_club}, €${s.fact.fee_millions}m. Source: ${s.source}.`),
    "",
    "Which one will be worth the money?",
    "Save this post and send it to a mate who followed the window.",
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}

export function windowCoverData(name: string, stories: Story[], now: Date): Record<string, unknown> {
  const datum = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(now);
  return {
    lang: "en",
    datum,
    zeile1: "Biggest deals",
    zeile2: "of the window.",
    unterzeile: `${name}: the top ${stories.length} by reported fee.`,
    wisch: "Swipe for the ranking",
    moves: stories.map((s, i) => ({ name: `${i + 1}. ${fullName(s.fact)}`, nach: `${s.fact.to_club} · €${s.fact.fee_millions}m`, stufe: STUFE[s.fact.stage] })),
  };
}

export function weeklyReelData(stories: Story[], now: Date): Record<string, unknown> {
  const base = reelData([...stories].reverse(), now);
  const n = stories.length;
  return {
    ...base,
    hookless: false,
    mode: "countdown",
    hook1: `Top ${n}`,
    hook2: "deals",
    sub: "of the week. <em>Guess #1</em> before it drops.",
    moves: (base.moves as Record<string, unknown>[]).map((m, i) => ({ ...m, rang: n - i })),
  };
}

export function xiData(xi: BestXi, photos: Record<string, Photo | null> = {}): Record<string, unknown> {
  const order: Line[] = ["GK", "DEF", "MID", "FWD"];
  const players = order.flatMap((line) => xi.lines[line].map((s) => ({
    line,
    name: s.fact.player_last_name,
    club: { kurz: clubCode(s.fact.to_club!), farbe: clubColor(s.fact.to_club!, s.fact.to_color), wappen: s.crests?.to ?? null },
    fee: s.fact.fee_millions,
    foto: photos[s.key] ? { url: photos[s.key]!.url } : null,
  })));
  return { label: xi.window.name, sub: "Highest fees of the window · done deals only", players };
}

export function xiCaption(xi: BestXi): string {
  const all = (["GK", "DEF", "MID", "FWD"] as Line[]).flatMap((l) => xi.lines[l]);
  const total = Math.round(all.reduce((t, s) => t + (s.fact.fee_millions ?? 0), 0));
  const top = [...all].sort((a, b) => (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))[0];
  const lines = [
    `🚨 ${xi.window.name.toUpperCase()}: THE MOST EXPENSIVE XI 💰`,
    "",
    `The highest fee in every position, done deals only. Total: €${total}M.`,
    `Top of the list: ${top.fact.player_first_name ?? ""} ${top.fact.player_last_name} to ${top.fact.to_club} (€${Math.round(top.fact.fee_millions ?? 0)}M).`,
    "",
    ...all.map((s) => `${s.fact.player_last_name} · ${s.fact.to_club} · €${Math.round(s.fact.fee_millions ?? 0)}M`),
    "",
    "Fees as reported, converted to euros.",
    "",
    [...new Set(["#TransferNews", "#DoneDeal", "#BestXI", "#Football", ...all.map((st) => clubTag(st.fact.to_club)).filter((t): t is string => !!t)])].slice(0, 10).join(" "),
  ];
  return lines.join("\n").replace(/  +/g, " ");
}

function shortDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(d);
}

const FA_BOX = { kurz: "FA", name: "Free agent", farbe: "#2B2F45", wappen: null };

function clubBox(name: string, given: string | null, crest: string | null | undefined): Record<string, unknown> {
  if (isFreeAgent(name)) return FA_BOX;
  return { kurz: clubCode(name), name, farbe: clubColor(name, given), wappen: crest ?? null };
}

function feeText(f: TransferFact): string {
  return f.is_loan ? "Loan" : f.fee_millions ? `€${Math.round(f.fee_millions)}M` : "Undisclosed";
}

export function calledData(s: Story, days: number, photo: Photo, now: Date): Record<string, unknown> {
  const f = s.fact;
  return {
    player: { first: f.player_first_name ?? "", last: f.player_last_name },
    foto: { url: photo.url, credit: photo.credit },
    to: clubBox(f.to_club!, f.to_color, s.crests?.to),
    rumour: { date: shortDate(new Date(s.rumourAt!)) },
    done: { date: shortDate(now), fee: f.is_loan ? null : f.fee_millions, loan: f.is_loan },
    days,
  };
}

export function calledCaption(s: Story, days: number): string {
  const f = s.fact;
  const name = fullName(f);
  const fee = f.is_loan ? "Loan deal." : f.fee_millions ? `Reported fee: €${Math.round(f.fee_millions)}M.` : "";
  return [
    `✅ CALLED IT: ${name.toUpperCase()} TO ${f.to_club!.toUpperCase()} 🚨`,
    `We had it as a rumour ${days} days ago. Now it's done.`,
    searchLine([s]),
    "",
    [f.summary, fee].filter(Boolean).join(" "),
    `Reported by ${s.source}. Summary by Mixzone.`,
    "",
    "Turn on notifications so you hear it first next time.",
    FOLLOW,
    "",
    [...new Set(["#DoneDeal", "#TransferNews", clubTag(f.to_club), clubTag(f.from_club), "#foryou"].filter((t): t is string => !!t))].join(" "),
  ].join("\n");
}

export function deadlineData(dd: DeadlineDay): Record<string, unknown> {
  const shown = dd.deals.slice(0, 7);
  return {
    label: "Deadline Day",
    time: `${String(dd.slot - 1).padStart(2, "0")}:00`,
    total: dd.deals.length,
    more: dd.deals.length - shown.length,
    deals: shown.map((s) => ({
      name: s.fact.player_last_name,
      from: s.fact.from_club ? clubBox(s.fact.from_club, s.fact.from_color, s.crests?.from) : { kurz: "?", name: "", farbe: "#3A3F47", wappen: null },
      to: clubBox(s.fact.to_club!, s.fact.to_color, s.crests?.to),
      fee: s.fact.is_loan ? null : s.fact.fee_millions,
      loan: s.fact.is_loan,
      neu: dd.fresh.has(s.key),
    })),
  };
}

export function deadlineCaption(dd: DeadlineDay): string {
  return [
    `🚨⏰ DEADLINE DAY: ${dd.deals.length} DONE DEALS SO FAR`,
    `Every confirmed move of the day, as of ${String(dd.slot - 1).padStart(2, "0")}:00 UK time.`,
    "",
    ...dd.deals.map((s) => `✅ ${fullName(s.fact)} · ${s.fact.from_club ?? "?"} → ${s.fact.to_club} · ${feeText(s.fact)}`),
    "",
    "Fees as reported, converted to euros.",
    FOLLOW,
    "",
    [...new Set(["#DeadlineDay", "#TransferNews", "#DoneDeal", ...dd.deals.map((s) => clubTag(s.fact.to_club)).filter((t): t is string => !!t)])].slice(0, 8).join(" "),
  ].join("\n");
}

function dayMonth(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00Z`));
}

export function openData(o: WindowOpen, photos: Record<string, Photo | null> = {}): Record<string, unknown> {
  const deadline = o.window.deadlines?.[0] ?? o.window.end;
  return {
    label: `${o.window.name} ${o.window.start.slice(0, 4)}`,
    opens: dayMonth(o.window.start),
    closes: dayMonth(deadline),
    watch: o.watch.map((s) => ({ name: s.fact.player_last_name, to: clubBox(s.fact.to_club!, s.fact.to_color, s.crests?.to), stage: s.fact.stage === "negotiation" ? "talks" : "rumour", foto: photos[s.key] ? { url: photos[s.key]!.url } : null })),
  };
}

export function openCaption(o: WindowOpen): string {
  const deadline = o.window.deadlines?.[0] ?? o.window.end;
  return [
    `🚨🔓 THE ${o.window.name.toUpperCase()} IS OPEN`,
    `Clubs can register new signings from today until Deadline Day on ${dayMonth(deadline)}.`,
    "",
    ...(o.watch.length ? ["Moves to watch:", ...o.watch.map((s) => `👀 ${fullName(s.fact)} to ${s.fact.to_club}? (${s.fact.stage === "negotiation" ? "talks underway" : "rumour"}, ${s.source})`), ""] : []),
    "Which deal do you want to see first?",
    "Turn on notifications: every done deal lands here.",
    FOLLOW,
    "",
    [...new Set(["#TransferWindow", "#TransferNews", "#DeadlineDay", ...o.watch.map((s) => clubTag(s.fact.to_club)).filter((t): t is string => !!t), "#foryou"])].slice(0, 8).join(" "),
  ].join("\n");
}

export function spendersData(sp: Spenders): Record<string, unknown> {
  return {
    label: sp.window.name,
    week: `Week ${sp.week}`,
    clubs: sp.clubs.map((c) => ({
      club: clubBox(c.name, null, c.buys.find((b) => b.crests?.to)?.crests?.to),
      total: c.total,
      buys: c.buys.slice(0, 3).map((b) => `${b.fact.player_last_name} €${Math.round(b.fact.fee_millions ?? 0)}M`),
    })),
  };
}

export function spendersCaption(sp: Spenders): string {
  return [
    `💰 BIGGEST SPENDERS: ${sp.window.name.toUpperCase()}, WEEK ${sp.week}`,
    "",
    ...sp.clubs.map((c, i) => `${i + 1}. ${c.name} · €${c.total}M (${c.buys.map((b) => b.fact.player_last_name).join(", ")})`),
    "",
    "Done deals with a reported fee, loans excluded. Fees as reported, converted to euros.",
    "Is your club on the list?",
    FOLLOW,
    "",
    [...new Set(["#TransferNews", "#TransferWindow", ...sp.clubs.map((c) => clubTag(c.name)).filter((t): t is string => !!t)])].slice(0, 8).join(" "),
  ].join("\n");
}

export function countdownReelData(cd: Countdown, now: Date): Record<string, unknown> {
  const base = reelData(cd.moves, now);
  const busy = !cd.focus
    ? "Here is <em>who is shopping</em>."
    : cd.reason
    ? `Why <em>${escHtml(cd.focus)}</em> are shopping: ${escHtml(cd.reason)}.`
    : `<em>${escHtml(cd.focus)}</em> are the busiest buyers so far.`;
  const moves = (base.moves ?? []) as { nach: Record<string, unknown> & { name?: string } }[];
  const clubs = cd.clubs.map(([name, n]) => ({ n, club: moves.find((m) => m.nach.name === name)?.nach })).filter((r) => r.club);
  const opens = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "short" }).format(new Date(`${cd.window.start}T12:00:00Z`));
  return {
    ...base,
    hookless: true,
    cd: { days: cd.days, label: `Window opens ${opens}`, line: busy, clubs },
  };
}

export function countdownCaption(cd: Countdown): string {
  const opens = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vienna", day: "numeric", month: "long" }).format(new Date(`${cd.window.start}T12:00:00Z`));
  return [
    `${cd.days} ${cd.days === 1 ? "day" : "days"} until the ${cd.window.name} opens on ${opens}. Here is what to expect.`,
    searchLine(cd.moves),
    "",
    ...(cd.focus ? [`${cd.focus} are the busiest buyers this week${cd.reason ? `, ${cd.reason}` : ""}.`, ""] : []),
    "Clubs linked with the most new players this week:",
    ...cd.clubs.map(([club, n]) => `${club}: ${n} ${n === 1 ? "reported target" : "reported targets"}`),
    "",
    "The biggest open stories:",
    ...cd.moves.map(line),
    "",
    "Which club needs a signing the most this January?",
    "Send this to a mate who follows the window.",
    FOLLOW,
    "",
    hashtags(cd.moves),
  ].join("\n");
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function weeklyCaption(stories: Story[]): string {
  return [
    `Top ${stories.length} deals of the week, by reported fee. Did you guess #1?`,
    searchLine(stories),
    "",
    ...stories.map((s, i) => `${i + 1}. ${fullName(s.fact)}: ${s.fact.from_club} to ${s.fact.to_club}, €${s.fact.fee_millions}m. Source: ${s.source}.`),
    "",
    "Which one is the best business?",
    "Send this to a mate who follows the window.",
    FOLLOW,
    "",
    hashtags(stories),
  ].join("\n");
}
