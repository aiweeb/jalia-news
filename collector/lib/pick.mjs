// كيختار شنو يتكتب فكل دورة، باش بلد واحد (بحال كندا) مايغلبش على الباقي
const OUTSIDE_EUROPE = ['CA', 'US'];

// focus: الفئات اللي عندها بلاصة محجوزة. maxOutside: شحال من خبر من كندا/أمريكا فكل دورة
export function pickStories(stories, max, { focus = [], maxOutside = 1 } = {}) {
  const sorted = [...stories].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const picked = [];
  const outside = (s) => OUTSIDE_EUROPE.includes(s.items[0].country);
  const take = (s) => {
    if (!s || picked.includes(s) || picked.length >= max) return;
    if (outside(s) && picked.filter(outside).length >= maxOutside) return;
    picked.push(s);
  };
  for (const topic of focus) take(sorted.find((s) => s.topic === topic && !outside(s)));
  for (const s of sorted) if (!focus.includes(s.topic)) take(s);
  for (const s of sorted) take(s);
  return picked;
}
