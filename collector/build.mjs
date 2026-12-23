// كيصاوب docs/news.json: الأخبار الأوتوماتيكية + content/ + config/
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { compose, feedAnnouncements, feedCategories, feedItems } from '../docs/admin/compose.js';
import { categories, readConfig, root, settings } from './lib/config.mjs';

const NEWS_FILE = path.join(root, 'docs', 'news.json');
const CONTENT = path.join(root, 'content');

const { updatedAt, ...old } = JSON.parse(await readFile(NEWS_FILE, 'utf8'));
const files = (await readdir(CONTENT).catch(() => [])).filter((f) => f.endsWith('.json'));
const content = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(CONTENT, f), 'utf8'))));

const items = feedItems(compose({ auto: old.items, content, removed: readConfig('removed', []), categories, keepDays: settings.keepDays }));
const next = {
  count: items.length,
  categories: feedCategories(categories),
  announcements: feedAnnouncements(readConfig('announcements', [])),
  items,
};
if (JSON.stringify(next) !== JSON.stringify(old)) {
  await writeFile(NEWS_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), ...next }, null, 1));
}
console.log(`news.json: ${items.length} (${files.length} من content/)`);
