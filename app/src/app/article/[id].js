import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import Cover from '../../components/Cover';
import { EmptyState, IconButton, Txt } from '../../components/ui';
import { CATEGORIES, COUNTRIES, FONT_STEPS, LANGS, STATUS, catColors } from '../../lib/constants';
import { row } from '../../lib/dir';
import { readingMinutes, useNews } from '../../lib/news';
import { useSettings } from '../../lib/settings';
import { useAppTheme } from '../../lib/theme';

function Video({ id }) {
  const src = `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`;
  if (Platform.OS === 'web') {
    return <iframe title="video" src={src} style={{ width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: 16 }} allowFullScreen />;
  }
  return (
    <View style={styles.video}>
      <WebView source={{ uri: src }} allowsFullscreenVideo allowsInlineMediaPlayback mediaPlaybackRequiresUserAction />
    </View>
  );
}

// زر صغير تحت العنوان (أيقونة + كلمة)
function Action({ icon, label, onPress, active }) {
  const { c } = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={styles.action}>
      {({ pressed }) => (
        <>
          <View style={[styles.actionIcon, { backgroundColor: active ? c.primaryContainer : pressed ? c.surfaceHigh : c.surface }]}>
            <MaterialIcons name={icon} size={22} color={active ? c.onPrimaryContainer : c.text} />
          </View>
          <Txt size={12} weight="medium" lh={1.3} color={c.muted} style={{ textAlign: 'center' }}>{label}</Txt>
        </>
      )}
    </Pressable>
  );
}

export default function ArticleScreen() {
  const { id } = useLocalSearchParams();
  const { c, dark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { getById, saved, toggleSaved } = useNews();
  const { settings, update } = useSettings();
  const item = getById(String(id));
  const [lang, setLang] = useState(null);       // null = العربية
  const [langPicker, setLangPicker] = useState(false);
  const [fontPanel, setFontPanel] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!item) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
        <IconButton name="arrow-forward" onPress={back} label="رجوع" color={c.text} />
        <EmptyState icon="newspaper" title="هاد الخبر مابقاش موجود" action="رجع للرئيسية" onAction={() => router.replace('/')} />
      </View>
    );
  }

  const tr = lang ? item.translations?.[lang] : null;
  const content = tr || item;
  const ltr = Boolean(tr);
  const available = Object.keys(item.translations || {}).filter((l) => LANGS[l]);
  const cat = CATEGORIES[item.category] || CATEGORIES.other;
  const col = catColors(item.category, dark);
  const status = STATUS[item.status];
  const isSaved = Boolean(saved[item.id]);
  const date = new Date(item.date).toLocaleDateString('ar-MA', { day: 'numeric', month: 'long', year: 'numeric' });

  const shareText = `${content.title}\n\n${content.summary}\n\n📱 أخبار الجالية`;
  const share = () => Share.share({ message: shareText }).catch(() => {});
  const whatsapp = () => Linking.openURL(`whatsapp://send?text=${encodeURIComponent(shareText)}`).catch(share);

  const onTranslate = () => {
    if (lang) { setLang(null); return; }
    if (settings.translateLang && available.includes(settings.translateLang)) setLang(settings.translateLang);
    else setLangPicker(true);
  };

  const step = settings.fontStep;
  const setStep = (s) => update({ fontStep: Math.max(0, Math.min(FONT_STEPS.length - 1, s)) });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* الشريط الفوقاني */}
      <View style={[styles.topBar, { paddingTop: insets.top, backgroundColor: c.bg }]}>
        <IconButton name="arrow-forward" onPress={back} label="رجوع" color={c.text} />
        <View style={{ flex: 1 }} />
        <IconButton
          name={isSaved ? 'bookmark' : 'bookmark-border'}
          color={isSaved ? c.primary : c.text}
          label={isSaved ? 'حيد من المحفوظة' : 'حفظ'}
          onPress={() => toggleSaved(item)}
        />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View style={styles.pad}>
          <View style={styles.tags}>
            <View style={[styles.tag, { backgroundColor: col.bg }]}>
              <MaterialIcons name={cat.icon} size={16} color={col.fg} />
              <Txt size={12} weight="bold" color={col.fg} lh={1.3}>{cat.name}</Txt>
            </View>
            {status ? (
              <View style={[styles.tag, { backgroundColor: c.surface }]}>
                <MaterialIcons name={status.icon} size={16} color={item.status === 'official' ? c.success : c.warning} />
                <Txt size={12} weight="medium" color={c.muted} lh={1.3}>{status.label}</Txt>
              </View>
            ) : null}
          </View>

          <Txt size={26} weight="bold" lh={1.45} scalable ltr={ltr}>{content.title}</Txt>
          <Txt size={13} color={c.faint}>
            {[item.countries.map((k) => `${COUNTRIES[k]?.flag} ${COUNTRIES[k]?.name}`).join('، '), date, `${readingMinutes(content)} دقايق د القراءة`].join('  ·  ')}
          </Txt>

          {/* أزرار المشاركة والتحكم: تحت العنوان مباشرة */}
          <View style={[styles.actions, { borderColor: c.divider }]}>
            <Action icon="share" label="مشاركة" onPress={share} />
            <Action icon="chat" label="واتساب" onPress={whatsapp} />
            <Action icon="format-size" label="حجم الخط" onPress={() => setFontPanel((v) => !v)} active={fontPanel} />
            {available.length ? <Action icon="translate" label={lang ? 'العربية' : 'ترجمة'} onPress={onTranslate} active={Boolean(lang)} /> : null}
          </View>

          {fontPanel ? (
            <View style={[styles.fontPanel, { backgroundColor: c.surface }]}>
              <IconButton name="text-decrease" label="صغّر الخط" color={c.text} onPress={() => setStep(step - 1)} />
              <View style={styles.dots}>
                {FONT_STEPS.map((_, i) => (
                  <Pressable key={i} onPress={() => setStep(i)} hitSlop={8}
                    style={[styles.dot, { backgroundColor: i <= step ? c.primary : c.outline, width: 8 + i * 3, height: 8 + i * 3 }]} />
                ))}
              </View>
              <IconButton name="text-increase" label="كبّر الخط" color={c.text} onPress={() => setStep(step + 1)} />
            </View>
          ) : null}

          {lang ? (
            <Pressable onPress={() => setLangPicker(true)} style={[styles.banner, { backgroundColor: c.primaryContainer }]}>
              <MaterialIcons name="translate" size={18} color={c.onPrimaryContainer} />
              <Txt size={13} weight="medium" color={c.onPrimaryContainer} lh={1.3} style={{ flex: 1 }}>
                مترجم لـ{LANGS[lang].ar}. ضغط هنا باش تبدل اللغة.
              </Txt>
            </Pressable>
          ) : null}
        </View>

        <Cover item={item} style={styles.hero} iconSize={72} radius={0} />

        <View style={styles.pad}>
          {content.summary ? (
            <Txt size={18} weight="medium" lh={1.7} scalable ltr={ltr} style={styles.summary}>{content.summary}</Txt>
          ) : null}

          {item.videoId ? <Video id={item.videoId} /> : null}

          {content.sections.map((s, i) => (
            <View key={i} style={styles.section}>
              {s.heading ? <Txt size={20} weight="bold" lh={1.5} scalable ltr={ltr}>{s.heading}</Txt> : null}
              {s.paragraphs.map((p, j) => <Txt key={`p${j}`} size={17} lh={1.85} scalable ltr={ltr}>{p}</Txt>)}
              {s.bullets.map((b, j) => (
                <View key={`b${j}`} style={[styles.bullet, { flexDirection: ltr ? (row === 'row' ? 'row-reverse' : 'row') : row }]}>
                  <View style={[styles.bulletDot, { backgroundColor: c.primary }]} />
                  <Txt size={17} lh={1.8} scalable ltr={ltr} style={{ flex: 1 }}>{b}</Txt>
                </View>
              ))}
            </View>
          ))}

          {item.officialUrl ? (
            <Pressable
              onPress={() => WebBrowser.openBrowserAsync(item.officialUrl)}
              style={({ pressed }) => [styles.official, { borderColor: c.outline, backgroundColor: pressed ? c.surface : 'transparent' }]}
            >
              <MaterialIcons name="verified" size={22} color={c.success} />
              <Txt size={15} weight="medium" style={{ flex: 1 }} lh={1.4}>الرابط الرسمي</Txt>
              <MaterialIcons name="open-in-new" size={20} color={c.muted} />
            </Pressable>
          ) : null}

          <View style={[styles.note, { backgroundColor: c.surface }]}>
            <MaterialIcons name="info-outline" size={18} color={c.muted} />
            <Txt size={12} color={c.muted} lh={1.6} style={{ flex: 1 }}>
              هاد المقال مكتوب بمساعدة الذكاء الاصطناعي انطلاقا من مصادر رسمية وإعلامية. قبل أي إجراء إداري، تأكد من الإدارة المعنية ولا القنصلية.
            </Txt>
          </View>
        </View>
      </ScrollView>

      {/* اختيار لغة الترجمة */}
      <Modal visible={langPicker} transparent animationType="fade" onRequestClose={() => setLangPicker(false)}>
        <Pressable style={styles.scrim} onPress={() => setLangPicker(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 16 }]}>
            <View style={[styles.handle, { backgroundColor: c.outline }]} />
            <Txt size={18} weight="bold" style={{ paddingHorizontal: 24, paddingBottom: 8 }}>ترجم المقال لـ</Txt>
            {[null, ...available].map((l) => (
              <Pressable
                key={l || 'ar'}
                onPress={() => { setLang(l); setLangPicker(false); if (l) update({ translateLang: l }); }}
                style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: c.surfaceHigh }]}
              >
                <Txt size={16} weight={lang === l ? 'bold' : 'regular'} style={{ flex: 1 }}>
                  {l ? `${LANGS[l].name}  ·  ${LANGS[l].ar}` : 'العربية (النص الأصلي)'}
                </Txt>
                {lang === l ? <MaterialIcons name="check" size={22} color={c.primary} /> : null}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: row, alignItems: 'center', paddingHorizontal: 4, minHeight: 56 },
  pad: { paddingHorizontal: 16, gap: 10 },
  tags: { flexDirection: row, flexWrap: 'wrap', gap: 8, paddingTop: 4 },
  tag: { flexDirection: row, alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 8 },
  actions: { flexDirection: row, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, marginTop: 4 },
  action: { flex: 1, alignItems: 'center', gap: 4 },
  actionIcon: { width: 48, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fontPanel: { flexDirection: row, alignItems: 'center', justifyContent: 'space-between', borderRadius: 28, paddingHorizontal: 4 },
  dots: { flexDirection: row, alignItems: 'center', gap: 12 },
  dot: { borderRadius: 10 },
  banner: { flexDirection: row, alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  hero: { width: '100%', aspectRatio: 16 / 9, marginVertical: 12 },
  summary: { paddingBottom: 4 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden' },
  section: { gap: 8, marginTop: 12 },
  bullet: { gap: 12, alignItems: 'flex-start' },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 13 },
  official: { flexDirection: row, alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 56, marginTop: 20 },
  note: { flexDirection: row, gap: 10, borderRadius: 12, padding: 12, marginTop: 12 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12 },
  handle: { width: 32, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  sheetRow: { flexDirection: row, alignItems: 'center', paddingHorizontal: 24, minHeight: 56 },
});
