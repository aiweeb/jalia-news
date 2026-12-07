import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, useCallback, useContext, useEffect, useState } from 'react';

const KEY = 'settings-v1';

export const DEFAULT_SETTINGS = {
  themeMode: 'sunset',        // sunset | system | light | dark
  location: null,             // { lat, lng } لحساب الغروب (اختياري)
  fontStep: 1,                // index فـ FONT_STEPS
  translateLang: null,        // اللغة المفضلة للترجمة
  countries: [],              // البلدان اللي كيتبع (فارغة = كلشي)
  notifications: false,
  notifyImportantOnly: true,
};

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return createElement(Ctx.Provider, { value: { settings, update, ready } }, children);
}

export const useSettings = () => useContext(Ctx);

export async function readStoredSettings() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
