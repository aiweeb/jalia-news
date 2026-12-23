// كلشي كيدوز من GitHub API: قراية الملفات، والتعديل فـ commit واحد
const BRANCH = 'main';
const FILES = {
  categories: 'config/categories.json', settings: 'config/settings.json', announcements: 'config/announcements.json',
  removed: 'config/removed.json', sources: 'collector/sources.json', report: 'collector/state/report.json',
  requests: 'collector/state/requests.json', news: 'docs/news.json',
};
const DEFAULTS = { announcements: [], removed: [], report: {}, requests: [] };
const BOT = { name: 'dashboard', email: 'news-bot@users.noreply.github.com' };

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function explain(status, message, headers) {
  if (status === 401) return 'المفتاح غالط ولا سالات المدة ديالو. صاوب واحد جديد.';
  if (headers.get('x-ratelimit-remaining') === '0' || status === 429) return 'GitHub طلب نتسناو شوية (بزاف ديال الطلبات). عاود من بعد دقائق.';
  if (status === 403) return 'المفتاح ماعندوش هاد الصلاحية. خاصو Contents و Actions بجوج "Read and write".';
  if (status === 404) return 'ماتلقاش. تأكد بلي المفتاح مختار فيه المشروع jalia-news.';
  if (status >= 500) return 'GitHub فيه مشكل دابا. عاود من بعد دقائق.';
  return `GitHub رفض الطلب (${status}): ${message}`;
}

export function github({ token, repo, base }) {
  const blobs = new Map(); // sha -> النص، باش مانعاودوش نحملو اللي ماتبدلش

  async function req(method, path, { body, raw } = {}) {
    let res;
    try {
      res = await fetch(`${base}/repos/${repo}${path}`, {
        method,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'ماكاينش الاتصال بـ GitHub. تأكد من الإنترنت.');
    }
    if (!res.ok) {
      const { message = '' } = await res.json().catch(() => ({}));
      throw new ApiError(res.status, explain(res.status, message, res.headers));
    }
    if (raw) return res.text();
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  async function readJson(sha, path) {
    if (!blobs.has(sha)) blobs.set(sha, await req('GET', `/git/blobs/${sha}`, { raw: true }));
    try { return JSON.parse(blobs.get(sha)); } catch { throw new ApiError(422, `الملف ${path} مخسر، ماقدرتش نقراه.`); }
  }

  const head = async () => (await req('GET', `/git/ref/heads/${BRANCH}`)).object.sha;

  async function load(commit) {
    commit ||= await head();
    const { tree } = await req('GET', `/git/trees/${commit}?recursive=1`);
    const files = new Map(tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
    const snap = { commit, files, content: [] };
    const jobs = Object.entries(FILES).map(([key, path]) => async () => {
      if (files.has(path)) snap[key] = await readJson(files.get(path), path);
      else if (key in DEFAULTS) snap[key] = structuredClone(DEFAULTS[key]);
      else throw new ApiError(404, `الملف ${path} ماكاينش فالمشروع. خاص الزيادات الجديدة يترفعو لـ GitHub.`);
    });
    for (const [path, sha] of files) {
      if (/^content\/[^/]+\.json$/.test(path)) jobs.push(async () => { snap.content.push(await readJson(sha, path)); });
    }
    await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) await jobs.shift()(); }));
    return snap;
  }

  // change(snap) كترجع { path: نص | null (مسح) | {base64} }. إلا شي حد سبقنا، كنعاودو من آخر نسخة.
  async function commit(message, change) {
    for (let attempt = 1; ; attempt++) {
      const snap = await load();
      const changes = Object.entries(change(snap));
      if (!changes.length) return snap;
      const tree = await Promise.all(changes.map(async ([path, value]) => {
        const entry = { path, mode: '100644', type: 'blob' };
        if (value === null) return { ...entry, sha: null };
        if (typeof value === 'string') return { ...entry, content: value };
        return { ...entry, sha: (await req('POST', '/git/blobs', { body: { content: value.base64, encoding: 'base64' } })).sha };
      }));
      const { sha: treeSha } = await req('POST', '/git/trees', { body: { base_tree: snap.commit, tree } });
      const { sha } = await req('POST', '/git/commits', { body: { message, tree: treeSha, parents: [snap.commit], author: BOT, committer: BOT } });
      try {
        await req('PATCH', `/git/refs/heads/${BRANCH}`, { body: { sha, force: false } });
        return await load(sha);
      } catch (e) {
        if (![409, 422].includes(e.status) || attempt >= 5) throw e;
        await new Promise((r) => { setTimeout(r, attempt * 700); });
      }
    }
  }

  return {
    head,
    load,
    commit,
    dispatch: (workflow, inputs = {}) => req('POST', `/actions/workflows/${workflow}/dispatches`, { body: { ref: BRANCH, inputs } }),
    runs: async () => (await req('GET', '/actions/runs?per_page=20')).workflow_runs,
  };
}
