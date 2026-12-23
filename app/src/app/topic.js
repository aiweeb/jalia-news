import { router, useLocalSearchParams } from 'expo-router';
import { FlatList, View } from 'react-native';
import { CompactCard, HeroCard } from '../components/NewsCard';
import { AppBar, Divider, EmptyState } from '../components/ui';
import { COUNTRIES } from '../lib/constants';
import { useNews } from '../lib/news';
import { useAppTheme } from '../lib/theme';

export default function Topic() {
  const { c } = useAppTheme();
  const { items, getCategory } = useNews();
  const { category, country } = useLocalSearchParams();
  const list = items.filter((it) => (category ? it.category === category : it.countries.includes(country)));
  const title = category ? getCategory(category).name : `${COUNTRIES[country]?.flag} ${COUNTRIES[country]?.name}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar title={title} subtitle={`${list.length} خبر`} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <FlatList
        data={list}
        keyExtractor={(it) => it.id}
        renderItem={({ item, index }) => (index === 0 ? <HeroCard item={item} /> : <CompactCard item={item} />)}
        ItemSeparatorComponent={Divider}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={<EmptyState icon="newspaper" title="ماكاين حتى خبر هنا دابا" text="غادي نزيدو الأخبار ملي يكون شي جديد." />}
      />
    </View>
  );
}
