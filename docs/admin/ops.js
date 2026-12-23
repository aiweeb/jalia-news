// العمليات ديال لوحة التحكم. كل وحدة كتاخد آخر نسخة من المشروع وكترجع الملفات اللي خاصهم يتبدلو.
import { FALLBACK, compose } from './compose.js';

const json = (o) => `${JSON.stringify(o, null, 1)}\n`;
const KEEP_REMOVED = 1000;

export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

export const articlesOf = (snap) => compose({
  auto: snap.news.items, content: snap.content, removed: snap.removed, categories: snap.categories, keepDays: snap.settings.keepDays,
});

const contentPath = (id) => {
  if (!/^[a-z0-9_-]{1,40}$/i.test(id)) throw new Error('رقم المقال غير صالح');
  return `content/${id}.json`;
};
const imagePath = (id) => `docs/images/${id}.jpg`;

function editable(snap, id) {
  const own = snap.content.find((a) => a.id === id);
  if (own) return own;
  const auto = snap.news.items.find((a) => a.id === id && !a.manual && !snap.removed.includes(id));
  return auto ? { ...auto, manual: true, origin: 'auto' } : null;
}

export const patchArticles = (ids, patch) => (snap) => Object.fromEntries(ids.flatMap((id) => {
  const a = editable(snap, id);
  if (!a) return [];
  const next = { ...a, ...patch };
  if (!next.hidden) delete next.hidden;
  return [[contentPath(id), json(next)]];
}));

export const removeArticles = (ids) => (snap) => {
  const changes = {};
  const removed = new Set(snap.removed);
  for (const id of ids) {
    const a = editable(snap, id);
    if (!a) continue;
    if (snap.files.has(contentPath(id))) changes[contentPath(id)] = null;
    if (snap.files.has(imagePath(id))) changes[imagePath(id)] = null;
    if (a.origin === 'auto') removed.add(id);
  }
  if (removed.size !== snap.removed.length) changes['config/removed.json'] = json([...removed].slice(-KEEP_REMOVED));
  return changes;
};

const text = ({ title, summary, sections }) => JSON.stringify([title, summary, sections]);

// fields: اللي كاين فالاستمارة. إلا تبدل النص، الترجمة القديمة كتحيد وكتعاود.
export const saveArticle = (id, fields, { image, isNew, now = new Date().toISOString() } = {}) => (snap) => {
  const old = isNew ? { id, translations: {}, videoId: null, date: now, manual: true } : editable(snap, id);
  if (!old) throw new Error('هاد المقال تمسح من بلاصة أخرى.');
  const next = { ...old, ...fields };
  if (isNew || text(old) !== text(next)) { next.translations = {}; next.needsTranslation = true; }
  if (!next.hidden) delete next.hidden;
  return { [contentPath(id)]: json(next), ...(image ? { [imagePath(id)]: { base64: image } } : {}) };
};

const saveList = (path, list) => ({ [path]: json(list) });

export const saveCategory = (cat) => (snap) => {
  const list = snap.categories.some((c) => c.key === cat.key)
    ? snap.categories.map((c) => (c.key === cat.key ? { ...c, ...cat } : c))
    : [...snap.categories.filter((c) => c.key !== FALLBACK), cat, ...snap.categories.filter((c) => c.key === FALLBACK)];
  return saveList('config/categories.json', list);
};
export const removeCategory = (key) => (snap) => (key === FALLBACK ? {} : saveList('config/categories.json', snap.categories.filter((c) => c.key !== key)));
export const shiftCategory = (key, by) => (snap) => {
  const list = [...snap.categories];
  const from = list.findIndex((c) => c.key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return {};
  list.splice(to, 0, ...list.splice(from, 1));
  return saveList('config/categories.json', list);
};

export const saveSettings = (patch) => (snap) => ({ 'config/settings.json': json({ ...snap.settings, ...patch }) });

// كل مصدر وكل لغة فسطر، باش الملف يبقى مقروء
const sourcesFile = ({ _help, keywords, ...rest }, sources) => {
  const lines = (o) => Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  const parts = [
    `  "_help": {\n${lines(_help || {})}\n  }`,
    `  "sources": [\n${sources.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n  ]`,
    ...Object.entries(rest).filter(([k]) => k !== 'sources').map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`),
    `  "keywords": {\n${lines(keywords || {})}\n  }`,
  ];
  return `{\n${parts.join(',\n')}\n}\n`;
};
export const setSourceOff = (id, off) => (snap) => ({
  'collector/sources.json': sourcesFile(snap.sources, snap.sources.sources.map((s) => {
    if (s.id !== id) return s;
    const { off: _, ...on } = s;
    return off ? { ...on, off: true } : on;
  })),
});
export const addSource = (src) => (snap) => {
  if (snap.sources.sources.some((s) => s.id === src.id)) throw new Error('كاين مصدر بنفس السمية.');
  return { 'collector/sources.json': sourcesFile(snap.sources, [...snap.sources.sources, src]) };
};
export const removeSource = (id) => (snap) => ({ 'collector/sources.json': sourcesFile(snap.sources, snap.sources.sources.filter((s) => s.id !== id)) });

export const addAnnouncement = (a) => (snap) => saveList('config/announcements.json', [a, ...snap.announcements].slice(0, 50));
export const removeAnnouncement = (id) => (snap) => saveList('config/announcements.json', snap.announcements.filter((a) => a.id !== id));
