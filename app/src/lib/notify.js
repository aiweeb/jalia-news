// الإشعارات: التطبيق كيشيك الأخبار فالخلفية (تقريبا كل ساعة، حسب النظام)
// وكيبين إشعار محلي إلا لقا خبر جديد كيهمك. ماكنحتاجوش سيرفر.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { fetchNews } from './news';
import { readStoredSettings } from './settings';

const TASK = 'check-news';
const SEEN_KEY = 'notified-ids-v1';
const CHANNEL = 'news';

export const notificationsSupported = Platform.OS !== 'web';

if (notificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });

  TaskManager.defineTask(TASK, async () => {
    try {
      await checkForNewNews();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

async function readSeen() {
  try { return JSON.parse(await AsyncStorage.getItem(SEEN_KEY)); } catch { return null; }
}

// كنسجلو الأخبار اللي شافهم المستخدم باش مانعاودوش نبعتو عليهم إشعار
export async function markSeen(items) {
  const seen = (await readSeen()) || [];
  const ids = [...new Set([...items.map((i) => i.id), ...seen])].slice(0, 500);
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(ids)).catch(() => {});
}

export async function checkForNewNews() {
  const settings = await readStoredSettings();
  if (!settings.notifications) return;
  const items = await fetchNews();
  const seen = await readSeen();
  if (!seen) { await markSeen(items); return; } // أول مرة: غير كنسجلو

  const fresh = items.filter((it) =>
    !seen.includes(it.id)
    && Date.now() - Date.parse(it.date) < 2 * 86400000
    && (!settings.notifyImportantOnly || it.priority >= 3)
    && (!settings.countries.length || it.countries.some((k) => settings.countries.includes(k) || k === 'MA' || k === 'EU')));

  for (const it of fresh.slice(0, 3)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: it.title, body: it.summary, data: { id: it.id } },
      trigger: null,
    });
  }
  await markSeen(items);
}

export async function enableNotifications() {
  if (!notificationsSupported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'أخبار جديدة',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return false;
  try {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
  } catch { /* مثلا فـ Expo Go القديم */ }
  return true;
}

export async function disableNotifications() {
  if (!notificationsSupported) return;
  try { await BackgroundTask.unregisterTaskAsync(TASK); } catch { /* */ }
}
