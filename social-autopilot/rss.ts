export interface Feed {
  source: string;
  url: string;
  journalist?: string;
}

export interface NewsItem {
  id: string;
  source: string;
  title: string;
  summary: string;
  link: string;
  published: string;
}

export const FEEDS: Feed[] = [
  { source: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  { source: "Sky Sports", url: "https://www.skysports.com/rss/11095" },
  { source: "ESPN", url: "https://www.espn.com/espn/rss/soccer/news" },
  ...["Fabrizio Romano", "Florian Plettenberg", "David Ornstein", "Matteo Moretto", "Gianluca Di Marzio"].map((name) => ({
    source: name,
    journalist: name.split(" ").slice(-1)[0],
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(`"${name}" when:1d`)}&hl=en-GB&gl=GB&ceid=GB:en`,
  })),
];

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
      all.push(...(feed.journalist ? journalistItems(items, feed.journalist) : items));
    } catch (error) {
      console.warn("feed", feed.source, String(error));
    }
  }
  return all;
}
