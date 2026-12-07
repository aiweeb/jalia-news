import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { invertHorizontal, ltrText, row, rtlText } from '../lib/dir';
import { fonts, useAppTheme } from '../lib/theme';

export function Txt({ size = 16, weight = 'regular', color, lh = 1.55, scalable, ltr, style, ...p }) {
  const { c, scale } = useAppTheme();
  const fs = size * (scalable ? scale : 1);
  return (
    <Text
      {...p}
      style={[{ fontFamily: fonts[weight], fontSize: fs, lineHeight: Math.round(fs * lh), color: color || c.text },
        ltr ? ltrText : rtlText, style]}
    />
  );
}

export function Icon({ name, size = 24, color, style }) {
  const { c } = useAppTheme();
  return <MaterialIcons name={name} size={size} color={color || c.muted} style={style} />;
}

export function IconButton({ name, onPress, color, label, size = 24, active }) {
  const { c } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.iconBtn, (pressed || active) && { backgroundColor: c.surfaceHigh }]}
    >
      <MaterialIcons name={name} size={size} color={color || c.muted} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }) {
  const { c } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, {
        backgroundColor: selected ? c.primaryContainer : 'transparent',
        borderColor: selected ? c.primaryContainer : c.outline,
      }]}
    >
      {selected ? <MaterialIcons name="check" size={18} color={c.onPrimaryContainer} /> : icon ? <MaterialIcons name={icon} size={18} color={c.muted} /> : null}
      <Txt size={14} weight="medium" lh={1.3} color={selected ? c.onPrimaryContainer : c.muted}>{label}</Txt>
    </Pressable>
  );
}

// صف أزرار أفقي كيبدا من اليمين
export function ChipRow({ options, value, onChange }) {
  return (
    <FlatList
      horizontal
      inverted={invertHorizontal}
      style={styles.chipRow}
      data={options}
      keyExtractor={(o) => o.key}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRowContent}
      renderItem={({ item: o }) => (
        <Chip label={o.label} selected={o.key === value} onPress={() => onChange(o.key)} />
      )}
    />
  );
}

export function AppBar({ title, subtitle, onBack, actions, large }) {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.appBar, { paddingTop: insets.top + 4, backgroundColor: c.bg }]}>
      <View style={styles.appBarRow}>
        {onBack ? <IconButton name="arrow-forward" onPress={onBack} label="رجوع" color={c.text} /> : <View style={{ width: 4 }} />}
        <View style={{ flex: 1, paddingHorizontal: 4 }}>
          {title ? <Txt size={large ? 26 : 20} weight="bold" lh={1.35} numberOfLines={1}>{title}</Txt> : null}
          {subtitle ? <Txt size={13} color={c.faint} lh={1.3}>{subtitle}</Txt> : null}
        </View>
        <View style={styles.actions}>{actions}</View>
      </View>
    </View>
  );
}

export function Divider({ inset = 16 }) {
  const { c } = useAppTheme();
  return <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: c.divider, marginHorizontal: inset }} />;
}

export function EmptyState({ icon, title, text, action, onAction }) {
  const { c } = useAppTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.surface }]}>
        <MaterialIcons name={icon} size={40} color={c.primary} />
      </View>
      <Txt size={18} weight="bold" style={styles.center}>{title}</Txt>
      {text ? <Txt size={14} color={c.muted} style={styles.center}>{text}</Txt> : null}
      {action ? (
        <Pressable onPress={onAction} style={[styles.filledBtn, { backgroundColor: c.primary }]}>
          <Txt size={14} weight="medium" color={c.onPrimary} lh={1.3}>{action}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

export function SectionTitle({ children }) {
  const { c } = useAppTheme();
  return <Txt size={14} weight="bold" color={c.primary} style={styles.sectionTitle}>{children}</Txt>;
}

export const styles = StyleSheet.create({
  iconBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: row, alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1 },
  chipRow: { flexGrow: 0, flexShrink: 0 },
  chipRowContent: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  appBar: { paddingHorizontal: 4, paddingBottom: 4 },
  appBarRow: { flexDirection: row, alignItems: 'center', minHeight: 56 },
  actions: { flexDirection: row, alignItems: 'center' },
  empty: { alignItems: 'center', paddingHorizontal: 32, paddingVertical: 48, gap: 10 },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  center: { textAlign: 'center' },
  filledBtn: { height: 40, paddingHorizontal: 24, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  sectionTitle: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 6 },
});
