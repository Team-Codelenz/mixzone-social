import type { Stage, TransferFact } from "./extract.ts";
import type { NewsItem } from "./rss.ts";

export interface Story {
  key: string;
  fact: TransferFact;
  source: string;
  link: string;
  seenAt: string;
  storyPostedStage: Stage | null;
  inRoundup: boolean;
  inReel?: boolean;
  inDaily?: boolean;
  feedPostedStage?: Stage | null;
  published?: string;
  crests?: { from?: string | null; to?: string | null };
  fees?: Record<string, number>;
  rumourAt?: string;
}

export interface PostLog {
  at: string;
  format: "story" | "carousel" | "reel" | "feed" | "recap" | "window" | "weekly" | "daily" | "countdown" | "xi" | "called" | "deadline" | "spenders" | "open";
  keys: string[];
  mediaId: string;
  trial?: boolean;
}

export interface State {
  seen: Record<string, string>;
  stories: Record<string, Story>;
  posts: PostLog[];
  deals?: Record<string, Story>;
  music?: string[];
  audioProbe?: string;
  statsProbe?: string;
  crests?: Record<string, { url: string | null; at: string; v?: number }>;
  noPhoto?: Record<string, string>;
  reposted?: Record<string, string>;
  xiPreview?: Record<string, string>;
  youtube?: { day: string; count: number };
  tiktokIssue?: Record<string, number>;
}

export interface Limits {
  storiesPerDay: number;
  carouselsPerDay: number;
  storiesPerRun: number;
  roundupHours: number[];
  minRoundup: number;
  maxRoundup: number;
  reelHour: number;
  reelHours: number[];
  reelOpen: boolean;
  apiPerDay: number;
  reelGapMinutes: number;
  dailyHour: number;
  minDaily: number;
  maxDaily: number;
  minReel: number;
  maxReel: number;
  feedPerDay: number;
  feedGapMinutes: number;
  feedHours: [number, number];
  breakingFee: number;
  recapHour: number;
  minRecap: number;
  maxRecap: number;
}

export const MAX_ITEM_AGE_HOURS = 6;

export function isFresh(item: { published: string }, now: Date): boolean {
  if (!item.published) return true;
  const t = new Date(item.published).getTime();
  if (isNaN(t)) return true;
  return now.getTime() - t <= MAX_ITEM_AGE_HOURS * 3_600_000;
}

export const LIMITS: Limits = {
  storiesPerDay: 8,
  carouselsPerDay: 1,
  storiesPerRun: 2,
  roundupHours: [20],
  minRoundup: 2,
  maxRoundup: 8,
  reelHour: 18,
  reelHours: [10, 13, 17, 20],
  reelOpen: true,
  apiPerDay: 25,
  reelGapMinutes: 20,
  dailyHour: 21,
  minDaily: 2,
  maxDaily: 8,
  minReel: 2,
  maxReel: 4,
  feedPerDay: 3,
  feedGapMinutes: 120,
  feedHours: [8, 23],
  breakingFee: 0,
  recapHour: 22,
  minRecap: 2,
  maxRecap: 6,
};

export const STAGE_RANK: Record<Stage, number> = { rumour: 1, negotiation: 2, done: 3, confirmed: 4, collapsed: 5 };

const HOOK_RANK: Record<Stage, number> = { collapsed: 0, rumour: 1, negotiation: 2, done: 3, confirmed: 4 };

export function emptyState(): State {
  return { seen: {}, stories: {}, posts: [], deals: {} };
}

export function norm(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ı/g, "i").replace(/ø/g, "o").replace(/ł/g, "l").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
}

export function storyKey(f: TransferFact): string {
  return `${norm(f.player_last_name ?? "")}|${clubKey(f.to_club ?? "")}`;
}

export function viennaParts(d: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Vienna",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

export function postsToday(state: State, format: PostLog["format"], now: Date): number {
  const today = viennaParts(now).day;
  return state.posts.filter((p) => p.format === format && viennaParts(new Date(p.at)).day === today).length;
}

export function newItems(state: State, items: NewsItem[]): NewsItem[] {
  const unique = new Map<string, NewsItem>();
  for (const it of items) if (!state.seen[it.id] && !unique.has(it.id)) unique.set(it.id, it);
  return [...unique.values()];
}

function articleTime(item: { published: string }, now: Date): string {
  const t = item.published ? new Date(item.published).getTime() : NaN;
  return isNaN(t) || t > now.getTime() ? now.toISOString() : new Date(t).toISOString();
}

export function upsertStory(state: State, fact: TransferFact, item: NewsItem, now: Date): Story {
  const key = storyKey(fact);
  const prev = state.stories[key];
  const fees = { ...prev?.fees };
  if ((fact.stage === "done" || fact.stage === "confirmed") && !fact.is_loan && fact.fee_millions && fact.fee_millions > 0) fees[item.source] = fact.fee_millions;
  if (prev && STAGE_RANK[fact.stage] <= STAGE_RANK[prev.fact.stage]) {
    if (Object.keys(fees).length) prev.fees = fees;
    return prev;
  }
  const story: Story = {
    key,
    fact,
    source: item.source,
    link: item.link,
    seenAt: articleTime(item, now),
    published: articleTime(item, now),
    storyPostedStage: prev?.storyPostedStage ?? null,
    feedPostedStage: prev?.feedPostedStage ?? null,
    inRoundup: prev ? prev.inRoundup && prev.fact.stage === fact.stage : false,
  };
  if (Object.keys(fees).length) story.fees = fees;
  const wasRumour = prev && (prev.fact.stage === "rumour" || prev.fact.stage === "negotiation");
  const nowDone = fact.stage === "done" || fact.stage === "confirmed";
  const firstPost = state.posts.filter((p) => p.keys.includes(key)).map((p) => p.at).sort()[0];
  if (prev?.rumourAt) story.rumourAt = prev.rumourAt;
  else if (wasRumour && nowDone && firstPost) story.rumourAt = firstPost;
  state.stories[key] = story;
  return story;
}

export function storiesToPost(state: State, now: Date, limits: Limits = LIMITS): Story[] {
  const left = Math.min(limits.storiesPerRun, limits.storiesPerDay - postsToday(state, "story", now));
  if (left <= 0) return [];
  const cutoff = now.getTime() - 6 * 3600_000;
  return Object.values(state.stories)
    .filter((s) => s.storyPostedStage !== s.fact.stage && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || b.seenAt.localeCompare(a.seenAt))
    .slice(0, left);
}

export const RUMOUR_STAGES: Stage[] = ["rumour", "negotiation", "collapsed"];

export function roundupDue(state: State, now: Date, limits: Limits = LIMITS): Story[] {
  const { day, hour } = viennaParts(now);
  const slot = [...limits.roundupHours].reverse().find((h) => hour >= h);
  if (slot === undefined) return [];
  if (postsToday(state, "carousel", now) >= limits.carouselsPerDay) return [];
  const doneInSlot = state.posts.some((p) => {
    if (p.format !== "carousel") return false;
    const v = viennaParts(new Date(p.at));
    return v.day === day && v.hour >= slot;
  });
  if (doneInSlot) return [];
  const cutoff = now.getTime() - 24 * 3600_000;
  const pool = Object.values(state.stories)
    .filter((s) => !s.inRoundup && RUMOUR_STAGES.includes(s.fact.stage) && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => HOOK_RANK[b.fact.stage] - HOOK_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, limits.maxRoundup);
  return pool.length >= limits.minRoundup ? pool : [];
}

export function isBreaking(s: Story, limits: Limits = LIMITS): boolean {
  const f = s.fact;
  return (f.stage === "done" || f.stage === "confirmed") && (f.fee_millions ?? 0) >= limits.breakingFee;
}

export function breakingDue(state: State, now: Date, limits: Limits = LIMITS): Story | null {
  const { hour } = viennaParts(now);
  if (hour < limits.feedHours[0] || hour >= limits.feedHours[1]) return null;
  if (postsToday(state, "feed", now) >= limits.feedPerDay) return null;
  const last = state.posts.filter((p) => p.format === "feed").map((p) => new Date(p.at).getTime()).sort((a, b) => b - a)[0];
  if (last && now.getTime() - last < limits.feedGapMinutes * 60_000) return null;
  const cutoff = now.getTime() - 4 * 3600_000;
  return Object.values(state.stories)
    .filter((s) => s.feedPostedStage !== s.fact.stage && !s.inRoundup && isBreaking(s, limits) && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))[0] ?? null;
}

export function recapDue(state: State, now: Date, limits: Limits = LIMITS): Story[] {
  const { day, hour } = viennaParts(now);
  if (hour < limits.recapHour) return [];
  if (postsToday(state, "recap", now) >= 1) return [];
  const pool = Object.values(state.stories)
    .filter((s) => (s.fact.stage === "done" || s.fact.stage === "confirmed") && viennaParts(new Date(s.seenAt)).day === day)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, limits.maxRecap);
  return pool.length >= limits.minRecap ? pool : [];
}

export function reelDue(state: State, now: Date, limits: Limits = LIMITS): Story[] {
  const { hour } = viennaParts(now);
  if (hour < limits.reelHour) return [];
  if (postsToday(state, "reel", now) >= 1) return [];
  const cutoff = now.getTime() - 24 * 3600_000;
  const pool = Object.values(state.stories)
    .filter((s) => !s.inReel && s.fact.stage !== "collapsed" && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, limits.maxReel);
  return pool.length >= limits.minReel ? pool : [];
}

export function reelRepeat(state: State, s: Story, now: Date): boolean {
  if (s.fact.stage !== "confirmed") return false;
  return state.posts.some((p) => p.format === "reel" && p.keys.includes(s.key) && now.getTime() - new Date(p.at).getTime() < 24 * 3600_000);
}

export function reelSlotDue(state: State, now: Date, limits: Limits = LIMITS, size = 1): Story[] {
  const { day, hour } = viennaParts(now);
  const recent = state.posts.filter((p) => now.getTime() - new Date(p.at).getTime() < 24 * 3600_000).length;
  if (recent >= limits.apiPerDay) return [];
  if (limits.reelOpen) {
    const lastReel = state.posts.filter((p) => ["reel", "called", "deadline", "spenders", "xi", "countdown", "open"].includes(p.format)).map((p) => new Date(p.at).getTime()).sort((a, b) => b - a)[0];
    if (lastReel && now.getTime() - lastReel < limits.reelGapMinutes * 60_000) return [];
  } else {
    const slot = [...limits.reelHours].reverse().find((h) => hour >= h);
    if (slot === undefined) return [];
    if (postsToday(state, "reel", now) >= limits.reelHours.length) return [];
    const doneInSlot = state.posts.some((p) => {
      if (p.format !== "reel") return false;
      const v = viennaParts(new Date(p.at));
      return v.day === day && v.hour >= slot;
    });
    if (doneInSlot) return [];
  }
  const cutoff = now.getTime() - 6 * 3600_000;
  return Object.values(state.stories)
    .filter((s) => !s.inReel && s.fact.stage !== "collapsed" && !reelRepeat(state, s, now) && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, size);
}

export function dailyDue(state: State, now: Date, limits: Limits = LIMITS): Story[] {
  const { day, hour } = viennaParts(now);
  if (hour < limits.dailyHour) return [];
  if (postsToday(state, "daily", now) >= 1) return [];
  const pool = Object.values(state.stories)
    .filter((s) => viennaParts(new Date(s.seenAt)).day === day)
    .sort((a, b) => HOOK_RANK[b.fact.stage] - HOOK_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, limits.maxDaily);
  return pool.length >= limits.minDaily ? pool : [];
}

export interface TransferWindow {
  name: string;
  start: string;
  end: string;
  deadlines?: string[];
}

export const WINDOWS: TransferWindow[] = [
  { name: "January window", start: "2027-01-01", end: "2027-02-02", deadlines: ["2027-02-01", "2027-02-02"] },
  { name: "Summer window", start: "2027-06-14", end: "2027-09-01", deadlines: ["2027-09-01"] },
];

export interface WindowOpen {
  window: TransferWindow;
  watch: Story[];
}

export function openDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, hour = 11, size = 8): WindowOpen | null {
  const v = viennaParts(now);
  const w = windows.find((x) => x.start === v.day);
  if (!w || v.hour < hour) return null;
  if (state.posts.some((p) => p.format === "open" && now.getTime() - new Date(p.at).getTime() < 5 * 86400_000)) return null;
  const from = now.getTime() - 7 * 86400_000;
  const seen = new Set<string>();
  const watch = Object.values(state.stories)
    .filter((s) => (s.fact.stage === "rumour" || s.fact.stage === "negotiation") && !s.fact.is_loan && s.fact.to_club && s.fact.player_last_name && new Date(s.seenAt).getTime() >= from)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0) || b.seenAt.localeCompare(a.seenAt))
    .filter((s) => {
      const who = norm(s.fact.player_last_name!);
      if (seen.has(who)) return false;
      seen.add(who);
      return true;
    })
    .slice(0, size);
  return { window: w, watch };
}

export const CALLED_PER_DAY = 2;
export const CALLED_MIN_DAYS = 2;

export function calledDays(s: Story, now: Date): number | null {
  if (!s.rumourAt) return null;
  if (!(s.fact.stage === "done" || s.fact.stage === "confirmed")) return null;
  const from = viennaParts(new Date(s.rumourAt)).day;
  const to = viennaParts(now).day;
  const days = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400_000);
  return days >= CALLED_MIN_DAYS ? days : null;
}

export function calledOpen(state: State, now: Date): boolean {
  return postsToday(state, "called", now) < CALLED_PER_DAY;
}

export interface DeadlineDay {
  window: TransferWindow;
  slot: number;
  deals: Story[];
  fresh: Set<string>;
}

export const DEADLINE_SLOTS = [15, 19, 23];

export function deadlineDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, slots: number[] = DEADLINE_SLOTS, min = 3): DeadlineDay | null {
  const { day, hour } = viennaParts(now);
  const w = windows.find((x) => x.deadlines?.includes(day));
  if (!w) return null;
  const slot = [...slots].reverse().find((h) => hour >= h);
  if (slot === undefined) return null;
  const today = state.posts.filter((p) => p.format === "deadline" && viennaParts(new Date(p.at)).day === day);
  if (today.some((p) => viennaParts(new Date(p.at)).hour >= slot)) return null;
  const shown = new Set(today.flatMap((p) => p.keys));
  const seen = new Set<string>();
  const deals = Object.values(state.stories)
    .filter((s) => (s.fact.stage === "done" || s.fact.stage === "confirmed") && s.fact.to_club && s.fact.player_last_name && viennaParts(new Date(s.seenAt)).day === day)
    .sort((a, b) => Number(shown.has(a.key)) - Number(shown.has(b.key)) || b.seenAt.localeCompare(a.seenAt))
    .filter((s) => {
      const who = norm(s.fact.player_last_name!);
      if (seen.has(who)) return false;
      seen.add(who);
      return true;
    });
  if (deals.length < min) return null;
  return { window: w, slot, deals, fresh: new Set(today.length ? deals.filter((s) => !shown.has(s.key)).map((s) => s.key) : []) };
}

export interface Spenders {
  window: TransferWindow;
  week: number;
  clubs: { name: string; total: number; buys: Story[] }[];
}

export function spendersDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, hour = 18, size = 5): Spenders | null {
  const v = viennaParts(now);
  if (new Date(`${v.day}T12:00:00Z`).getUTCDay() !== 0 || v.hour < hour) return null;
  const w = windows.find((x) => v.day >= x.start && v.day <= x.end);
  if (!w) return null;
  if (state.posts.some((p) => p.format === "spenders" && now.getTime() - new Date(p.at).getTime() < 3 * 86400_000)) return null;
  const start = Date.parse(`${w.start}T00:00:00Z`);
  const inWindow = Object.values(state.deals ?? {}).filter((s) => {
    const t = new Date(s.seenAt).getTime();
    return t >= start - 86400_000 && t <= now.getTime();
  });
  const seen = new Set<string>();
  const groups = new Map<string, { names: Record<string, number>; total: number; buys: Story[] }>();
  const checked = inWindow
    .filter((s) => state.stories[s.key]?.fact.stage !== "collapsed" && !s.fact.is_loan && s.fact.to_club && s.fact.player_last_name)
    .map((s) => ({ s, fee: xiFee(s) }))
    .filter((x): x is { s: Story; fee: number } => x.fee !== null)
    .sort((a, b) => b.fee - a.fee);
  for (const { s, fee } of checked) {
    const who = norm(s.fact.player_last_name!);
    if (seen.has(who)) continue;
    seen.add(who);
    const k = clubKey(s.fact.to_club!);
    const g = groups.get(k) ?? { names: {}, total: 0, buys: [] };
    g.names[s.fact.to_club!] = (g.names[s.fact.to_club!] ?? 0) + 1;
    g.total += fee;
    g.buys.push({ ...s, fact: { ...s.fact, fee_millions: fee } });
    groups.set(k, g);
  }
  const clubs = [...groups.values()]
    .map((g) => ({ name: Object.entries(g.names).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0], total: Math.round(g.total), buys: g.buys }))
    .sort((a, b) => b.total - a.total)
    .slice(0, size);
  if (clubs.length < 3) return null;
  const week = Math.floor((Date.parse(`${v.day}T12:00:00Z`) - start) / (7 * 86400_000)) + 1;
  return { window: w, week, clubs };
}

const CLUB_ALIAS: Record<string, string> = {
  "man utd": "manchester united", "man united": "manchester united", "man city": "manchester city", "spurs": "tottenham hotspur",
  "tottenham": "tottenham hotspur", "newcastle": "newcastle united", "wolves": "wolverhampton wanderers", "brighton": "brighton hove albion",
  "west ham": "west ham united", "inter": "inter milan", "internazionale": "inter milan", "bayern": "bayern munich", "fc bayern munchen": "bayern munich",
  "bayern munchen": "bayern munich", "psg": "paris saint germain", "paris sg": "paris saint germain", "paris st germain": "paris saint germain", "paris": "paris saint germain", "atletico": "atletico madrid", "barca": "barcelona", "juve": "juventus",
  "leeds": "leeds united", "leicester": "leicester city", "nottingham forest": "nottingham forest", "forest": "nottingham forest",
};

export function clubKey(name: string): string {
  const k = norm(name).replace(/\b(fc|afc|cf|the|club)\b/g, " ").replace(/\band\b/g, " ").replace(/\s+/g, " ").trim();
  return CLUB_ALIAS[k] ?? k;
}

export function collectDeals(state: State): void {
  state.deals ??= {};
  for (const s of Object.values(state.stories)) {
    const f = s.fact;
    if ((f.stage === "done" || f.stage === "confirmed") && !f.is_loan && (f.fee_millions ?? 0) > 0) {
      state.deals[s.key] = { ...s, fact: { ...f } };
    }
  }
}

export function windowDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, hour = 12, size = 5): { window: TransferWindow; deals: Story[] } | null {
  const v = viennaParts(now);
  for (const w of windows) {
    const after = viennaParts(new Date(new Date(`${w.end}T12:00:00Z`).getTime() + 86400_000)).day;
    if (v.day !== after || v.hour < hour) continue;
    if (state.posts.some((p) => p.format === "window" && viennaParts(new Date(p.at)).day === v.day)) return null;
    const from = new Date(`${w.start}T00:00:00Z`).getTime() - 3600_000;
    const to = new Date(`${after}T00:00:00Z`).getTime() + 86400_000;
    const deals = Object.values(state.deals ?? {})
      .filter((s) => {
        const t = new Date(s.seenAt).getTime();
        return t >= from && t < to;
      })
      .sort((a, b) => (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
      .slice(0, size);
    return deals.length >= 3 ? { window: w, deals } : null;
  }
  return null;
}

export type Line = "GK" | "DEF" | "MID" | "FWD";

export function lineOf(position: string | null): Line | null {
  const p = (position ?? "").toLowerCase();
  if (/goal ?keeper|keeper|\bgk\b/.test(p)) return "GK";
  if (/midfield|playmaker|\b(cm|dm|cdm|am|cam)\b/.test(p)) return "MID";
  if (/back|defen[cs]|\b(cb|lb|rb|lwb|rwb)\b/.test(p)) return "DEF";
  if (/forward|striker|winger|wing\b|attack|\b(st|cf|lw|rw)\b/.test(p)) return "FWD";
  return null;
}

export interface BestXi {
  window: TransferWindow;
  lines: Record<Line, Story[]>;
  phase: "preview" | "post";
}

const XI_SHAPE: Record<Line, number> = { GK: 1, DEF: 4, MID: 3, FWD: 3 };

function sideOrder(list: Story[]): Story[] {
  const side = (s: Story) => /left/i.test(s.fact.position ?? "") ? 0 : /right/i.test(s.fact.position ?? "") ? 2 : 1;
  const sorted = [...list];
  const lefts = sorted.filter((s) => side(s) === 0);
  const rights = sorted.filter((s) => side(s) === 2);
  const mids = sorted.filter((s) => side(s) === 1);
  const out: Story[] = [];
  while (lefts.length + mids.length + rights.length) {
    if (out.length === 0 && lefts.length) out.push(lefts.shift()!);
    else if (out.length === list.length - 1 && rights.length) out.push(rights.shift()!);
    else out.push((mids.shift() ?? lefts.shift() ?? rights.shift())!);
  }
  return out;
}

export function xiFee(s: Story): number | null {
  const reports = Object.values(s.fees ?? {}).filter((v) => v > 0);
  if (!reports.length && s.fact.fee_millions) reports.push(s.fact.fee_millions);
  if (!reports.length) return null;
  const sorted = [...reports].sort((a, b) => a - b);
  if (sorted[sorted.length - 1] / sorted[0] > 1.3) return null;
  const mid = sorted.length >> 1;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return median >= 1 && median <= 300 ? Math.round(median) : null;
}

export function pickXi(deals: Story[], current: Record<string, Story> = {}): Record<Line, Story[]> | null {
  const seen = new Set<string>();
  const lines: Record<Line, Story[]> = { GK: [], DEF: [], MID: [], FWD: [] };
  const checked = deals
    .filter((s) => current[s.key]?.fact.stage !== "collapsed")
    .map((s) => ({ s, fee: xiFee(s) }))
    .filter((x): x is { s: Story; fee: number } => x.fee !== null)
    .map(({ s, fee }) => ({ ...s, fact: { ...s.fact, fee_millions: fee } }));
  const sorted = checked.sort((a, b) => (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0));
  for (const s of sorted) {
    const f = s.fact;
    if (!(f.stage === "done" || f.stage === "confirmed") || f.is_loan || !(f.fee_millions && f.fee_millions > 0) || !f.to_club || !f.player_last_name) continue;
    const who = norm(f.player_last_name);
    if (seen.has(who)) continue;
    const line = lineOf(f.position);
    if (!line || lines[line].length >= XI_SHAPE[line]) continue;
    seen.add(who);
    lines[line].push(s);
  }
  if ((Object.keys(XI_SHAPE) as Line[]).some((l) => lines[l].length < XI_SHAPE[l])) return null;
  return { GK: lines.GK, DEF: sideOrder(lines.DEF), MID: lines.MID, FWD: sideOrder(lines.FWD) };
}

export function xiDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, hour = 18, previewHour = 12): BestXi | null {
  const v = viennaParts(now);
  if (v.hour < previewHour) return null;
  for (const w of windows) {
    const after = viennaParts(new Date(new Date(`${w.end}T12:00:00Z`).getTime() + 86400_000)).day;
    if (v.day !== after) continue;
    if (state.posts.some((p) => p.format === "xi" && viennaParts(new Date(p.at)).day === v.day)) return null;
    const from = new Date(`${w.start}T00:00:00Z`).getTime() - 3600_000;
    const to = new Date(`${after}T00:00:00Z`).getTime() + 86400_000;
    const deals = Object.values(state.deals ?? {}).filter((s) => {
      const t = new Date(s.seenAt).getTime();
      return t >= from && t < to;
    });
    const lines = pickXi(deals, state.stories);
    if (!lines) return null;
    const previewAt = state.xiPreview?.[w.name];
    if (!previewAt) return { window: w, lines, phase: "preview" };
    if (v.hour < hour || now.getTime() - new Date(previewAt).getTime() < 5 * 3600_000) return null;
    return { window: w, lines, phase: "post" };
  }
  return null;
}

export interface Countdown {
  window: TransferWindow;
  days: number;
  moves: Story[];
  clubs: [string, number][];
  focus: string | null;
  reason: string | null;
}

export function countdownDue(state: State, now: Date, windows: TransferWindow[] = WINDOWS, hour = 12, lead = 5, size = 4): Countdown | null {
  const v = viennaParts(now);
  if (v.hour < hour) return null;
  if (state.posts.some((p) => p.format === "countdown" && viennaParts(new Date(p.at)).day === v.day)) return null;
  for (const w of windows) {
    const days = Math.round((new Date(`${w.start}T12:00:00Z`).getTime() - new Date(`${v.day}T12:00:00Z`).getTime()) / 86400_000);
    if (days < 1 || days > lead) continue;
    const from = now.getTime() - 7 * 86400_000;
    const open = Object.values(state.stories).filter((s) => (s.fact.stage === "rumour" || s.fact.stage === "negotiation") && s.fact.to_club && new Date(s.seenAt).getTime() >= from);
    const count = new Map<string, number>();
    for (const s of open) count.set(s.fact.to_club!, (count.get(s.fact.to_club!) ?? 0) + 1);
    const clubs = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const rank = (list: Story[]) => list.sort((a, b) => HOOK_RANK[b.fact.stage] - HOOK_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0) || b.seenAt.localeCompare(a.seenAt));
    const focus = clubs.length && clubs[0][1] >= 2 ? clubs[0][0] : null;
    const moves: Story[] = focus ? rank(open.filter((s) => s.fact.to_club === focus)).slice(0, size - 1) : [];
    for (const [club] of clubs) {
      if (moves.length >= size) break;
      if (club === focus) continue;
      moves.push(rank(open.filter((s) => s.fact.to_club === club))[0]);
    }
    const reason = focus ? open.find((s) => s.fact.to_club === focus && s.fact.reason)?.fact.reason ?? null : null;
    return moves.length >= 2 ? { window: w, days, moves, clubs: clubs.slice(0, 5), focus, reason } : null;
  }
  return null;
}

export function weeklyDue(state: State, now: Date, hour = 9, size = 5): Story[] {
  const v = viennaParts(now);
  const weekday = new Date(`${v.day}T12:00:00Z`).getUTCDay();
  if (weekday !== 6 || v.hour < hour) return [];
  if (state.posts.some((p) => p.format === "weekly" && now.getTime() - new Date(p.at).getTime() < 3 * 86400_000)) return [];
  const from = now.getTime() - 7 * 86400_000;
  const deals = Object.values(state.deals ?? {})
    .filter((s) => new Date(s.seenAt).getTime() >= from)
    .sort((a, b) => (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, size);
  return deals.length >= 3 ? deals : [];
}

export function rekey(state: State): void {
  const merged: Record<string, Story> = {};
  for (const s of Object.values(state.stories)) {
    const key = storyKey(s.fact);
    const other = merged[key];
    const story = { ...s, key };
    if (!other) {
      merged[key] = story;
      continue;
    }
    const [hi, lo] = STAGE_RANK[story.fact.stage] >= STAGE_RANK[other.fact.stage] ? [story, other] : [other, story];
    merged[key] = {
      ...hi,
      inReel: hi.inReel || (lo.inReel && lo.fact.stage === hi.fact.stage),
      storyPostedStage: hi.storyPostedStage ?? (lo.fact.stage === hi.fact.stage ? lo.storyPostedStage : null),
      fees: { ...lo.fees, ...hi.fees },
      rumourAt: hi.rumourAt ?? lo.rumourAt,
    };
  }
  state.stories = merged;
  const deals: Record<string, Story> = {};
  for (const d of Object.values(state.deals ?? {})) {
    const key = storyKey(d.fact);
    deals[key] = { ...d, key, fees: { ...deals[key]?.fees, ...d.fees } };
  }
  if (state.deals) state.deals = deals;
}

export function prune(state: State, now: Date): void {
  rekey(state);
  collectDeals(state);
  const dealCutoff = now.getTime() - 200 * 86400_000;
  for (const [k, d] of Object.entries(state.deals ?? {})) if (new Date(d.seenAt).getTime() < dealCutoff) delete state.deals![k];
  const seenCutoff = now.getTime() - 14 * 86400_000;
  for (const [id, at] of Object.entries(state.seen)) if (new Date(at).getTime() < seenCutoff) delete state.seen[id];
  const storyCutoff = now.getTime() - 21 * 86400_000;
  for (const [k, s] of Object.entries(state.stories)) if (new Date(s.seenAt).getTime() < storyCutoff) delete state.stories[k];
  for (const [k, at] of Object.entries(state.noPhoto ?? {})) if (new Date(at).getTime() < now.getTime() - 3 * 86400_000) delete state.noPhoto![k];
  for (const st of Object.values(state.stories)) {
    if (st.published) continue;
    st.published = st.seenAt;
    st.storyPostedStage = st.fact.stage;
    st.feedPostedStage = st.fact.stage;
    st.inRoundup = true;
    st.inReel = true;
    st.inDaily = true;
  }
  state.posts = state.posts.filter((p) => new Date(p.at).getTime() >= now.getTime() - 30 * 86400_000);
}
