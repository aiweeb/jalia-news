// خاص يكونو متطابقين مع collector/lib/prompts.mjs و docs/admin/constants.js
export const COUNTRIES = {
  ES: { name: 'إسبانيا', flag: '🇪🇸' },
  FR: { name: 'فرنسا', flag: '🇫🇷' },
  IT: { name: 'إيطاليا', flag: '🇮🇹' },
  BE: { name: 'بلجيكا', flag: '🇧🇪' },
  NL: { name: 'هولندا', flag: '🇳🇱' },
  DE: { name: 'ألمانيا', flag: '🇩🇪' },
  CA: { name: 'كندا', flag: '🇨🇦' },
  US: { name: 'أمريكا', flag: '🇺🇸' },
  EU: { name: 'أوروبا', flag: '🇪🇺' },
  MA: { name: 'المغرب', flag: '🇲🇦' },
};
export const HOST_COUNTRIES = ['ES', 'FR', 'IT', 'BE', 'NL', 'DE', 'CA', 'US'];

// الفئات كيجيو من news.json (كيتبدلو من لوحة التحكم). هادو غير لأول مرة، قبل ما يوصل الإنترنت.
// light/dark: لون فاتح للخلفية ولون غامق للأيقونة (Material 3 tonal)
export const DEFAULT_CATEGORIES = {
  residence: { name: 'الإقامة والتسوية', icon: 'badge', hue: ['#C4EED0', '#0F5223', '#0F5223', '#C4EED0'] },
  nationality: { name: 'الجنسية', icon: 'how-to-reg', hue: ['#D3E3FD', '#0842A0', '#0842A0', '#D3E3FD'] },
  work: { name: 'العمل والحقوق', icon: 'work', hue: ['#FFDCC1', '#6E3900', '#6E3900', '#FFDCC1'] },
  tax: { name: 'الضرائب والمساعدات', icon: 'account-balance-wallet', hue: ['#EADDFF', '#4F378B', '#4F378B', '#EADDFF'] },
  family: { name: 'التعليم والأسرة', icon: 'family-restroom', hue: ['#FFD8E4', '#8C1D4D', '#7D2950', '#FFD8E4'] },
  reunification: { name: 'لمّ الشمل', icon: 'people', hue: ['#C2E8FF', '#004D67', '#004D67', '#C2E8FF'] },
  borders: { name: 'الحدود والتأشيرات', icon: 'flight', hue: ['#FFDAD6', '#8C1D18', '#8C1D18', '#FFDAD6'] },
  consular: { name: 'الخدمات القنصلية', icon: 'account-balance', hue: ['#E9E1D9', '#4E4539', '#4E4539', '#E9E1D9'] },
  eulaw: { name: 'قوانين أوروبا', icon: 'balance', hue: ['#D6E3FF', '#1B3F8F', '#24427F', '#D6E3FF'] },
  social: { name: 'قضايا اجتماعية', icon: 'diversity-3', hue: ['#FBE3A6', '#594400', '#594400', '#FBE3A6'] },
  other: { name: 'قرارات أخرى', icon: 'gavel', hue: ['#E1E3E1', '#444746', '#444746', '#E1E3E1'] },
};
export const catColors = (cat, dark) => {
  const [bg, fg, bgDark, fgDark] = cat.hue;
  return dark ? { bg: bgDark, fg: fgDark } : { bg, fg };
};

export const STATUS = {
  official: { label: 'رسمي', icon: 'verified' },
  proposal: { label: 'مشروع، مازال ماتطبقش', icon: 'pending' },
  media_only: { label: 'مازال ماتأكدش رسميا', icon: 'info-outline' },
};

export const LANGS = {
  fr: { name: 'Français', ar: 'الفرنسية' },
  es: { name: 'Español', ar: 'الإسبانية' },
  it: { name: 'Italiano', ar: 'الإيطالية' },
  nl: { name: 'Nederlands', ar: 'الهولندية' },
  de: { name: 'Deutsch', ar: 'الألمانية' },
  en: { name: 'English', ar: 'الإنجليزية' },
};

export const FONT_STEPS = [0.85, 1, 1.15, 1.3, 1.45];
