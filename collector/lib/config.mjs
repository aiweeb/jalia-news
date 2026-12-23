// الإعدادات والفئات اللي كتبدلهم من لوحة التحكم (config/)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = process.env.JALIA_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const readConfig = (name, fallback) => {
  try { return JSON.parse(readFileSync(path.join(root, 'config', `${name}.json`), 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw new Error(`config/${name}.json: ${e.message}`);
  }
};

export const settings = {
  autoEnabled: true, everyHours: 3, maxArticles: 4, maxOutsideEurope: 1, imagesFromMedia: true, keepDays: 45,
  translate: ['fr', 'es', 'it', 'nl', 'de', 'en'],
  ...readConfig('settings', {}),
};
export const categories = readConfig('categories', []);
