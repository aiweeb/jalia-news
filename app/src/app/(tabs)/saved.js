import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { CompactCard } from '../../components/NewsCard';
import { AppBar, Divider, EmptyState } from '../../components/ui';
import { useNews } from '../../lib/news';
import { useAppTheme } from '../../lib/theme';

export default function Saved() {
  const { c } = useAppTheme();
  const { saved } = useNews();
  const list = Object.values(saved).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <AppBar large title="المحفوظة" subtitle={list.length ? `${list.length} خبر محفوظ` : null} />
      <FlatList
        data={list}
        keyExtractor={(it) => it.id}
        renderItem={({ item }) => <CompactCard item={item} />}
        ItemSeparatorComponent={Divider}
        ListEmptyComponent={(
          <EmptyState
            icon="bookmark-border"
            title="ماعندك حتى خبر محفوظ"
            text="ضغط على علامة الحفظ فأي خبر باش ترجع ليه من بعد، حتى بلا إنترنت."
            action="شوف الأخبار"
            onAction={() => router.navigate('/')}
          />
        )}
      />
    </View>
  );
}
