// المقالات اللي كتصيفط من لوحة التحكم ولا من الاستمارة فـ GitHub (شوف .github/workflows/manual.yml)
//   node manual.mjs prepare <event.json> <out>  كيقرا الطلب، كيكتب المقال، وكيحطو فـ out/
//   node manual.mjs apply <out>                 كيدخل النتيجة لـ content/ و docs/images/
import { appendFile, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { extractArticle } from './lib/extract.mjs';
import { root, settings } from './lib/config.mjs';
import { parseForm, parseRequest } from './lib/form.mjs';
import { isOfficial } from './lib/official.mjs';
import { MANUAL_SYSTEM } from './lib/prompts.mjs';
import { writeArticle } from './lib/write.mjs';

const CONTENT = path.join(root, 'content');
const IMAGES = path.join(root, 'docs', 'images');
const PAGES_URL = process.env.PAGES_URL || 'https://aiweeb.github.io/jalia-news';
const IMAGES_FROM_MEDIA = settings.imagesFromMedia;
const REQUESTS_FILE = path.join(root, 'collector', 'state', 'requests.json'); // الجواب اللي كتقراه لوحة التحكم
const KEEP_REQUESTS = 30;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const [command, ...args] = process.argv.slice(2);
if (command === 'prepare') await prepare(...args);
else if (command === 'apply') await apply(...args);
else throw new Error('usage: manual.mjs prepare <event.json> <out> | apply <out>');
process.exit(0);

async function prepare(eventFile, out) {
  await mkdir(out, { recursive: true });
  const event = JSON.parse(await readFile(eventFile, 'utf8'));
  const request = event.inputs ? parseRequest(event.inputs) : null; // من لوحة التحكم
  const id = request ? `d${request.rid}` : `m${Number(event.issue.number)}`;
  const { reply = null, ...result } = event.comment
    ? remove(id, event.comment.body)
    : await create(id, request || parseForm(event.issue.body), out);
  if (request) {
    result.request = {
      rid: request.rid, ok: result.op === 'create', articleId: result.article?.id || null,
      message: result.op === 'create' ? result.article.title : (reply || ''), date: new Date().toISOString(),
    };
  }
  await writeFile(path.join(out, 'result.json'), JSON.stringify(result));
  if (reply) await writeFile(path.join(out, 'reply.md'), reply);
  console.log(result.op, reply || '');
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `publish=${result.op !== 'none' || Boolean(request)}\nreply=${Boolean(reply && !request)}\n`);
}

function remove(id, comment = '') {
  if (!/^\s*(حذف|حدف|مسح|امسح)\s*$/.test(comment)) return { op: 'none' };
  if (!existsSync(path.join(CONTENT, `${id}.json`))) return { op: 'none', reply: 'ماكاين حتى مقال منشور من هاد الطلب.' };
  return { op: 'delete', id, reply: '🗑️ المقال تمسح. كيختفي من التطبيق من بعد دقائق.' };
}

async function create(id, form, out) {
  if (!form) return { op: 'none' };
  if (!form.links.length && form.notes.length < 30) {
    return { op: 'none', reply: '⚠️ خاصني رابط ولا شوية ديال الأفكار (سطر ولا جوج على الأقل). عاود عمر استمارة جديدة.' };
  }

  const texts = [];
  const failed = [];
  let media = null;
  for (const link of form.links) {
    const page = await extractArticle(link, 12000);
    if (!page?.text) { failed.push(link); continue; }
    const official = isOfficial(link);
    texts.push({ type: official ? 'official' : 'media', country: form.country, text: page.text });
    if (page.image && (official || IMAGES_FROM_MEDIA)) media ||= page.image;
  }
  if (form.notes) texts.push({ type: 'editor', country: form.country, text: form.notes });
  const linkNote = failed.length ? `\n\nهاد الروابط ماقدرتش نقراهم: ${failed.join(' ، ')}` : '';
  if (!texts.length || (!form.notes && failed.length === form.links.length)) {
    return { op: 'none', reply: `⚠️ ماتنشرش المقال.${linkNote}\n\nنسخ النص ديال الصفحة وحطو فـ "الأفكار ديالك" فاستمارة جديدة.` };
  }

  const wanted = form.category ? `القسم اللي ختار صاحب التطبيق: ${form.category}.` : '';
  const article = await writeArticle(texts, { system: `${MANUAL_SYSTEM}\n${wanted}` });
  if (article.skip) return { op: 'none', reply: `⚠️ ماتنشرش المقال: ${article.skip}${linkNote}\n\nزيد المعلومات الناقصة فاستمارة جديدة.` };

  const image = form.image ? await saveImage(form.image, id, out) : null;
  const imageNote = form.image && !image ? '\n\nالتصويرة ماقدرتش نقراها، المقال تنشر بلا بيها.' : '';
  const officialUrl = form.links.find((l) => isOfficial(l) && !failed.includes(l)) || null;
  const fromLinks = texts.some((t) => t.type !== 'editor');
  return {
    op: 'create',
    image,
    article: {
      id,
      ...article,
      category: form.category || article.category,
      countries: [...new Set([form.country, ...article.countries])].slice(0, 4),
      // مقال رأي/نصائح بلا مصدر: بلا علامة "رسمي" ولا "ماتأكدش"
      status: !fromLinks ? null : article.status === 'official' && !officialUrl ? 'media_only' : article.status,
      image: image ? `${PAGES_URL}/images/${image}` : media,
      priority: form.important ? 3 : 2,
      date: new Date().toISOString(),
      officialUrl,
      videoId: null,
      manual: true,
      ...(form.hidden ? { hidden: true } : {}),
    },
    reply: `✅ تنشر: **${article.title}**\n\n${article.summary}\n\nكيبان فالتطبيق من بعد 2 حتى 5 دقائق (جبد الشاشة لتحت باش تحدث). باش تمسحو، كتب هنا تعليق فيه غير: **حذف**${linkNote}${imageNote}`,
  };
}

// كنصغرو التصويرة، وكنحيدو منها المعلومات المخبية (بحال بلاصة التصوير)
async function saveImage(url, id, out) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok || Number(res.headers.get('content-length') || 0) > MAX_IMAGE_BYTES) return null;
    const name = `${id}.jpg`;
    await sharp(Buffer.from(await res.arrayBuffer())).rotate().resize({ width: 1200, withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 80 }).toFile(path.join(out, name));
    return name;
  } catch (e) {
    console.warn(`التصويرة: ${e.message}`);
    return null;
  }
}

async function apply(out) {
  const { op, id, article, image, request } = JSON.parse(await readFile(path.join(out, 'result.json'), 'utf8'));
  if (op === 'create') {
    await mkdir(CONTENT, { recursive: true });
    await mkdir(IMAGES, { recursive: true });
    await writeFile(path.join(CONTENT, `${article.id}.json`), JSON.stringify(article, null, 1));
    if (image) await copyFile(path.join(out, image), path.join(IMAGES, image));
  } else if (op === 'delete') {
    await rm(path.join(CONTENT, `${id}.json`), { force: true });
    await rm(path.join(IMAGES, `${id}.jpg`), { force: true });
  }
  if (request) {
    const old = JSON.parse(await readFile(REQUESTS_FILE, 'utf8').catch(() => '[]'));
    await writeFile(REQUESTS_FILE, JSON.stringify([request, ...old.filter((r) => r.rid !== request.rid)].slice(0, KEEP_REQUESTS), null, 1));
  }
}
