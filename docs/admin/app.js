import { feedAnnouncements } from './compose.js';
import { COUNTRIES, HUES, ICONS, LANGS, OWNER, PAGES, PRIORITY, REPO, SOURCE_TYPES, STATUS } from './constants.js';
import { github } from './github.js';
import * as ops from './ops.js';
import { ago, bars, button, card, check, columns, dialog, empty, field, h, icon, iconButton, notice, options, safeUrl, toJpeg, toast } from './ui.js';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname); // نسخة تجريبية فالبيسي
const API = LOCAL ? `${location.origin}/api` : 'https://api.github.com';
const TOKEN_KEY = 'jalia-admin-token';
const PENDING_KEY = 'jalia-admin-pending';
const DRAFT_KEY = 'jalia-admin-draft'; // الطلب اللي فشل، باش مايضيعش الكلام
const TOKEN_URL = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
  name: 'jalia-dashboard', description: 'لوحة التحكم ديال أخبار الجالية', target_name: OWNER, expires_in: '180', contents: 'write', actions: 'write',
})}`;
const WORKFLOWS = { 'collect.yml': 'البحث على الأخبار', 'manual.yml': 'كتابة مقال', 'publish.yml': 'نشر التعديلات' };
const DAY = 86400000;

const app = document.getElementById('app');
let gh = null;
let snap = null;
let articles = [];
let runs = [];
let pending = readPending();
let view = null; // { el, update? }
let dirty = false;
let busy = false;
let timer = null;
let shownHash = null;

function readPending() { try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || []; } catch { return []; } }
function savePending(list) { pending = list; localStorage.setItem(PENDING_KEY, JSON.stringify(list)); }

const catName = (key) => snap.categories.find((c) => c.key === key)?.name || key;
const catOptions = () => Object.fromEntries(snap.categories.map((c) => [c.key, c.name]));
const workflowOf = (run) => run.path?.split('/').pop().split('@')[0];
const activeRuns = () => runs.filter((r) => r.status !== 'completed' && WORKFLOWS[workflowOf(r)]);

function setSnap(next) {
  snap = next;
  articles = ops.articlesOf(snap);
}

// ---------- الدخول ----------

const store = (keep) => (keep ? localStorage : sessionStorage);
const savedToken = () => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
function logout() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PENDING_KEY);
  localStorage.removeItem(DRAFT_KEY);
  location.hash = '';
  location.reload();
}

async function connect(token) {
  const client = github({ token, repo: REPO, base: API });
  const [first, list] = await Promise.all([client.load(), client.runs()]);
  gh = client;
  setSnap(first);
  runs = list;
}

function loginView(error) {
  const token = h('input', { type: 'password', autocomplete: 'off', required: true, class: 'ltr', placeholder: 'github_pat_…' });
  const keep = h('input', { type: 'checkbox', checked: true });
  const msg = h('div', {}, error && notice(error, { bad: true, iconName: 'error' }));
  const submit = h('button', { class: 'btn primary' }, 'دخل');
  app.replaceChildren(h('div', { class: 'login stack' },
    h('div', {}, h('h1', {}, 'لوحة التحكم'), h('p', { class: 'muted' }, 'أخبار الجالية')),
    h('form', {
      class: 'card stack',
      onsubmit: async (e) => {
        e.preventDefault();
        const value = token.value.trim();
        if (!LOCAL && !value.startsWith('github_pat_')) {
          msg.replaceChildren(notice('هادا ماشي النوع الصحيح. المفتاح خاصو يبدا بـ github_pat_، حيت هاد النوع محدود لمشروع واحد.', { bad: true, iconName: 'error' }));
          return;
        }
        submit.disabled = true;
        try {
          await connect(value);
          store(keep.checked).setItem(TOKEN_KEY, value);
          start();
        } catch (err) {
          msg.replaceChildren(notice(err.message, { bad: true, iconName: 'error' }));
          submit.disabled = false;
        }
      },
    }, field('المفتاح ديال GitHub', token), check('عقل عليا فهاد الجهاز (غير إلا كان ديالك)', keep), msg, h('div', {}, submit)),
    card('ماعندكش المفتاح؟',
      h('ol', {},
        h('li', {}, h('a', { href: TOKEN_URL, target: '_blank', rel: 'noopener' }, 'حل صفحة المفاتيح فـ GitHub'), ' (كتكون معمرة من قبل)'),
        h('li', {}, 'فـ Repository access ختار Only select repositories، ومن بعد jalia-news'),
        h('li', {}, 'تأكد بلي Contents و Actions فيهم Read and write'),
        h('li', {}, 'ورك على Generate token، ونسخ المفتاح وحطو هنا')),
      h('p', { class: 'small muted' }, 'المفتاح كيبقى فهاد المتصفح وكيتصيفط غير لـ GitHub. ماتعطيه لحتى واحد.'))));
  token.focus();
}

// ---------- الهيكل ----------

const ROUTES = {
  '': ['dashboard', 'الرئيسية', overviewView],
  articles: ['article', 'المقالات', articlesView],
  write: ['edit', 'كتابة مقال', writeView],
  search: ['travel-explore', 'البحث', searchView],
  categories: ['category', 'الفئات', categoriesView],
  notify: ['notifications', 'الإشعارات', notifyView],
  settings: ['settings', 'الإعدادات', settingsView],
};
const sync = h('div', { class: 'sync' });
const main = h('main', { id: 'main' });

function start() {
  app.replaceChildren(h('div', { class: 'shell' },
    h('nav', { 'aria-label': 'الأقسام' }, h('div', { class: 'brand' }, 'أخبار الجالية'),
      Object.entries(ROUTES).map(([key, [ic, label]]) => h('a', { href: `#/${key}`, 'data-key': key }, icon(ic), label)), sync),
    main));
  shownHash = null;
  route();
  tick();
}

async function route() {
  if (!snap || location.hash === shownHash) return;
  if (dirty) {
    const target = location.hash;
    history.replaceState(null, '', shownHash || '#/');
    if (!await dialog('تخرج بلا ما تسجل؟', h('p', {}, 'اللي كتبتي هنا غادي يضيع.'), { ok: 'خرج', danger: true })) return;
    dirty = false;
    history.replaceState(null, '', target);
  }
  shownHash = location.hash;
  const [key, arg] = location.hash.replace(/^#\/?/, '').split('/').map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const page = key === 'edit' ? editView : (ROUTES[key] || ROUTES[''])[2];
  view = page(arg);
  main.replaceChildren(view.el);
  scrollTo(0, 0);
  const current = key === 'edit' ? 'articles' : ROUTES[key] ? key : '';
  for (const a of document.querySelectorAll('nav a')) {
    if (a.dataset.key === current) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else a.removeAttribute('aria-current');
  }
  drawSync();
}

function refresh() { view?.update?.(); drawSync(); }

function drawSync(error) {
  const active = activeRuns()[0];
  sync.replaceChildren(...(busy ? [icon('sync', 'spin'), h('span', {}, 'كنسجلو…')]
    : error ? [icon('cloud-off'), h('span', {}, error)]
      : active ? [icon('sync', 'spin'), h('span', {}, `${WORKFLOWS[workflowOf(active)]}…`)]
        : [icon('cloud-done'), h('span', {}, 'كلشي محدث')]));
}

// كنشوفو واش كاين جديد: كل 10 ثواني ملي شي حاجة خدامة، وكل دقيقة من غير هاكا
async function tick() {
  clearTimeout(timer);
  let error = null;
  if (!busy && !document.hidden) {
    try {
      const [list, head] = await Promise.all([gh.runs(), gh.head()]);
      runs = list;
      if (head !== snap.commit && !busy) {
        const next = await gh.load(head);
        if (!busy) setSnap(next);
      }
      checkPending();
      refresh();
    } catch (e) {
      if (e.status === 401) { loginView(e.message); return; }
      error = e.message;
    }
    drawSync(error);
  }
  timer = setTimeout(tick, !error && (activeRuns().length || pending.length) ? 10000 : 60000);
}
const soon = () => { clearTimeout(timer); timer = setTimeout(tick, 3000); };

// المقالات اللي كيكتبهم الذكاء الاصطناعي: واش سالاو؟
function checkPending() {
  const keepDraft = (p) => localStorage.setItem(DRAFT_KEY, p.request);
  const left = pending.filter((p) => {
    const answer = snap.requests.find((r) => r.rid === p.rid);
    if (answer) {
      toast(answer.ok ? `تكتب المقال: ${answer.message}` : answer.message, !answer.ok);
      if (!answer.ok) keepDraft(p);
      return false;
    }
    const run = runs.find((r) => workflowOf(r) === 'manual.yml' && r.display_title?.includes(p.rid));
    if (run?.status === 'completed' && run.conclusion !== 'success') {
      toast('المقال ماتكتبش: الذكاء الاصطناعي عامر دابا. كلامك محفوظ فـ "كتابة مقال"، عاود من بعد شوية.', true);
      keepDraft(p);
      return false;
    }
    return Date.now() - p.at < 60 * 60000;
  });
  if (left.length !== pending.length) savePending(left);
}

async function save(message, change, done) {
  if (busy) { toast('تسنى حتى تسالي العملية اللي قبل.', true); return false; }
  busy = true;
  drawSync();
  try {
    setSnap(await gh.commit(`لوحة التحكم: ${message}`, change));
    dirty = false;
    toast(done || 'تسجل. كيبان فالتطبيق من بعد دقائق.');
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  } finally {
    busy = false;
    refresh();
    soon();
  }
}

async function run(workflow, inputs, done) {
  try {
    await gh.dispatch(workflow, inputs);
    toast(done);
    soon();
    return true;
  } catch (e) {
    toast(e.message, true);
    return false;
  }
}

const head = (title, ...actions) => h('div', { class: 'row between' }, h('h1', {}, title), h('div', { class: 'row' }, actions));
function live(draw) {
  const el = h('div', { class: 'stack' });
  const update = () => el.replaceChildren(...[draw()].flat().filter(Boolean));
  update();
  return { el, update };
}

const collecting = () => activeRuns().some((r) => workflowOf(r) === 'collect.yml');
const collectButton = (cls = 'primary') => {
  const on = collecting();
  return button(on ? 'كنقلبو على الأخبار…' : 'قلب على الأخبار دابا', on ? 'sync' : 'travel-explore', async (e) => {
    e.currentTarget.disabled = true;
    await run('collect.yml', undefined, 'بدا البحث. كياخد بين 5 و 20 دقيقة.');
  }, cls, { disabled: on });
};

// ---------- الرئيسية ----------

function overviewView() {
  return live(() => {
    const shown = articles.filter((a) => !a.hidden);
    const tile = (l, v, note) => h('div', { class: 'card tile' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v), note && h('div', { class: 'l' }, note));
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * DAY);
      return { name: d.toLocaleDateString('ar-MA', { day: 'numeric', month: 'short' }), n: shown.filter((a) => new Date(a.date).toDateString() === d.toDateString()).length };
    });
    const byCat = snap.categories.map((c) => ({ name: c.name, n: shown.filter((a) => a.category === c.key).length, href: `#/articles/cat:${c.key}` })).sort((a, b) => b.n - a.n);
    const byCountry = Object.entries(COUNTRIES).map(([k, name]) => ({ name, n: shown.filter((a) => a.countries.includes(k)).length, href: `#/articles/country:${k}` })).sort((a, b) => b.n - a.n);
    const { date, published = [] } = snap.report;
    return [
      head('الرئيسية', collectButton(), h('a', { class: 'btn', href: '#/write' }, icon('edit'), 'كتب مقال')),
      pendingNotice(),
      h('div', { class: 'tiles' },
        tile('مقالات منشورة', shown.length),
        tile('مخفية', articles.length - shown.length),
        tile('جداد فهاد 7 أيام', shown.filter((a) => Date.now() - Date.parse(a.date) < 7 * DAY).length),
        tile('آخر بحث', date ? ago(date) : '—', date && `زاد ${published.length} ديال المقالات`)),
      card('المقالات الجداد كل نهار (14 يوم)', columns(days, 'مقال')),
      h('div', { class: 'grid2' }, card('حسب الفئة', bars(byCat)), card('حسب البلد', bars(byCountry), h('p', { class: 'small muted' }, 'المقال يقدر يكون فكثر من بلد.'))),
      card('آخر العمليات', runsList()),
    ];
  });
}

const pendingNotice = () => pending.length > 0 && notice(`الذكاء الاصطناعي كيكتب ${pending.length === 1 ? 'مقال' : `${pending.length} ديال المقالات`}. كياخد بين 2 و 20 دقيقة، وتقدر تسد الصفحة.`, { iconName: 'auto-awesome' });

function runsList() {
  const list = runs.filter((r) => WORKFLOWS[workflowOf(r)]).slice(0, 6);
  if (!list.length) return empty('ماكاين حتى عملية مازال.');
  return h('div', { class: 'list' }, list.map((r) => {
    const [cls, ic, label] = r.status !== 'completed' ? ['', 'sync', 'خدامة'] : r.conclusion === 'success' ? ['ok', 'check-circle', 'نجحات'] : r.conclusion === 'skipped' ? ['', 'remove', 'ماكان لاش'] : ['bad', 'error', 'فشلات'];
    const url = safeUrl(r.html_url);
    return h('div', { class: 'item' }, h('div', { class: 'grow' }, WORKFLOWS[workflowOf(r)], h('div', { class: 'small muted' }, ago(r.created_at))),
      h('span', { class: `tag ${cls}` }, icon(ic), label), url && h('a', { class: 'small', href: url, target: '_blank', rel: 'noopener' }, 'التفاصيل'));
  }));
}

// ---------- المقالات ----------

const PAGE = 40;
function articlesView(arg = '') {
  const [kind, value] = arg.split(':');
  const q = h('input', { type: 'search', placeholder: 'قلب فالعناوين', 'aria-label': 'قلب فالعناوين', oninput: () => redraw() });
  const cat = h('select', { 'aria-label': 'الفئة', onchange: () => redraw() }, h('option', { value: '' }, 'كل الفئات'), options(catOptions()));
  const country = h('select', { 'aria-label': 'البلد', onchange: () => redraw() }, h('option', { value: '' }, 'كل البلدان'), options(COUNTRIES));
  const show = h('select', { 'aria-label': 'النوع', onchange: () => redraw() }, options({ all: 'كلشي', shown: 'المنشورة', hidden: 'المخفية', mine: 'ديالي', auto: 'الأوتوماتيكية' }));
  if (kind === 'cat') cat.value = value;
  if (kind === 'country') country.value = value;
  const selected = new Set();
  const list = h('div', { class: 'list' });
  const count = h('p', { class: 'small muted' });
  const more = h('div', { class: 'row' });
  const bulk = h('div', { class: 'bulk row', hidden: true });
  let limit = PAGE;

  const matches = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return articles.filter((a) => (!cat.value || a.category === cat.value) && (!country.value || a.countries.includes(country.value))
      && ({ all: true, shown: !a.hidden, hidden: a.hidden, mine: a.manual && a.origin !== 'auto', auto: !a.manual || a.origin === 'auto' })[show.value]
      && words.every((w) => `${a.title} ${a.summary}`.toLowerCase().includes(w)));
  };
  const hide = (ids, hidden) => save(hidden ? 'إخفاء' : 'إظهار', ops.patchArticles(ids, { hidden }), hidden ? 'تخبا. كيختفي من التطبيق من بعد دقائق.' : 'رجع. كيبان فالتطبيق من بعد دقائق.');
  const move = (ids, category) => save('نقل لفئة أخرى', ops.patchArticles(ids, { category }), `تنقل لـ "${catName(category)}".`);
  const remove = async (ids) => {
    const one = ids.length === 1 && articles.find((a) => a.id === ids[0]);
    const text = `${one ? `"${one.title}"` : `${ids.length} ديال المقالات`} غادي يتمسح من التطبيق، وماغاديش تقدر ترجعو من اللوحة. إلا بغيتي غير تخبيه، ختار "إخفاء".`;
    if (await dialog('تمسح؟', h('p', {}, text), { ok: 'مسح', danger: true })) {
      if (await save('حذف', ops.removeArticles(ids), 'تمسح.')) { ids.forEach((id) => selected.delete(id)); update(); }
    }
  };

  const rowOf = (a) => h('div', { class: `item ${a.hidden ? 'off' : ''}`, 'data-id': a.id },
    h('input', {
      type: 'checkbox', checked: selected.has(a.id), 'aria-label': `ختار: ${a.title}`,
      onchange: (e) => { if (e.target.checked) selected.add(a.id); else selected.delete(a.id); drawBulk(); },
    }),
    thumb(a),
    h('div', { class: 'grow' }, h('div', { class: 't' }, a.title),
      h('div', { class: 'row tight small muted' }, ago(a.date), h('span', {}, a.countries.map((k) => COUNTRIES[k]?.split(' ')[0]).join(' ')),
        a.hidden && h('span', { class: 'tag warn' }, icon('visibility-off'), 'مخفي'),
        a.manual && a.origin !== 'auto' && h('span', { class: 'tag' }, icon('person'), 'ديالي'),
        a.origin === 'auto' && h('span', { class: 'tag' }, icon('edit'), 'معدل'),
        a.priority >= 3 && h('span', { class: 'tag' }, icon('priority-high'), 'مهم'),
        a.needsTranslation && h('span', { class: 'tag' }, icon('translate'), 'مازال ماتترجم'))),
    h('div', { class: 'actions' },
      h('select', { 'aria-label': 'نقل لفئة أخرى', title: 'نقل لفئة أخرى', value: a.category, onchange: async (e) => { if (!await move([a.id], e.target.value)) e.target.value = a.category; } }, options(catOptions())),
      h('a', { class: 'icon-btn', href: `#/edit/${encodeURIComponent(a.id)}`, title: 'تعديل', 'aria-label': 'تعديل' }, icon('edit')),
      iconButton(a.hidden ? 'إظهار' : 'إخفاء', a.hidden ? 'visibility' : 'visibility-off', () => hide([a.id], !a.hidden)),
      iconButton('مسح', 'delete', () => remove([a.id]), { class: 'danger' })));

  function drawBulk() {
    const ids = [...selected];
    bulk.hidden = !ids.length;
    bulk.replaceChildren(h('b', {}, `${ids.length} مختارين`), h('span', { class: 'grow' }),
      h('select', { 'aria-label': 'نقل المختارين', onchange: (e) => e.target.value && move(ids, e.target.value) }, h('option', { value: '' }, 'نقل لـ…'), options(catOptions())),
      button('إخفاء', 'visibility-off', () => hide(ids, true)), button('إظهار', 'visibility', () => hide(ids, false)),
      button('مسح', 'delete', () => remove(ids), 'danger'), iconButton('حيد الاختيار', 'close', () => { selected.clear(); update(); }));
  }
  function update() {
    const found = matches();
    for (const id of selected) if (!articles.some((a) => a.id === id)) selected.delete(id);
    count.textContent = `${found.length} من ${articles.length}`;
    list.replaceChildren(...(found.length ? found.slice(0, limit).map(rowOf) : [empty('ماكاين حتى مقال هنا.')]));
    more.replaceChildren(...(found.length > limit ? [button('زيد وريني', 'expand-more', () => { limit += PAGE; update(); })] : []));
    drawBulk();
  }
  const redraw = () => { limit = PAGE; update(); };
  update();
  return {
    update,
    el: h('div', { class: 'stack' }, head('المقالات', h('a', { class: 'btn primary', href: '#/write' }, icon('edit'), 'كتب مقال')),
      h('div', { class: 'card stack' }, h('div', { class: 'tiles' }, q, cat, country, show), count, list, more), bulk),
  };
}

function thumb(a) {
  const cat = snap.categories.find((c) => c.key === a.category);
  const fallback = () => h('div', { class: 'thumb' }, icon(cat?.icon || 'article'));
  const src = safeUrl(a.image);
  if (!src) return fallback();
  const img = h('img', { class: 'thumb', src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => img.replaceWith(fallback()) });
  return img;
}

// ---------- كتابة وتعديل ----------

function countryPicker(selected) {
  const boxes = Object.entries(COUNTRIES).map(([k, name]) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: k, checked: selected.includes(k) }), name));
  return { el: h('fieldset', {}, h('legend', {}, 'البلدان'), h('div', { class: 'chips' }, boxes)), get: () => boxes.map((b) => b.querySelector('input')).filter((i) => i.checked).map((i) => i.value) };
}

function writeView(mode) {
  const byHand = mode === 'hand';
  const tab = (href, label, on) => h('a', { class: `btn ${on ? 'primary' : ''}`, href, 'aria-current': on ? 'page' : null }, label);
  const body = byHand ? editor(null) : aiForm();
  return { el: h('div', { class: 'stack' }, head('كتابة مقال'), h('div', { class: 'row' }, tab('#/write', 'الذكاء الاصطناعي كيكتب', !byHand), tab('#/write/hand', 'نكتب بيدي', byHand)), body.el), update: body.update };
}

function aiForm() {
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { /* */ }
  const links = h('textarea', { rows: 3, class: 'ltr', placeholder: 'https://…', maxlength: 4000, value: draft?.links || '' });
  const notes = h('textarea', { rows: 7, maxlength: 20000, value: draft?.notes || '', placeholder: 'مثلا: بغيت مقال على حقوق الكراي فإسبانيا: الضمانة، مدة العقد، وشنو يدير إلا مابغاش مول الدار يرجع الفلوس…' });
  const cat = h('select', { value: catOptions()[draft?.category] ? draft.category : '' }, h('option', { value: '' }, 'يختارها الذكاء الاصطناعي'), options(catOptions()));
  const country = h('select', { value: draft?.country || 'EU' }, options(COUNTRIES));
  const image = h('input', { type: 'url', class: 'ltr', placeholder: 'https://…', value: draft?.image || '' });
  const important = h('input', { type: 'checkbox', checked: Boolean(draft?.important) });
  const hidden = h('input', { type: 'checkbox', checked: Boolean(draft?.hidden) });
  const status = h('div');
  const update = () => status.replaceChildren(...[pendingNotice(), draft && notice('هادا الطلب اللي ماتكتبش. تقدر تعاود تصيفطو.', { iconName: 'restore' })].filter(Boolean));
  update();
  const el = h('form', {
    class: 'card stack',
    oninput: () => { dirty = true; },
    onsubmit: async (e) => {
      e.preventDefault();
      if (!links.value.trim() && notes.value.trim().length < 30) { toast('حط رابط، ولا كتب سطر ولا جوج على الموضوع.', true); return; }
      const submit = el.querySelector('button.primary');
      submit.disabled = true;
      const rid = ops.randomId();
      const request = JSON.stringify({ category: cat.value || null, country: country.value, links: links.value, notes: notes.value, image: image.value, important: important.checked, hidden: hidden.checked });
      if (await run('manual.yml', { rid, request }, 'تصيفط الطلب. الذكاء الاصطناعي بدا كيكتب.')) {
        savePending([...pending, { rid, at: Date.now(), request }]);
        localStorage.removeItem(DRAFT_KEY);
        draft = null;
        links.value = ''; notes.value = ''; image.value = '';
        dirty = false;
        update();
      }
      submit.disabled = false;
    },
  }, status,
  field('روابط على الموضوع (رابط فكل سطر، حتى 3)', links),
  field('الأفكار ديالك', notes, 'إلا كان المقال على قانون، زيد رابط رسمي. بلا مصدر ماكيكتبش القوانين.'),
  h('div', { class: 'grid2' }, field('الفئة', cat), field('البلد', country)),
  field('رابط تصويرة (اختياري)', image),
  check('مهم بزاف: يوصل إشعار للناس', important), check('خليه مخفي حتى نراجعو', hidden),
  h('div', {}, h('button', { class: 'btn primary' }, icon('auto-awesome'), 'كتب المقال')));
  return { el, update };
}

function editView(id) {
  const a = articles.find((x) => x.id === id);
  if (!a) return { el: h('div', { class: 'stack' }, head('تعديل'), empty('هاد المقال ماكاينش.')) };
  return { el: h('div', { class: 'stack' }, head('تعديل المقال', h('a', { class: 'btn', href: '#/articles' }, 'رجع للمقالات')), editor(a).el) };
}

function editor(a) {
  const isNew = !a;
  const id = a?.id || `d${ops.randomId()}`;
  const title = h('input', { type: 'text', required: true, maxlength: 200, value: a?.title || '' });
  const summary = h('textarea', { rows: 3, maxlength: 600, value: a?.summary || '' });
  const cat = h('select', { value: a?.category || snap.categories[0].key }, options(catOptions()));
  const status = h('select', { value: a?.status || '' }, h('option', { value: '' }, 'بلا علامة'), options(STATUS));
  const priority = h('select', { value: String(a?.priority || 2) }, options(PRIORITY));
  const official = h('input', { type: 'url', class: 'ltr', placeholder: 'https://…', value: a?.officialUrl || '' });
  const hidden = h('input', { type: 'checkbox', checked: Boolean(a?.hidden) });
  const countries = countryPicker(a?.countries || []);
  let image = a?.image || null;
  let upload = null;

  const sections = h('div', { class: 'stack' });
  const addSection = (s = { heading: '', paragraphs: [], bullets: [] }) => {
    const heading = h('input', { type: 'text', 'data-f': 'heading', maxlength: 200, value: s.heading || '' });
    const paragraphs = h('textarea', { rows: 5, 'data-f': 'paragraphs', value: (s.paragraphs || []).join('\n\n') });
    const bullets = h('textarea', { rows: 3, 'data-f': 'bullets', value: (s.bullets || []).join('\n') });
    const el = h('div', { class: 'section stack' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, field('عنوان الفقرة', heading)), iconButton('مسح الفقرة', 'delete', () => { el.remove(); dirty = true; }, { class: 'danger' })),
      field('النص (خلي سطر خاوي بين كل فقرة)', paragraphs), field('نقط (نقطة فكل سطر، اختياري)', bullets));
    el.read = () => ({
      heading: heading.value.trim(),
      paragraphs: paragraphs.value.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      bullets: bullets.value.split('\n').map((p) => p.trim()).filter(Boolean),
    });
    sections.append(el);
  };
  (a?.sections?.length ? a.sections : [undefined]).forEach((s) => addSection(s));

  const preview = h('div');
  const file = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: async () => {
      try {
        upload = await toJpeg(file.files[0]);
        image = `${PAGES}/images/${id}.jpg?v=${Date.now()}`;
        dirty = true;
        drawImage();
      } catch (e) { toast(e.message, true); }
      file.value = '';
    },
  });
  function drawImage() {
    const src = upload || safeUrl(image);
    preview.replaceChildren(h('div', { class: 'stack tight' }, src && h('img', { class: 'cover', src, alt: 'تصويرة المقال', referrerpolicy: 'no-referrer' }),
      h('div', { class: 'row' }, button(src ? 'بدل التصويرة' : 'زيد تصويرة', 'image', () => file.click()),
        src && button('حيدها', null, () => { image = null; upload = null; dirty = true; drawImage(); }))));
  }
  drawImage();

  const el = h('form', {
    class: 'card stack',
    oninput: () => { dirty = true; },
    onsubmit: async (e) => {
      e.preventDefault();
      const body = [...sections.children].map((s) => s.read()).filter((s) => s.heading || s.paragraphs.length || s.bullets.length);
      if (!body.length) { toast('المقال خاوي. كتب على الأقل فقرة وحدة.', true); return; }
      if (official.value.trim() && !safeUrl(official.value.trim())) { toast('الرابط الرسمي خاصو يبدا بـ https://', true); return; }
      const fields = {
        title: title.value.trim(), summary: summary.value.trim(), sections: body, image, category: cat.value, countries: countries.get(),
        status: status.value || null, priority: Number(priority.value), officialUrl: safeUrl(official.value.trim()), hidden: hidden.checked,
      };
      const submit = el.querySelector('button.primary');
      submit.disabled = true;
      const ok = await save(isNew ? 'مقال جديد' : 'تعديل مقال', ops.saveArticle(id, fields, { image: upload?.split(',')[1], isNew }),
        fields.hidden ? 'تسجل، وباقي مخفي.' : 'تسجل. كيبان فالتطبيق من بعد دقائق، والترجمة كتلحق من بعد.');
      submit.disabled = false;
      if (ok) location.hash = '#/articles';
    },
  }, field('العنوان', title), field('الملخص', summary), sections, h('div', {}, button('زيد فقرة', 'add', () => { addSection(); dirty = true; })),
  h('div', {}, h('p', { class: 'small muted' }, 'التصويرة'), preview, file),
  h('div', { class: 'grid2' }, field('الفئة', cat), field('الأهمية', priority), field('العلامة', status), field('الرابط الرسمي (اختياري)', official)),
  countries.el, check('مخفي (مايبانش فالتطبيق)', hidden),
  h('div', { class: 'row' }, h('button', { class: 'btn primary' }, icon('save'), isNew ? 'نشر' : 'سجل التعديل'), h('a', { class: 'btn', href: '#/articles' }, 'لا، رجع')));
  return { el };
}

// ---------- البحث ----------

function searchView() {
  return live(() => {
    const { report, sources: { sources } } = snap;
    const result = (s) => {
      if (s.off) return h('span', { class: 'tag' }, 'واقف');
      const r = report.sources?.[s.id];
      if (!r) return h('span', { class: 'tag' }, 'مازال ماتجرب');
      if (r.error) return h('span', { class: 'tag bad', title: r.error }, icon('error'), 'ماخدمش');
      return h('span', { class: 'tag ok' }, icon('check-circle'), `${r.kept} من ${r.total}`);
    };
    const remove = async (s) => await dialog('تمسح المصدر؟', h('p', {}, `"${s.id}" ماغاديش نبقاو نقلبو فيه. إلا بغيتي غير توقفو، حيد العلامة من حداه.`), { ok: 'مسح', danger: true })
      && save('مسح مصدر', ops.removeSource(s.id), 'تمسح المصدر.');
    return [
      head('البحث على الأخبار', collectButton()),
      card('آخر بحث', report.date
        ? h('div', { class: 'stack tight' }, h('p', {}, `${ago(report.date)}: لقا ${report.candidates} ديال الأخبار الجداد، ونشر ${report.published.length}.`),
          report.errors?.length > 0 && notice(`${report.errors.length} ديال المقالات ماتكتبوش (${report.errors[0]}). كنعاودوهم فالدورة الجاية إلا كان الذكاء الاصطناعي مشغول.`, { bad: true, iconName: 'warning' }))
        : h('p', { class: 'muted' }, 'التقرير كيبان من بعد أول بحث.')),
      card(null, h('div', { class: 'row between' }, h('h2', {}, `المصادر (${sources.filter((s) => !s.off).length} خدامين من ${sources.length})`), button('زيد مصدر', 'add', sourceDialog)),
        h('p', { class: 'small muted' }, 'الرقم: شحال من خبر فيه المواضيع ديالنا من اللي لقينا فالمصدر.'),
        h('div', { class: 'list' }, sources.map((s) => h('div', { class: 'item' },
          h('input', { type: 'checkbox', checked: !s.off, 'aria-label': `خدم ${s.id}`, onchange: (e) => save(e.target.checked ? 'تشغيل مصدر' : 'توقيف مصدر', ops.setSourceOff(s.id, !e.target.checked), 'تسجل. كيخدم من البحث الجاي.') }),
          h('div', { class: 'grow' }, h('span', { class: 'ltr' }, s.id), h('div', { class: 'small muted' }, `${COUNTRIES[s.country] || s.country} · ${SOURCE_TYPES[s.type] || s.type}`)),
          result(s), iconButton('مسح المصدر', 'delete', () => remove(s), { class: 'danger' }))))),
    ];
  });
}

function sourceDialog() {
  const id = h('input', { type: 'text', class: 'ltr', required: true, pattern: '[a-z0-9\\-]{2,40}', placeholder: 'el-pais', title: 'حروف لاتينية صغار، أرقام و -' });
  const type = h('select', { onchange: () => { url.placeholder = type.value === 'youtube' ? 'UC…' : 'https://…/rss'; } }, options(SOURCE_TYPES));
  type.value = 'media';
  const url = h('input', { type: 'text', class: 'ltr', required: true, placeholder: 'https://…/rss' });
  const country = h('select', {}, options(COUNTRIES));
  const lang = h('select', {}, options({ ar: 'العربية', ...LANGS }));
  const topical = h('input', { type: 'checkbox' });
  dialog('زيد مصدر', h('div', { class: 'stack' }, field('السمية', id), field('النوع', type), field('رابط RSS، ولا رقم القناة إلا كان يوتيوب', url),
    h('div', { class: 'grid2' }, field('البلد', country), field('اللغة', lang)), check('المصدر متخصص غير فالهجرة (دخل كلشي بلا تصفية)', topical)), {
    ok: 'زيد',
    onok: () => {
      const value = url.value.trim();
      const youtube = type.value === 'youtube';
      if (youtube ? !/^UC[\w-]{22}$/.test(value) : !safeUrl(value)) { toast(youtube ? 'رقم القناة خاصو يبدا بـ UC وفيه 24 حرف.' : 'الرابط خاصو يبدا بـ https://', true); return false; }
      return save('مصدر جديد', ops.addSource({ id: id.value, type: type.value, country: country.value, lang: lang.value, ...(youtube ? { channelId: value } : { url: safeUrl(value) }), topical: topical.checked }), 'تزاد. كيخدم من البحث الجاي.');
    },
  });
}

// ---------- الفئات ----------

function categoriesView() {
  return live(() => [
    head('الفئات', button('زيد فئة', 'add', () => categoryDialog(), 'primary')),
    h('p', { class: 'muted' }, 'بنفس هاد الترتيب كيبانو فالتطبيق.'),
    card(null, h('div', { class: 'list' }, snap.categories.map((c, i) => {
      const n = articles.filter((a) => a.category === c.key).length;
      const badge = h('div', { class: 'thumb', style: { width: '48px', height: '48px', background: c.hue[0], color: c.hue[1] } }, icon(c.icon));
      const remove = async () => await dialog('تمسح الفئة؟', h('p', {}, n ? `"${c.name}" فيها ${n} ديال المقالات. ماغاديش يتمسحو، غادي يمشيو لـ "${catName('other')}".` : `"${c.name}" خاوية.`), { ok: 'مسح', danger: true })
        && save('مسح فئة', ops.removeCategory(c.key), 'تمسحات الفئة.');
      return h('div', { class: 'item' }, badge, h('div', { class: 'grow' }, h('div', { class: 't' }, c.name), h('div', { class: 'small muted' }, `${n} مقال${c.focus ? ' · عندها بلاصة محجوزة فكل بحث' : ''}`)),
        h('div', { class: 'actions' },
          iconButton('طلع', 'arrow-upward', () => save('ترتيب الفئات', ops.shiftCategory(c.key, -1), 'تبدل الترتيب.'), { disabled: i === 0 }),
          iconButton('هبط', 'arrow-downward', () => save('ترتيب الفئات', ops.shiftCategory(c.key, 1), 'تبدل الترتيب.'), { disabled: i === snap.categories.length - 1 }),
          iconButton('تعديل', 'edit', () => categoryDialog(c)),
          c.key !== 'other' && iconButton('مسح', 'delete', remove, { class: 'danger' })));
    }))),
  ]);
}

function categoryDialog(c) {
  let ic = c?.icon || ICONS[0];
  let hue = c?.hue || HUES[0];
  const name = h('input', { type: 'text', required: true, maxlength: 30, value: c?.name || '' });
  const about = h('textarea', { rows: 3, maxlength: 600, value: c?.about || '', placeholder: 'مثلا: الكراي، شرا الدار، المساعدات ديال السكن' });
  const focus = h('input', { type: 'checkbox', checked: Boolean(c?.focus) });
  const pick = (list, draw, get, set) => {
    const el = h('div', { class: 'chips' });
    const paint = () => el.replaceChildren(...list.map((x, i) => draw(x, JSON.stringify(x) === JSON.stringify(get()), () => { set(x); paint(); el.children[i].focus(); }, i)));
    paint();
    return el;
  };
  const icons = pick(ICONS.includes(ic) ? ICONS : [ic, ...ICONS], (x, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), 'aria-label': x, onclick }, icon(x)), () => ic, (x) => { ic = x; });
  const hues = pick(HUES, (x, on, onclick, i) => h('button', { type: 'button', class: 'chip', style: { background: x[0], color: x[1] }, 'aria-pressed': String(on), 'aria-label': `لون ${i + 1}`, onclick }, icon(on ? 'check' : 'palette')), () => hue, (x) => { hue = x; });
  dialog(c ? 'تعديل الفئة' : 'فئة جديدة', h('div', { class: 'stack' }, field('السمية', name),
    field('شنو كيدخل فيها؟', about, 'الذكاء الاصطناعي كيقرا هادشي باش يعرف فين يحط الأخبار.'),
    h('fieldset', {}, h('legend', {}, 'الأيقونة'), icons), h('fieldset', {}, h('legend', {}, 'اللون'), hues),
    check('حجز ليها بلاصة فكل بحث', focus)), {
    ok: 'سجل',
    onok: () => save(c ? 'تعديل فئة' : 'فئة جديدة', ops.saveCategory({
      key: c?.key || `c${ops.randomId().slice(0, 8)}`, name: name.value.trim(), icon: ic, hue, about: about.value.trim(), focus: focus.checked,
    })),
  });
}

// ---------- الإشعارات ----------

function notifyView() {
  const title = h('input', { type: 'text', required: true, maxlength: 60 });
  const text = h('textarea', { rows: 3, required: true, maxlength: 200 });
  const article = h('select', {}, h('option', { value: '' }, 'والو، غير يحل التطبيق'), articles.filter((a) => !a.hidden).slice(0, 60).map((a) => h('option', { value: a.id }, a.title)));
  article.addEventListener('change', () => { const a = articles.find((x) => x.id === article.value); if (a && !title.value) title.value = a.title.length > 60 ? `${a.title.slice(0, 58).replace(/\s+\S*$/, '')}…` : a.title; });
  const history = live(() => card('اللي تصيفطو', snap.announcements.length ? h('div', { class: 'list' }, snap.announcements.map((a) => h('div', { class: 'item' },
    h('div', { class: 'grow' }, h('div', { class: 't' }, a.title), h('div', {}, a.body), h('div', { class: 'small muted' }, ago(a.date))),
    feedAnnouncements([a]).length ? h('span', { class: 'tag ok' }, 'باقي كيوصل') : h('span', { class: 'tag' }, 'سالا'),
    iconButton('مسح', 'delete', () => save('مسح إشعار', ops.removeAnnouncement(a.id), 'تمسح. اللي وصلهم من قبل باقي عندهم.'), { class: 'danger' })))) : empty('مازال ماصيفطتي حتى إشعار.')));
  const form = h('form', {
    class: 'card stack',
    oninput: () => { dirty = true; },
    onsubmit: async (e) => {
      e.preventDefault();
      const a = { id: `n${ops.randomId()}`, title: title.value.trim(), body: text.value.trim(), ...(article.value ? { articleId: article.value } : {}), date: new Date().toISOString() };
      if (!a.title || !a.body) return;
      if (!await dialog('تصيفط الإشعار لكلشي؟', h('div', {}, h('b', {}, a.title), h('p', {}, a.body)), { ok: 'صيفط' })) return;
      if (await save('إشعار جديد', ops.addAnnouncement(a), 'تصيفط. كيوصل للناس من بعد ساعة تقريبا.')) form.reset();
    },
  }, field('العنوان', title), field('النص', text), field('المقال اللي يتحل ملي يوركو عليه', article),
  h('p', { class: 'small muted' }, 'كيوصل للناس اللي مشعلين الإشعارات فالتطبيق، تقريبا من بعد ساعة. التيليفون هو اللي كيختار الوقت.'),
  h('div', {}, h('button', { class: 'btn primary' }, icon('send'), 'صيفط')));
  return { el: h('div', { class: 'stack' }, head('الإشعارات'), form, history.el), update: history.update };
}

// ---------- الإعدادات ----------

function settingsView() {
  const s = snap.settings;
  const auto = h('input', { type: 'checkbox', checked: s.autoEnabled });
  const every = h('select', { value: String(s.everyHours) }, options({ 3: 'كل 3 ساعات', 6: 'كل 6 ساعات', 12: 'كل 12 ساعة', 24: 'مرة فالنهار' }));
  const number = (value, min, max) => h('input', { type: 'number', required: true, min, max, step: 1, value: String(value) });
  const max = number(s.maxArticles, 1, 10);
  const outside = number(s.maxOutsideEurope, 0, 10);
  const keep = number(s.keepDays, 7, 120);
  const images = h('input', { type: 'checkbox', checked: s.imagesFromMedia });
  const langs = Object.entries(LANGS).map(([k, name]) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', value: k, checked: s.translate.includes(k) }), name));
  const form = h('form', {
    class: 'card stack',
    oninput: () => { dirty = true; },
    onsubmit: (e) => {
      e.preventDefault();
      save('إعدادات', ops.saveSettings({
        autoEnabled: auto.checked, everyHours: Number(every.value), maxArticles: Number(max.value), maxOutsideEurope: Number(outside.value), keepDays: Number(keep.value),
        imagesFromMedia: images.checked, translate: langs.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value),
      }), 'تسجلو الإعدادات.');
    },
  }, h('h2', {}, 'البحث الأوتوماتيكي'), check('قلب على الأخبار بوحدك', auto),
  h('div', { class: 'grid2' }, field('الوقت', every), field('شحال من مقال فكل بحث (حتى 10)', max, 'الذكاء الاصطناعي المجاني عندو حد فالنهار. 4 مزيانة.'),
    field('منهم من كندا وأمريكا، على الأكثر', outside), field('شحال من يوم كيبقى الخبر', keep, 'المقالات اللي كتبتي انت كيبقاو ديما.')),
  check('استعمل التصاور ديال الجرائد', images), h('fieldset', {}, h('legend', {}, 'الترجمة لـ'), h('div', { class: 'chips' }, langs)),
  h('div', {}, h('button', { class: 'btn primary' }, icon('save'), 'سجل')));
  return {
    el: h('div', { class: 'stack' }, head('الإعدادات'), form, card('المفتاح', h('p', { class: 'muted' }, 'إلا خرجتي، المفتاح كيتمسح من هاد المتصفح. إلا ضاع ليك ولا شافو شي حد، مسحو من GitHub.'),
      h('div', { class: 'row' }, button('خرج', 'logout', logout), h('a', { class: 'btn', href: 'https://github.com/settings/personal-access-tokens', target: '_blank', rel: 'noopener' }, 'المفاتيح ديالي فـ GitHub')))),
  };
}

// ---------- البداية ----------

addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (dirty || busy) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && gh && snap) tick(); });

if (window.top !== window.self) {
  app.replaceChildren(empty('حل هاد الصفحة بوحدها، ماشي وسط موقع آخر.'));
} else if (savedToken()) {
  app.replaceChildren(empty('كنحملو…'));
  connect(savedToken()).then(start, (e) => loginView(e.message));
} else loginView();
