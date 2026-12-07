// الاتصال بـ Gemini (الخطة المجانية). باش تبدل المزود من بعد، بدل غير هاد الملف.
// إلا كان موديل عامر (503/429) كنمشيو للي من بعدو
const MODELS = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite')
  .split(',').map((s) => s.trim()).filter(Boolean);
const KEY = process.env.GEMINI_API_KEY;

export const aiEnabled = () => Boolean(KEY) && !process.argv.includes('--dry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function generateJSON(opts) {
  let lastErr;
  for (const model of MODELS) {
    try {
      return await callModel(model, opts);
    } catch (e) {
      lastErr = e;
      if (!e.busy) throw e;
      console.warn(`  ${model} عامر، نجربو الموديل اللي من بعدو`);
    }
  }
  throw lastErr;
}

async function callModel(model, { system, prompt, temperature = 0.3 }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, responseMimeType: 'application/json' },
  };

  for (let attempt = 1; attempt <= 2; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120000),
      });
    } catch (e) {
      console.warn(`  AI ${e.name}, نعاودو`);
      await sleep(10000 * attempt);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const wait = 15000 * attempt;
      console.warn(`  AI ${res.status}, نعاودو بعد ${wait / 1000}s`);
      await sleep(wait);
      continue;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${data?.error?.message || 'error'}`);
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    try {
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      throw new Error(`AI رجع JSON غير صالح: ${text.slice(0, 200)}`);
    }
  }
  throw Object.assign(new Error(`Gemini ${model}: عامر (rate limit / 503)`), { busy: true });
}
