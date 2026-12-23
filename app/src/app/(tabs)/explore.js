import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { CompactCard } from '../../components/NewsCard';
import { AppBar, Divider, EmptyState, SectionTitle, Txt } from '../../components/ui';
import { COUNTRIES, catColors } from '../../lib/constants';
import { row, rtlText } from '../../lib/dir';
import { useNews } from '../../lib/news';
import { fonts, useAppTheme } from '../../lib/theme';

const norm = (s) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

export default function Explore() {
  const { c, dark } = useAppTheme();
  const { items, categories } = useNews();
  const [q, setQ] = useState('');

  const results = useMemo(() => {
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return items.filter((it) => {
      const hay = norm([it.title, it.summary, ...it.sections.flatMap((s) => [...s.paragraphs, ...s.bullets])].join(' '));
      return words.every((w) => hay.includes(w));
    });
  }, [q, items]);

  const count = (fn) => items.filter(fn).length;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar large title="استكشف" />
      <View style={[styles.search, { backgroundColor: c.surface }]}>
        <MaterialIcons name="search" size={24} color={c.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="قلب على خبر، بحال: بطاقة الإقامة"
          placeholderTextColor={c.faint}
          style={[styles.input, rtlText, { color: c.text, fontFamily: fonts.regular }]}
          returnKeyType="search"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} hitSlop={12} accessibilityLabel="مسح">
            <MaterialIcons name="close" size={22} color={c.muted} />
          </Pressable>
        ) : null}
      </View>

      {results ? (
        <FlatList
          data={results}
          keyExtractor={(it) => it.id}
          renderItem={({ item }) => <CompactCard item={item} />}
          ItemSeparatorComponent={Divider}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title="مالقينا والو" text="جرب كلمة أخرى ولا كتب بطريقة مختلفة." />}
        />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          <SectionTitle>المواضيع</SectionTitle>
          <View style={styles.grid}>
            {categories.map((cat) => {
              const { key } = cat;
              const col = catColors(cat, dark);
              const n = count((it) => it.category === key);
              return (
                <Pressable
                  key={key}
                  onPress={() => router.push({ pathname: '/topic', params: { category: key } })}
                  style={({ pressed }) => [styles.tile, { backgroundColor: col.bg, opacity: pressed ? 0.85 : 1 }]}
                >
                  <MaterialIcons name={cat.icon} size={28} color={col.fg} />
                  <Txt size={15} weight="bold" color={col.fg} lh={1.35}>{cat.name}</Txt>
                  <Txt size={12} color={col.fg} lh={1.3} style={{ opacity: 0.8 }}>{n ? `${n} خبر` : 'حتى خبر دابا'}</Txt>
                </Pressable>
              );
            })}
          </View>

          <SectionTitle>البلدان</SectionTitle>
          {Object.entries(COUNTRIES).map(([key, ct], i) => (
            <View key={key}>
              {i ? <Divider /> : null}
              <Pressable
                onPress={() => router.push({ pathname: '/topic', params: { country: key } })}
                style={({ pressed }) => [styles.countryRow, pressed && { backgroundColor: c.surface }]}
              >
                <Txt size={22} lh={1.2}>{ct.flag}</Txt>
                <Txt size={16} weight="medium" style={{ flex: 1 }}>{ct.name}</Txt>
                <Txt size={13} color={c.faint}>{count((it) => it.countries.includes(key))}</Txt>
                <MaterialIcons name="chevron-left" size={24} color={c.faint} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: row, alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, height: 56, borderRadius: 28, paddingHorizontal: 16 },
  input: { flex: 1, fontSize: 16, height: 56, outlineStyle: 'none' },
  grid: { flexDirection: row, flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  tile: { width: '47%', flexGrow: 1, minHeight: 112, borderRadius: 16, padding: 16, gap: 4 },
  countryRow: { flexDirection: row, alignItems: 'center', gap: 16, paddingHorizontal: 16, minHeight: 56 },
});
