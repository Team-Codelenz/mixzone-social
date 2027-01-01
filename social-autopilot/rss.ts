export interface Feed {
  source: string;
  url: string;
  journalist?: string;
  publisher?: boolean;
  names?: Record<string, string>;
}

export interface NewsItem {
  id: string;
  source: string;
  title: string;
  summary: string;
  link: string;
  published: string;
}

export const UK_JOURNALISTS: Record<string, string> = {
  "Ben Jacobs": "Ben Jacobs",
  "Mokbel": "Sami Mokbel",
  "Matt Law": "Matt Law",
  "John Percy": "John Percy",
  "Dharmesh Sheth": "Dharmesh Sheth",
  "Solhekol": "Kaveh Solhekol",
  "O'Rourke": "Pete O'Rourke",
  "Witcoop": "Darren Witcoop",
  "Mike McGrath": "Mike McGrath",
  "Chris Wheeler": "Chris Wheeler",
  "Craig Hope": "Craig Hope",
};

const googleNews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-GB&gl=GB&ceid=GB:en`;

export const FEEDS: Feed[] = [
  { source: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  ...["premier-league", "championship", "league-one", "league-two"].map((league) => ({ source: "BBC Sport", url: `https://feeds.bbci.co.uk/sport/football/${league}/rss.xml` })),
  { source: "Sky Sports", url: "https://www.skysports.com/rss/11095" },
  { source: "ESPN", url: "https://www.espn.com/espn/rss/soccer/news" },
  ...["Fabrizio Romano", "Florian Plettenberg", "David Ornstein", "Matteo Moretto", "Gianluca Di Marzio", "Alan Nixon"].map((name) => ({
    source: name,
    journalist: name.split(" ").slice(-1)[0],
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(`"${name}" when:1d`)}&hl=en-GB&gl=GB&ceid=GB:en`,
  })),
  ...["Championship", "League One", "League Two"].map((league) => ({
    source: league,
    publisher: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(`"${league}" football (signs OR signing OR loan OR bid OR "transfer news") -rugby -darts -cricket -basketball -snooker when:1d`)}&hl=en-GB&gl=GB&ceid=GB:en`,
  })),
  ...[0, 3, 6, 9].map((i) => ({
    source: "UK journalists",
    names: UK_JOURNALISTS,
    url: googleNews(`${Object.values(UK_JOURNALISTS).slice(i, i + 3).map((n) => `"${n}"`).join(" OR ")} when:1d`),
  })),
  {
    source: "Fabrizio Romano",
    journalist: "here we go",
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(`"here we go" when:1d`)}&hl=en-GB&gl=GB&ceid=GB:en`,
  },
];

export function publisherItems(items: NewsItem[]): NewsItem[] {
  return items.map((it) => {
    const m = it.title.match(/^(.*) - ([^-]+)$/);
    return m ? { ...it, title: m[1].trim(), source: m[2].trim(), summary: "" } : it;
  });
}

export function namedItems(items: NewsItem[], names: Record<string, string>): NewsItem[] {
  return items.flatMap((it) => {
    const key = Object.keys(names).find((k) => new RegExp(`(^|[^\\w])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w])`, "i").test(it.title));
    return key ? [{ ...it, title: it.title.replace(/ - [^-]+$/, "").trim(), source: names[key], summary: "" }] : publisherItems([it]);
  });
}

export function journalistItems(items: NewsItem[], surname: string): NewsItem[] {
  const re = new RegExp(`\\b${surname}\\b`, "i");
  return items
    .filter((it) => re.test(it.title))
    .map((it) => ({ ...it, title: it.title.replace(/ - [^-]+$/, "").trim(), summary: "" }));
}

const TRANSFER_WORDS = [
  "transfer",
  "sign",
  "signing",
  "deal",
  "bid",
  "fee",
  "move",
  "loan",
  "medical",
  "talks",
  "agree",
  "agreement",
  "target",
  "offer",
  "joins",
  "join",
  "swoop",
  "contract",
  "release clause",
  "rejected",
  "interest",
  "admire",
  "enquir",
  "contact",
  "january",
  "exit",
  "leave",
  "linked",
  "here we go",
  "agreed",
  "verbal",
];

export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

export function parseRss(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const block = m[0];
    const title = tag(block, "title");
    const link = tag(block, "link");
    if (!title || !link) continue;
    const guid = tag(block, "guid") || link;
    const pub = tag(block, "pubDate");
    const date = pub ? new Date(pub) : null;
    items.push({
      id: `${source}|${guid}`,
      source,
      title,
      summary: tag(block, "description").slice(0, 600),
      link,
      published: date && !isNaN(date.getTime()) ? date.toISOString() : "",
    });
  }
  return items;
}

export function looksLikeTransfer(item: NewsItem): boolean {
  const text = `${item.title} ${item.summary}`.toLowerCase();
  return TRANSFER_WORDS.some((w) => new RegExp(`\\b${w}`).test(text));
}

export async function fetchFeeds(feeds: Feed[] = FEEDS, fetcher: typeof fetch = fetch): Promise<NewsItem[]> {
  const all: NewsItem[] = [];
  for (const feed of feeds) {
    try {
      const res = await fetcher(feed.url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MixzoneBot/1.0)" } });
      if (!res.ok) {
        console.warn("feed", feed.source, res.status);
        continue;
      }
      const items = parseRss(await res.text(), feed.source);
      all.push(...(feed.names ? namedItems(items, feed.names) : feed.journalist ? journalistItems(items, feed.journalist) : feed.publisher ? publisherItems(items) : items));
    } catch (error) {
      console.warn("feed", feed.source, String(error));
    }
  }
  return all;
}

export const INSTAGRAM_JOURNALISTS: Record<string, string> = {
  fabriziorom: "Fabrizio Romano",
  plettigoal: "Florian Plettenberg",
  gianlucadimarzio: "Gianluca Di Marzio",
  davidornstein: "David Ornstein",
};

export const INSTAGRAM_CLUBS: Record<string, string> = {
  realmadrid: "Real Madrid",
  fcbarcelona: "FC Barcelona",
  mancity: "Manchester City",
  liverpoolfc: "Liverpool FC",
  arsenal: "Arsenal",
  chelseafc: "Chelsea FC",
  spursofficial: "Tottenham Hotspur",
  nufc: "Newcastle United",
  fcbayern: "FC Bayern",
  bvb09: "Borussia Dortmund",
  psg: "Paris Saint-Germain",
  juventus: "Juventus",
  inter: "Inter",
  acmilan: "AC Milan",
  officialsscnapoli: "Napoli",
  officialasroma: "AS Roma",
  atleticodemadrid: "Atlético de Madrid",
};

export function clubBatch(now: Date, clubs: Record<string, string> = INSTAGRAM_CLUBS, size = 5): Record<string, string> {
  const entries = Object.entries(clubs);
  const rounds = Math.ceil(entries.length / size);
  const slot = Math.floor(now.getTime() / (5 * 60_000)) % rounds;
  return Object.fromEntries(entries.slice(slot * size, slot * size + size).map(([u, n]) => [u, `${n} (official)`]));
}

export async function fetchInstagramJournalists(
  token: string,
  igUser: string,
  version: string,
  accounts: Record<string, string> = INSTAGRAM_JOURNALISTS,
  fetcher: typeof fetch = fetch,
): Promise<NewsItem[]> {
  const all: NewsItem[] = [];
  for (const [username, name] of Object.entries(accounts)) {
    try {
      const url = new URL(`https://graph.facebook.com/${version}/${igUser}`);
      url.searchParams.set("fields", `business_discovery.username(${username}){media.limit(20){id,caption,timestamp,permalink}}`);
      url.searchParams.set("access_token", token);
      const res = await fetcher(url);
      const body = await res.json();
      if (!res.ok) {
        console.warn("instagram", username, res.status, JSON.stringify(body.error?.message ?? body).slice(0, 160));
        continue;
      }
      const media = body.business_discovery?.media?.data ?? [];
      console.log("instagram", username, media.length, "times", media.map((m: { timestamp?: string }) => (m.timestamp ?? "-").slice(5, 16)).join(" "));
      all.push(...instagramItems(media, name));
    } catch (error) {
      console.warn("instagram", username, String(error).slice(0, 160));
    }
  }
  return all;
}

export function instagramItems(media: { id: string; caption?: string; timestamp?: string; permalink?: string }[], name: string): NewsItem[] {
  return media
    .filter((m) => m.caption && m.permalink)
    .map((m) => {
      const caption = m.caption!.normalize("NFKC").replace(/\s+/g, " ").trim();
      const date = m.timestamp ? new Date(m.timestamp) : null;
      return {
        id: `IG2|${m.id}`,
        source: name,
        title: caption.slice(0, 160),
        summary: caption.slice(0, 600),
        link: m.permalink!,
        published: date && !isNaN(date.getTime()) ? date.toISOString() : "",
      };
    });
}

export const JOURNALIST_NAMES = new Set([...Object.values(INSTAGRAM_JOURNALISTS), ...Object.values(INSTAGRAM_CLUBS).map((n) => `${n} (official)`), ...FEEDS.filter((f) => f.journalist).map((f) => f.source), ...Object.values(UK_JOURNALISTS)]);
