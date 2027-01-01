import { Browser } from "../services/render-post/cdp.ts";
import { renderJob } from "../services/render-post/render.ts";
import { instagramPublisher, type InstagramPublisher, mockInstagramPublisher } from "../supabase/functions/_shared/instagram_client.ts";
import { clubBatch, fetchFeeds, fetchInstagramJournalists, JOURNALIST_NAMES, looksLikeTransfer } from "./rss.ts";
import { fetchArticle } from "./article.ts";
import { reelCover, renderReel } from "./reel.ts";
import { question, seasonReasons } from "./stats.ts";
import { claudeExtractor, type Extractor, mockExtractor, skipReason, trustHereWeGo, usable } from "./extract.ts";
import { openDue, calledDays, calledOpen, deadlineDue, spendersDue, countdownDue, lineOf, xiDue, type BestXi, emptyState, isFresh, LIMITS, newItems, prune, reelSlotDue, viennaParts, weeklyDue, windowDue, type State, type Story, storiesToPost, upsertStory } from "./plan.ts";
import { openCaption, openData, calledCaption, calledData, deadlineCaption, deadlineData, spendersCaption, spendersData, countdownCaption, countdownReelData, xiCaption, xiData, followData, reelCaption, reelData, templateData, weeklyCaption, weeklyReelData, whyCaption, windowCaption, windowCoverData, withCredits } from "./content.ts";
import { photoFinder, playerExists, type Photo } from "./photo.ts";
import { artistRegion, audioSearch, trending } from "./audio.ts";
import { attachCrests, crestFinder } from "./crest.ts";
import { type ImageHost, localHost, supabaseHost } from "./storage.ts";
import { countYoutube, type CrossPost, tiktokNote, youtubeAllowed, youtubeUploader } from "./crosspost.ts";

const env = (name: string) => {
  const v = Deno.env.get(name);
  return v && v.trim() ? v.trim() : undefined;
};

const here = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const templatesDir = env("MIXZONE_TEMPLATES_DIR") ?? `${here}../social-templates`;
const chrome = env("CHROME_PATH") ?? "google-chrome";
const maxExtract = Number(env("MIXZONE_MAX_EXTRACT") ?? "12");
const REEL_AUDIOS = ["1068592065620532", "2015615558473529"];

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
  const journalists = igToken && igUser
    ? [...await fetchInstagramJournalists(igToken, igUser, env("META_GRAPH_VERSION") ?? "v24.0"), ...await fetchInstagramJournalists(igToken, igUser, env("META_GRAPH_VERSION") ?? "v24.0", clubBatch(now))]
    : [];
  console.log(`instagram journalists: ${journalists.length} posts`);
  const items = newItems(state, [...journalists, ...await fetchFeeds()]);
  const transferish = items.filter((it) => isFresh(it, now) && looksLikeTransfer(it) && !ARCHIVE.test(it.title));
  for (const it of items) if (!transferish.includes(it)) state.seen[it.id] = now.toISOString();
  const first = transferish.filter((it) => it.id.startsWith("IG2|") || JOURNALIST_NAMES.has(it.source));
  const candidates = [...roundRobin(first), ...roundRobin(transferish.filter((it) => !first.includes(it)))].slice(0, maxExtract);
  console.log(`feeds: ${items.length} new, ${items.filter((it) => !isFresh(it, now)).length} too old, ${transferish.length} transfer candidates, checking ${candidates.length}`);

  for (const it of candidates) {
    let facts;
    const article = /news\.google\.com|instagram\.com/.test(it.link) ? "" : await fetchArticle(it.link);
    try {
      facts = trustHereWeGo(it, await d.extract(it, article));
    } catch (error) {
      console.error("extract stopped, items stay unseen:", String(error).slice(0, 200));
      break;
    }
    state.seen[it.id] = now.toISOString();
    const found: typeof facts = [];
    for (const f of facts.filter(usable)) {
      if (f.player_first_name) {
        found.push(f);
        continue;
      }
      const real = await playerExists(f.player_last_name!, f.to_club ?? f.from_club ?? "").catch(() => false);
      console.log("player check", f.player_last_name, f.from_club, ">", f.to_club, real ? "found" : "not found, skip");
      if (real) found.push(f);
    }
    console.log("checked", it.title.slice(0, 70), `| article ${article.length} chars | ${facts.length} moves, ${found.length} usable`);
    for (const f of facts) {
      console.log("  ", f.stage, f.player_last_name ?? "-", f.from_club ?? "-", ">", f.to_club ?? "-", usable(f) ? "ok" : `skip (${skipReason(f)})`);
    }
    for (const fact of found) {
      const s = upsertStory(state, fact, it, now);
      console.log("story", s.key, fact.stage);
    }
  }

  const stories = storiesToPost(state, now);
  const force = env("MIXZONE_FORCE_ROUNDUP") === "1";
  const reel = reelSlotDue(state, now, force ? { ...LIMITS, reelHours: [0] } : LIMITS, 6).filter((s) => !state.noPhoto?.[s.key]);
  const windowRecap = windowDue(state, now);
  const xi = xiDue(state, now);
  if (xi) console.log("xi due", xi.window.name);
  const deadline = deadlineDue(state, now);
  if (deadline) console.log("deadline due", deadline.slot, deadline.deals.length);
  const opening = openDue(state, now);
  if (opening) console.log("window open due", opening.watch.length);
  const spenders = spendersDue(state, now);
  if (spenders) console.log("spenders due", spenders.week, spenders.clubs.length);
  const countdown = countdownDue(state, now, undefined, force ? 0 : 12);
  const weekly = weeklyDue(state, now, force ? 0 : 9);
  const repostName = env("MIXZONE_REPOST") || (await Deno.readTextFile(`${here}repost.txt`).catch(() => "")).trim();
  const repost = state.reposted?.[repostName.toLowerCase()] ? null : repostStory(state, repostName, now);
  if (repost) console.log("repost", repost.key);
  if (!repost && stories.length === 0 && reel.length === 0 && weekly.length === 0 && !windowRecap && !countdown && !xi && !deadline && !spenders && !opening) {
    await saveState(statePath, state);
    console.log("nothing to post");
    return;
  }

  await attachCrests(state, [...(repost ? [repost] : []), ...stories, ...reel, ...weekly, ...(windowRecap?.deals ?? []), ...(countdown?.moves ?? []), ...(xi ? Object.values(xi.lines).flat() : []), ...(deadline?.deals.slice(0, 7) ?? []), ...(opening?.watch ?? []), ...(spenders?.clubs.flatMap((c) => c.buys.slice(0, 1)) ?? [])], crestFinder());
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const plakat = (s: Story): Promise<[Record<string, unknown>, Photo | null]> => Promise.resolve([templateData(s, now), null]);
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
    const singleReel = async (story: Story, photo: Photo): Promise<{ data: Record<string, unknown>; caption: string; why: boolean }> => {
      const one = [story];
      const data = reelData(one, now) as { moves: Record<string, unknown>[] };
      data.moves[0].foto = { url: photo.url, credit: photo.credit };
      const gruende = await seasonReasons(story.fact, now);
      if (gruende.length) {
        data.moves[0].gruende = gruende;
        data.moves[0].frage = question(story.fact);
      }
      const caption = withCredits(whyCaption(reelCaption(one), story, gruende), gruende.length ? [photo, { caption: "Stats: Wikipedia" } as Photo] : [photo]);
      return { data, caption, why: gruende.length > 0 };
    };
    const postPublished = async (url: string, caption: string, audio: string | undefined, coverUrl: string | undefined, name: string, video: Uint8Array): Promise<string> => {
      let mediaId: string;
      try {
        mediaId = await d.ig.publish("reel", [url], caption, audio, coverUrl);
      } catch (error) {
        console.error(`${name} with music failed, posting without music`, String(error).slice(0, 300));
        mediaId = await d.ig.publish("reel", [url], caption, undefined, coverUrl);
      }
      if (d.live) await crossPost({ name, url, video, caption });
      return mediaId;
    };
    const postReel = async (stories: Story[], data: Record<string, unknown>, caption: string, name: string, template?: string, trial = false): Promise<string> => {
      const out = `${here}out/${name}-${stamp}.mp4`;
      await Deno.mkdir(`${here}out`, { recursive: true });
      const r = await renderReel(browser, templatesDir, data, out, null, undefined, template);
      if (r.problems.length) throw new Error(`${name} problems: ${r.problems.join(", ")}`);
      const url = await d.host.upload(`${stamp}/${name}.mp4`, r.video, "video/mp4");
      let coverUrl: string | undefined;
      if (template) {
        coverUrl = await d.host.upload(`${stamp}/${name}-cover.jpg`, await render(browser, template, "story", data));
      } else if (!data.hookless) {
        const top = templateData(stories[0], now);
        const plate = await render(browser, "transfer-plakat-feed.html", "feed", top);
        coverUrl = await d.host.upload(`${stamp}/${name}-cover.jpg`, await reelCover(plate, String((top.nach as { farbe?: string }).farbe ?? "")));
      }
      const audio = env("MIXZONE_REEL_AUDIO") ?? REEL_AUDIOS[state.posts.filter((p) => ["reel", "countdown", "called", "deadline", "spenders", "xi", "open"].includes(p.format)).length % REEL_AUDIOS.length];
      console.log(`${name} audio`, audio);
      let mediaId: string;
      try {
        mediaId = await d.ig.publish("reel", [url], caption, audio, coverUrl, trial);
      } catch (error) {
        if (trial) {
          console.error(`${name} as trial reel failed, posting as normal reel`, String(error).slice(0, 300));
          return await postPublished(url, caption, audio, coverUrl, name, r.video);
        }
        console.error(`${name} with music failed, posting without music`, String(error).slice(0, 300));
        mediaId = await d.ig.publish("reel", [url], caption, undefined, coverUrl);
      }
      if (d.live) await crossPost({ name, url, video: r.video, caption });
      return mediaId;
    };
    const crossPost = async (post: CrossPost) => {
      const ghToken = env("GITHUB_TOKEN");
      const repo = env("GITHUB_REPOSITORY");
      if (ghToken && repo && env("MIXZONE_TIKTOK_NOTES") === "1") {
        await tiktokNote(state, now, post, ghToken, repo).then((u) => console.log("tiktok note", u)).catch((e) => console.error("tiktok note failed", String(e).slice(0, 300)));
      }
      const yt = [env("YOUTUBE_CLIENT_ID"), env("YOUTUBE_CLIENT_SECRET"), env("YOUTUBE_REFRESH_TOKEN")];
      if (yt.every(Boolean) && youtubeAllowed(state, now, Number(env("YOUTUBE_PER_DAY") ?? 6))) {
        await youtubeUploader(yt[0]!, yt[1]!, yt[2]!)(post)
          .then((v) => { countYoutube(state, now); console.log("youtube short", v.id, v.privacy); })
          .catch((e) => console.error("youtube short failed", String(e).slice(0, 300)));
      }
    };
    if (xi?.phase === "preview") {
      try {
        const stories = Object.values(xi.lines).flat();
        const find = photoFinder();
        const photos: Record<string, Photo | null> = {};
        for (const s of stories) photos[s.key] = await find(s.fact).catch(() => null);
        await Deno.mkdir(`${here}out`, { recursive: true });
        const r = await renderReel(browser, templatesDir, xiData(xi, photos), `${here}out/xi-preview-${stamp}.mp4`, null, undefined, "best-xi.html");
        if (r.problems.length) throw new Error(`xi problems: ${r.problems.join(", ")}`);
        const url = await d.host.upload(`${stamp}/xi-preview.mp4`, r.video, "video/mp4");
        const issue = await xiIssue(xi, url, stories.map((s) => [s, photos[s.key]] as [Story, Photo | null]));
        state.xiPreview = { ...state.xiPreview, [xi.window.name]: new Date().toISOString() };
        console.log("xi preview ready", url, issue ?? "no issue");
      } catch (error) {
        console.error("xi preview failed", String(error));
      }
    }
    if (xi?.phase === "post") {
      try {
        const keys = Object.values(xi.lines).flat().map((s) => s.key);
        const stories = Object.values(xi.lines).flat();
        const find = photoFinder();
        const photos: Record<string, Photo | null> = {};
        for (const s of stories) photos[s.key] = await find(s.fact).catch(() => null);
        const data = xiData(xi, photos);
        const image = await render(browser, "best-xi.html", "story", data);
        await Deno.mkdir(`${here}out`, { recursive: true });
        const r = await renderReel(browser, templatesDir, data, `${here}out/xi-${stamp}.mp4`, null, undefined, "best-xi.html");
        if (r.problems.length) throw new Error(`xi problems: ${r.problems.join(", ")}`);
        const url = await d.host.upload(`${stamp}/xi.mp4`, r.video, "video/mp4");
        const caption = withCredits(xiCaption(xi), stories.map((s) => photos[s.key]));
        const coverUrl = await d.host.upload(`${stamp}/xi-cover.jpg`, image);
        const audio = env("MIXZONE_REEL_AUDIO") ?? REEL_AUDIOS[state.posts.filter((p) => ["reel", "countdown", "called", "deadline", "spenders", "xi", "open"].includes(p.format)).length % REEL_AUDIOS.length];
        let mediaId: string;
        try {
          mediaId = await d.ig.publish("reel", [url], caption, audio, coverUrl);
        } catch (error) {
          console.error("xi with music failed, posting without music", String(error).slice(0, 300));
          mediaId = await d.ig.publish("reel", [url], caption, undefined, coverUrl);
        }
        state.posts.push({ at: new Date().toISOString(), format: "xi", keys, mediaId });
        console.log("xi posted", mediaId, xi.window.name);
      } catch (error) {
        console.error("xi failed", String(error));
      }
    }
    if (opening) {
      try {
        const find = photoFinder();
        const photos: Record<string, Photo | null> = {};
        for (const s of opening.watch) photos[s.key] = await find(s.fact).catch(() => null);
        opening.watch = [...opening.watch.filter((s) => photos[s.key]), ...opening.watch.filter((s) => !photos[s.key])].slice(0, 4);
        const mediaId = await postReel(opening.watch, openData(opening, photos), withCredits(openCaption(opening), opening.watch.map((s) => photos[s.key])), "open", "window-open.html");
        state.posts.push({ at: new Date().toISOString(), format: "open", keys: opening.watch.map((s) => s.key), mediaId });
        console.log("window open posted", mediaId);
      } catch (error) {
        console.error("window open failed", String(error));
      }
    }
    if (deadline) {
      try {
        const mediaId = await postReel(deadline.deals, deadlineData(deadline), deadlineCaption(deadline), "deadline", "deadline-day.html");
        state.posts.push({ at: new Date().toISOString(), format: "deadline", keys: deadline.deals.map((s) => s.key), mediaId });
        console.log("deadline posted", mediaId, deadline.deals.length);
      } catch (error) {
        console.error("deadline failed", String(error));
      }
    }
    if (spenders) {
      try {
        const keys = spenders.clubs.flatMap((c) => c.buys.map((b) => b.key));
        const mediaId = await postReel(spenders.clubs[0].buys, spendersData(spenders), spendersCaption(spenders), "spenders", "top-spenders.html");
        state.posts.push({ at: new Date().toISOString(), format: "spenders", keys, mediaId });
        console.log("spenders posted", mediaId, spenders.week);
      } catch (error) {
        console.error("spenders failed", String(error));
      }
    }
    if (countdown) {
      try {
        const mediaId = await postReel(countdown.moves, countdownReelData(countdown, now), countdownCaption(countdown), "countdown");
        state.posts.push({ at: new Date().toISOString(), format: "countdown", keys: countdown.moves.map((s) => s.key), mediaId });
        console.log("countdown posted", mediaId, countdown.days, countdown.moves.length);
      } catch (error) {
        console.error("countdown failed", String(error));
      }
    }
    if (repost) {
      try {
        const photo = await photoFinder(fetch, undefined, true)(repost.fact);
        if (!photo) throw new Error("no photo");
        const one = [repost];
        const single = await singleReel(repost, photo);
        const mediaId = await postReel(one, single.data, single.caption, single.why ? "why-repost" : "repost", undefined, single.why);
        repost.inReel = true;
        state.posts.push({ at: new Date().toISOString(), format: "reel", keys: [repost.key], mediaId, ...(single.why ? { trial: true } : {}) });
        state.reposted = { ...state.reposted, [repostName.toLowerCase()]: new Date().toISOString() };
        console.log("repost posted", mediaId, repost.key, photo.credit);
      } catch (error) {
        console.error("repost failed", repost.key, String(error));
      }
    }
    const quota = reel.length && igToken && igUser ? await publishingQuota(igToken, igUser, env("META_GRAPH_VERSION") ?? "v24.0") : null;
    if (quota !== null && quota >= LIMITS.apiPerDay) console.log("reel paused, instagram quota", quota);
    if (reel.length && (quota === null || quota < LIMITS.apiPerDay)) {
      try {
        const pick = await pickWithPhoto(state, reel, photoFinder(), now);
        if (!pick) {
          console.log("reel waiting for a story with photo", reel.length);
        } else {
          const one = [pick.story];
          const days = calledOpen(state, now) ? calledDays(pick.story, now) : null;
          if (days !== null) {
            const mediaId = await postReel(one, calledData(pick.story, days, pick.photo, now), withCredits(calledCaption(pick.story, days), [pick.photo]), "called", "called-it.html");
            pick.story.inReel = true;
            state.posts.push({ at: new Date().toISOString(), format: "called", keys: [pick.story.key], mediaId });
            console.log("called it posted", mediaId, pick.story.key, days);
          } else {
            const single = await singleReel(pick.story, pick.photo);
            const mediaId = await postReel(one, single.data, single.caption, single.why ? "why" : "reel", undefined, single.why);
            pick.story.inReel = true;
            state.posts.push({ at: new Date().toISOString(), format: "reel", keys: [pick.story.key], mediaId, ...(single.why ? { trial: true } : {}) });
            console.log(single.why ? "why reel posted as trial" : "reel posted", mediaId, 1);
          }
        }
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

export async function publishingQuota(token: string, igUser: string, version: string): Promise<number | null> {
  try {
    const url = new URL(`https://graph.facebook.com/${version}/${igUser}/content_publishing_limit`);
    url.searchParams.set("fields", "quota_usage");
    url.searchParams.set("access_token", token);
    const res = await fetch(url);
    if (!res.ok) return null;
    const body = await res.json() as { data?: { quota_usage?: number }[] };
    return body.data?.[0]?.quota_usage ?? null;
  } catch {
    return null;
  }
}

export function repostStory(state: State, name: string, now: Date): Story | null {
  const want = name.trim().toLowerCase();
  if (!want) return null;
  const cutoff = now.getTime() - 24 * 3600_000;
  return Object.values(state.stories)
    .filter((s) => (s.fact.player_last_name ?? "").toLowerCase() === want && new Date(s.seenAt).getTime() >= cutoff)
    .sort((a, b) => b.seenAt.localeCompare(a.seenAt))[0] ?? null;
}

export async function pickWithPhoto(state: State, stories: Story[], find: (f: Story["fact"]) => Promise<Photo | null>, now = new Date()): Promise<{ story: Story; photo: Photo } | null> {
  state.noPhoto ??= {};
  for (const story of stories) {
    if (state.noPhoto[story.key]) continue;
    const photo = await find(story.fact).catch(() => null);
    if (photo) return { story, photo };
    state.noPhoto[story.key] = now.toISOString();
  }
  return null;
}

async function xiIssue(xi: BestXi, url: string, rows: [Story, Photo | null][]): Promise<string | null> {
  const token = env("GITHUB_TOKEN");
  const repo = env("GITHUB_REPOSITORY");
  if (!token || !repo) return null;
  const body = [
    `Die Most expensive XI für das ${xi.window.name} ist fertig und geht heute um 18 Uhr automatisch raus.`,
    "",
    `Vorschau (ohne Musik): ${url}`,
    "",
    "| Position | Spieler | Neuer Verein | Ablöse | Meldungen | Foto |",
    "|---|---|---|---|---|---|",
    ...rows.map(([s, p]) => `| ${lineOf(s.fact.position)} | ${s.fact.player_first_name ?? ""} ${s.fact.player_last_name} | ${s.fact.to_club} | €${s.fact.fee_millions}M | ${Object.entries(s.fees ?? {}).map(([src, v]) => `${src} €${v}M`).join(", ") || s.source} | ${p ? "ja" : "Wappen"} |`),
    "",
    "Wenn etwas nicht stimmt, bitte vor 18 Uhr Bescheid geben.",
  ].join("\n");
  const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ title: `Vorschau: Most expensive XI, ${xi.window.name}`, body }),
  });
  if (!res.ok) {
    console.error("xi issue failed", res.status, (await res.text()).slice(0, 200));
    return null;
  }
  return String((await res.json()).html_url ?? "");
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
    list.searchParams.set("fields", "id,media_type,media_product_type,timestamp,like_count,comments_count,permalink,caption");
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
      ins.searchParams.set("metric", m.media_product_type === "REELS" ? "views,reach,saved,shares,total_interactions,ig_reels_avg_watch_time" : "views,reach,saved,shares,total_interactions");
      ins.searchParams.set("access_token", token);
      const r = await fetch(ins);
      const ib = await r.json() as { data?: { name: string; values?: { value: number }[] }[]; error?: { message?: string } };
      const vals = r.ok ? (ib.data ?? []).map((x) => `${x.name}=${x.values?.[0]?.value ?? "?"}`).join(" ") : `insights ${r.status} ${ib.error?.message ?? ""}`.slice(0, 200);
      console.log("stats:", m.timestamp, m.media_product_type, m.media_type, `likes=${m.like_count ?? "?"}`, vals, String(m.caption ?? "").split("\n")[0].slice(0, 70));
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
