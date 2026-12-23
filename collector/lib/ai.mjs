// الاتصال بـ Gemini (الخطة المجانية). باش تبدل المزود من بعد، بدل غير هاد الملف.
// إلا كان موديل عامر (503/429) كنمشيو للي من بعدو
const MODELS = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-3.5-flash,gemini-3.5-flash-lite')
  .split(',').map((s) => s.trim()).filter(Boolean);
const KEY = process.env.GEMINI_API_KEY;

export const aiEnabled = () => Boolean(KEY) && !process.argv.includes('--dry');

// الموديل اللي عامر ولا سالا الحد اليومي ديالو كنخليوه يرتاح، باش مانضيعوش الوقت معاه فكل طلب
const REST_MS = 10 * 60000;
const restUntil = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// AI_ROUNDS: شحال من مرة نعاودو كاع الموديلات إلا كانو كلهم عامرين (المقال اللي طلبتي بيدك كيستاهل نتسناو عليه)
const ROUNDS = Number(process.env.AI_ROUNDS || 1);

export async function generateJSON(opts) {
  for (let round = 1; ; round++) {
    try {
      return await tryModels(opts);
    } catch (e) {
      if (!e.busy || round >= ROUNDS) throw e;
      console.warn('  كلشي عامر، نتسناو دقيقة ونعاودو');
      await sleep(60000);
    }
  }
}

async function tryModels(opts) {
  let lastErr;
  const rested = MODELS.filter((m) => (restUntil.get(m) || 0) < Date.now());
  for (const model of rested.length ? rested : MODELS) {
    try {
      return await callModel(model, opts);
    } catch (e) {
      lastErr = e;
      if (!e.busy) throw e;
      restUntil.set(model, Date.now() + Math.max(REST_MS, e.retryMs || 0));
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
        signal: AbortSignal.timeout(90000),
      });
    } catch (e) {
      if (e.name === 'TimeoutError') break; // ماكيجاوبش: نمشيو للموديل اللي من بعدو
      console.warn(`  AI ${e.name}, نعاودو`);
      await sleep(10000 * attempt);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const retryMs = retryDelay(await res.json().catch(() => null));
      if (retryMs > 120000) throw busy(model, retryMs); // الحد اليومي سالا
      if (attempt === 2) break;
      const wait = Math.max(15000, retryMs);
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
  throw busy(model);
}

const busy = (model, retryMs) => Object.assign(new Error(`Gemini ${model}: عامر (rate limit / 503)`), { busy: true, retryMs });

// "retryDelay": "49875s"
const retryDelay = (data) => 1000 * (parseFloat(data?.error?.details?.find((d) => d.retryDelay)?.retryDelay) || 0);
