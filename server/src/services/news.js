// Latest official alerts from NDMA SACHET (CAP RSS). NDMA requires ETag caching.
const FEED = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml';
let cache = { etag: null, items: [], fetchedAt: null };

const text = (xml, tag) => (xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '')
  .replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();

export const parseFeed = (xml) => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 15)
  .map(([, item]) => ({ title: text(item, 'title'), source: text(item, 'author'), at: text(item, 'pubDate'), link: text(item, 'link') }))
  .filter((i) => i.title);

export async function officialNews(fetchImpl = fetch) {
  const out = await fetchImpl(FEED, { headers: cache.etag ? { 'If-None-Match': cache.etag } : {}, signal: AbortSignal.timeout(8000) });
  if (out.status !== 304) {
    if (!out.ok) throw new Error(`SACHET HTTP ${out.status}`);
    cache = { etag: out.headers.get('etag'), items: parseFeed(await out.text()) };
  }
  cache.fetchedAt = Date.now();
  return { items: cache.items, fetchedAt: cache.fetchedAt };
}
