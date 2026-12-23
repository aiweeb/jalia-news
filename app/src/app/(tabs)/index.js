import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { CompactCard, HeroCard } from '../../components/NewsCard';
import { AppBar, ChipRow, Divider, EmptyState, IconButton } from '../../components/ui';
import { COUNTRIES, HOST_COUNTRIES } from '../../lib/constants';
import { useNews } from '../../lib/news';
import { markSeen, notificationsSupported } from '../../lib/notify';
import { useSettings } from '../../lib/settings';
import { useAppTheme } from '../../lib/theme';

const today = () => new Date().toLocaleDateString('ar-MA', { weekday: 'long', day: 'numeric', month: 'long' });

export default function Home() {
  const { c } = useAppTheme();
  const { items, announcements, loading, refreshing, error, refresh } = useNews();
  const { settings } = useSettings();
  const mine = settings.countries;
  const [filter, setFilter] = useState(mine.length ? 'mine' : 'all');

  // الأخبار اللي شافهم المستخدم ماكنبعتوش عليهم إشعار
  useEffect(() => { if (notificationsSupported && items.length) markSeen(items, announcements); }, [items, announcements]);

  const options = useMemo(() => [
    ...(mine.length ? [{ key: 'mine', label: 'ليك' }] : []),
    { key: 'all', label: 'كلشي' },
    ...HOST_COUNTRIES.filter((k) => items.some((it) => it.countries.includes(k)))
      .map((k) => ({ key: k, label: `${COUNTRIES[k].flag} ${COUNTRIES[k].name}` })),
  ], [items, mine]);

  const shown = useMemo(() => {
    if (filter === 'all') return items;
    const set = filter === 'mine' ? mine : [filter];
    return items.filter((it) => it.countries.some((k) => set.includes(k) || (filter === 'mine' && (k === 'MA' || k === 'EU'))));
  }, [items, filter, mine]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar
        large
        title="أخبار الجالية"
        subtitle={today()}
        actions={<IconButton name="search" label="بحث" color={c.text} onPress={() => router.navigate('/explore')} />}
      />
      <ChipRow options={options} value={filter} onChange={setFilter} />

      {loading && !items.length ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} size="large" />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(it) => it.id}
          renderItem={({ item, index }) => (index === 0 ? <HeroCard item={item} /> : <CompactCard item={item} />)}
          ItemSeparatorComponent={Divider}
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[c.primary]} tintColor={c.primary} />}
          ListEmptyComponent={error && !items.length ? (
            <EmptyState icon="wifi-off" title="ماكاينش الإنترنت" text="تأكد من الاتصال ديالك وعاود جرب." action="عاود" onAction={refresh} />
          ) : (
            <EmptyState icon="newspaper" title="ماكاين حتى خبر هنا دابا" text="جرب بلد آخر ولا رجع من بعد. كنزيدو أخبار جديدة كل 3 ساعات." action="شوف كلشي" onAction={() => setFilter('all')} />
          )}
        />
      )}
    </View>
  );
}
