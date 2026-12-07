// كيجيب العناوين من كل مصدر (RSS، صفحة HTML، ولا قناة يوتيوب)
import Parser from 'rss-parser';
import { createHash } from 'node:crypto';

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

const parser = new Parser({
  timeout: 20000,
  headers: { 'User-Agent': UA },
  customFields: { item: [['media:group', 'mediaGroup'], ['yt:videoId', 'videoId'], ['summary', 'atomSummary']] },
});

export const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

const asText = (v) => (v && typeof v === 'object' ? v._ ?? v['#'] ?? Object.values(v).find((x) => typeof x === 'string') ?? '' : v ?? '');

export const stripHtml = (s = '') =>
  String(asText(s)).replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ').trim();

function toDate(v) {
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

async function fromRss(src) {
  const url = src.type === 'youtube'
    ? `https://www.youtube.com/feeds/videos.xml?channel_id=${src.channelId}`
    : src.url;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const head = new TextDecoder('ascii').decode(buf.slice(0, 200));
  const charset = (head.match(/encoding=["']([\w-]+)["']/i)?.[1]
    || res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1] || 'utf-8').toLowerCase();
  const xml = new TextDecoder(charset === 'iso-8859-1' ? 'windows-1252' : charset).decode(buf);
  const feed = await parser.parseString(xml);
  return feed.items.map((it) => {
    const desc = it.mediaGroup?.['media:description']?.[0] || it.contentSnippet || it.content || it.atomSummary || it.summary || '';
    return {
      title: stripHtml(it.title),
      snippet: stripHtml(desc).slice(0, 400),
      link: asText(it.link),
      date: toDate(it.isoDate || it.pubDate),
      videoId: it.videoId || (it.id?.startsWith('yt:video:') ? it.id.slice(9) : null),
    };
  });
}

async function fromHtml(src) {
  const res = await fetch(src.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const re = new RegExp(src.linkPattern);
  const seen = new Set();
  const out = [];
  for (const m of html.matchAll(/<a[^>]+href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (!re.test(m[1])) continue;
    const link = new URL(m[1], src.url).href;
    const title = stripHtml(m[2]);
    if (seen.has(link) || title.length < 15) continue;
    seen.add(link);
    out.push({ title, snippet: '', link, date: null, videoId: null });
  }
  return out;
}

export async function fetchSource(src) {
  const items = src.format === 'html' ? await fromHtml(src) : await fromRss(src);
  return items
    .filter((it) => it.title && it.link)
    .map((it) => ({
      ...it,
      key: hash(it.link),
      sourceId: src.id,
      type: src.type,
      country: src.country,
      lang: src.lang,
    }));
}

// كلمات قصيرة بالحروف الكبار (NIE, TIE, IND) كنقلبو عليهم ككلمة كاملة، والباقي بلا حساب الحروف الكبار/الصغار
export function makeMatcher(words = []) {
  const exact = words.filter((w) => /^[A-Z0-9-]{2,5}$/.test(w)).map((w) => new RegExp(`\\b${w}\\b`));
  const loose = words.filter((w) => !/^[A-Z0-9-]{2,5}$/.test(w)).map((w) => w.toLowerCase());
  return (text) => exact.some((r) => r.test(text)) || loose.some((w) => text.toLowerCase().includes(w));
}
