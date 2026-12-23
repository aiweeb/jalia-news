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

// ملي المستخدم كيضغط على إشعار، كنحلو الخبر.
// كيترسم من بعد Stack، حيت طلب الصفحة قبل ما تكون الصفحات واجدة يقدر يضيع.
function NotificationRouter() {
  const response = Notifications.useLastNotificationResponse();
  const id = response?.notification?.request?.content?.data?.id;
  useEffect(() => {
    if (!id) return;
    Notifications.clearLastNotificationResponse(); // باش مايتعاودش يتحل نفس الخبر
    router.push({ pathname: '/article/[id]', params: { id: String(id) } });
  }, [id]);
  return null;
}

function Shell({ fontsReady }) {
  const { ready } = useSettings();
  const { c, dark } = useAppTheme();

  if (!fontsReady || !ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_left' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="article/[id]" />
        <Stack.Screen name="topic" />
      </Stack>
      {notificationsSupported && <NotificationRouter />}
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
