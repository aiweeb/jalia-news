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
import { pickStories } from './lib/pick.mjs';
import { FOCUS, TRIAGE_SYSTEM } from './lib/prompts.mjs';
import { settings } from './lib/config.mjs';
import { writeArticle } from './lib/write.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const NEWS_FILE = path.join(here, '..', 'docs', 'news.json');
const STATE_FILE = path.join(here, 'state', 'seen.json');
const REFS_FILE = path.join(here, 'state', 'refs.json');
const REPORT_FILE = path.join(here, 'state', 'report.json'); // كتقراه لوحة التحكم

const MAX_AGE_HOURS = Number(process.env.MAX_AGE_HOURS || 96);    // العناوين الأقدم من هادشي كنتجاهلوها
const MAX_TRIAGE = Number(process.env.MAX_TRIAGE || 120);         // شحال من عنوان كنعطيو للذكاء الاصطناعي فكل دورة
const MAX_ARTICLES = Number(process.env.MAX_ARTICLES || settings.maxArticles);       // شحال من مقال كنكتبو فكل دورة
const IMAGES_FROM_MEDIA = settings.imagesFromMedia; // false = صور المصادر الرسمية فقط
const KEEP_DAYS = settings.keepDays;
const MAX_PUBLISHED = 200;

const readJson = async (file, fallback) => {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; }
};
const writeJson = async (file, data) => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 1));
};

const config = JSON.parse(await readFile(path.join(here, 'sources.json'), 'utf8'));
const matchers = Object.fromEntries(Object.entries(config.keywords).map(([lang, words]) => [lang, makeMatcher(words)]));
const sources = config.sources.filter((s) => !s.off);

// الدورة الأوتوماتيكية كتحترم الإعدادات ديال لوحة التحكم. الزر اليدوي كيخدم ديما.
if (process.env.GITHUB_EVENT_NAME === 'schedule') {
  const last = Date.parse((await readJson(REPORT_FILE, {})).date) || 0;
  const hours = (Date.now() - last) / 3600000;
  if (!settings.autoEnabled || hours < settings.everyHours - 0.5) {
    console.log(settings.autoEnabled ? `آخر دورة كانت قبل ${hours.toFixed(1)} ساعة، نتسناو` : 'البحث الأوتوماتيكي واقف');
    process.exit(0);
  }
}

const report = { date: new Date().toISOString(), sources: {}, candidates: 0, published: [], errors: [] };
const seen = await readJson(STATE_FILE, {});
const refs = await readJson(REFS_FILE, {});
const news = await readJson(NEWS_FILE, { items: [] });
const published = (news.items || []).filter((it) => it.sections); // كنحيدو الشكل القديم

// ---------- 1) الجمع ----------
const now = Date.now();
const results = await Promise.allSettled(sources.map(fetchSource));
let candidates = [];
results.forEach((r, i) => {
  const src = sources[i];
  if (r.status !== 'fulfilled') {
    console.warn(`✗ ${src.id}: ${r.reason?.message}`);
    report.sources[src.id] = { error: String(r.reason?.message || 'error').slice(0, 120) };
    return;
  }
  const match = matchers[src.keywordSet || src.lang] || (() => true);
  const kept = r.value.filter((it) => {
    if (seen[it.key]) return false;
    if (it.date && now - Date.parse(it.date) > MAX_AGE_HOURS * 3600000) return false;
    return src.topical || match(`${it.title} ${it.snippet}`);
  });
  console.log(`✓ ${src.id}: ${r.value.length} عنوان، ${kept.length} مرشح`);
  report.sources[src.id] = { total: r.value.length, kept: kept.length };
  candidates.push(...kept);
});

const byKey = new Map(candidates.map((c) => [c.key, c]));
candidates = [...byKey.values()]
  .sort((a, b) => (b.date || '9').localeCompare(a.date || '9'))
  .slice(0, MAX_TRIAGE);
report.candidates = candidates.length;
console.log(`\nالمرشحين الجداد: ${candidates.length}`);

if (!aiEnabled()) {
  console.log('\n[وضع التجربة] ماكاينش GEMINI_API_KEY، هادو عينة من المرشحين:');
  for (const c of candidates.slice(0, 40)) console.log(`  [${c.type}/${c.country}] ${c.title.slice(0, 100)}`);
  process.exit(0);
}

// ---------- 2) الاختيار ----------
const newArticles = [];
const retry = new Set(); // أخبار ماتكتبوش حيت الذكاء الاصطناعي كان عامر: كنعاودوهم فالدورة الجاية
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
  const stories = pickStories((triage.stories || [])
    .map((s) => ({ ...s, items: (s.ids || []).map((id) => byKey.get(id)).filter(Boolean) }))
    .filter((s) => s.items.length), MAX_ARTICLES, { focus: FOCUS, maxOutside: settings.maxOutsideEurope });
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
      const a = await writeArticle(texts);
      if (a.skip) {
        console.log(`  - الذكاء الاصطناعي رفض (${a.skip}): ${items[0].title.slice(0, 70)}`);
        continue;
      }
      const official = items.find((i) => i.type === 'official');
      const video = items.find((i) => i.videoId);
      newArticles.push({
        id,
        ...a,
        image,
        status: a.status || (official ? 'official' : 'media_only'),
        priority: story.priority || 1,
        date: new Date().toISOString(),
        officialUrl: official?.link || null,
        videoId: video?.videoId || null,
      });
      refs[id] = items.map((i) => ({ source: i.sourceId, link: i.link, title: i.title }));
      console.log(`  ✓ ${a.title}`);
    } catch (e) {
      console.warn(`  ✗ ${e.message}`);
      report.errors.push(String(e.message).slice(0, 120));
      if (e.busy) items.forEach((it) => retry.add(it.key));
    }
  }
}

// ---------- 4) الحفظ ----------
for (const c of candidates) if (!retry.has(c.key)) seen[c.key] = now;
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
report.published = newArticles.map((a) => a.id);
await writeJson(REPORT_FILE, report);
console.log(`\nتنشرو ${newArticles.length} مقال جديد. المجموع: ${items.length}`);
process.exit(0);
