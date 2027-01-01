import { assert, assertEquals } from "@std/assert";
import { instagramItems, journalistItems, looksLikeTransfer, parseRss } from "./rss.ts";
import { sanitize, skipReason, type TransferFact, trustHereWeGo, usable } from "./extract.ts";
import { emptyState, isFresh, prune, roundupDue, storiesToPost, upsertStory } from "./plan.ts";
import { clubCode, roundupCaption, templateData, viennaStamp, withCredits } from "./content.ts";
import { acceptable, photoFinder, toPhoto } from "./photo.ts";

const xml = `<rss><channel><item><title><![CDATA[Arsenal agree £50m deal for striker]]></title>
<description><![CDATA[<p>Talks are advanced &amp; a medical is booked.</p>]]></description>
<link>https://example.com/a</link><guid>a1</guid><pubDate>Sun, 27 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Match report: City 2-1 Newcastle</title><link>https://example.com/b</link></item></channel></rss>`;

function fact(over: Partial<TransferFact> = {}): TransferFact {
  return sanitize({
    is_transfer: true,
    player_first_name: "Tomás",
    player_last_name: "Varga",
    position: "Midfielder",
    age: 23,
    from_club: "Sporting Almada",
    to_club: "FC Nordhafen",
    fee_millions: 64,
    fee_currency: "GBP",
    is_loan: false,
    stage: "negotiation",
    league: "Premier League",
    from_color: "#0f7a4a",
    to_color: "nope",
    summary: "Nordhafen are negotiating the fee with Almada. Personal terms have been discussed!",
    uncertain: false,
    ...over,
  });
}

const item = { id: "x|1", source: "BBC Sport", title: "t", summary: "s", link: "https://example.com", published: "" };

Deno.test("parses rss items and decodes text", () => {
  const items = parseRss(xml, "BBC Sport");
  assertEquals(items.length, 2);
  assertEquals(items[0].title, "Arsenal agree £50m deal for striker");
  assertEquals(items[0].summary, "Talks are advanced & a medical is booked.");
  assertEquals(items[0].id, "BBC Sport|a1");
  assert(looksLikeTransfer(items[0]));
  assert(!looksLikeTransfer(items[1]));
});

Deno.test("sanitize cleans colours and exclamation marks", () => {
  const f = fact();
  assertEquals(f.from_color, "#0F7A4A");
  assertEquals(f.to_color, null);
  assert(!f.summary.includes("!"));
  assert(usable(f));
  assert(!usable(fact({ uncertain: true })));
  assert(!usable(fact({ to_club: "Sporting Almada" })));
});

Deno.test("story is posted once per stage and roundup needs two moves", () => {
  const state = emptyState();
  const now = new Date("2026-12-27T19:30:00Z");
  upsertStory(state, fact(), item, now);
  assertEquals(storiesToPost(state, now).length, 1);
  state.stories["varga|nordhafen"].storyPostedStage = "negotiation";
  assertEquals(storiesToPost(state, now).length, 0);
  upsertStory(state, fact({ stage: "rumour" }), item, now);
  assertEquals(state.stories["varga|nordhafen"].fact.stage, "negotiation");
  upsertStory(state, fact({ stage: "done" }), item, now);
  assertEquals(storiesToPost(state, now).length, 1);
  assertEquals(roundupDue(state, now).length, 0);
  upsertStory(state, fact({ player_last_name: "Morel", to_club: "SV Donaufeld" }), item, now);
  assertEquals(roundupDue(state, now).length, 0);
  upsertStory(state, fact({ stage: "rumour", player_last_name: "Klein", to_club: "Lazio" }), item, now);
  assertEquals(roundupDue(state, now).map((s) => s.fact.player_last_name).sort(), ["Klein", "Morel"]);
  state.posts.push({ at: now.toISOString(), format: "carousel", keys: [], mediaId: "1" });
  assertEquals(roundupDue(state, now).length, 0);
});

Deno.test("Gerüchte-Karussell kommt einmal am Tag um 20 Uhr Wiener Zeit", () => {
  const state = emptyState();
  const early = new Date("2026-12-27T09:00:00Z");
  upsertStory(state, fact(), item, early);
  upsertStory(state, fact({ player_last_name: "Morel", to_club: "SV Donaufeld" }), item, early);
  assertEquals(roundupDue(state, early).length, 0);
  assertEquals(roundupDue(state, new Date("2026-12-27T18:05:00Z")).length, 0);
  assertEquals(roundupDue(state, new Date("2026-12-27T19:05:00Z")).length, 2);
});

Deno.test("template data and caption follow the house rules", () => {
  const state = emptyState();
  const now = new Date("2026-12-27T18:00:00Z");
  const s = upsertStory(state, fact(), item, now);
  const d = templateData(s, now) as Record<string, any>;
  assertEquals(d.stufe, "verhandlung");
  assertEquals(d.zeit, "2026-12-27T19:00");
  assertEquals(d.quelle.medium, true);
  assertEquals(d.nach.kurz, "NOR");
  assertEquals(clubCode("Manchester United"), "MUN");
  const caption = roundupCaption([s], now);
  assert(caption.startsWith("Rumours of the day: Tomás Varga to FC Nordhafen: talks underway with Sporting Almada."));
  assert(caption.includes("\nFC Nordhafen transfer news · Sporting Almada transfer news\n"));
  assert(caption.endsWith("#Nordhafen #SportingAlmada #TomasVarga #PremierLeague #foryou"));
  assert(caption.includes("Follow @mixzone_transfer"));
  assertEquals(viennaStamp(new Date("2026-07-01T10:00:00Z")), "2026-07-01T12:00");
});

Deno.test("article text keeps paragraphs and drops page chrome", async () => {
  const { articleText, allowedArticle } = await import("./article.ts");
  const html = `<html><head><script>var x = "<p>hidden script text that is long</p>";</script></head><body>
<nav><p>Home Sport Football Scores Fixtures Tables</p></nav>
<h2>Manchester United eye striker</h2>
<p>Manchester United are considering a January move for Crystal Palace striker Jean-Philippe Mateta, 29.</p>
<p>Manchester United are considering a January move for Crystal Palace striker Jean-Philippe Mateta, 29.</p>
<p>Short</p>
<p>Barcelona have also asked about the France international &amp; his availability &#x27;now&#x27;.</p>
<footer><p>Copyright notice and terms of use for this website</p></footer></body></html>`;
  const text = articleText(html);
  assertEquals(text.split("\n"), [
    "## Manchester United eye striker",
    "Manchester United are considering a January move for Crystal Palace striker Jean-Philippe Mateta, 29.",
    "Barcelona have also asked about the France international & his availability 'now'.",
  ]);
  assertEquals(articleText(html, 140).split("\n").length, 2);
  assertEquals(allowedArticle("https://www.bbc.co.uk/sport/football/articles/abc"), true);
  assertEquals(allowedArticle("https://www.skysports.com/football/news/1"), true);
  assertEquals(allowedArticle("https://evil.example/bbc.co.uk"), false);
  assertEquals(allowedArticle("not a url"), false);
});

Deno.test("reel is due once a day in the evening with at least two moves", async () => {
  const { reelDue } = await import("./plan.ts");
  const { pickMusic, ffmpegArgs } = await import("./reel.ts");
  const state = emptyState();
  const base = fact();
  const evening = new Date("2026-12-27T18:30:00Z");
  upsertStory(state, base, item, evening);
  assertEquals(reelDue(state, evening).length, 0);
  upsertStory(state, { ...base, player_last_name: "Other", to_club: "Lazio" }, item, evening);
  assertEquals(reelDue(state, new Date("2026-12-27T15:00:00Z")).length, 0);
  assertEquals(reelDue(state, evening).length, 2);
  state.posts.push({ at: evening.toISOString(), format: "reel", keys: [], mediaId: "m" });
  assertEquals(reelDue(state, new Date("2026-12-27T20:00:00Z")).length, 0);
  assertEquals(pickMusic([], evening), null);
  assertEquals(pickMusic(["b.mp3", "a.mp3", "notes.txt"], new Date(0)), "a.mp3");
  assert(ffmpegArgs(18.4, null, "o.mp4").includes("anullsrc=channel_layout=stereo:sample_rate=44100"));
  assert(ffmpegArgs(18.4, "a.mp3", "o.mp4").some((a) => a.includes("afade=t=out:st=17.20")));
});

Deno.test("big agreed moves get one feed post in daytime, then wait for the gap", async () => {
  const { breakingDue } = await import("./plan.ts");
  const { singleCaption, hashtags } = await import("./content.ts");
  const state = emptyState();
  const noon = new Date("2026-12-27T11:00:00Z");
  upsertStory(state, fact({ stage: "rumour", player_last_name: "Small", to_club: "Lazio", fee_millions: 10 }), item, noon);
  assertEquals(breakingDue(state, noon), null);
  const s = upsertStory(state, fact({ stage: "done" }), item, noon);
  assertEquals(breakingDue(state, new Date("2026-12-27T23:30:00Z")), null);
  assertEquals(breakingDue(state, noon)?.key, s.key);
  s.feedPostedStage = "done";
  state.posts.push({ at: noon.toISOString(), format: "feed", keys: [s.key], mediaId: "m" });
  upsertStory(state, fact({ stage: "confirmed", player_last_name: "Other", to_club: "Chelsea" }), item, noon);
  assertEquals(breakingDue(state, new Date("2026-12-27T12:30:00Z")), null);
  assertEquals(breakingDue(state, new Date("2026-12-27T13:01:00Z"))?.fact.player_last_name, "Other");
  upsertStory(state, fact({ stage: "negotiation", player_last_name: "Talks", to_club: "Roma", fee_millions: 90 }), item, noon);
  assertEquals(breakingDue(state, new Date("2026-12-27T13:01:00Z"))?.fact.player_last_name, "Other");
  const cap = singleCaption(s);
  assert(cap.startsWith("Agreed: Tomás Varga to FC Nordhafen from Sporting Almada.\nFC Nordhafen transfer news · Sporting Almada transfer news\n"));
  assert(cap.includes("Follow @mixzone_transfer"));
  assert(!/here we go/i.test(cap));
  assertEquals(hashtags([s]), "#Nordhafen #SportingAlmada #TomasVarga #PremierLeague #foryou");
});

Deno.test("alte Meldungen werden nicht mehr gepostet", () => {
  const now = new Date("2026-12-27T15:00:00Z");
  assertEquals(isFresh({ published: "2026-12-27T10:00:00Z" }, now), true);
  assertEquals(isFresh({ published: "2026-12-23T15:00:00Z" }, now), false);
  assertEquals(isFresh({ published: "" }, now), true);
});

Deno.test("Story übernimmt das Erscheinungsdatum des Artikels", () => {
  const now = new Date("2026-12-27T15:00:00Z");
  const state = emptyState();
  const fact = { is_transfer: true, player_first_name: "A", player_last_name: "B", from_club: "X", to_club: "Y", stage: "rumour", fee_millions: null, fee_currency: "EUR", is_loan: false, position: null, age: null, league: null, from_color: null, to_color: null, summary: "", uncertain: false };
  const s = upsertStory(state, fact as never, { id: "1", source: "BBC Sport", title: "", summary: "", link: "", published: "2026-12-27T12:00:00.000Z" }, now);
  assertEquals(s.seenAt, "2026-12-27T12:00:00.000Z");
});

Deno.test("alte Stories aus dem Gedächtnis werden nicht mehr gepostet", () => {
  const now = new Date("2026-12-27T15:00:00Z");
  const state = emptyState();
  const fact = { is_transfer: true, player_first_name: "A", player_last_name: "B", from_club: "X", to_club: "Y", stage: "done", fee_millions: null, fee_currency: "EUR", is_loan: false, position: null, age: null, league: null, from_color: null, to_color: null, summary: "", uncertain: false };
  state.stories["b|y"] = { key: "b|y", fact: fact as never, source: "BBC Sport", link: "", seenAt: "2026-12-27T14:50:00Z", storyPostedStage: null, inRoundup: false };
  prune(state, now);
  assertEquals(storiesToPost(state, now).length, 0);
  assertEquals(state.stories["b|y"].feedPostedStage, "done");
});

Deno.test("Journalisten-Meldungen nur mit Namen im Titel, ohne Seitennamen", () => {
  const base = { id: "1", source: "Fabrizio Romano", summary: "x", link: "l", published: "" };
  const out = journalistItems([
    { ...base, title: "Fabrizio Romano confirms Man Utd contact for Bassey - TEAMtalk" },
    { ...base, id: "2", title: "Man Utd set for transfer windfall - Evening Standard" },
  ], "Romano");
  assertEquals(out.length, 1);
  assertEquals(out[0].title, "Fabrizio Romano confirms Man Utd contact for Bassey");
});

Deno.test("Instagram-Posts der Journalisten werden zu Meldungen", () => {
  const out = instagramItems([
    { id: "9", caption: "Agreed: Player X joins Club Y.\nMedical booked.", timestamp: "2026-12-27T17:00:00+0000", permalink: "https://www.instagram.com/p/abc/" },
    { id: "8", permalink: "https://www.instagram.com/p/def/" },
  ], "Fabrizio Romano");
  assertEquals(out.length, 1);
  assertEquals(out[0].source, "Fabrizio Romano");
  assertEquals(out[0].title, "Agreed: Player X joins Club Y. Medical booked.");
  assertEquals(out[0].published, "2026-12-27T17:00:00.000Z");
});

Deno.test("angeheftete alte Instagram-Posts werden nie als neu behandelt", async () => {
  const { instagramItems } = await import("./rss.ts");
  const now = new Date("2026-12-27T21:00:00Z");
  const items = instagramItems([
    { id: "p1", caption: "Here we go! Old pinned signing agreed", timestamp: "2025-02-02T23:18:06+0000", permalink: "https://instagram.com/p/p1" },
    { id: "p2", caption: "Pinned exclusive transfer agreed", timestamp: "2026-10-01T13:31:00+0000", permalink: "https://instagram.com/p/p2" },
    { id: "n1", caption: "Manchester City agreed signing of Holmes Junior", timestamp: "2026-12-27T20:40:00+0000", permalink: "https://instagram.com/p/n1" },
  ], "Fabrizio Romano");
  assertEquals(items.filter((it) => isFresh(it, now)).map((it) => it.id), ["IG2|n1"]);
});

Deno.test("fett formatierte Instagram-Texte werden als normaler Text gelesen", async () => {
  const { instagramItems } = await import("./rss.ts");
  const [it] = instagramItems([{ id: "b1", caption: "🚨 𝐁𝐑𝐄𝐀𝐊𝐈𝐍𝐆: 𝐇𝐞𝐫𝐞 𝐰𝐞 𝐠𝐨, Holmes 𝐬𝐢𝐠𝐧𝐬 for City", timestamp: "2026-12-27T20:40:00+0000", permalink: "https://instagram.com/p/b1" }], "Fabrizio Romano");
  assert(it.title.includes("BREAKING: Here we go"));
  assert(looksLikeTransfer(it));
});

Deno.test("Berichte über ein Here we go werden auch ohne Romano im Titel erkannt", () => {
  const items = journalistItems([
    { id: "g1", source: "Fabrizio Romano", title: "Manchester City reach agreement to sign Girona teenager Junior Holmes Zamorano, here we go - Tribuna.com", summary: "x", link: "https://tribuna.com/a", published: "2026-12-27T20:00:00Z" },
    { id: "g2", source: "Fabrizio Romano", title: "Here we go again for Arsenal injuries - Outlet", summary: "x", link: "https://x.com/b", published: "2026-12-27T20:00:00Z" },
    { id: "g3", source: "Fabrizio Romano", title: "City sign striker - Outlet", summary: "x", link: "https://x.com/c", published: "2026-12-27T20:00:00Z" },
  ], "here we go");
  assertEquals(items.map((it) => it.id), ["g1", "g2"]);
  assertEquals(items[0].title, "Manchester City reach agreement to sign Girona teenager Junior Holmes Zamorano, here we go");
  assert(looksLikeTransfer(items[0]));
});

Deno.test("Fotos nur mit freier Lizenz, aktuell, groß genug und im Hochformat", () => {
  const now = new Date("2026-12-27T12:00:00Z");
  const ok = { thumb: "https://upload.wikimedia.org/x.jpg", width: 3333, height: 5000, artist: "Bryan Berlin", license: "CC BY-SA 4.0", shot: "2026-06-26 14:24:22" };
  assert(acceptable(ok, now));
  assert(acceptable({ ...ok, license: "CC0" }, now));
  assert(acceptable({ ...ok, license: "Public domain" }, now));
  assert(acceptable({ ...ok, license: "CC BY 2.0" }, now));
  assert(!acceptable({ ...ok, license: "CC BY-NC-SA 4.0" }, now));
  assert(!acceptable({ ...ok, license: "CC BY-ND 4.0" }, now));
  assert(!acceptable({ ...ok, license: "Fair use" }, now));
  assert(!acceptable({ ...ok, shot: "2021-03-28" }, now));
  assert(!acceptable({ ...ok, shot: "" }, now));
  assert(!acceptable({ ...ok, width: 800, height: 1100 }, now));
  assert(!acceptable({ ...ok, width: 5000, height: 3333 }, now));
  assert(!acceptable({ ...ok, artist: "" }, now));
});

Deno.test("Fotograf steht vor den Hashtags in der Beschreibung", () => {
  const p = toPhoto({ thumb: "u", width: 1, height: 1, artist: "Bryan Berlin", license: "CC BY-SA 4.0", shot: "2026" });
  assertEquals(p.credit, "Photo: Bryan Berlin / CC BY-SA 4.0");
  const out = withCredits("Hook\n\nText\n\n#Transfers", [p, null, p]);
  assertEquals(out, "Hook\n\nText\n\nPhoto: Bryan Berlin, CC BY-SA 4.0, via Wikimedia Commons, edited by Mixzone.\n\n#Transfers");
  assertEquals(withCredits("Hook", [null]), "Hook");
});

Deno.test("Foto-Suche nimmt nur die passende Fußballer-Seite und bricht sonst still ab", async () => {
  const calls: string[] = [];
  const fake = ((input: string | URL | Request) => {
    const u = String(input);
    calls.push(u);
    if (u.includes("en.wikipedia.org")) {
      return Promise.resolve(new Response(JSON.stringify({ query: { pages: {
        "1": { index: 1, title: "Erling Haaland", description: "Norwegian footballer (born 2000)", pageimage: "Haaland.jpg" },
        "2": { index: 2, title: "Alf-Inge Haaland", description: "Norwegian footballer", pageimage: "Alf.jpg" },
      } } })));
    }
    return Promise.resolve(new Response(JSON.stringify({ query: { pages: { "9": { imageinfo: [{ thumburl: "https://upload.wikimedia.org/t.jpg", width: 3333, height: 5000, extmetadata: {
      Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:B">Bryan Berlin</a>' },
      LicenseShortName: { value: "CC BY-SA 4.0" },
      DateTimeOriginal: { value: "2026-06-26 14:24:22" },
    } }] } } } })));
  }) as typeof fetch;
  const find = photoFinder(fake, () => new Date("2026-12-27T12:00:00Z"));
  const p = await find(fact({ player_first_name: "Erling", player_last_name: "Haaland", age: 26 }));
  assertEquals(p?.url, "https://upload.wikimedia.org/t.jpg");
  assertEquals(p?.artist, "Bryan Berlin");
  assert(calls[2].includes("Haaland.jpg"));
  await find(fact({ player_first_name: "Erling", player_last_name: "Haaland" }));
  assertEquals(calls.length, 3);
  const broken = photoFinder((() => Promise.reject(new Error("offline"))) as typeof fetch);
  assertEquals(await broken(fact()), null);
});

Deno.test("bekannte Vereine bekommen ihre üblichen Hashtags", async () => {
  const { hashtags } = await import("./content.ts");
  const s = upsertStory(emptyState(), fact({ to_club: "Real Madrid", from_club: "Arsenal", league: "LaLiga" }), item, new Date("2026-12-27T11:00:00Z"));
  assertEquals(hashtags([s]), "#RealMadrid #Arsenal #TomasVarga #LaLiga #foryou");
});

Deno.test("Tagesrückblick ab 22 Uhr mit allen fixen Wechseln des Tages, einmal pro Tag", async () => {
  const { recapDue } = await import("./plan.ts");
  const { recapCaption } = await import("./content.ts");
  const state = emptyState();
  const morning = new Date("2026-12-28T09:00:00Z");
  upsertStory(state, fact({ stage: "done", player_last_name: "Eins", to_club: "Chelsea", fee_millions: 40 }), item, morning);
  upsertStory(state, fact({ stage: "rumour", player_last_name: "Zwei", to_club: "Lazio" }), item, morning);
  upsertStory(state, fact({ stage: "done", player_last_name: "Alt", to_club: "Roma" }), item, new Date("2026-12-27T09:00:00Z"));
  assertEquals(recapDue(state, new Date("2026-12-28T21:30:00Z")).length, 0);
  upsertStory(state, fact({ stage: "confirmed", player_last_name: "Drei", to_club: "Inter", fee_millions: 70 }), item, morning);
  assertEquals(recapDue(state, new Date("2026-12-28T20:30:00Z")).length, 0);
  const due = recapDue(state, new Date("2026-12-28T21:30:00Z"));
  assertEquals(due.map((s) => s.fact.player_last_name), ["Drei", "Eins"]);
  state.posts.push({ at: "2026-12-28T21:31:00Z", format: "recap", keys: due.map((s) => s.key), mediaId: "m" });
  assertEquals(recapDue(state, new Date("2026-12-28T22:00:00Z")).length, 0);
  const cap = recapCaption(due, new Date("2026-12-28T21:30:00Z"));
  assert(cap.startsWith("Done deals of the day, 28 December: 2 transfers agreed or official."));
  assert(!/here we go/i.test(cap));
});

Deno.test("Beschreibungen fordern zum Weiterleiten auf statt zum Kommentieren", async () => {
  const { singleCaption } = await import("./content.ts");
  const now = new Date("2026-12-28T11:00:00Z");
  const a = upsertStory(emptyState(), fact({ stage: "done", to_club: "Arsenal" }), item, now);
  assert(singleCaption(a).includes("\nGood move for Arsenal?\nSend this to an Arsenal fan.\n"));
  const b = upsertStory(emptyState(), fact({ stage: "collapsed", from_club: "Chelsea", to_club: "Inter" }), item, now);
  assert(singleCaption(b).includes("\nWhere should Varga go next?\nSend this to a Chelsea fan.\n"));
  const r = roundupCaption([a, b], now);
  assert(r.includes("Which one would you want at your club?\nSend this to a mate who follows the window."));
  assert(!/comments/i.test(singleCaption(a) + r));
});

Deno.test("der stärkste Wechsel mit Foto kommt auf Folie 2", async () => {
  const { photoFirst } = await import("./content.ts");
  assertEquals(photoFirst(["a", "B", "c", "D"], (x) => x === x.toUpperCase()), ["B", "a", "c", "D"]);
  assertEquals(photoFirst(["A", "b"], (x) => x === x.toUpperCase()), ["A", "b"]);
  assertEquals(photoFirst(["a", "b"], (x) => x === x.toUpperCase()), ["a", "b"]);
});

Deno.test("nie mehr als 5 Hashtags, wie Instagram es erlaubt", async () => {
  const { hashtags, roundupCaption } = await import("./content.ts");
  const now = new Date("2026-12-28T11:00:00Z");
  const st = emptyState();
  const many = ["Arsenal", "Chelsea", "Inter", "Napoli"].map((c, i) => upsertStory(st, fact({ player_last_name: `P${i}`, to_club: c, from_club: `Club ${i}` }), item, now));
  assertEquals(hashtags(many).split(" ").length, 5);
  assertEquals((roundupCaption(many, now).match(/#\w+/g) ?? []).length, 5);
});

Deno.test("Fenster-Rückblick: die 5 teuersten fixen Deals am Tag nach Fensterende, einmal", async () => {
  const { windowDue, prune } = await import("./plan.ts");
  const { windowCaption } = await import("./content.ts");
  const w = [{ name: "January window", start: "2027-01-01", end: "2027-02-02" }];
  const state = emptyState();
  const fees = [30, 120, 0, 75, 50, 90, 10];
  fees.forEach((fee, i) => upsertStory(state, fact({ stage: i === 2 ? "done" : "confirmed", player_last_name: `P${i}`, to_club: `Club ${i}`, fee_millions: fee || null, fee_currency: "EUR" }), item, new Date(`2027-01-${String(5 + i).padStart(2, "0")}T10:00:00Z`)));
  upsertStory(state, fact({ stage: "rumour", player_last_name: "Gerücht", to_club: "X", fee_millions: 300 }), item, new Date("2027-01-20T10:00:00Z"));
  upsertStory(state, fact({ stage: "done", player_last_name: "Leihe", to_club: "Y", fee_millions: 200, is_loan: true }), item, new Date("2027-01-20T10:00:00Z"));
  upsertStory(state, fact({ stage: "done", player_last_name: "Vorher", to_club: "Z", fee_millions: 500 }), item, new Date("2026-12-20T10:00:00Z"));
  prune(state, new Date("2027-01-21T10:00:00Z"));
  for (const k of Object.keys(state.stories)) delete state.stories[k];
  prune(state, new Date("2027-02-03T10:00:00Z"));
  assertEquals(windowDue(state, new Date("2027-02-02T20:00:00Z"), w), null);
  assertEquals(windowDue(state, new Date("2027-02-03T09:00:00Z"), w), null);
  const due = windowDue(state, new Date("2027-02-03T11:30:00Z"), w);
  assertEquals(due?.deals.map((s) => s.fact.fee_millions), [120, 90, 75, 50, 30]);
  state.posts.push({ at: "2027-02-03T11:31:00Z", format: "window", keys: [], mediaId: "m" });
  assertEquals(windowDue(state, new Date("2027-02-03T15:00:00Z"), w), null);
  const cap = windowCaption("January window", due!.deals);
  assert(cap.startsWith("Biggest deals of the January window: the top 5 transfers by reported fee."));
  assert(cap.includes("\n1. Tomás P1: Sporting Almada to Club 1, €120m."));
});

Deno.test("Wochen-Countdown: Samstag ab 9 Uhr, Top 5 der Woche nach Ablöse, einmal", async () => {
  const { weeklyDue, prune } = await import("./plan.ts");
  const { weeklyCaption, weeklyReelData } = await import("./content.ts");
  const state = emptyState();
  [40, 90, 15, 60, 25, 70].forEach((fee, i) => upsertStory(state, fact({ stage: "done", player_last_name: `W${i}`, to_club: `Club ${i}`, fee_millions: fee, fee_currency: "EUR" }), item, new Date(`2027-01-0${4 + i}T10:00:00Z`)));
  prune(state, new Date("2027-01-10T10:00:00Z"));
  assertEquals(weeklyDue(state, new Date("2027-01-10T09:00:00Z")).length, 0);
  assertEquals(weeklyDue(state, new Date("2027-01-09T07:00:00Z")).length, 0);
  const due = weeklyDue(state, new Date("2027-01-09T08:30:00Z"));
  assertEquals(due.map((s) => s.fact.fee_millions), [90, 70, 60, 40, 25]);
  const data = weeklyReelData(due, new Date("2027-01-09T08:30:00Z"));
  const moves = data.moves as { rang: number }[];
  assertEquals(moves.map((m) => m.rang), [5, 4, 3, 2, 1]);
  assert(weeklyCaption(due).startsWith("Top 5 deals of the week, by reported fee. Did you guess #1?"));
  state.posts.push({ at: "2027-01-09T08:31:00Z", format: "weekly", keys: [], mediaId: "m" });
  assertEquals(weeklyDue(state, new Date("2027-01-09T20:00:00Z")).length, 0);
});

Deno.test("Musik: echte Trend-Songs passend zur Nationalität von Platz 1, sonst Bibliothek", async () => {
  const { regionOf, artistRegion, chooseFromTrending, pickTrack, parseTracks } = await import("./audio.ts");
  assertEquals(regionOf("Turkey"), "tr");
  assertEquals(regionOf("Brazil"), "br");
  assertEquals(regionOf("Côte d'Ivoire"), "fr");
  assertEquals(regionOf(null), "us");
  assertEquals(artistRegion({ id: "1", title: "Kuzu Kuzu", artist: "Tarkan" }), "tr");
  assertEquals(artistRegion({ id: "2", title: "FE!N", artist: "Travis Scott, Playboi Carti" }), "us");
  assertEquals(artistRegion({ id: "3", title: "Energy", artist: "Giulio Cercato" }), null);
  const list = [
    { id: "x", title: "Last Christmas", artist: "Wham!" },
    { id: "s", title: "Santa Tell Me", artist: "Drake" },
    { id: "u", title: "FE!N", artist: "Travis Scott" },
    { id: "t", title: "Geceler", artist: "Ezhel" },
  ];
  assertEquals(chooseFromTrending(list, "tr", [])?.id, "t");
  assertEquals(chooseFromTrending(list, "tr", ["t"])?.id, "u");
  assertEquals(chooseFromTrending(list, "br", [])?.id, "u");
  assertEquals(chooseFromTrending(list.slice(0, 2), "us", []), null);
  assertEquals(parseTracks({ audio: [{ audio_id: "7", title: "Energy", display_artist: "Q" }] })[0].id, "7");
  const pages: (string | undefined)[] = [];
  const t = await pickTrack((q, after) => {
    if (q === null) {
      pages.push(after);
      return Promise.resolve(after ? { status: 200, tracks: [list[3]], raw: "" } : { status: 200, tracks: list.slice(0, 2), raw: "", after: "c1" });
    }
    return Promise.resolve({ status: 200, tracks: [], raw: "" });
  }, "tr", []);
  assertEquals(t?.id, "t");
  assertEquals(pages, [undefined, "c1"]);
  const lib = await pickTrack((q) => Promise.resolve(q === null ? { status: 200, tracks: [], raw: "" } : { status: 200, tracks: [{ id: "b", title: "Tropa Do Phonk", artist: "cloud cover" }], raw: "" }), "br", []);
  assertEquals(lib?.id, "b");
});

Deno.test("höchstens 3 Einzelposts am Tag, nur fixe Wechsel", async () => {
  const { breakingDue, LIMITS } = await import("./plan.ts");
  assertEquals(LIMITS.feedPerDay, 3);
  assertEquals(LIMITS.carouselsPerDay, 1);
  const state = emptyState();
  const t0 = new Date("2026-12-29T08:00:00Z");
  for (let i = 0; i < 3; i++) state.posts.push({ at: new Date(t0.getTime() - i * 3 * 3600_000 + 3600_000).toISOString(), format: "feed", keys: [], mediaId: `m${i}` });
  upsertStory(state, fact({ stage: "done", player_last_name: "Fourth", to_club: "Chelsea" }), item, new Date("2026-12-29T15:00:00Z"));
  assertEquals(breakingDue(state, new Date("2026-12-29T15:30:00Z")), null);
});

Deno.test("Wappen: Herrenteam statt Frauen- oder Jugendteam, sonst nichts", async () => {
  const { pickTeam, attachCrests } = await import("./crest.ts");
  const teams = [
    { strTeam: "Tottenham Women", strSport: "Soccer", strGender: "Female", strBadge: "w.png" },
    { strTeam: "Tottenham Hotspur", strSport: "Soccer", strGender: "Male", strBadge: "m.png" },
  ];
  assertEquals(pickTeam("Tottenham", teams), "m.png");
  assertEquals(pickTeam("Tottenham Hotspur", teams), "m.png");
  assertEquals(pickTeam("Arsenal", teams), null);
  const state = { seen: {}, stories: {}, posts: [] } as unknown as import("./plan.ts").State;
  const s = { fact: { from_club: "Hoffenheim", to_club: "Hertha BSC" } } as unknown as import("./plan.ts").Story;
  let calls = 0;
  const find = (n: string) => { calls++; return Promise.resolve(n === "Hoffenheim" ? "h.png" : null); };
  await attachCrests(state, [s, s], find);
  assertEquals(s.crests, { from: "h.png", to: null });
  assertEquals(calls, 2);
});

Deno.test("Tagesplan: bis zu 4 Reels in festen Zeitfenstern, ein Tages-Karussell um 21 Uhr mit allen Wechseln des Tages", async () => {
  const { reelSlotDue: due, dailyDue, LIMITS } = await import("./plan.ts");
  const reelSlotDue = (s: ReturnType<typeof emptyState>, d: Date) => due(s, d, { ...LIMITS, reelOpen: false });
  const { coverArgs } = await import("./reel.ts");
  const state = emptyState();
  const base = fact();
  const morning = new Date("2026-12-27T09:30:00Z");
  upsertStory(state, base, item, morning);
  assertEquals(reelSlotDue(state, new Date("2026-12-27T08:30:00Z")).length, 0);
  const first = reelSlotDue(state, morning);
  assertEquals(first.length, 1);
  for (const s of first) s.inReel = true;
  state.posts.push({ at: morning.toISOString(), format: "reel", keys: first.map((s) => s.key), mediaId: "r1" });
  upsertStory(state, { ...base, player_last_name: "Other", to_club: "Lazio" }, item, new Date("2026-12-27T09:00:00Z"));
  assertEquals(reelSlotDue(state, new Date("2026-12-27T10:30:00Z")).length, 0);
  assertEquals(reelSlotDue(state, new Date("2026-12-27T12:10:00Z")).length, 1);
  assertEquals(dailyDue(state, new Date("2026-12-27T18:00:00Z")).length, 0);
  assertEquals(dailyDue(state, new Date("2026-12-27T20:10:00Z")).length, 2);
  state.posts.push({ at: "2026-12-27T20:10:00Z", format: "daily", keys: [], mediaId: "d" });
  assertEquals(dailyDue(state, new Date("2026-12-27T21:10:00Z")).length, 0);
  assert(coverArgs("#1C3F8C").includes("pad=1080:1920:0:285:color=0x1C3F8C"));
  assert(coverArgs("rot").includes("pad=1080:1920:0:285:color=0x14185A"));
});

Deno.test("Countdown-Reel nur in den 5 Tagen vor dem Fenster, mit den meistgenannten Käufern", async () => {
  const { countdownDue } = await import("./plan.ts");
  const { countdownCaption, countdownReelData } = await import("./content.ts");
  const state = emptyState();
  const base = fact();
  const t = new Date("2026-12-29T09:00:00Z");
  upsertStory(state, { ...base, stage: "rumour", player_last_name: "Alpha", to_club: "Besiktas", reason: "fighting relegation and short of goals" }, item, t);
  upsertStory(state, { ...base, stage: "negotiation", player_last_name: "Beta", to_club: "Besiktas" }, item, t);
  upsertStory(state, { ...base, stage: "rumour", player_last_name: "Gamma", to_club: "Lazio" }, item, t);
  assertEquals(countdownDue(state, new Date("2026-12-29T10:00:00Z")), null);
  const cd = countdownDue(state, new Date("2026-12-29T11:30:00Z"))!;
  assertEquals(cd.days, 3);
  assertEquals(cd.clubs[0], ["Besiktas", 2]);
  assertEquals(cd.moves.map((s) => s.fact.player_last_name), ["Beta", "Alpha", "Gamma"]);
  assertEquals(cd.focus, "Besiktas");
  assertEquals(cd.reason, "fighting relegation and short of goals");
  const poster = countdownReelData(cd, t) as { hookless: boolean; cd: { days: number; line: string; clubs: { n: number; club: { name: string } }[] } };
  assert(poster.hookless);
  assertEquals(poster.cd.days, 3);
  assert(poster.cd.line.includes("Why <em>Besiktas</em> are shopping: fighting relegation and short of goals."));
  assertEquals(poster.cd.clubs[0].club.name, "Besiktas");
  assertEquals(poster.cd.clubs[0].n, 2);
  assert(countdownCaption(cd).includes("Besiktas: 2 reported targets"));
  assertEquals(countdownDue(state, new Date("2026-12-20T11:30:00Z")), null);
  state.posts.push({ at: "2026-12-29T11:31:00Z", format: "countdown", keys: [], mediaId: "c" });
  assertEquals(countdownDue(state, new Date("2026-12-29T15:00:00Z")), null);
});

Deno.test("Plakat-Reel: Alarm-Zeile oben in der Beschreibung, ein Satz Einordnung im Bild", async () => {
  const { reelCaption, reelData, alarm } = await import("./content.ts");
  const state = emptyState();
  const t = new Date("2026-12-29T09:30:00Z");
  const s = upsertStory(state, fact({ stage: "done", summary: "Liverpool have agreed a fee. The defender has a medical on Friday." }), item, t);
  assertEquals(alarm(s), "🚨🤝 BREAKING: DEAL AGREED");
  assert(reelCaption([s]).startsWith("🚨🤝 BREAKING: DEAL AGREED\n"));
  const d = reelData([s], t) as { hookless: boolean; moves: { kontext: string | null }[] };
  assert(d.hookless);
  assertEquals(d.moves[0].kontext, "Liverpool have agreed a fee.");
  const r = upsertStory(state, fact({ stage: "rumour", player_last_name: "Other", summary: "" }), item, t);
  assertEquals(alarm(r), "🚨👀 TRANSFER RUMOUR");
  assertEquals((reelData([r], t) as { moves: { kontext: string | null }[] }).moves[0].kontext, null);
});

Deno.test("Wappen: Kurznamen gehen über feste Namen, kein Bermuda-Wolves und kein Al Hilal Wau", async () => {
  const { pickTeam, aliasFor } = await import("./crest.ts");
  assertEquals(aliasFor("Wolves"), "Wolverhampton Wanderers");
  assertEquals(aliasFor("Al-Hilal"), "Al Hilal SFC");
  assertEquals(aliasFor("West Ham"), "West Ham United");
  assertEquals(pickTeam("Wolves", [{ strTeam: "Wolves SC", strSport: "Soccer", strGender: "Male", strBadge: "bermuda.png" }]), null);
  assertEquals(pickTeam("Wolves", [{ strTeam: "Wolverhampton Wanderers", strSport: "Soccer", strGender: "Male", strBadge: "wolves.png" }]), "wolves.png");
  assertEquals(pickTeam("Al Hilal", [{ strTeam: "Al Hilal Wau", strSport: "Soccer", strGender: "Male", strBadge: "wau.png" }]), null);
  assertEquals(pickTeam("Al Hilal", [{ strTeam: "Al-Hilal", strSport: "Soccer", strGender: "Male", strBadge: "hilal.png" }]), "hilal.png");
  assertEquals(pickTeam("Real", [{ strTeam: "Real Madrid", strSport: "Soccer", strGender: "Male", strBadge: "rm.png" }]), "rm.png");
  assertEquals(pickTeam("Madrid", [{ strTeam: "Real Madrid", strSport: "Soccer", strGender: "Male", strBadge: "rm.png" }]), null);
});

Deno.test("Reel nur mit Foto: nimmt die erste Meldung mit freiem Foto, merkt sich Meldungen ohne Foto", async () => {
  const { pickWithPhoto } = await import("./main.ts");
  const state = { seen: {}, stories: {}, posts: [] } as unknown as import("./plan.ts").State;
  const a = { key: "a", fact: { player_last_name: "A" } } as unknown as import("./plan.ts").Story;
  const b = { key: "b", fact: { player_last_name: "B" } } as unknown as import("./plan.ts").Story;
  const find = (f: { player_last_name: string }) => Promise.resolve(f.player_last_name === "B" ? { url: "b.jpg", credit: "CC BY" } as never : null);
  const pick = await pickWithPhoto(state, [a, b], find as never);
  assertEquals(pick?.story.key, "b");
  assert(state.noPhoto?.a);
  assertEquals(await pickWithPhoto(state, [a], find as never), null);
});

Deno.test("Here we go von Andre: Einzelname wird Nachname, Reel nimmt nur Meldungen der letzten 6 Stunden", async () => {
  const { sanitize, usable } = await import("./extract.ts");
  const { reelSlotDue } = await import("./plan.ts");
  const f = sanitize({ ...fact({ stage: "done", to_club: "Napoli", from_club: "Corinthians" }), player_first_name: "Andre", player_last_name: null });
  assertEquals(f.player_last_name, "Andre");
  assert(usable(f));
  const state = emptyState();
  upsertStory(state, f, { ...item, published: "2026-12-29T16:44:00Z" }, new Date("2026-12-29T16:50:00Z"));
  assertEquals(reelSlotDue(state, new Date("2026-12-29T19:30:00Z")).length, 1);
  assertEquals(reelSlotDue(state, new Date("2026-12-30T09:30:00Z")).length, 0);
});

Deno.test("Spieler mit nur einem Namen wird auf Wikipedia gegengeprüft", async () => {
  const { playerExists } = await import("./photo.ts");
  const answer = (pages: unknown[]) => (() => Promise.resolve(new Response(JSON.stringify({ query: { pages: Object.fromEntries(pages.map((p, i) => [String(i), p])) } })))) as unknown as typeof fetch;
  assert(await playerExists("Andre", "Napoli", answer([{ title: "André (footballer, born 2001)", description: "Brazilian footballer" }])));
  assertEquals(await playerExists("Andre", "Napoli", answer([{ title: "André the Giant", description: "French professional wrestler" }])), false);
  assertEquals(await playerExists("Zorbix", "Napoli", answer([])), false);
});

Deno.test("Unterligen: Google-News-Treffer bekommen die echte Zeitung als Quelle", async () => {
  const { publisherItems, FEEDS } = await import("./rss.ts");
  const out = publisherItems([{ id: "x", source: "League One", title: "Wigan sign striker on loan from Burnley - BBC", summary: "s", link: "l", published: "" }]);
  assertEquals(out[0].source, "BBC");
  assertEquals(out[0].title, "Wigan sign striker on loan from Burnley");
  assert(FEEDS.some((f) => f.source === "League Two" && f.publisher));
  assert(FEEDS.some((f) => f.source === "Alan Nixon"));
});

Deno.test("Foto: Namensvetter nur bei eindeutigem Treffer über Verein und Alter (Aaron Ramsey)", async () => {
  const { leadImage, plain } = await import("./photo.ts");
  const welsh = { title: "Aaron Ramsey", description: "Welsh former footballer and manager (born 1990)", pageimage: "wales.jpg" };
  const english = { title: "Aaron Ramsey (English footballer)", description: "English footballer (born 2003)", pageimage: "burnley.jpg" };
  const answer = (all: unknown[], club: unknown[]) => ((url: string) => {
    const q = new URL(url).searchParams.get("gsrsearch") ?? "";
    const list = q.includes("(") ? club : all;
    return Promise.resolve(new Response(JSON.stringify({ query: { pages: Object.fromEntries(list.map((p, i) => [String(i), { index: i + 1, ...(p as object) }])) } })));
  }) as unknown as typeof fetch;
  const now = new Date("2026-12-30T12:00:00Z");
  assertEquals(await leadImage("Aaron Ramsey", answer([welsh, english], [welsh]), ["Oxford United", "Bristol City"], null, now), "wales.jpg");
  assertEquals(await leadImage("Aaron Ramsey", answer([welsh, english], [welsh, english]), ["Oxford United", "Bristol City"], null, now), null);
  assertEquals(await leadImage("Aaron Ramsey", answer([welsh, english], [welsh, english]), ["Oxford United", "Bristol City"], 23, now), "burnley.jpg");
  assertEquals(await leadImage("Aaron Ramsey", answer([welsh, english], []), ["Oxford United", "Bristol City"], null, now), null);
  assertEquals(await leadImage("Aaron Ramsey", answer([welsh], [welsh]), [], null, now), null);
  assertEquals(plain("Kenan Yıldız"), "kenan yildiz");
});

Deno.test("Reels ohne Tageslimit: 20 Minuten Abstand, höchstens 25 Posts in 24 Stunden", async () => {
  const { reelSlotDue, LIMITS } = await import("./plan.ts");
  const state = emptyState();
  const now = new Date("2026-12-30T22:40:00Z");
  upsertStory(state, fact(), item, new Date("2026-12-30T22:30:00Z"));
  for (let i = 0; i < 6; i++) state.posts.push({ at: new Date(now.getTime() - (i + 1) * 600_000).toISOString(), format: "reel", keys: [], mediaId: `r${i}` });
  assertEquals(reelSlotDue(state, now).length, 0);
  state.posts = state.posts.map((p, i) => ({ ...p, at: new Date(now.getTime() - (i + 3) * 1200_000).toISOString() }));
  assertEquals(reelSlotDue(state, now).length, 1);
  for (let i = 0; i < LIMITS.apiPerDay; i++) state.posts.push({ at: new Date(now.getTime() - 3600_000).toISOString(), format: "story", keys: [], mediaId: `s${i}` });
  assertEquals(reelSlotDue(state, now).length, 0);
});

Deno.test("Most expensive XI: nur fertige Wechsel mit Ablöse, höchste pro Position, erst am Tag nach Fensterende", async () => {
  const { lineOf, pickXi, xiDue } = await import("./plan.ts");
  const { xiData, xiCaption } = await import("./content.ts");
  assertEquals(lineOf("Goalkeeper"), "GK");
  assertEquals(lineOf("Left-back"), "DEF");
  assertEquals(lineOf("Centre-back"), "DEF");
  assertEquals(lineOf("Defensive midfielder"), "MID");
  assertEquals(lineOf("Right winger"), "FWD");
  assertEquals(lineOf("Striker"), "FWD");
  assertEquals(lineOf(null), null);
  const state = emptyState();
  const at = new Date("2027-01-20T12:00:00Z");
  const add = (last: string, position: string, fee: number, extra: Partial<TransferFact> = {}) => {
    const s = upsertStory(state, fact({ player_first_name: "X", player_last_name: last, position, fee_millions: fee, fee_currency: "EUR", stage: "done", to_club: `Club ${last}`, ...extra }), item, at);
    state.deals ??= {};
    state.deals[s.key] = s;
  };
  add("Keeper", "Goalkeeper", 30);
  add("Cheapkeeper", "Goalkeeper", 5);
  add("Lb", "Left-back", 20);
  add("Cb1", "Centre-back", 60);
  add("Cb2", "Centre-back", 40);
  add("Rb", "Right-back", 25);
  add("Cb3", "Centre-back", 10);
  for (const [i, f] of [70, 50, 45].entries()) add(`Mid${i}`, "Central midfielder", f);
  add("Loaner", "Central midfielder", 99, { is_loan: true });
  add("Rumour", "Striker", 120, { stage: "rumour" });
  add("Lw", "Left winger", 55);
  add("St", "Striker", 90);
  assertEquals(pickXi(Object.values(state.deals!)), null);
  add("Rw", "Right winger", 35);
  const xi = pickXi(Object.values(state.deals!))!;
  assertEquals(xi.GK.map((s) => s.fact.player_last_name), ["Keeper"]);
  assertEquals(xi.DEF.map((s) => s.fact.player_last_name), ["Lb", "Cb1", "Cb2", "Rb"]);
  assertEquals(xi.MID.map((s) => s.fact.player_last_name), ["Mid0", "Mid1", "Mid2"]);
  assertEquals(xi.FWD.map((s) => s.fact.player_last_name), ["Lw", "St", "Rw"]);
  assertEquals(xiDue(state, new Date("2027-02-02T20:00:00Z")), null);
  assertEquals(xiDue(state, new Date("2027-02-03T09:00:00Z")), null);
  const preview = xiDue(state, new Date("2027-02-03T11:10:00Z"))!;
  assertEquals(preview.phase, "preview");
  state.xiPreview = { "January window": "2027-02-03T11:10:00Z" };
  assertEquals(xiDue(state, new Date("2027-02-03T13:00:00Z")), null);
  const due = xiDue(state, new Date("2027-02-03T17:10:00Z"))!;
  assertEquals(due.phase, "post");
  assertEquals(due.window.name, "January window");
  assertEquals((xiData(due).players as unknown[]).length, 11);
  assert(xiCaption(due).includes("Total: €520M"));
  state.posts.push({ at: "2027-02-03T17:10:00Z", format: "xi", keys: [], mediaId: "x" });
  assertEquals(xiDue(state, new Date("2027-02-03T19:00:00Z")), null);
});

Deno.test("Most expensive XI: widersprüchliche Ablösen, geplatzte Wechsel und doppelte Spieler fliegen raus", async () => {
  const { pickXi, xiFee } = await import("./plan.ts");
  const state = emptyState();
  const at = new Date("2027-01-20T12:00:00Z");
  const add = (last: string, position: string, fee: number, source = "BBC Sport", extra: Partial<TransferFact> = {}) => {
    const s = upsertStory(state, fact({ player_first_name: "X", player_last_name: last, position, fee_millions: fee, fee_currency: "EUR", stage: "done", to_club: `Club ${last}`, ...extra }), { ...item, source }, at);
    state.deals ??= {};
    state.deals[s.key] = { ...s, fact: { ...s.fact } };
    return s;
  };
  add("Keeper", "Goalkeeper", 30);
  for (const [i, f] of [60, 50, 40, 30].entries()) add(`Def${i}`, "Centre-back", f);
  for (const [i, f] of [70, 50, 45].entries()) add(`Mid${i}`, "Central midfielder", f);
  for (const [i, f] of [55, 35, 30].entries()) add(`Fwd${i}`, "Striker", f);
  add("Wild", "Striker", 100, "Sky Sports");
  const wild = add("Wild", "Striker", 40, "BBC Sport");
  assertEquals(xiFee(wild), null);
  add("Steady", "Striker", 80, "Sky Sports");
  const steady = add("Steady", "Striker", 84, "BBC Sport");
  assertEquals(xiFee(steady), 82);
  add("Gone", "Striker", 90);
  upsertStory(state, fact({ player_first_name: "X", player_last_name: "Gone", position: "Striker", stage: "collapsed", to_club: "Club Gone" }), item, at);
  add("Fwd0", "Striker", 88, "BBC Sport", { to_club: "Club Fwd0 FC" });
  const xi = pickXi(Object.values(state.deals!), state.stories)!;
  const fwd = xi.FWD.map((s) => `${s.fact.player_last_name} ${s.fact.fee_millions}`);
  assertEquals(fwd.includes("Wild 100"), false);
  assertEquals(fwd.some((x) => x.startsWith("Gone")), false);
  assertEquals(fwd.filter((x) => x.startsWith("Fwd0")).length, 1);
  assert(fwd.includes("Steady 82"));
});

Deno.test("Called it: nur wenn wir das Gerücht selbst gepostet haben, ab 2 Tagen, höchstens 2 am Tag", async () => {
  const { calledDays, calledOpen } = await import("./plan.ts");
  const { calledCaption } = await import("./content.ts");
  const state = emptyState();
  const r = upsertStory(state, fact({ stage: "rumour" }), item, new Date("2027-01-12T10:00:00Z"));
  const quiet = upsertStory(state, fact({ player_last_name: "Quiet", stage: "rumour" }), item, new Date("2027-01-12T10:00:00Z"));
  state.posts.push({ at: "2027-01-12T10:05:00Z", format: "reel", keys: [r.key], mediaId: "m" });
  const now = new Date("2027-01-28T15:00:00Z");
  const done = upsertStory(state, fact({ stage: "done", fee_millions: 64 }), item, now);
  assertEquals(done.rumourAt, "2027-01-12T10:05:00Z");
  assertEquals(calledDays(done, now), 16);
  const quietDone = upsertStory(state, fact({ player_last_name: "Quiet", stage: "done" }), item, now);
  assertEquals(quiet.key, quietDone.key);
  assertEquals(calledDays(quietDone, now), null);
  const fast = { ...done, rumourAt: "2027-01-27T20:00:00Z" };
  assertEquals(calledDays(fast, now), null);
  assert(calledCaption(done, 16).includes("16 days ago"));
  assert(calledOpen(state, now));
  state.posts.push({ at: "2027-01-28T09:00:00Z", format: "called", keys: [], mediaId: "a" }, { at: "2027-01-28T11:00:00Z", format: "called", keys: [], mediaId: "b" });
  assertEquals(calledOpen(state, now), false);
});

Deno.test("Deadline Day: nur an Deadline-Tagen, je Zeitfenster einmal, neue Wechsel markiert", async () => {
  const { deadlineDue } = await import("./plan.ts");
  const { deadlineData, deadlineCaption } = await import("./content.ts");
  const state = emptyState();
  const add = (last: string, at: string, extra: Partial<TransferFact> = {}) => upsertStory(state, fact({ player_last_name: last, to_club: `Club ${last}`, stage: "done", ...extra }), item, new Date(at));
  add("A", "2027-02-01T09:00:00Z");
  add("B", "2027-02-01T10:00:00Z", { is_loan: true, fee_millions: null });
  add("C", "2027-02-01T11:00:00Z");
  add("Rum", "2027-02-01T11:00:00Z", { stage: "rumour" });
  add("Old", "2027-01-31T11:00:00Z");
  assertEquals(deadlineDue(state, new Date("2027-01-31T15:00:00Z")), null);
  assertEquals(deadlineDue(state, new Date("2027-02-01T12:00:00Z")), null);
  const first = deadlineDue(state, new Date("2027-02-01T14:10:00Z"))!;
  assertEquals(first.slot, 15);
  assertEquals(first.deals.map((s) => s.fact.player_last_name).sort(), ["A", "B", "C"]);
  assertEquals(first.fresh.size, 0);
  state.posts.push({ at: "2027-02-01T14:10:00Z", format: "deadline", keys: first.deals.map((s) => s.key), mediaId: "d1" });
  assertEquals(deadlineDue(state, new Date("2027-02-01T16:00:00Z")), null);
  add("D", "2027-02-01T16:30:00Z", { fee_millions: 90 });
  const second = deadlineDue(state, new Date("2027-02-01T18:05:00Z"))!;
  assertEquals(second.slot, 19);
  assertEquals(second.deals[0].fact.player_last_name, "D");
  assertEquals([...second.fresh].length, 1);
  const data = deadlineData(second) as { time: string; total: number; deals: { neu: boolean; loan: boolean }[] };
  assertEquals(data.time, "18:00");
  assertEquals(data.total, 4);
  assert(data.deals[0].neu);
  assert(deadlineCaption(second).includes("Loan"));
});

Deno.test("Biggest spenders: sonntags im Fenster, Vereine zusammengefasst, Leihen und Widersprüche raus", async () => {
  const { spendersDue, clubKey } = await import("./plan.ts");
  const { spendersCaption } = await import("./content.ts");
  assertEquals(clubKey("Man Utd"), clubKey("Manchester United"));
  assertEquals(clubKey("Brighton & Hove Albion"), clubKey("Brighton"));
  const state = emptyState();
  const at = new Date("2027-01-10T12:00:00Z");
  const add = (last: string, to: string, fee: number, extra: Partial<TransferFact> = {}, source = "BBC Sport") => {
    const s = upsertStory(state, fact({ player_last_name: last, to_club: to, fee_millions: fee, fee_currency: "EUR", stage: "done", ...extra }), { ...item, source }, at);
    state.deals ??= {};
    state.deals[s.key] = { ...s, fact: { ...s.fact } };
  };
  add("A", "Manchester United", 50);
  add("B", "Man Utd", 30);
  add("C", "Liverpool", 70);
  add("D", "Arsenal", 40);
  add("E", "Arsenal", 25, { is_loan: true });
  add("F", "Chelsea", 100, {}, "Sky Sports");
  add("F", "Chelsea", 40, {}, "BBC Sport");
  assertEquals(spendersDue(state, new Date("2027-01-16T18:00:00Z")), null);
  assertEquals(spendersDue(state, new Date("2027-01-17T10:00:00Z")), null);
  const sp = spendersDue(state, new Date("2027-01-17T17:30:00Z"))!;
  assertEquals(sp.week, 3);
  assertEquals(sp.clubs.map((c) => `${c.name} ${c.total}`), ["Manchester United 80", "Liverpool 70", "Arsenal 40"]);
  assert(spendersCaption(sp).includes("1. Manchester United · €80M"));
  state.posts.push({ at: "2027-01-17T17:30:00Z", format: "spenders", keys: [], mediaId: "s" });
  assertEquals(spendersDue(state, new Date("2027-01-17T19:00:00Z")), null);
  assertEquals(spendersDue(state, new Date("2027-02-07T18:00:00Z")), null);
});

Deno.test("keine Doppelung durch Schreibweisen: Yıldız/Yildiz und PSG/Paris Saint-Germain sind derselbe Wechsel", async () => {
  const { storyKey, rekey } = await import("./plan.ts");
  assertEquals(storyKey(fact({ player_last_name: "Yıldız", to_club: "PSG" })), storyKey(fact({ player_last_name: "Yildiz", to_club: "Paris Saint-Germain" })));
  const state = emptyState();
  const at = new Date("2027-01-05T10:00:00Z");
  const first = upsertStory(state, fact({ player_last_name: "Yildiz", to_club: "Paris Saint-Germain", stage: "negotiation" }), item, at);
  first.inReel = true;
  const again = upsertStory(state, fact({ player_last_name: "Yıldız", to_club: "PSG", stage: "negotiation" }), item, at);
  assertEquals(again.inReel, true);
  assertEquals(Object.keys(state.stories).length, 1);
  state.stories["y ld z|psg"] = { ...first, key: "y ld z|psg", fact: { ...first.fact, player_last_name: "Yıldız", to_club: "PSG" }, inReel: true };
  state.stories["yildiz|paris saint germain"] = { ...first, key: "yildiz|paris saint germain", inReel: false };
  rekey(state);
  assertEquals(Object.keys(state.stories).length, 1);
  assertEquals(Object.values(state.stories)[0].inReel, true);
});

Deno.test("Eröffnung: am ersten Fenstertag ab 11 Uhr einmal, mit offenen Gerüchten", async () => {
  const { openDue } = await import("./plan.ts");
  const { openData, openCaption } = await import("./content.ts");
  const state = emptyState();
  upsertStory(state, fact({ player_last_name: "Talk", to_club: "Arsenal", stage: "negotiation" }), item, new Date("2026-12-31T12:00:00Z"));
  upsertStory(state, fact({ player_last_name: "Rum", to_club: "Milan", stage: "rumour" }), item, new Date("2026-12-31T13:00:00Z"));
  upsertStory(state, fact({ player_last_name: "Done", to_club: "Chelsea", stage: "done" }), item, new Date("2026-12-31T13:00:00Z"));
  assertEquals(openDue(state, new Date("2026-12-31T12:00:00Z")), null);
  assertEquals(openDue(state, new Date("2027-01-01T08:00:00Z")), null);
  const o = openDue(state, new Date("2027-01-01T10:05:00Z"))!;
  assertEquals(o.watch.map((s) => s.fact.player_last_name), ["Talk", "Rum"]);
  const d = openData(o) as { label: string; opens: string; closes: string };
  assertEquals([d.label, d.opens, d.closes], ["January window 2027", "1 Jan", "1 Feb"]);
  assert(openCaption(o).includes("Deadline Day on 1 Feb"));
  state.posts.push({ at: "2027-01-01T10:05:00Z", format: "open", keys: [], mediaId: "o" });
  assertEquals(openDue(state, new Date("2027-01-01T12:00:00Z")), null);
});

Deno.test("Romano here we go on Instagram is trusted, others stay uncertain", () => {
  const f = { is_transfer: true, player_first_name: "JJ", player_last_name: "Gabriel", position: null, age: 16, from_club: "Manchester United", to_club: "Real Madrid", fee_millions: null, fee_currency: null, is_loan: false, stage: "done", league: null, from_color: null, to_color: null, summary: "Real Madrid sign JJ Gabriel from Manchester United.", uncertain: true } as TransferFact;
  const ig = { id: "IG2|1", source: "Fabrizio Romano", title: "🚨 HERE WE GO! JJ GABRIEL SIGNS IN AS REAL MADRID PLAYER", summary: "", link: "https://www.instagram.com/p/x", published: "" };
  assertEquals(skipReason(f), "uncertain");
  assert(usable(trustHereWeGo(ig, [f])[0]));
  assert(!usable(trustHereWeGo({ ...ig, source: "Some Blog" }, [f])[0]));
  assert(!usable(trustHereWeGo({ ...ig, title: "Gabriel close to Real Madrid" }, [f])[0]));
  assert(!usable(trustHereWeGo(ig, [{ ...f, stage: "rumour" }])[0]));
  assert(!usable(trustHereWeGo(ig, [{ ...f, from_club: null }])[0]));
});

Deno.test("cross post texts stay within platform limits", async () => {
  const { shortTitle, tiktokCaption, youtubeAllowed, countYoutube } = await import("./crosspost.ts");
  const cap = "🚨 BREAKING: NUSA TO ARSENAL? " + "X".repeat(120) + "\n\nArsenal are monitoring Nusa.\nPhoto: Someone / CC BY\n#transfers #arsenal";
  const t = shortTitle(cap);
  assert(t.length <= 100 && t.endsWith("#Shorts"));
  const tt = tiktokCaption(cap);
  assert(!tt.includes("Photo:") && tt.includes("#fyp"));
  const state = emptyState();
  const now = new Date("2027-01-02T12:00:00Z");
  assert(youtubeAllowed(state, now, 2));
  countYoutube(state, now);
  countYoutube(state, now);
  assert(!youtubeAllowed(state, now, 2));
  assert(youtubeAllowed(state, new Date("2027-01-03T12:00:00Z"), 2));
});

Deno.test("Official kommt nur als Reel, wenn das Agreed-Reel mindestens 24 Stunden alt ist", async () => {
  const { reelRepeat } = await import("./plan.ts");
  const state = emptyState();
  const t0 = new Date("2027-01-02T10:00:00Z");
  const a = upsertStory(state, fact({ stage: "done", player_last_name: "Rep", to_club: "Real Madrid" }), item, t0);
  state.posts.push({ at: t0.toISOString(), format: "reel", keys: [a.key], mediaId: "m" });
  const b = upsertStory(state, fact({ stage: "confirmed", player_last_name: "Rep", to_club: "Real Madrid" }), item, new Date("2027-01-02T20:00:00Z"));
  assert(reelRepeat(state, b, new Date("2027-01-02T20:00:00Z")));
  assert(!reelRepeat(state, b, new Date("2027-01-03T10:30:00Z")));
  assert(!reelRepeat(state, a, new Date("2027-01-02T20:00:00Z")));
});

Deno.test("Vereinskonten werden reihum geprüft, alle 20 innerhalb von 20 Minuten", async () => {
  const { clubBatch, INSTAGRAM_CLUBS } = await import("./rss.ts");
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) for (const u of Object.keys(clubBatch(new Date(Date.UTC(2027, 0, 2, 10, i * 5))))) seen.add(u);
  assertEquals(seen.size, Object.keys(INSTAGRAM_CLUBS).length);
  assertEquals(Object.values(clubBatch(new Date(Date.UTC(2027, 0, 2, 10, 0))))[0].endsWith("(official)"), true);
});

Deno.test("Free Agent: FA statt altem Verein, ohne Wappen und Hashtag", async () => {
  const { freeAgentMoves } = await import("./extract.ts");
  const { hashtags } = await import("./content.ts");
  const it = { ...item, title: "🚨 HERE WE GO! ALEXIS SANCHEZ AGREES MOVE TO UNIVERSIDAD DE CHILE AS FREE AGENT", summary: "" };
  const [f] = freeAgentMoves(it, [fact({ player_first_name: "Alexis", player_last_name: "Sanchez", from_club: "CF Montreal", to_club: "Universidad de Chile", stage: "done" })]);
  assertEquals(f.from_club, "Free agent");
  const s = upsertStory(emptyState(), f, it, new Date("2027-01-01T15:00:00Z"));
  const d = templateData(s, new Date("2027-01-01T15:00:00Z")) as Record<string, any>;
  assertEquals(d.von.kurz, "FA");
  assertEquals(d.von.wappen, null);
  assert(!hashtags([s]).includes("Free"));
  const two = freeAgentMoves(it, [fact({ from_club: "Chelsea" }), fact({ player_last_name: "Other", from_club: "Arsenal" })]);
  assertEquals(two.map((x) => x.from_club), ["Chelsea", "Arsenal"]);
});

Deno.test("Reel wartet nicht auf ein neues Foto, älteres freies Foto reicht", async () => {
  const { anyPhoto, pickWithPhoto } = await import("./main.ts");
  const state = emptyState();
  const s = upsertStory(state, fact(), item, new Date("2027-01-01T15:00:00Z"));
  const old = { url: "u", artist: "a", license: "CC BY-SA 3.0", credit: "c", caption: "c" };
  const pick = await pickWithPhoto(state, [s], anyPhoto(async () => null, async () => old));
  assertEquals(pick?.photo, old);
});

Deno.test("Why it matters nur mit wörtlichem Beleg aus dem Text", async () => {
  const { groundAngle } = await import("./extract.ts");
  const { reelData } = await import("./content.ts");
  const text = "Alexis Sanchez is set to return to Universidad de Chile, the club where he started his career, after 20 years in Europe.";
  const ok = groundAngle(fact({ angle: "Back at his first club after 20 years in Europe.", angle_quote: "the club where he started his career" }), text);
  assertEquals(ok.angle, "Back at his first club after 20 years in Europe");
  const made = groundAngle(fact({ angle: "Would be a club-record fee", angle_quote: "a new club record fee" }), text);
  assertEquals(made.angle, null);
  const short = groundAngle(fact({ angle: "Back home", angle_quote: "Universidad de Chile" }), text);
  assertEquals(short.angle, null);
  const data = reelData([upsertStory(emptyState(), ok, item, new Date("2027-01-01T15:00:00Z"))], new Date("2027-01-01T15:00:00Z")) as Record<string, any>;
  assertEquals(data.v2, true);
  assertEquals(data.moves[0].warum, "Back at his first club after 20 years in Europe");
});

Deno.test("Englische Journalisten und BBC-Ligafeeds bis League Two", async () => {
  const { namedItems, UK_JOURNALISTS, FEEDS, JOURNALIST_NAMES } = await import("./rss.ts");
  const out = namedItems([
    { id: "a", source: "UK journalists", title: "Sami Mokbel: Everton close in on striker - Daily Mail", summary: "x", link: "l", published: "" },
    { id: "b", source: "UK journalists", title: "Stone wall defence holds firm - Some Paper", summary: "x", link: "l", published: "" },
    { id: "c", source: "UK journalists", title: "Pete O'Rourke reveals Leeds bid - Football Insider", summary: "x", link: "l", published: "" },
  ], UK_JOURNALISTS);
  assertEquals(out.map((i) => i.source), ["Sami Mokbel", "Some Paper", "Pete O'Rourke"]);
  assertEquals(out[0].title, "Sami Mokbel: Everton close in on striker");
  assert(JOURNALIST_NAMES.has("Darren Witcoop"));
  for (const l of ["premier-league", "championship", "league-one", "league-two"]) assert(FEEDS.some((f) => f.url.includes(`/football/${l}/`)));
});
