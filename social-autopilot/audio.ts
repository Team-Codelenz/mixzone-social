export interface Track {
  id: string;
  title: string;
  artist: string;
}

export const MOODS = ["cinematic hip hop", "epic electronic", "drum and bass", "stadium anthem", "hip hop instrumental", "energetic house", "cinematic sport", "afrobeats instrumental"];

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

export async function pickTrack(search: (q: string | null) => Promise<{ status: number; tracks: Track[]; raw: string }>, now: Date, used: string[]): Promise<Track | null> {
  const first = moodFor(now);
  for (const q of [first, ...MOODS.filter((m) => m !== first)].slice(0, 3)) {
    const r = await search(q);
    if (r.status !== 200) {
      console.error("audio search failed", r.status, r.raw);
      return null;
    }
    const t = chooseTrack(r.tracks, used);
    if (t) {
      console.log("audio", q, t.id, t.title, t.artist);
      return t;
    }
  }
  return null;
}
