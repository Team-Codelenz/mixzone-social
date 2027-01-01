import { type State, viennaParts } from "./plan.ts";

export interface CrossPost {
  name: string;
  url: string;
  video: Uint8Array;
  caption: string;
}

export function shortTitle(caption: string): string {
  const first = caption.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "Transfer news";
  const clean = first.replace(/#\S+/g, "").replace(/\s+/g, " ").trim();
  const tag = " #Shorts";
  return (clean.length + tag.length > 100 ? clean.slice(0, 100 - tag.length - 1).trimEnd() + "…" : clean) + tag;
}

export function shortDescription(caption: string): string {
  return `${caption.trim()}\n\n#Shorts #transfernews #football`.slice(0, 4900);
}

export function tiktokCaption(caption: string): string {
  const lines = caption.split("\n").map((l) => l.trim()).filter((l) => l && !/^#/.test(l) && !/^Photo:/i.test(l));
  const body = lines.slice(0, 3).join("\n");
  return `${body}\n\n#transfernews #football #fyp #foryou`.slice(0, 2000);
}

export function youtubeUploader(clientId: string, clientSecret: string, refreshToken: string, fetcher: typeof fetch = fetch) {
  async function accessToken(): Promise<string> {
    const res = await fetcher("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
    });
    const body = await res.json() as { access_token?: string; error?: string; error_description?: string };
    if (!res.ok || !body.access_token) throw new Error(`youtube token ${res.status} ${body.error ?? ""} ${body.error_description ?? ""}`);
    return body.access_token;
  }
  return async (post: CrossPost): Promise<{ id: string; privacy: string }> => {
    const token = await accessToken();
    const meta = {
      snippet: { title: shortTitle(post.caption), description: shortDescription(post.caption), categoryId: "17", tags: ["transfer news", "football", "transfers"] },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
    };
    const init = await fetcher("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(post.video.length),
      },
      body: JSON.stringify(meta),
    });
    const location = init.headers.get("location");
    if (!init.ok || !location) throw new Error(`youtube init ${init.status} ${(await init.text()).slice(0, 300)}`);
    const up = await fetcher(location, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: new Blob([post.video as BlobPart], { type: "video/mp4" }) });
    const body = await up.json() as { id?: string; status?: { privacyStatus?: string }; error?: { message?: string } };
    if (!up.ok || !body.id) throw new Error(`youtube upload ${up.status} ${body.error?.message ?? ""}`);
    return { id: body.id, privacy: body.status?.privacyStatus ?? "?" };
  };
}

export function youtubeAllowed(state: State, now: Date, perDay: number): boolean {
  const day = viennaParts(now).day;
  return (state.youtube?.day === day ? state.youtube.count : 0) < perDay;
}

export function countYoutube(state: State, now: Date) {
  const day = viennaParts(now).day;
  state.youtube = { day, count: (state.youtube?.day === day ? state.youtube.count : 0) + 1 };
}

export async function tiktokNote(state: State, now: Date, post: CrossPost, token: string, repo: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const day = viennaParts(now).day;
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" };
  let number = state.tiktokIssue?.[day];
  if (!number) {
    const res = await fetcher(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: `TikTok-Videos ${day}`,
        body: "Alle Reels von heute zum Hochladen auf TikTok. Pro Video: Link öffnen, speichern, in TikTok hochladen, einen Trend-Sound wählen und die Beschreibung einfügen.",
      }),
    });
    if (!res.ok) throw new Error(`tiktok issue ${res.status} ${(await res.text()).slice(0, 200)}`);
    number = Number((await res.json()).number);
    state.tiktokIssue = Object.fromEntries([...Object.entries(state.tiktokIssue ?? {}).sort().slice(-6), [day, number]]);
  }
  const text = [`**${post.name}**`, "", `Video: ${post.url}`, "", "Beschreibung:", "```", tiktokCaption(post.caption), "```"].join("\n");
  const res = await fetcher(`https://api.github.com/repos/${repo}/issues/${number}/comments`, { method: "POST", headers, body: JSON.stringify({ body: text }) });
  if (!res.ok) throw new Error(`tiktok comment ${res.status} ${(await res.text()).slice(0, 200)}`);
  return String((await res.json()).html_url ?? "");
}
