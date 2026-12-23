import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NEWS_URL } from './config';
import { DEFAULT_CATEGORIES } from './constants';

const CACHE_KEY = 'news-cache-v2';
const SAVED_KEY = 'saved-v1';

const Ctx = createContext(null);

// مادام ما بدلتيش USERNAME (ماكاينش GitHub Pages)، كنقراو docs/news.json اللي فالبيسي (غير فوقت التطوير)
const USE_LOCAL = __DEV__ && NEWS_URL.includes('USERNAME');

export async function fetchNews() {
  let data;
  if (USE_LOCAL) {
    data = require('../../../docs/news.json');
  } else {
    const res = await fetch(`${NEWS_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(String(res.status));
    data = await res.json();
  }
  return {
    items: (data.items || []).filter((it) => Array.isArray(it.sections)),
    categories: readCategories(data.categories),
    announcements: (data.announcements || []).filter((a) => a?.id && a.title),
  };
}

// أي حاجة ناقصة ولا أيقونة ماكايناش فهاد النسخة ديال التطبيق ماخاصهاش توقفو
function readCategories(list) {
  const valid = (list || []).filter((c) => c?.key && c.name).map((c) => ({
    key: c.key,
    name: c.name,
    icon: c.icon in MaterialIcons.glyphMap ? c.icon : 'article',
    hue: c.hue?.length === 4 ? c.hue : DEFAULT_CATEGORIES.other.hue,
  }));
  return valid.length ? valid : null;
}

const DEFAULT_LIST = Object.entries(DEFAULT_CATEGORIES).map(([key, c]) => ({ key, ...c }));

export function NewsProvider({ children }) {
  const [items, setItems] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_LIST);
  const [saved, setSaved] = useState({}); // id -> المقال كامل (باش يبقى حتى إلا تحيد من الخادم)
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async (isRefresh) => {
    if (isRefresh) setRefreshing(true);
    try {
      const fresh = await fetchNews();
      setItems(fresh.items);
      setAnnouncements(fresh.announcements);
      if (fresh.categories) setCategories(fresh.categories);
      setError(null);
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(fresh)).catch(() => {});
    } catch {
      setError('offline');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      // كنبينو الأخبار المحفوظة فالذاكرة دغيا، ومن بعد كنجيبو الجديد
      try {
        const [cache, sv] = await Promise.all([AsyncStorage.getItem(CACHE_KEY), AsyncStorage.getItem(SAVED_KEY)]);
        if (cache) {
          const old = JSON.parse(cache);
          setItems(old.items);
          if (old.categories) setCategories(old.categories);
          setLoading(false);
        }
        if (sv) setSaved(JSON.parse(sv));
      } catch { /* */ }
      load(false);
    })();
  }, [load]);

  const toggleSaved = useCallback((item) => {
    setSaved((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = { ...item, savedAt: new Date().toISOString() };
      AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearCache = useCallback(async () => {
    await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
    setItems([]);
    setLoading(true);
    load(false);
  }, [load]);

  const value = useMemo(() => ({
    items, announcements, categories, saved, loading, refreshing, error,
    getCategory: (key) => categories.find((c) => c.key === key) || categories.find((c) => c.key === 'other') || categories[0],
    refresh: () => load(true),
    toggleSaved,
    clearCache,
    getById: (id) => items.find((it) => it.id === id) || saved[id] || null,
  }), [items, announcements, categories, saved, loading, refreshing, error, load, toggleSaved, clearCache]);

  return createElement(Ctx.Provider, { value }, children);
}

export const useNews = () => useContext(Ctx);

export function timeAgo(iso) {
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'دابا';
  if (min < 60) return `قبل ${min} دقيقة`;
  const h = Math.floor(min / 60);
  if (h < 24) return `قبل ${h} ساعة`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'البارح';
  if (d < 7) return `قبل ${d} أيام`;
  return new Date(iso).toLocaleDateString('ar-MA', { day: 'numeric', month: 'long' });
}

export function readingMinutes(item) {
  const words = [item.summary, ...item.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...s.bullets])]
    .join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(words / 180));
}
