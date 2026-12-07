// اتجاه الكتابة من اليمين لليسار.
// فالتيليفون، التطبيق مفروض عليه RTL (forcesRTL فـ app.json)، وRN كيقلب row و textAlign بوحدو.
// فـ Expo Go ولا فالمتصفح ممكن يكون LTR، داكشي علاش كنحسبو الاتجاه هنا.
import { I18nManager, Platform } from 'react-native';

export const isRTL = Platform.OS !== 'web' && I18nManager.isRTL;

export const row = isRTL ? 'row' : 'row-reverse';
export const start = isRTL ? 'flex-start' : 'flex-end';
export const rtlText = { textAlign: isRTL ? 'left' : 'right', writingDirection: 'rtl' };
export const ltrText = { textAlign: isRTL ? 'right' : 'left', writingDirection: 'ltr' };
// القوائم الأفقية كتبدا من اليمين
export const invertHorizontal = !isRTL;
