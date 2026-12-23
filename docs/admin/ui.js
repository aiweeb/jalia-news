// النصوص كيدخلو ديما كنص عادي (بلا innerHTML)، حيت المقالات جايين من مواقع آخرين
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (['value', 'checked', 'disabled', 'selected'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c != null && c !== false));
  if (tag === 'select' && props?.value != null) el.value = props.value;
  return el;
}

export const icon = (name, cls = '') => h('span', { class: `mi ${cls}`, 'aria-hidden': 'true' }, name.replace(/-/g, '_'));
export const button = (label, iconName, onclick, cls = '', props = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, iconName && icon(iconName), label);
export const iconButton = (label, name, onclick, props = {}) => h('button', { type: 'button', title: label, 'aria-label': label, onclick, ...props, class: `icon-btn ${props.class || ''}` }, icon(name));
export const field = (label, control, hint) => h('label', { class: 'f' }, h('span', {}, label), control, hint && h('span', { class: 'small' }, hint));
export const check = (label, control) => h('label', { class: 'check' }, control, h('span', {}, label));
export const options = (map) => Object.entries(map).map(([value, label]) => h('option', { value }, label));
export const card = (title, ...children) => h('section', { class: 'card stack' }, title && h('h2', {}, title), ...children);
export const empty = (text) => h('div', { class: 'empty' }, text);
export const notice = (text, { bad, iconName = 'info', action } = {}) => h('div', { class: `notice ${bad ? 'bad' : ''}` }, icon(iconName), h('div', { class: 'grow' }, text), action);

// روابط وتصاور https فقط
export const safeUrl = (url) => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };

export function toast(text, bad = false) {
  const el = h('div', { class: `toast ${bad ? 'bad' : ''}` }, text);
  document.getElementById('toasts').append(el);
  setTimeout(() => el.remove(), bad ? 9000 : 4500);
}

export function dialog(title, body, { ok = 'واخا', danger = false, onok } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const submit = h('button', { class: `btn ${danger ? 'danger' : 'primary'}` }, ok);
    const form = h('form', {
      class: 'stack',
      onsubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        try { if (!onok || await onok() !== false) { result = true; el.close(); } } finally { submit.disabled = false; }
      },
    }, h('h2', {}, title), body, h('div', { class: 'row' }, submit, button('لا، رجع', null, () => el.close())));
    const el = h('dialog', { onclose: () => { el.remove(); resolve(result); } }, form);
    document.body.append(el);
    el.showModal();
  });
}

const RTF = new Intl.RelativeTimeFormat('ar-MA', { numeric: 'auto' });
export function ago(date) {
  const min = Math.round((Date.parse(date) - Date.now()) / 60000);
  if (Number.isNaN(min)) return '';
  if (Math.abs(min) < 1) return 'دابا';
  if (Math.abs(min) < 60) return RTF.format(min, 'minute');
  if (Math.abs(min) < 1440) return RTF.format(Math.round(min / 60), 'hour');
  return RTF.format(Math.round(min / 1440), 'day');
}

// كل القيم مكتوبة حدا الخط، يعني ماكاين لاش جدول آخر
export function bars(rows) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return h('div', { class: 'bars' }, rows.map((r) => [
    r.href ? h('a', { class: 'name', href: r.href, title: r.name }, r.name) : h('span', { class: 'name', title: r.name }, r.name),
    h('div', { class: 'track' }, r.n > 0 && h('div', { class: 'bar', style: { width: `calc((100% - 40px) * ${r.n / max})` } }), h('span', { class: 'n' }, r.n)),
  ]));
}

export function columns(rows, unit) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const top = rows.findIndex((r) => r.n === max);
  return h('div', {},
    h('div', { class: 'cols' }, rows.map((r, i) => h('div', { class: 'col', tabindex: 0, 'aria-label': `${r.name}: ${r.n} ${unit}` },
      h('span', { class: 'tip' }, `${r.name}: ${r.n} ${unit}`),
      i === top && h('span', { class: 'cap' }, r.n),
      h('i', { style: { height: `${(r.n / max) * 84}%` } })))),
    h('div', { class: 'axis' }, h('span', {}, rows[0].name), h('span', {}, rows.at(-1).name)));
}

// كنصغرو التصويرة فالمتصفح. canvas كيحيد المعلومات المخبية (بحال بلاصة التصوير)
export async function toJpeg(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('ماقدرتش نقرا هاد التصويرة. جرب JPG ولا PNG.'); }
  const scale = Math.min(1, 1200 / bitmap.width);
  const canvas = h('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}
