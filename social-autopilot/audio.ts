export interface Track {
  id: string;
  title: string;
  artist: string;
}

export const MOODS = ["cinematic hip hop", "epic electronic", "drum and bass", "stadium anthem", "hip hop instrumental", "energetic house", "cinematic sport", "afrobeats instrumental"];

export interface Song {
  artist: string;
  title: string;
}

export const SONGS: Song[] = [
  { artist: "The White Stripes", title: "Seven Nation Army" },
  { artist: "Avicii", title: "The Nights" },
  { artist: "Kasabian", title: "Club Foot" },
  { artist: "Fred again..", title: "Delilah" },
  { artist: "Imagine Dragons", title: "Believer" },
  { artist: "Swedish House Mafia", title: "Don't You Worry Child" },
  { artist: "Hans Zimmer", title: "Time" },
  { artist: "Fisher", title: "Losing It" },
  { artist: "Coldplay", title: "Viva La Vida" },
  { artist: "Martin Garrix", title: "Animals" },
  { artist: "M83", title: "Midnight City" },
  { artist: "Imagine Dragons", title: "Natural" },
  { artist: "Calvin Harris", title: "Feel So Close" },
  { artist: "Two Steps From Hell", title: "Victory" },
  { artist: "Queen", title: "We Will Rock You" },
  { artist: "Avicii", title: "Levels" },
];

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

export function matchSong(tracks: Track[], song: Song): Track | null {
  const title = norm(song.title);
  const artist = norm(song.artist).split(" ")[0];
  return tracks.find((t) => {
    const tt = norm(t.title);
    return (tt === title || tt.startsWith(`${title} `)) && !/\b(cover|karaoke|instrumental|remix|sped up|slowed|tribute)\b/.test(tt) && norm(t.artist).includes(artist);
  }) ?? null;
}

export function songOrder(now: Date, songs: Song[] = SONGS): Song[] {
  const week = Math.floor(now.getTime() / (7 * 86_400_000));
  const start = week % songs.length;
  return [...songs.slice(start), ...songs.slice(0, start)];
}

export function moodFor(now: Date, moods: string[] = MOODS): string {
  const week = Math.floor(now.getTime() / (7 * 86_400_000));
  return moods[week % moods.length];
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function parseTracks(body: unknown): Track[] {
  const b = body as { data?: unknown; audio?: unknown } | null;
  const data = b?.audio ?? b?.data;
  if (!Array.isArray(data)) return [];
  return data
    .map((d) => {
      const o = d as Record<string, unknown>;
      return { id: str(o.id) || str(o.audio_id), title: str(o.title) || str(o.name) || str(o.display_name), artist: str(o.artist) || str(o.artist_name) || str(o.display_artist) };
    })
    .filter((t) => t.id);
}

export function chooseTrack(tracks: Track[], used: string[]): Track | null {
  return tracks.find((t) => !used.includes(t.id)) ?? null;
}

export interface AudioConfig {
  accessToken: string;
  igUserId: string;
  graphVersion: string;
}

export function audioSearch(cfg: AudioConfig, fetcher: typeof fetch = fetch) {
  return async (query: string | null): Promise<{ status: number; tracks: Track[]; raw: string }> => {
    const url = new URL(`https://graph.facebook.com/${cfg.graphVersion}/ig_audio`);
    url.searchParams.set("audio_type", "music");
    url.searchParams.set("user_id", cfg.igUserId);
    if (query) url.searchParams.set("search_query", query);
    url.searchParams.set("access_token", cfg.accessToken);
    const res = await fetcher(url);
    const raw = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
    return { status: res.status, tracks: res.ok ? parseTracks(body) : [], raw: raw.slice(0, 400) };
  };
}

export async function pickTrack(search: (q: string | null) => Promise<{ status: number; tracks: Track[]; raw: string }>, now: Date, used: string[], tries = 6): Promise<Track | null> {
  for (const song of songOrder(now).slice(0, tries)) {
    const r = await search(`${song.artist} ${song.title}`);
    if (r.status !== 200) {
      console.error("audio search failed", r.status, r.raw);
      return null;
    }
    const t = matchSong(r.tracks, song);
    if (t && !used.includes(t.id)) {
      console.log("audio", t.id, t.title, t.artist);
      return t;
    }
  }
  const first = moodFor(now);
  for (const q of [first, ...MOODS.filter((m) => m !== first)].slice(0, 2)) {
    const r = await search(q);
    if (r.status !== 200) return null;
    const t = chooseTrack(r.tracks, used);
    if (t) {
      console.log("audio mood", q, t.id, t.title, t.artist);
      return t;
    }
  }
  return null;
}
