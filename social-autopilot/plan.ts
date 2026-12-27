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
}

export interface PostLog {
  at: string;
  format: "story" | "carousel";
  keys: string[];
  mediaId: string;
}

export interface State {
  seen: Record<string, string>;
  stories: Record<string, Story>;
  posts: PostLog[];
}

export interface Limits {
  storiesPerDay: number;
  carouselsPerDay: number;
  storiesPerRun: number;
  roundupHours: number[];
  minRoundup: number;
  maxRoundup: number;
}

export const LIMITS: Limits = {
  storiesPerDay: 8,
  carouselsPerDay: 2,
  storiesPerRun: 2,
  roundupHours: [12, 19],
  minRoundup: 2,
  maxRoundup: 6,
};

export const STAGE_RANK: Record<Stage, number> = { rumour: 1, negotiation: 2, done: 3, confirmed: 4, collapsed: 5 };

export function emptyState(): State {
  return { seen: {}, stories: {}, posts: [] };
}

export function norm(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function storyKey(f: TransferFact): string {
  return `${norm(f.player_last_name ?? "")}|${norm(f.to_club ?? "")}`;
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

export function upsertStory(state: State, fact: TransferFact, item: NewsItem, now: Date): Story {
  const key = storyKey(fact);
  const prev = state.stories[key];
  if (prev && STAGE_RANK[fact.stage] <= STAGE_RANK[prev.fact.stage]) return prev;
  const story: Story = {
    key,
    fact,
    source: item.source,
    link: item.link,
    seenAt: now.toISOString(),
    storyPostedStage: prev?.storyPostedStage ?? null,
    inRoundup: prev ? prev.inRoundup && prev.fact.stage === fact.stage : false,
  };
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
    .filter((s) => !s.inRoundup && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => STAGE_RANK[b.fact.stage] - STAGE_RANK[a.fact.stage] || (b.fact.fee_millions ?? 0) - (a.fact.fee_millions ?? 0))
    .slice(0, limits.maxRoundup);
  return pool.length >= limits.minRoundup ? pool : [];
}

export function prune(state: State, now: Date): void {
  const seenCutoff = now.getTime() - 14 * 86400_000;
  for (const [id, at] of Object.entries(state.seen)) if (new Date(at).getTime() < seenCutoff) delete state.seen[id];
  const storyCutoff = now.getTime() - 21 * 86400_000;
  for (const [k, s] of Object.entries(state.stories)) if (new Date(s.seenAt).getTime() < storyCutoff) delete state.stories[k];
  state.posts = state.posts.filter((p) => new Date(p.at).getTime() >= now.getTime() - 30 * 86400_000);
}
