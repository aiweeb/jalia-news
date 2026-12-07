// 1) كيجمع العناوين من كل المصادر  2) الذكاء الاصطناعي كيختار المهم
// 3) كيكتب مقال كامل بالعربية  4) كيحط النتيجة فـ docs/news.json
//
// بلا GEMINI_API_KEY كيخدم فوضع التجربة: كيجمع ويطبع المرشحين بلا ما يكتب والو.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSource, makeMatcher, hash } from './lib/sources.mjs';
import { extractArticle } from './lib/extract.mjs';
import { aiEnabled, generateJSON } from './lib/ai.mjs';
import { TRIAGE_SYSTEM, WRITE_SYSTEM, COUNTRIES, CATEGORIES, LANG_NAMES, translateSystem } from './lib/prompts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const NEWS_FILE = path.join(here, '..', 'docs', 'news.json');
const STATE_FILE = path.join(here, 'state', 'seen.json');
const REFS_FILE = path.join(here, 'state', 'refs.json');

const MAX_AGE_HOURS = Number(process.env.MAX_AGE_HOURS || 96);    // العناوين الأقدم من هادشي كنتجاهلوها
const MAX_TRIAGE = Number(process.env.MAX_TRIAGE || 120);         // شحال من عنوان كنعطيو للذكاء الاصطناعي فكل دورة
const MAX_ARTICLES = Number(process.env.MAX_ARTICLES || 4);       // شحال من مقال كنكتبو فكل دورة
const TRANSLATE_LANGS = (process.env.TRANSLATE_LANGS ?? 'fr,es,it,nl,de,en').split(',').map((s) => s.trim()).filter((l) => LANG_NAMES[l]);
const IMAGES_FROM_MEDIA = process.env.IMAGES_FROM_MEDIA !== 'false'; // false = صور المصادر الرسمية فقط
const KEEP_DAYS = 45;
const MAX_PUBLISHED = 200;

const readJson = async (file, fallback) => {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; }
};
const writeJson = async (file, data) => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanSections = (sections = []) => sections
  .filter((s) => s && (s.paragraphs?.length || s.bullets?.length))
  .map((s) => ({ heading: String(s.heading || ''), paragraphs: (s.paragraphs || []).map(String), bullets: (s.bullets || []).map(String) }));

const config = JSON.parse(await readFile(path.join(here, 'sources.json'), 'utf8'));
const matchers = Object.fromEntries(Object.entries(config.keywords).map(([lang, words]) => [lang, makeMatcher(words)]));
const seen = await readJson(STATE_FILE, {});
const refs = await readJson(REFS_FILE, {});
const news = await readJson(NEWS_FILE, { items: [] });
const published = (news.items || []).filter((it) => it.sections); // كنحيدو الشكل القديم

// ---------- 1) الجمع ----------
const now = Date.now();
const results = await Promise.allSettled(config.sources.map(fetchSource));
let candidates = [];
results.forEach((r, i) => {
  const src = config.sources[i];
  if (r.status !== 'fulfilled') {
    console.warn(`✗ ${src.id}: ${r.reason?.message}`);
    return;
  }
  const match = matchers[src.keywordSet || src.lang] || (() => true);
  const kept = r.value.filter((it) => {
    if (seen[it.key]) return false;
    if (it.date && now - Date.parse(it.date) > MAX_AGE_HOURS * 3600000) return false;
    return src.topical || match(`${it.title} ${it.snippet}`);
  });
  console.log(`✓ ${src.id}: ${r.value.length} عنوان، ${kept.length} مرشح`);
  candidates.push(...kept);
});

const byKey = new Map(candidates.map((c) => [c.key, c]));
candidates = [...byKey.values()]
  .sort((a, b) => (b.date || '9').localeCompare(a.date || '9'))
  .slice(0, MAX_TRIAGE);
console.log(`\nالمرشحين الجداد: ${candidates.length}`);

if (!aiEnabled()) {
  console.log('\n[وضع التجربة] ماكاينش GEMINI_API_KEY، هادو عينة من المرشحين:');
  for (const c of candidates.slice(0, 40)) console.log(`  [${c.type}/${c.country}] ${c.title.slice(0, 100)}`);
  process.exit(0);
}

// ---------- 2) الاختيار ----------
const newArticles = [];
if (candidates.length) {
  const list = candidates.map((c) => ({
    id: c.key, type: c.type, country: c.country, lang: c.lang, date: c.date?.slice(0, 10) || null,
    title: c.title, snippet: c.snippet.slice(0, 200),
  }));
  const recent = published.slice(0, 40).map((p) => p.title);
  const triage = await generateJSON({
    system: TRIAGE_SYSTEM,
    prompt: `منشور سابقا:\n${JSON.stringify(recent)}\n\nالأخبار الجديدة:\n${JSON.stringify(list)}`,
    temperature: 0.1,
  });
  const stories = (triage.stories || [])
    .map((s) => ({ ...s, items: (s.ids || []).map((id) => byKey.get(id)).filter(Boolean) }))
    .filter((s) => s.items.length)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0))
    .slice(0, MAX_ARTICLES);
  console.log(`الذكاء الاصطناعي ختار ${triage.stories?.length || 0} خبر، غادي نكتبو ${stories.length}`);

  // ---------- 3) الكتابة ----------
  for (const story of stories) {
    const items = [...story.items].sort((a, b) => (a.type === 'official' ? -1 : 0) - (b.type === 'official' ? -1 : 0)).slice(0, 3);
    const id = hash(items.map((i) => i.link).join('|'));
    if (published.some((p) => p.id === id) || newArticles.some((p) => p.id === id)) {
      console.log(`  - تخطينا (منشور من قبل): ${items[0].title.slice(0, 70)}`);
      continue;
    }
    const texts = [];
    const images = [];
    for (const it of items) {
      const full = it.videoId ? null : await extractArticle(it.link);
      texts.push({ type: it.type, country: it.country, lang: it.lang, title: it.title, text: full?.text || it.snippet });
      if (it.videoId) images.push({ type: it.type, url: `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg` });
      else if (full?.image) images.push({ type: it.type, url: full.image });
    }
    // الصورة: الأولوية للمصدر الرسمي، من بعد الإعلام (إلا كان مسموح)
    const image = (images.find((i) => i.type === 'official')
      || (IMAGES_FROM_MEDIA ? images.find((i) => i.type !== 'official') : null))?.url || null;
    if (texts.every((t) => t.text.length < 80)) {
      console.log(`  - تخطينا (نص ناقص): ${items[0].title.slice(0, 70)}`);
      continue;
    }
    try {
      await sleep(4000);
      const a = await generateJSON({ system: WRITE_SYSTEM, prompt: JSON.stringify(texts) });
      if (a.skip || !a.title || !Array.isArray(a.sections) || !a.sections.length) {
        console.log(`  - الذكاء الاصطناعي رفض: ${items[0].title.slice(0, 70)}`);
        continue;
      }
      const official = items.find((i) => i.type === 'official');
      const video = items.find((i) => i.videoId);
      const content = {
        title: String(a.title).trim(),
        summary: String(a.summary || '').trim(),
        sections: cleanSections(a.sections),
      };
      let translations = {};
      if (TRANSLATE_LANGS.length) {
        try {
          await sleep(4000);
          const tr = await generateJSON({ system: translateSystem(TRANSLATE_LANGS), prompt: JSON.stringify(content), temperature: 0.1 });
          for (const l of TRANSLATE_LANGS) {
            const t = tr?.[l];
            if (t?.title && Array.isArray(t.sections)) {
              translations[l] = { title: String(t.title), summary: String(t.summary || ''), sections: cleanSections(t.sections) };
            }
          }
        } catch (e) {
          console.warn(`  ! الترجمة فشلات: ${e.message}`);
        }
      }
      newArticles.push({
        id,
        ...content,
        image,
        translations,
        category: CATEGORIES[a.category] ? a.category : 'other',
        countries: (a.countries || []).filter((c) => COUNTRIES[c]).slice(0, 4),
        status: ['official', 'media_only', 'proposal'].includes(a.status) ? a.status : (official ? 'official' : 'media_only'),
        priority: story.priority || 1,
        date: new Date().toISOString(),
        officialUrl: official?.link || null,
        videoId: video?.videoId || null,
      });
      refs[id] = items.map((i) => ({ source: i.sourceId, link: i.link, title: i.title }));
      console.log(`  ✓ ${a.title}`);
    } catch (e) {
      console.warn(`  ✗ ${e.message}`);
    }
  }
}

// ---------- 4) الحفظ ----------
for (const c of candidates) seen[c.key] = now;
const cutoff = now - KEEP_DAYS * 86400000;
for (const [k, t] of Object.entries(seen)) if (t < cutoff) delete seen[k];

const ids = new Set();
const items = [...newArticles, ...published]
  .filter((it) => Date.parse(it.date) >= cutoff)
  .filter((it) => !ids.has(it.id) && ids.add(it.id)) // نفس المقال ما يتعاودش
  .slice(0, MAX_PUBLISHED);
for (const k of Object.keys(refs)) if (!items.some((it) => it.id === k)) delete refs[k];

await writeJson(NEWS_FILE, { updatedAt: new Date().toISOString(), count: items.length, items });
await writeJson(STATE_FILE, seen);
await writeJson(REFS_FILE, refs);
console.log(`\nتنشرو ${newArticles.length} مقال جديد. المجموع: ${items.length}`);
process.exit(0);
