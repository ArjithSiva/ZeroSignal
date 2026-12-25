import { describe, expect, it } from 'vitest';
import { parseFeed } from '../src/services/news.js';

describe('SACHET feed', () => {
  it('reads title, source and link', () => {
    const [item] = parseFeed('<rss><item><title>Heavy rain &amp; wind</title><author>IMD</author><link>https://x</link></item></rss>');
    expect(item).toMatchObject({ title: 'Heavy rain & wind', source: 'IMD', link: 'https://x' });
  });
});
