import { decode } from "./rss.ts";

export const ARTICLE_HOSTS = ["bbc.co.uk", "bbc.com", "skysports.com", "espn.com"];
export const ARTICLE_MAX_CHARS = 9000;

export function allowedArticle(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return ARTICLE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export function articleText(html: string, max = ARTICLE_MAX_CHARS): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(nav|footer|header|aside|form)[\s\S]*?<\/\1>/gi, " ");
  const seen = new Set<string>();
  const parts: string[] = [];
  let length = 0;
  for (const m of body.matchAll(/<(p|h2|h3)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const text = decode(m[2]);
    if (text.length < 25 || text.length > 1500 || seen.has(text)) continue;
    seen.add(text);
    if (length + text.length > max) break;
    parts.push(m[1].toLowerCase() === "p" ? text : `## ${text}`);
    length += text.length + 1;
  }
  return parts.join("\n");
}

export async function fetchArticle(url: string, fetcher: typeof fetch = fetch, timeoutMs = 10000): Promise<string> {
  if (!allowedArticle(url)) return "";
  try {
    const res = await fetcher(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; MixzoneBot/1.0)" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "";
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) return "";
    return articleText(await res.text());
  } catch {
    return "";
  }
}
