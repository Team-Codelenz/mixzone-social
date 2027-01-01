import type { TransferFact } from "./extract.ts";

export interface Photo {
  url: string;
  artist: string;
  license: string;
  credit: string;
  caption: string;
}

type Fetcher = typeof fetch;

const UA = { "User-Agent": "MixzoneBot/1.0 (https://github.com/Team-Codelenz/mixzone-social)", "Api-User-Agent": "MixzoneBot/1.0 (https://github.com/Team-Codelenz/mixzone-social)" };
const MIN_SIDE = 900;
const MAX_AGE_YEARS = 2;

export function plain(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripHtml(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function licenseOk(name: string): boolean {
  const l = name.toLowerCase();
  if (/\bnc\b|non-?commercial|\bnd\b|no-?deriv/.test(l)) return false;
  if (l === "cc0" || l.startsWith("cc0 ") || l.includes("public domain")) return true;
  return /^cc by(-sa)? \d(\.\d)?/.test(l);
}

export function shotYear(value: string): number | null {
  const m = value.match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : null;
}

export interface CommonsInfo {
  thumb: string;
  width: number;
  height: number;
  artist: string;
  license: string;
  shot: string;
}

export function acceptable(info: CommonsInfo, now: Date, loose = false): boolean {
  if (!info.thumb || !info.artist || !licenseOk(info.license)) return false;
  if (Math.min(info.width, info.height) < (loose ? 350 : MIN_SIDE) || info.height < info.width) return false;
  if (loose) return true;
  const year = shotYear(info.shot);
  return year !== null && year >= now.getUTCFullYear() - MAX_AGE_YEARS;
}

export function toPhoto(info: CommonsInfo): Photo {
  const short = info.artist.length > 42 ? `${info.artist.slice(0, 41).trim()}…` : info.artist;
  return {
    url: info.thumb,
    artist: info.artist,
    license: info.license,
    credit: `Photo: ${short} / ${info.license}`,
    caption: `Photo: ${info.artist}, ${info.license}, via Wikimedia Commons, edited by Mixzone.`,
  };
}

async function json(fetcher: Fetcher, url: string, retry = true): Promise<Record<string, unknown>> {
  const res = await fetcher(url, { headers: UA });
  if (res.status === 429 && retry) {
    await res.body?.cancel();
    await new Promise((r) => setTimeout(r, 3000));
    return json(fetcher, url, false);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return await res.json();
}

function pages(data: Record<string, unknown>): Record<string, unknown>[] {
  const q = data.query as { pages?: Record<string, Record<string, unknown>> } | undefined;
  return Object.values(q?.pages ?? {});
}

function wikiSearch(query: string, limit: number): string {
  return "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: query,
    gsrlimit: String(limit),
    prop: "pageimages|description",
    piprop: "name",
  });
}

export function bornYear(desc: string): number | null {
  const m = desc.match(/born (\d{4})/);
  return m ? Number(m[1]) : null;
}

export async function leadImage(name: string, fetcher: Fetcher, clubs: string[] = [], age: number | null = null, now = new Date()): Promise<string | null> {
  const page = await playerPage(name, fetcher, clubs, age, now);
  return page?.pageimage ? String(page.pageimage) : null;
}

export async function playerPage(name: string, fetcher: Fetcher, clubs: string[] = [], age: number | null = null, now = new Date()): Promise<Record<string, unknown> | null> {
  const known = clubs.filter(Boolean).map((c) => `"${c.replace(/"/g, "")}"`);
  if (!known.length) return null;
  const parts = plain(name).split(" ").filter((t) => t.length > 1);
  if (!parts.length) return null;
  const isPlayer = (p: Record<string, unknown>) => {
    const title = plain(String(p.title ?? "")).split(" ");
    const desc = plain(String(p.description ?? ""));
    const footballer = /\bfootballer\b|association football|\bsoccer\b|football manager|football coach/.test(desc) && !/american|gridiron|australian rules|gaelic|rugby/.test(desc);
    return parts.every((t) => title.includes(t)) && footballer;
  };
  const fits = (p: Record<string, unknown>) => {
    if (age === null) return true;
    const born = bornYear(String(p.description ?? ""));
    return born === null || Math.abs(now.getUTCFullYear() - born - age) <= 1;
  };
  const namesakes = pages(await json(fetcher, wikiSearch(`${name} footballer`, 8))).filter(isPlayer).filter(fits);
  const withClub = new Set(pages(await json(fetcher, wikiSearch(`${name} footballer (${known.join(" OR ")})`, 8))).filter(isPlayer).map((p) => String(p.title)));
  const sure = namesakes.filter((p) => withClub.has(String(p.title)));
  if (sure.length !== 1) {
    if (sure.length > 1 || namesakes.length > 1) console.log("photo ambiguous", name, sure.map((p) => p.title).join(" | ") || namesakes.map((p) => p.title).join(" | "));
    return null;
  }
  return sure[0];
}

export async function wikitext(title: string, fetcher: Fetcher = fetch): Promise<string> {
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", format: "json", formatversion: "2", prop: "revisions", rvprop: "content", rvslots: "main", titles: title });
  const data = await json(fetcher, url) as { query?: { pages?: { revisions?: { slots?: { main?: { content?: string } } }[] }[] } };
  return data.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content ?? "";
}

export async function commonsInfo(file: string, fetcher: Fetcher): Promise<CommonsInfo | null> {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    format: "json",
    titles: `File:${file}`,
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: "1280",
    iiextmetadatafilter: "Artist|LicenseShortName|DateTimeOriginal",
  });
  const page = pages(await json(fetcher, url))[0];
  const ii = (page?.imageinfo as Record<string, unknown>[] | undefined)?.[0];
  if (!ii) return null;
  const meta = (ii.extmetadata ?? {}) as Record<string, { value?: string }>;
  return {
    thumb: String(ii.thumburl ?? ""),
    width: Number(ii.width ?? 0),
    height: Number(ii.height ?? 0),
    artist: stripHtml(meta.Artist?.value ?? ""),
    license: stripHtml(meta.LicenseShortName?.value ?? ""),
    shot: stripHtml(meta.DateTimeOriginal?.value ?? ""),
  };
}

export function photoFinder(fetcher: Fetcher = fetch, now: () => Date = () => new Date(), loose = false) {
  const cache = new Map<string, Photo | null>();
  return async (f: TransferFact): Promise<Photo | null> => {
    const name = [f.player_first_name, f.player_last_name].filter(Boolean).join(" ").trim();
    if (!f.player_last_name || !name) return null;
    const key = plain(name);
    if (cache.has(key)) return cache.get(key)!;
    let photo: Photo | null = null;
    try {
      const file = await leadImage(name, fetcher, [f.from_club ?? "", f.to_club ?? ""], f.age ?? null, now());
      const info = file ? await commonsInfo(file, fetcher) : null;
      photo = info && acceptable(info, now(), loose) ? toPhoto(info) : null;
      console.log("photo", name, file ?? "-", photo ? "ok" : "skip");
    } catch (error) {
      console.error("photo failed", name, String(error));
    }
    cache.set(key, photo);
    return photo;
  };
}

export async function playerExists(name: string, club: string, fetcher: Fetcher = fetch): Promise<boolean> {
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${name} footballer ${club}`,
    gsrlimit: "5",
    prop: "description",
  });
  const parts = plain(name).split(" ").filter((t) => t.length > 1);
  return pages(await json(fetcher, url)).some((p) => {
    const title = plain(String(p.title ?? "")).split(" ");
    const desc = plain(String(p.description ?? ""));
    return parts.length > 0 && parts.every((t) => title.includes(t)) && /\bfootballer\b|association football|\bsoccer\b/.test(desc) && !/american|gridiron|australian rules|gaelic/.test(desc);
  });
}
