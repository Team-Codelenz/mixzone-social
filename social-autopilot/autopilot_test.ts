import { assert, assertEquals } from "@std/assert";
import { looksLikeTransfer, parseRss } from "./rss.ts";
import { sanitize, type TransferFact, usable } from "./extract.ts";
import { emptyState, roundupDue, storiesToPost, upsertStory } from "./plan.ts";
import { clubCode, roundupCaption, templateData, viennaStamp } from "./content.ts";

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
  const now = new Date("2026-12-27T12:30:00Z");
  upsertStory(state, fact(), item, now);
  assertEquals(storiesToPost(state, now).length, 1);
  state.stories["varga|fc nordhafen"].storyPostedStage = "negotiation";
  assertEquals(storiesToPost(state, now).length, 0);
  upsertStory(state, fact({ stage: "rumour" }), item, now);
  assertEquals(state.stories["varga|fc nordhafen"].fact.stage, "negotiation");
  upsertStory(state, fact({ stage: "done" }), item, now);
  assertEquals(storiesToPost(state, now).length, 1);
  assertEquals(roundupDue(state, now).length, 0);
  upsertStory(state, fact({ player_last_name: "Morel", to_club: "SV Donaufeld" }), item, now);
  assertEquals(roundupDue(state, now).length, 2);
  state.posts.push({ at: now.toISOString(), format: "carousel", keys: [], mediaId: "1" });
  assertEquals(roundupDue(state, now).length, 0);
});

Deno.test("roundup waits for the noon slot in Vienna", () => {
  const state = emptyState();
  const early = new Date("2026-12-27T09:00:00Z");
  upsertStory(state, fact(), item, early);
  upsertStory(state, fact({ player_last_name: "Morel", to_club: "SV Donaufeld" }), item, early);
  assertEquals(roundupDue(state, early).length, 0);
  assertEquals(roundupDue(state, new Date("2026-12-27T11:05:00Z")).length, 2);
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
  assert(caption.startsWith("Evening transfer update."));
  assert(caption.endsWith("#TransferNews #PremierLeague #Mixzone"));
  assertEquals((caption.match(/#/g) ?? []).length, 3);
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
