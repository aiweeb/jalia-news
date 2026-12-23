// كيجمع الأخبار الأوتوماتيكية مع المقالات والتعديلات ديالك.
// نفس الملف كيستعملوه لوحة التحكم (المتصفح) و collector/build.mjs، باش النتيجة تكون وحدة.
export const FALLBACK = 'other';
const DAY = 86400000;

// كيرجع كلشي، حتى المخفي (hidden)
export function compose({ auto, content, removed = [], categories, keepDays = 45, now = Date.now() }) {
  const gone = new Set(removed);
  const own = new Set(content.map((a) => a.id));
  const keys = new Set(categories.map((c) => c.key));
  // خبر أوتوماتيكي تعدل كيبقى خبر: كيتمسح من بعد المدة بحال الباقي. المقالات ديالك كيبقاو ديما.
  const mine = content
    .filter((a) => !gone.has(a.id) && (a.origin !== 'auto' || now - Date.parse(a.date) < keepDays * DAY))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const all = [];
  for (const it of auto) {
    if (it.manual || gone.has(it.id) || own.has(it.id)) continue;
    while (mine.length && Date.parse(mine[0].date) >= Date.parse(it.date)) all.push(mine.shift());
    all.push(it);
  }
  all.push(...mine);
  return all.map((it) => (keys.has(it.category) ? it : { ...it, category: FALLBACK }));
}

// الشكل اللي كيقراه التطبيق: بلا المخفي وبلا الحقول الداخلية
export function feedItems(all) {
  return all.filter((it) => !it.hidden).map(({ hidden, origin, needsTranslation, ...it }) => it);
}

export const feedCategories = (categories) => categories.map(({ key, name, icon, hue }) => ({ key, name, icon, hue }));

export const feedAnnouncements = (list, now = Date.now()) => list
  .filter((a) => now - Date.parse(a.date) < 7 * DAY)
  .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
  .slice(0, 10);
