import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useAppTheme } from '../../lib/theme';

const tab = (title, icon, iconActive) => ({
  title,
  tabBarIcon: ({ color, focused }) => <MaterialIcons name={focused ? iconActive : icon} size={24} color={color} />,
});

export default function TabLayout() {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.onPrimaryContainer,
        tabBarInactiveTintColor: c.muted,
        tabBarActiveBackgroundColor: 'transparent',
        tabBarStyle: { backgroundColor: c.surface, borderTopWidth: 0, elevation: 0, height: 72 + insets.bottom, paddingTop: 8 },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={tab('الرئيسية', 'home', 'home')} />
      <Tabs.Screen name="explore" options={tab('استكشف', 'explore', 'explore')} />
      <Tabs.Screen name="saved" options={tab('المحفوظة', 'bookmark-border', 'bookmark')} />
      <Tabs.Screen name="settings" options={tab('الإعدادات', 'settings', 'settings')} />
    </Tabs>
  );
}
