// كيقرا النص الكامل ديال المقال من الصفحة الأصلية (غير باش الذكاء الاصطناعي يفهم التفاصيل)
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { UA } from './sources.mjs';

// كنحيدو اللوغوات والصور العامة اللي ماكتعبرش على الخبر
function pickImage(src, pageUrl) {
  if (!src) return null;
  try {
    const abs = new URL(src, pageUrl).href.replace(/^http:\/\//, 'https://'); // Android كيمنع http
    if (/\.svg(\?|$)/i.test(abs) || /logo|favicon|default|placeholder|share-image|og-default|marianne/i.test(abs)) return null;
    return abs;
  } catch {
    return null;
  }
}

export async function extractArticle(url, maxChars = 6000) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000), redirect: 'follow' });
    if (!res.ok) return null;
    const html = await res.text();
    const { document } = parseHTML(html);
    const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || null;
    const published = meta('meta[property="article:published_time"]')
      || document.querySelector('time[datetime]')?.getAttribute('datetime') || null;
    const image = pickImage(meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]'), url);
    const article = new Readability(document).parse();
    const text = (article?.textContent || '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]+/g, ' ').trim();
    if (text.length < 200) return image ? { text: '', published, image } : null;
    return { text: text.slice(0, maxChars), published, image };
  } catch {
    return null;
  }
}
