// كتابة المقال والترجمة: مشتركة بين الجامع الأوتوماتيكي (collect.mjs) والاستمارة (manual.mjs)
import { generateJSON } from './ai.mjs';
import { settings } from './config.mjs';
import { WRITE_SYSTEM, COUNTRIES, CATEGORIES, LANG_NAMES, translateSystem } from './prompts.mjs';

const TRANSLATE_LANGS = (process.env.TRANSLATE_LANGS?.split(',').map((s) => s.trim()) ?? settings.translate).filter((l) => LANG_NAMES[l]);
const STATUSES = ['official', 'media_only', 'proposal'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanSections = (sections = []) => sections
  .filter((s) => s && (s.paragraphs?.length || s.bullets?.length))
  .map((s) => ({ heading: String(s.heading || ''), paragraphs: (s.paragraphs || []).map(String), bullets: (s.bullets || []).map(String) }));

// كيرجع { skip: 'السبب' } إلا الذكاء الاصطناعي رفض
export async function writeArticle(texts, { system = WRITE_SYSTEM } = {}) {
  await sleep(4000); // الخطة المجانية ديال Gemini عندها حد فالدقيقة
  const a = await generateJSON({ system, prompt: JSON.stringify(texts) });
  const sections = cleanSections(Array.isArray(a.sections) ? a.sections : []);
  if (a.skip || !a.title || !sections.length) return { skip: String(a.reason || '') || 'المعلومات ناقصة' };

  const content = { title: String(a.title).trim(), summary: String(a.summary || '').trim(), sections };
  return {
    ...content,
    translations: (await translate(content)) || {},
    category: CATEGORIES[a.category] ? a.category : 'other',
    countries: (a.countries || []).filter((c) => COUNTRIES[c]).slice(0, 4),
    status: STATUSES.includes(a.status) ? a.status : null,
  };
}

// كيرجع null إلا الترجمة فشلات
export async function translate(content) {
  const translations = {};
  if (!TRANSLATE_LANGS.length) return translations;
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
    return null;
  }
  return translations;
}
