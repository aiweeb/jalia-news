// صورة الخبر. إلا ماكانتش، كنبينو غلاف ملون حسب الموضوع
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { catColors } from '../lib/constants';
import { useNews } from '../lib/news';
import { useAppTheme } from '../lib/theme';

export default function Cover({ item, style, iconSize = 48, radius = 12 }) {
  const { dark } = useAppTheme();
  const [failed, setFailed] = useState(false);
  const cat = useNews().getCategory(item.category);
  const col = catColors(cat, dark);

  if (item.image && !failed) {
    return (
      <Image
        source={{ uri: item.image }}
        style={[{ borderRadius: radius, backgroundColor: col.bg }, style]}
        contentFit="cover"
        transition={200}
        cachePolicy="memory-disk"
        onError={() => setFailed(true)}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[styles.fallback, { borderRadius: radius, backgroundColor: col.bg }, style]}>
      <MaterialIcons name={cat.icon} size={iconSize} color={col.fg} style={{ opacity: 0.9 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
