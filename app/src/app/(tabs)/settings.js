import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { AppBar, Chip, Divider, SectionTitle, Txt } from '../../components/ui';
import { CONTACT_EMAIL, PLAY_URL, PRIVACY_URL } from '../../lib/config';
import { COUNTRIES, FONT_STEPS, HOST_COUNTRIES, LANGS } from '../../lib/constants';
import { row } from '../../lib/dir';
import { useNews } from '../../lib/news';
import { disableNotifications, enableNotifications, notificationsSupported } from '../../lib/notify';
import { useSettings } from '../../lib/settings';
import { formatTime, sunTimes } from '../../lib/sun';
import { useAppTheme } from '../../lib/theme';

const THEME_OPTIONS = [
  { key: 'sunset', icon: 'brightness-6', label: 'تلقائي مع غروب الشمس', hint: 'كيولي داكن من الغروب حتى الشروق' },
  { key: 'system', icon: 'phone-android', label: 'بحال إعدادات التيليفون' },
  { key: 'light', icon: 'light-mode', label: 'ديما فاتح' },
  { key: 'dark', icon: 'dark-mode', label: 'ديما داكن' },
];

function Row({ icon, title, subtitle, right, onPress }) {
  const { c } = useAppTheme();
  const inner = (
    <>
      {icon ? <MaterialIcons name={icon} size={24} color={c.muted} /> : null}
      <View style={{ flex: 1 }}>
        <Txt size={16} lh={1.4}>{title}</Txt>
        {subtitle ? <Txt size={13} color={c.faint} lh={1.45}>{subtitle}</Txt> : null}
      </View>
      {right}
    </>
  );
  if (!onPress) return <View style={styles.row}>{inner}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surface }]}>
      {inner}
    </Pressable>
  );
}

function Radio({ selected }) {
  const { c } = useAppTheme();
  return (
    <View style={[styles.radio, { borderColor: selected ? c.primary : c.muted }]}>
      {selected ? <View style={[styles.radioDot, { backgroundColor: c.primary }]} /> : null}
    </View>
  );
}

export default function Settings() {
  const { c } = useAppTheme();
  const { settings, update } = useSettings();
  const { clearCache } = useNews();
  const [locBusy, setLocBusy] = useState(false);
  const [notifError, setNotifError] = useState(null);

  const sun = settings.location ? sunTimes(new Date(), settings.location.lat, settings.location.lng) : null;

  const useMyLocation = async () => {
    setLocBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }));
      // كنقربو الموقع (حوالي 10 كلم) حيت ماكنحتاجوش أكثر
      if (pos) update({ location: { lat: Math.round(pos.coords.latitude * 10) / 10, lng: Math.round(pos.coords.longitude * 10) / 10 } });
    } catch { /* */ } finally {
      setLocBusy(false);
    }
  };

  const toggleNotifications = async (on) => {
    setNotifError(null);
    if (on) {
      const ok = await enableNotifications();
      if (!ok) { setNotifError('خاصك تسمح بالإشعارات من إعدادات التيليفون.'); return; }
    } else {
      await disableNotifications();
    }
    update({ notifications: on });
  };

  const toggleCountry = (k) => update((s) => ({
    countries: s.countries.includes(k) ? s.countries.filter((x) => x !== k) : [...s.countries, k],
  }));

  const confirmClear = () => {
    const run = () => clearCache();
    if (Platform.OS === 'web') { run(); return; }
    Alert.alert('مسح الذاكرة المؤقتة', 'غادي نعاودو نجيبو الأخبار من جديد. الأخبار المحفوظة كتبقى.', [
      { text: 'لا', style: 'cancel' }, { text: 'مسح', onPress: run },
    ]);
  };

  const switchColors = { false: c.outline, true: c.primary };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar large title="الإعدادات" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>

        <SectionTitle>المظهر</SectionTitle>
        {THEME_OPTIONS.map((o) => (
          <Row key={o.key} icon={o.icon} title={o.label} subtitle={o.hint}
            onPress={() => { update({ themeMode: o.key }); if (o.key === 'sunset' && !settings.location && Platform.OS !== 'web') useMyLocation(); }}
            right={<Radio selected={settings.themeMode === o.key} />} />
        ))}
        {settings.themeMode === 'sunset' ? (
          <Row
            icon="location-on"
            title={sun ? `الغروب اليوم ${formatTime(sun.sunset)}، والشروق ${formatTime(sun.sunrise)}` : 'بلا موقع: الوضع الداكن من 19:00 حتى 07:00'}
            subtitle={sun ? 'محسوب حسب المدينة ديالك تقريبا' : 'سمح بالموقع التقريبي باش نحسبو الغروب فمدينتك'}
            onPress={Platform.OS === 'web' ? undefined : useMyLocation}
            right={!sun && Platform.OS !== 'web' ? <Txt size={14} weight="medium" color={c.primary}>{locBusy ? '...' : 'سمح'}</Txt> : null}
          />
        ) : null}

        <Divider />
        <SectionTitle>حجم الخط</SectionTitle>
        <View style={styles.fontRow}>
          <Txt size={14} color={c.muted}>أ</Txt>
          <View style={styles.steps}>
            {FONT_STEPS.map((_, i) => (
              <Pressable key={i} onPress={() => update({ fontStep: i })} hitSlop={10} accessibilityLabel={`حجم ${i + 1}`}
                style={[styles.step, { backgroundColor: i <= settings.fontStep ? c.primary : c.outline }]} />
            ))}
          </View>
          <Txt size={24} color={c.muted} lh={1.2}>أ</Txt>
        </View>
        <Txt size={16} scalable style={styles.preview} color={c.muted}>هكا غادي يبان النص ديال الأخبار.</Txt>

        <Divider />
        <SectionTitle>البلدان اللي كتهمني</SectionTitle>
        <Txt size={13} color={c.faint} style={styles.help}>كتبان ليك فـ "ليك" فالرئيسية، والإشعارات كتجيك غير عليهم.</Txt>
        <View style={styles.chips}>
          {HOST_COUNTRIES.map((k) => (
            <Chip key={k} label={`${COUNTRIES[k].flag} ${COUNTRIES[k].name}`} selected={settings.countries.includes(k)} onPress={() => toggleCountry(k)} />
          ))}
        </View>

        <Divider />
        <SectionTitle>الترجمة</SectionTitle>
        <Txt size={13} color={c.faint} style={styles.help}>اللغة اللي كتتحل ملي تضغط على "ترجمة" فالمقال.</Txt>
        <View style={styles.chips}>
          <Chip label="نختار كل مرة" selected={!settings.translateLang} onPress={() => update({ translateLang: null })} />
          {Object.entries(LANGS).map(([k, l]) => (
            <Chip key={k} label={l.name} selected={settings.translateLang === k} onPress={() => update({ translateLang: k })} />
          ))}
        </View>

        <Divider />
        <SectionTitle>الإشعارات</SectionTitle>
        <Row
          icon="notifications"
          title="إشعارات الأخبار الجديدة"
          subtitle={!notificationsSupported ? 'كتخدم غير فالتيليفون' : notifError || 'كنشيكو الأخبار تقريبا كل ساعة'}
          right={<Switch value={settings.notifications} disabled={!notificationsSupported} onValueChange={toggleNotifications}
            trackColor={switchColors} thumbColor={settings.notifications ? c.onPrimary : c.bg} />}
        />
        <Row
          icon="priority-high"
          title="غير الأخبار المهمة بزاف"
          subtitle="قوانين وقرارات رسمية جديدة فقط"
          right={<Switch value={settings.notifyImportantOnly} disabled={!settings.notifications} onValueChange={(v) => update({ notifyImportantOnly: v })}
            trackColor={switchColors} thumbColor={settings.notifyImportantOnly ? c.onPrimary : c.bg} />}
        />

        <Divider />
        <SectionTitle>البيانات</SectionTitle>
        <Row icon="delete-outline" title="مسح الذاكرة المؤقتة" subtitle="إلا كانت الأخبار ماكتتحدثش مزيان" onPress={confirmClear} />

        <Divider />
        <SectionTitle>حول التطبيق</SectionTitle>
        <Row icon="share" title="شارك التطبيق مع العائلة والصحاب" onPress={() => Share.share({ message: `أخبار الجالية: القوانين والإجراءات اللي كتهم المغاربة فالخارج\n${PLAY_URL}` }).catch(() => {})} />
        <Row icon="star-rate" title="قيّم التطبيق" onPress={() => Linking.openURL(PLAY_URL).catch(() => {})} />
        <Row icon="mail-outline" title="تواصل معانا" subtitle={CONTACT_EMAIL} onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`).catch(() => {})} />
        <Row icon="privacy-tip" title="سياسة الخصوصية" onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
        <Row icon="info-outline" title="الإصدار" subtitle={Constants.expoConfig?.version || '1.0.0'} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: row, alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 10, minHeight: 56 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  fontRow: { flexDirection: row, alignItems: 'center', gap: 16, paddingHorizontal: 24, minHeight: 56 },
  steps: { flex: 1, flexDirection: row, alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 28, height: 8, borderRadius: 4 },
  preview: { paddingHorizontal: 24, paddingBottom: 12 },
  help: { paddingHorizontal: 16, paddingBottom: 8 },
  chips: { flexDirection: row, flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
});
