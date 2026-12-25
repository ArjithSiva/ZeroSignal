import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const KEY = 'zerosignal.news';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

/** NDMA SACHET alerts; the last copy is kept on the device for offline use. */
export default function OfficialNews() {
  const [news, setNews] = useState(saved);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    api.get('/news').then(({ data }) => {
      setNews(data);
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
    }).catch(() => setStale(true));
  }, []);
  return (
    <section className="glass mt-5 rounded-2xl p-4">
      <h2 className="font-display font-bold">Official alerts (NDMA SACHET)</h2>
      {news && <p className="text-xs text-muted">{stale ? 'Saved copy from' : 'Updated'} {new Date(news.fetchedAt).toLocaleString()}</p>}
      {!news && <p className="text-sm text-muted">{stale ? 'No saved alerts yet, and the feed could not be reached.' : 'Loading…'}</p>}
      <ul className="mt-2 divide-y divide-line text-sm">
        {news?.items.map((i) => <li key={i.link || i.title} className="py-2">{i.title}<span className="block text-xs text-muted">{i.source} · {i.at}</span></li>)}
      </ul>
    </section>
  );
}
