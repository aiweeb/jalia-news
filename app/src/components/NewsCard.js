// بطاقات الأخبار بستايل Google News: بطاقة كبيرة لأول خبر، وسطور صغيرة للباقي
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { CATEGORIES, COUNTRIES, STATUS, catColors } from '../lib/constants';
import { row } from '../lib/dir';
import { timeAgo, useNews } from '../lib/news';
import { useAppTheme } from '../lib/theme';
import Cover from './Cover';
import { Icon, IconButton, Txt } from './ui';

const open = (item) => router.push({ pathname: '/article/[id]', params: { id: item.id } });

function Meta({ item }) {
  const { c } = useAppTheme();
  const flags = item.countries.map((k) => COUNTRIES[k]?.flag).filter(Boolean).join(' ');
  return (
    <View style={styles.metaRow}>
      {item.status === 'official' ? <Icon name="verified" size={14} color={c.success} /> : null}
      <Txt size={12} color={c.faint} lh={1.3}>
        {[flags, timeAgo(item.date), item.videoId ? 'فيديو' : null].filter(Boolean).join('  ·  ')}
      </Txt>
    </View>
  );
}

function CategoryLabel({ item }) {
  const { dark } = useAppTheme();
  const cat = CATEGORIES[item.category] || CATEGORIES.other;
  return <Txt size={12} weight="bold" lh={1.3} color={dark ? catColors(item.category, true).fg : catColors(item.category, false).fg}>{cat.name}</Txt>;
}

function SaveButton({ item }) {
  const { c } = useAppTheme();
  const { saved, toggleSaved } = useNews();
  const isSaved = Boolean(saved[item.id]);
  return (
    <IconButton
      name={isSaved ? 'bookmark' : 'bookmark-border'}
      color={isSaved ? c.primary : c.faint}
      size={22}
      label={isSaved ? 'حيد من المحفوظة' : 'حفظ'}
      onPress={() => toggleSaved(item)}
    />
  );
}

export function HeroCard({ item }) {
  const { c } = useAppTheme();
  return (
    <Pressable onPress={() => open(item)} style={({ pressed }) => [styles.hero, pressed && { opacity: 0.9 }]}>
      <Cover item={item} style={styles.heroImage} iconSize={64} radius={16} />
      <View style={styles.heroBody}>
        <CategoryLabel item={item} />
        <Txt size={20} weight="bold" lh={1.5} scalable>{item.title}</Txt>
        {item.summary ? <Txt size={14} color={c.muted} numberOfLines={2} scalable>{item.summary}</Txt> : null}
        <View style={styles.footer}>
          <Meta item={item} />
          <SaveButton item={item} />
        </View>
      </View>
    </Pressable>
  );
}

export function CompactCard({ item }) {
  const status = STATUS[item.status];
  return (
    <Pressable
      onPress={() => open(item)}
      accessibilityHint={status?.label}
      style={({ pressed }) => [styles.compact, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.compactText}>
        <CategoryLabel item={item} />
        <Txt size={16} weight="medium" lh={1.5} numberOfLines={3} scalable>{item.title}</Txt>
        <View style={styles.footer}>
          <Meta item={item} />
          <SaveButton item={item} />
        </View>
      </View>
      <Cover item={item} style={styles.thumb} iconSize={36} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  heroImage: { width: '100%', aspectRatio: 16 / 9 },
  heroBody: { paddingTop: 12, gap: 4 },
  compact: { flexDirection: row, gap: 16, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'flex-start' },
  compactText: { flex: 1, gap: 2 },
  thumb: { width: 96, height: 96, marginTop: 4 },
  footer: { flexDirection: row, alignItems: 'center', justifyContent: 'space-between' },
  metaRow: { flexDirection: row, alignItems: 'center', gap: 4, flexShrink: 1 },
});
