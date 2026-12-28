export interface Track {
  id: string;
  title: string;
  artist: string;
  link?: string;
}

export type Region = "tr" | "br" | "es" | "fr" | "de" | "uk" | "afro" | "us";

export const ARTISTS: Record<Region, string[]> = {
  tr: ["Tarkan", "Ezhel", "Lvbel C5", "Uzi", "Motive", "Sefo", "Murda", "Reynmen", "Semicenk", "Cakal", "Mabel Matiz", "Blok3", "Heijan"],
  br: ["Anitta", "Ludmilla", "Matuê", "L7nnon", "Veigh", "Kevin O Chris", "Pedro Sampaio", "MC Ryan SP", "Teto", "MC IG", "Orochi", "Filipe Ret"],
  es: ["Bad Bunny", "Quevedo", "Myke Towers", "Feid", "Rauw Alejandro", "Karol G", "Bizarrap", "Peso Pluma", "Anuel AA", "Ozuna", "J Balvin", "Saiko", "Morad", "Duki", "Trueno", "Young Miko", "Rels B"],
  fr: ["Ninho", "Jul", "Gims", "SDM", "Tiakola", "Werenoi", "PLK", "Aya Nakamura", "Gazo", "Damso", "Booba"],
  de: ["Apache 207", "Luciano", "Ufo361", "RAF Camora", "Bonez MC", "Shirin David", "Ayliva", "Pashanim", "Nimo", "Bushido", "Capital Bra", "Sido"],
  uk: ["Central Cee", "Dave", "Stormzy", "Aitch", "J Hus", "Skepta", "Headie One", "Digga D", "Fredo"],
  afro: ["Rema", "Burna Boy", "Wizkid", "Asake", "Tems", "Ayra Starr", "Davido", "Tyla"],
  us: ["Travis Scott", "Drake", "Kendrick Lamar", "Future", "Metro Boomin", "21 Savage", "Lil Baby", "Don Toliver", "Playboi Carti", "Gunna", "J. Cole", "Post Malone", "Lil Uzi Vert", "A$AP Rocky"],
};

const COUNTRIES: Record<string, Region> = {
  turkey: "tr", turkiye: "tr",
  brazil: "br", portugal: "br",
  spain: "es", argentina: "es", colombia: "es", mexico: "es", uruguay: "es", chile: "es", venezuela: "es", ecuador: "es", paraguay: "es", peru: "es",
  france: "fr", belgium: "fr", morocco: "fr", algeria: "fr", senegal: "fr", "ivory coast": "fr", "cote d ivoire": "fr", cameroon: "fr", mali: "fr", tunisia: "fr", guinea: "fr",
  germany: "de", austria: "de", switzerland: "de",
  england: "uk", scotland: "uk", wales: "uk", ireland: "uk", "northern ireland": "uk",
  nigeria: "afro", ghana: "afro", "south africa": "afro",
};

const LIBRARY: Record<Region, string> = { tr: "istanbul", br: "brazilian phonk", es: "reggaeton", fr: "afro trap", de: "trap beat", uk: "uk rap", afro: "afrobeats", us: "trap beat" };

const SEASONAL = /christmas|xmas|santa|snow|winter|navidad|mistletoe|holly|jingle|noel|weihnacht|new year/i;

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9$ ]/g, " ").replace(/\s+/g, " ").trim();
}

export function regionOf(nationality: string | null | undefined): Region {
  return COUNTRIES[norm(nationality ?? "")] ?? "us";
}

export function artistRegion(t: Track): Region | null {
  const a = ` ${norm(t.artist)} `;
  for (const [region, names] of Object.entries(ARTISTS) as [Region, string[]][]) {
    if (names.some((n) => a.includes(` ${norm(n)} `))) return region;
  }
  return null;
}

export function chooseFromTrending(tracks: Track[], region: Region, used: string[]): Track | null {
  const fresh = tracks.filter((t) => !used.includes(t.id) && !SEASONAL.test(t.title));
  return fresh.find((t) => artistRegion(t) === region) ?? fresh.find((t) => artistRegion(t) === "us") ?? fresh.find((t) => artistRegion(t) !== null) ?? null;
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
      return { id: str(o.id) || str(o.audio_id), title: str(o.title) || str(o.name) || str(o.display_name), artist: str(o.artist) || str(o.artist_name) || str(o.display_artist), link: str(o.on_platform_audio_preview_link) || undefined };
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
  return async (query: string | null, after?: string): Promise<{ status: number; tracks: Track[]; raw: string; after?: string }> => {
    const url = new URL(`https://graph.facebook.com/${cfg.graphVersion}/ig_audio`);
    url.searchParams.set("audio_type", "music");
    url.searchParams.set("user_id", cfg.igUserId);
    if (query) url.searchParams.set("search_query", query);
    if (after) url.searchParams.set("after", after);
    url.searchParams.set("access_token", cfg.accessToken);
    const res = await fetcher(url);
    const raw = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
    const next = (body as { paging?: { cursors?: { after?: string } } } | null)?.paging?.cursors?.after;
    return { status: res.status, tracks: res.ok ? parseTracks(body) : [], raw: raw.slice(0, 400), after: next };
  };
}

export type Search = (q: string | null, after?: string) => Promise<{ status: number; tracks: Track[]; raw: string; after?: string }>;

export async function trending(search: Search, pages = 8): Promise<Track[]> {
  const out: Track[] = [];
  let after: string | undefined;
  for (let i = 0; i < pages; i++) {
    const r = await search(null, after);
    if (r.status !== 200) break;
    out.push(...r.tracks);
    if (!r.after || r.tracks.length === 0) break;
    after = r.after;
  }
  return out;
}

export async function pickTrack(search: Search, region: Region, used: string[]): Promise<Track | null> {
  const t = chooseFromTrending(await trending(search), region, used);
  if (t) {
    console.log("audio trending", region, t.id, t.title, t.artist);
    return t;
  }
  const r = await search(LIBRARY[region]);
  if (r.status !== 200) {
    console.error("audio search failed", r.status, r.raw);
    return null;
  }
  const lib = chooseTrack(r.tracks, used);
  if (lib) console.log("audio library", region, lib.id, lib.title, lib.artist);
  return lib;
}
