// تجربة: واش كنقدرو نقراو النص الكامل من روابط معينة
// الاستعمال: node test-extract.mjs <url> [url...]
import { extractArticle } from './lib/extract.mjs';

for (const url of process.argv.slice(2)) {
  const a = await extractArticle(url);
  console.log(`\n${url}\n  ${a ? `${a.text.length} حرف: ${a.text.slice(0, 250).replace(/\n/g, ' ')}` : 'ماقدرناش نقراوه'}`);
}
process.exit(0);
