import {
  NotoSansArabic_400Regular, NotoSansArabic_600SemiBold, NotoSansArabic_700Bold, useFonts,
} from '@expo-google-fonts/noto-sans-arabic';
import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NewsProvider } from '../lib/news';
import { notificationsSupported } from '../lib/notify'; // كيعرّف مهمة الخلفية
import { SettingsProvider, useSettings } from '../lib/settings';
import { useAppTheme } from '../lib/theme';

// ملي المستخدم كيضغط على إشعار، كنحلو الخبر
function useNotificationRouting() {
  useEffect(() => {
    if (!notificationsSupported) return undefined;
    const go = (response) => {
      const id = response?.notification?.request?.content?.data?.id;
      if (id) router.push({ pathname: '/article/[id]', params: { id: String(id) } });
    };
    Notifications.getLastNotificationResponseAsync().then(go).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, []);
}

function Shell({ fontsReady }) {
  const { ready } = useSettings();
  const { c, dark } = useAppTheme();
  useNotificationRouting();

  if (!fontsReady || !ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_left' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="article/[id]" />
        <Stack.Screen name="topic" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  const [fontsReady] = useFonts({ NotoSansArabic_400Regular, NotoSansArabic_600SemiBold, NotoSansArabic_700Bold });
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <NewsProvider>
          <Shell fontsReady={fontsReady} />
        </NewsProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
