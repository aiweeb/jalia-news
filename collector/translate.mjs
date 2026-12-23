// كيترجم المقالات اللي تكتبو ولا تعدلو بيدك من لوحة التحكم (needsTranslation)
//   node translate.mjs prepare <out>   كيترجم وكيحط النتيجة فـ out/
//   node translate.mjs apply <out>     كيدخلها لـ content/
import { appendFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { root } from './lib/config.mjs';
import { translate } from './lib/write.mjs';

const CONTENT = path.join(root, 'content');
const [command, out] = process.argv.slice(2);
const text = ({ title, summary, sections }) => ({ title, summary, sections });
const read = async (f) => JSON.parse(await readFile(f, 'utf8'));

if (command === 'prepare') {
  await mkdir(out, { recursive: true });
  const done = [];
  for (const f of (await readdir(CONTENT)).filter((n) => n.endsWith('.json'))) {
    const a = await read(path.join(CONTENT, f));
    if (!a.needsTranslation || a.hidden) continue;
    const translations = await translate(text(a));
    if (translations) done.push({ file: f, source: JSON.stringify(text(a)), translations });
    console.log(`${translations ? '✓' : '✗'} ${a.title}`);
  }
  await writeFile(path.join(out, 'translations.json'), JSON.stringify(done));
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `count=${done.length}\n`);
} else if (command === 'apply') {
  for (const { file, source, translations } of await read(path.join(out, 'translations.json'))) {
    const target = path.join(CONTENT, file);
    const a = await read(target).catch(() => null);
    if (!a || JSON.stringify(text(a)) !== source) continue; // تبدل ولا تمسح فهاد الوقت
    delete a.needsTranslation;
    await writeFile(target, JSON.stringify({ ...a, translations }, null, 1));
  }
} else throw new Error('usage: translate.mjs prepare|apply <out>');
