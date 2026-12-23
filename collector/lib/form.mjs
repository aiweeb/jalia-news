// كيقرا الطلبات: الاستمارة ديال .github/ISSUE_TEMPLATE/article.yml، ولوحة التحكم
import { CATEGORIES, COUNTRIES } from './prompts.mjs';

const LABELS = { type: 'القسم', country: 'البلد', links: 'الرابط', notes: 'الأفكار ديالك', image: 'التصويرة', important: 'الأهمية' };
const TYPES = { 'قضايا اجتماعية': 'social', 'قوانين أوروبا': 'eulaw' }; // أي حاجة أخرى: الذكاء الاصطناعي كيختار
const MAX_LINKS = 3;

const urlsIn = (text) => [...text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map((m) => m[0]);

// كيرجع null إلا ماكانتش الاستمارة ديالنا
export function parseForm(body = '') {
  const lines = body.replace(/\r/g, '').split('\n');
  const names = Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [`### ${v}`, k]));
  const fields = {};
  let current = null;
  for (const line of lines) {
    const key = names[line.trim()];
    if (key && !(key in fields)) { current = key; fields[key] = ''; } else if (current) fields[current] += `${line}\n`;
  }
  if (!('type' in fields) || !('notes' in fields)) return null;
  for (const k of Object.keys(fields)) {
    fields[k] = fields[k].trim();
    if (fields[k] === '_No response_') fields[k] = '';
  }
  const country = Object.keys(COUNTRIES).find((k) => COUNTRIES[k] === fields.country) || 'EU';
  return {
    category: TYPES[fields.type] || null,
    country,
    links: [...new Set(urlsIn(fields.links || ''))].slice(0, MAX_LINKS),
    notes: fields.notes,
    image: urlsIn(fields.image || '')[0] || null,
    important: /\[x\]/i.test(fields.important || ''),
  };
}

// الطلب ديال لوحة التحكم (workflow_dispatch): { rid, request: JSON }
export function parseRequest({ rid, request }) {
  if (!/^[a-z0-9]{6,20}$/.test(rid || '')) throw new Error('rid غير صالح');
  const r = JSON.parse(request);
  return {
    rid,
    category: CATEGORIES[r.category] ? r.category : null,
    country: COUNTRIES[r.country] ? r.country : 'EU',
    links: [...new Set(urlsIn(String(r.links || '')))].slice(0, MAX_LINKS),
    notes: String(r.notes || '').trim(),
    image: urlsIn(String(r.image || ''))[0] || null,
    important: Boolean(r.important),
    hidden: Boolean(r.hidden),
  };
}
