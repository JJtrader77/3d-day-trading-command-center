export interface NewsItem { title: string; link: string; date: string | null; source: string }
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").trim();
export function parseRss(xml: string, source: string): NewsItem[] {
  return [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/g)].flatMap(([block]) => {
    const tag = (t: string) => { const m = block.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ""; };
    const title = tag("title");
    const link = tag("link") || decode(block.match(/<link\b[^>]*href="([^"]+)"/)?.[1] ?? "");
    const d = Date.parse(tag("pubDate") || tag("updated"));
    // Only http(s) links are rendered.
    return title && /^https?:\/\//i.test(link) ? [{ title, link, date: Number.isNaN(d) ? null : new Date(d).toISOString(), source }] : [];
  });
}
