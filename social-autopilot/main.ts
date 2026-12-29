import { Browser } from "../services/render-post/cdp.ts";
import { renderJob } from "../services/render-post/render.ts";
import { instagramPublisher, type InstagramPublisher, mockInstagramPublisher } from "../supabase/functions/_shared/instagram_client.ts";
import { fetchFeeds, fetchInstagramJournalists, looksLikeTransfer } from "./rss.ts";
import { fetchArticle } from "./article.ts";
import { musicFiles, pickMusic, renderReel } from "./reel.ts";
import { claudeExtractor, type Extractor, mockExtractor, usable } from "./extract.ts";
import { breakingDue, emptyState, isFresh, LIMITS, newItems, prune, recapDue, reelDue, roundupDue, viennaParts, weeklyDue, windowDue, type State, type Story, storiesToPost, upsertStory } from "./plan.ts";
import { coverData, followData, photoFirst, recapCaption, recapCoverData, reelCaption, reelData, roundupCaption, singleCaption, templateData, weeklyCaption, weeklyReelData, windowCaption, windowCoverData, withCredits } from "./content.ts";
import { type Photo, photoFinder } from "./photo.ts";
import { artistRegion, audioSearch, trending } from "./audio.ts";
import { attachCrests, crestFinder } from "./crest.ts";
import { type ImageHost, localHost, supabaseHost } from "./storage.ts";

const env = (name: string) => {
  const v = Deno.env.get(name);
  return v && v.trim() ? v.trim() : undefined;
};

const here = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const templatesDir = env("MIXZONE_TEMPLATES_DIR") ?? `${here}../social-templates`;
const chrome = env("CHROME_PATH") ?? "google-chrome";
const maxExtract = Number(env("MIXZONE_MAX_EXTRACT") ?? "12");

async function loadState(statePath: string): Promise<State> {
  try {
    return { ...emptyState(), ...JSON.parse(await Deno.readTextFile(statePath)) };
  } catch {
    return emptyState();
  }
}

async function saveState(statePath: string, state: State) {
  await Deno.writeTextFile(statePath, JSON.stringify(state, null, 1) + "\n");
}

interface Deps {
  extract: Extractor;
  host: ImageHost;
  ig: InstagramPublisher;
  live: boolean;
}

function deps(): Deps {
  const dry = env("MIXZONE_DRY") === "1";
  const anthropic = env("ANTHROPIC_API_KEY");
  const token = env("META_ACCESS_TOKEN");
  const igUser = env("META_IG_USER_ID");
  const sbUrl = env("SUPABASE_URL");
  const sbKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const live = !dry && !!(anthropic && token && igUser && sbUrl && sbKey);
  if (!live) console.log("dry run: nothing is posted", { anthropic: !!anthropic, token: !!token, igUser: !!igUser, sbUrl: !!sbUrl, sbKey: !!sbKey });
  const log: string[] = [];
  return {
    extract: anthropic ? claudeExtractor(anthropic) : mockExtractor(),
    host: live ? supabaseHost(sbUrl!, sbKey!) : localHost(`${here}out`),
    ig: live
      ? instagramPublisher({ accessToken: token!, igUserId: igUser!, graphVersion: env("META_GRAPH_VERSION") ?? "v24.0" })
      : mockInstagramPublisher(log),
    live,
  };
}

async function render(browser: Browser, template: string, format: string, data: Record<string, unknown>) {
  const result = await renderJob(browser, templatesDir, { template, format, slides: 1, data, type: "jpeg" });
  if (result.problems.length || result.images.length !== 1) throw new Error(`render: ${result.problems.join(" | ") || "no image"}`);
  return result.images[0];
}

const ARCHIVE = /\b(all|every)\b.*\bdeals?\b|\bdone deals\b|\bdeals? (so far|from)\b|\bin review\b|\bwindow review\b/i;

function roundRobin<T extends { source: string }>(list: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const it of list) groups.set(it.source, [...(groups.get(it.source) ?? []), it]);
  const queues = [...groups.values()];
  const out: T[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

async function check() {
  const token = env("META_ACCESS_TOKEN");
  const igUser = env("META_IG_USER_ID");
  const version = env("META_GRAPH_VERSION") ?? "v24.0";
  if (token && igUser) {
    const url = new URL(`https://graph.facebook.com/${version}/${igUser}`);
    url.searchParams.set("fields", "username,media_count,followers_count");
    url.searchParams.set("access_token", token);
    const res = await fetch(url);
    const body = await res.json();
    console.log("check meta:", res.status, res.ok ? JSON.stringify(body) : JSON.stringify(body.error ?? body).slice(0, 300));
    const lim = new URL(`https://graph.facebook.com/${version}/${igUser}/content_publishing_limit`);
    lim.searchParams.set("access_token", token);
    const lr = await fetch(lim);
    console.log("check publishing limit:", lr.status, (await lr.text()).slice(0, 300));
    const search = audioSearch({ accessToken: token, igUserId: igUser, graphVersion: version });
    const tracks = await trending(search);
    console.log("check audio trending:", tracks.length, tracks.filter((t) => artistRegion(t)).map((t) => `${t.title} / ${t.artist}`).join(" | "));
    for (const q of (env("MIXZONE_AUDIO_QUERIES") ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const r = await search(q);
      console.log(`check audio library "${q}":`, r.status, r.tracks.slice(0, 12).map((t) => `${t.title} / ${t.artist} / ${t.id} / ${t.link ?? "-"}`).join(" | "));
    }
  } else console.log("check meta: missing");
  const sbUrl = env("SUPABASE_URL");
  const sbKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (sbUrl && sbKey) {
    try {
      const jpeg = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="), (c) => c.charCodeAt(0));
      const url = await supabaseHost(sbUrl, sbKey).upload("check/ping.jpg", jpeg);
      const head = await fetch(url, { method: "HEAD" });
      console.log("check storage:", head.status, url);
    } catch (error) {
      console.log("check storage failed:", String(error).slice(0, 300));
    }
  } else console.log("check storage: missing");
  console.log("check anthropic:", env("ANTHROPIC_API_KEY") ? "set" : "missing");
}

async function run() {
  const now = new Date();
  const d = deps();
  if (!d.live && env("MIXZONE_REQUIRE_LIVE") === "1") {
    console.log("keys missing, scheduled run skipped");
    return;
  }
  const statePath = d.live ? env("MIXZONE_STATE") ?? `${here}state.json` : `${here}out/state-dry.json`;
  await Deno.mkdir(statePath.slice(0, statePath.lastIndexOf("/")), { recursive: true });
  const state = await loadState(statePath);
  prune(state, now);
  const statsToken = env("META_ACCESS_TOKEN");
  const statsUser = env("META_IG_USER_ID");
  if (statsToken && statsUser && state.statsProbe !== `${viennaParts(now).day}-${Math.floor(viennaParts(now).hour / 3)}`) {
    state.statsProbe = `${viennaParts(now).day}-${Math.floor(viennaParts(now).hour / 3)}`;
    await logStats(statsToken, statsUser, env("META_GRAPH_VERSION") ?? "v24.0");
  }

  const igToken = env("META_ACCESS_TOKEN");
  const igUser = env("META_IG_USER_ID");
  const journalists = igToken && igUser ? await fetchInstagramJournalists(igToken, igUser, env("META_GRAPH_VERSION") ?? "v24.0") : [];
  console.log(`instagram journalists: ${journalists.length} posts`);
  const items = newItems(state, [...journalists, ...await fetchFeeds()]);
  const transferish = items.filter((it) => isFresh(it, now) && looksLikeTransfer(it) && !ARCHIVE.test(it.title));
  for (const it of items) if (!transferish.includes(it)) state.seen[it.id] = now.toISOString();
  const candidates = roundRobin(transferish).slice(0, maxExtract);
  console.log(`feeds: ${items.length} new, ${items.filter((it) => !isFresh(it, now)).length} too old, ${transferish.length} transfer candidates, checking ${candidates.length}`);

  for (const it of candidates) {
    let facts;
    const article = /news\.google\.com|instagram\.com/.test(it.link) ? "" : await fetchArticle(it.link);
    try {
      facts = await d.extract(it, article);
    } catch (error) {
      console.error("extract stopped, items stay unseen:", String(error).slice(0, 200));
      break;
    }
    state.seen[it.id] = now.toISOString();
    const found = facts.filter(usable);
    console.log("checked", it.title.slice(0, 70), `| article ${article.length} chars | ${facts.length} moves, ${found.length} usable`);
    for (const f of facts) {
      console.log("  ", f.stage, f.player_last_name ?? "-", f.from_club ?? "-", ">", f.to_club ?? "-", usable(f) ? "ok" : "skip");
    }
    for (const fact of found) {
      const s = upsertStory(state, fact, it, now);
      console.log("story", s.key, fact.stage);
    }
  }

  const stories = storiesToPost(state, now);
  const force = env("MIXZONE_FORCE_ROUNDUP") === "1";
  const breaking = breakingDue(state, now, force ? { ...LIMITS, feedHours: [0, 24] } : LIMITS);
  const pool = roundupDue(state, now, force ? { ...LIMITS, roundupHours: [0] } : LIMITS).filter((s) => s !== breaking);
  const roundup = pool.length >= LIMITS.minRoundup ? pool : [];
  const reel = env("MIXZONE_REEL") !== "1"
    ? []
    : reelDue(state, now, force ? { ...LIMITS, reelHour: 0 } : LIMITS);
  const recap = recapDue(state, now, force ? { ...LIMITS, recapHour: 0 } : LIMITS);
  const windowRecap = windowDue(state, now);
  const weekly = weeklyDue(state, now, force ? 0 : 9);
  if (stories.length === 0 && roundup.length === 0 && reel.length === 0 && recap.length === 0 && weekly.length === 0 && !windowRecap && !breaking) {
    await saveState(statePath, state);
    console.log("nothing to post");
    return;
  }

  await attachCrests(state, [...stories, ...roundup, ...reel, ...recap, ...weekly, ...(breaking ? [breaking] : []), ...(windowRecap?.deals ?? [])], crestFinder());
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const findPhoto = photoFinder();
  const plakat = async (s: Story): Promise<[Record<string, unknown>, Photo | null]> => {
    const photo = await findPhoto(s.fact);
    const data = templateData(s, now);
    return [photo ? { ...data, foto: { url: photo.url, credit: photo.credit } } : data, photo];
  };
  const browser = await Browser.launch(chrome);
  try {
    for (const s of stories) {
      try {
        const img = await render(browser, "transfer-check-story.html", "story", templateData(s, now));
        const url = await d.host.upload(`${stamp}/story-${slug(s)}.jpg`, img);
        const mediaId = await d.ig.publish("story", [url], "");
        s.storyPostedStage = s.fact.stage;
        state.posts.push({ at: new Date().toISOString(), format: "story", keys: [s.key], mediaId });
        console.log("story posted", s.key, mediaId);
      } catch (error) {
        console.error("story failed", s.key, String(error));
      }
    }
    if (breaking) {
      try {
        const [data, photo] = await plakat(breaking);
        const img = await render(browser, "transfer-plakat-feed.html", "feed", data);
        const url = await d.host.upload(`${stamp}/feed-${slug(breaking)}.jpg`, img);
        const mediaId = await d.ig.publish("feed", [url], withCredits(singleCaption(breaking), [photo]));
        breaking.feedPostedStage = breaking.fact.stage;
        state.posts.push({ at: new Date().toISOString(), format: "feed", keys: [breaking.key], mediaId });
        console.log("feed posted", breaking.key, mediaId);
      } catch (error) {
        console.error("feed failed", breaking.key, String(error));
      }
    }
    if (roundup.length) {
      try {
        const urls: string[] = [];
        const prepared: [Story, Record<string, unknown>, Photo | null][] = [];
        for (const s of roundup) prepared.push([s, ...(await plakat(s))]);
        const ordered = photoFirst(prepared, (p) => p[2] !== null);
        roundup.splice(0, roundup.length, ...ordered.map((p) => p[0]));
        const cover = await render(browser, "titel-feed.html", "feed", coverData(roundup, now));
        urls.push(await d.host.upload(`${stamp}/roundup-0-cover.jpg`, cover));
        const photos = ordered.map((p) => p[2]);
        for (const [i, [s, data]] of ordered.entries()) {
          const img = await render(browser, "transfer-plakat-feed.html", "feed", data);
          urls.push(await d.host.upload(`${stamp}/roundup-${i + 1}-${slug(s)}.jpg`, img));
        }
        const end = await render(browser, "folgen-feed.html", "feed", followData());
        urls.push(await d.host.upload(`${stamp}/roundup-9-follow.jpg`, end));
        const mediaId = await d.ig.publish("carousel", urls, withCredits(roundupCaption(roundup, now), photos));
        for (const s of roundup) s.inRoundup = true;
        state.posts.push({ at: new Date().toISOString(), format: "carousel", keys: roundup.map((s) => s.key), mediaId });
        console.log("carousel posted", mediaId, roundup.length);
      } catch (error) {
        console.error("carousel failed", String(error));
      }
    }
    if (windowRecap) {
      try {
        const { window: w, deals } = windowRecap;
        const urls: string[] = [];
        const cover = await render(browser, "titel-feed.html", "feed", windowCoverData(w.name, deals, now));
        urls.push(await d.host.upload(`${stamp}/window-0-cover.jpg`, cover));
        const photos: (Photo | null)[] = [];
        for (const [i, s] of deals.entries()) {
          const [data, photo] = await plakat(s);
          photos.push(photo);
          const img = await render(browser, "transfer-plakat-feed.html", "feed", data);
          urls.push(await d.host.upload(`${stamp}/window-${i + 1}-${slug(s)}.jpg`, img));
        }
        const end = await render(browser, "folgen-feed.html", "feed", followData());
        urls.push(await d.host.upload(`${stamp}/window-9-follow.jpg`, end));
        const mediaId = await d.ig.publish("carousel", urls, withCredits(windowCaption(w.name, deals), photos));
        state.posts.push({ at: new Date().toISOString(), format: "window", keys: deals.map((s) => s.key), mediaId });
        console.log("window posted", mediaId, deals.length);
      } catch (error) {
        console.error("window failed", String(error));
      }
    }
    if (recap.length) {
      try {
        const urls: string[] = [];
        const prepared: [Story, Record<string, unknown>, Photo | null][] = [];
        for (const s of recap) prepared.push([s, ...(await plakat(s))]);
        const ordered = photoFirst(prepared, (p) => p[2] !== null);
        recap.splice(0, recap.length, ...ordered.map((p) => p[0]));
        const cover = await render(browser, "titel-feed.html", "feed", recapCoverData(recap, now));
        urls.push(await d.host.upload(`${stamp}/recap-0-cover.jpg`, cover));
        const photos = ordered.map((p) => p[2]);
        for (const [i, [s, data]] of ordered.entries()) {
          const img = await render(browser, "transfer-plakat-feed.html", "feed", data);
          urls.push(await d.host.upload(`${stamp}/recap-${i + 1}-${slug(s)}.jpg`, img));
        }
        const end = await render(browser, "folgen-feed.html", "feed", followData());
        urls.push(await d.host.upload(`${stamp}/recap-9-follow.jpg`, end));
        const mediaId = await d.ig.publish("carousel", urls, withCredits(recapCaption(recap, now), photos));
        state.posts.push({ at: new Date().toISOString(), format: "recap", keys: recap.map((s) => s.key), mediaId });
        console.log("recap posted", mediaId, recap.length);
      } catch (error) {
        console.error("recap failed", String(error));
      }
    }
    if (weekly.length) {
      try {
        const out = `${here}out/weekly-${stamp}.mp4`;
        await Deno.mkdir(`${here}out`, { recursive: true });
        const r = await renderReel(browser, templatesDir, weeklyReelData(weekly, now), out, null);
        if (r.problems.length) throw new Error(`weekly problems: ${r.problems.join(", ")}`);
        const day = viennaParts(now).day;
        const url = await d.host.upload(`reels/${day}-top-deals.mp4`, r.video, "video/mp4");
        await d.host.upload("reels/latest.mp4", r.video, "video/mp4");
        const caption = weeklyCaption(weekly);
        const issue = await reelIssue(day, url, caption);
        state.posts.push({ at: new Date().toISOString(), format: "weekly", keys: weekly.map((s) => s.key), mediaId: issue ?? url });
        console.log("weekly ready", url, issue ?? "no issue", `${r.seconds.toFixed(1)}s`);
      } catch (error) {
        console.error("weekly failed", String(error));
      }
    }
    if (reel.length) {
      try {
        const out = `${here}out/reel-${stamp}.mp4`;
        await Deno.mkdir(`${here}out`, { recursive: true });
        const music = pickMusic(await musicFiles(`${here}music`), now);
        const r = await renderReel(browser, templatesDir, reelData(reel, now), out, music);
        if (r.problems.length) throw new Error(`reel problems: ${r.problems.join(", ")}`);
        const url = await d.host.upload(`${stamp}/reel.mp4`, r.video, "video/mp4");
        const mediaId = await d.ig.publish("reel", [url], reelCaption(reel));
        for (const s of reel) s.inReel = true;
        state.posts.push({ at: new Date().toISOString(), format: "reel", keys: reel.map((s) => s.key), mediaId });
        console.log("reel posted", mediaId, reel.length, `${r.seconds.toFixed(1)}s`, music ? `music ${music.split("/").pop()}` : "no music");
      } catch (error) {
        console.error("reel failed", String(error));
      }
    }
  } finally {
    await browser.close();
  }
  if (!d.live) console.log("dry run done, images in", `${here}out`);
  await saveState(statePath, state);
}

async function reelIssue(day: string, url: string, caption: string): Promise<string | null> {
  const token = env("GITHUB_TOKEN");
  const repo = env("GITHUB_REPOSITORY");
  if (!token || !repo) return null;
  const body = [
    "Das Countdown-Reel der Woche ist fertig, noch ohne Musik.",
    "",
    `Video: ${url}`,
    "",
    "1. Video aufs Handy laden und in Instagram als Reel hochladen.",
    "2. Bei Musik einen passenden Song auswählen.",
    "3. Diese Beschreibung einfügen und posten:",
    "",
    "```",
    caption,
    "```",
  ].join("\n");
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ title: `Reel für Samstag ${day}: Top deals of the week`, body }),
  });
  if (!res.ok) {
    console.error("reel issue failed", res.status, (await res.text()).slice(0, 200));
    return null;
  }
  return ((await res.json()) as { html_url: string }).html_url;
}

async function logStats(token: string, igUser: string, version: string) {
  try {
    const list = new URL(`https://graph.facebook.com/${version}/${igUser}/media`);
    list.searchParams.set("fields", "id,media_type,media_product_type,timestamp,like_count,comments_count,permalink");
    list.searchParams.set("limit", "12");
    list.searchParams.set("access_token", token);
    const res = await fetch(list);
    const body = await res.json() as { data?: Record<string, string | number>[]; error?: unknown };
    if (!res.ok) {
      console.log("stats media failed:", res.status, JSON.stringify(body.error ?? body).slice(0, 300));
      return;
    }
    for (const m of body.data ?? []) {
      const ins = new URL(`https://graph.facebook.com/${version}/${m.id}/insights`);
      ins.searchParams.set("metric", "views,reach,saved,shares,total_interactions");
      ins.searchParams.set("access_token", token);
      const r = await fetch(ins);
      const ib = await r.json() as { data?: { name: string; values?: { value: number }[] }[]; error?: { message?: string } };
      const vals = r.ok ? (ib.data ?? []).map((x) => `${x.name}=${x.values?.[0]?.value ?? "?"}`).join(" ") : `insights ${r.status} ${ib.error?.message ?? ""}`.slice(0, 200);
      console.log("stats:", m.timestamp, m.media_product_type, m.media_type, `likes=${m.like_count ?? "?"}`, vals);
    }
    const acc = new URL(`https://graph.facebook.com/${version}/${igUser}/insights`);
    acc.searchParams.set("metric", "reach,views,follows_and_unfollows");
    acc.searchParams.set("period", "day");
    acc.searchParams.set("metric_type", "total_value");
    acc.searchParams.set("breakdown", "follow_type");
    acc.searchParams.set("access_token", token);
    const ar = await fetch(acc);
    console.log("stats account:", ar.status, (await ar.text()).slice(0, 800));
  } catch (error) {
    console.log("stats failed:", String(error).slice(0, 300));
  }
}

function slug(s: Story): string {
  return s.key.replace(/[^a-z0-9]+/g, "-").slice(0, 40);
}

if (import.meta.main) {
  if (env("MIXZONE_CHECK") === "1") await check();
  await run();
}
