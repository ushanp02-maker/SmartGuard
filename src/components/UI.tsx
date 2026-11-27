import React, { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space } from '../theme';
import { Icon } from './Art';

export function Page({
  children,
  refresh,
  pending = false,
  bottom = false,
  top = false,
  transparent = false,
}: {
  children: ReactNode;
  refresh?: () => void;
  pending?: boolean;
  bottom?: boolean;
  top?: boolean;
  transparent?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={[styles.page, transparent && styles.transparent]}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        bottom && { paddingBottom: insets.bottom + 24 },
        top && { paddingTop: insets.top + 16 },
      ]}
      refreshControl={
        refresh ? (
          <RefreshControl
            refreshing={pending}
            onRefresh={refresh}
            colors={[colors.red]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Heading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle && <Text style={styles.body}>{subtitle}</Text>}
    </View>
  );
}

export function Card({
  children,
  tone = 'white',
}: {
  children: ReactNode;
  tone?: 'white' | 'rose' | 'cream';
}) {
  return (
    <View style={[styles.card, { backgroundColor: colors[tone] }]}>
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  text,
  tone = 'rose',
}: {
  text: string;
  tone?: 'rose' | 'cream' | 'green';
}) {
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor:
            tone === 'green' ? colors.greenSurface : colors[tone],
        },
      ]}
    >
      <Text
        style={[styles.chipText, tone === 'green' && { color: colors.green }]}
      >
        {text}
      </Text>
    </View>
  );
}

export function Metric({
  name,
  value,
  icon,
  onPress,
}: {
  name: string;
  value: string;
  icon: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.metric, pressed && styles.pressed]}
    >
      <View style={styles.iconDisc}>
        <Icon name={icon} color={colors.inkRed} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.body}>{name}</Text>
        <Text style={styles.label}>{value}</Text>
      </View>
      <Icon name="Forward" color={colors.muted} size={18} />
    </Pressable>
  );
}

export function Row({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.body, styles.flex]}>{label}</Text>
      <Text style={[styles.label, styles.rowValue]}>
        {value ?? 'Unavailable'}
      </Text>
    </View>
  );
}

export function Gauge({
  value,
  label,
  suffix = '%',
}: {
  value?: number;
  label: string;
  suffix?: string;
}) {
  return (
    <View
      style={styles.gauge}
      accessible
      accessibilityLabel={`${label}, ${
        value === undefined ? 'Unavailable' : value + suffix
      }`}
    >
      <Svg width={174} height={174} viewBox="0 0 174 174">
        <Circle
          cx={87}
          cy={87}
          r={75}
          fill="none"
          stroke={colors.rose}
          strokeWidth={11}
        />
        {value !== undefined && value > 0 && (
          <Circle
            cx={87}
            cy={87}
            r={75}
            fill="none"
            stroke={colors.red}
            strokeWidth={11}
            strokeLinecap="round"
            strokeDasharray={[(471.24 * Math.min(value, 100)) / 100, 471.24]}
            rotation={-90}
            origin="87,87"
          />
        )}
      </Svg>
      <View style={styles.gaugeText}>
        <Text style={value === undefined ? styles.label : styles.number}>
          {value === undefined ? 'Unavailable' : value + suffix}
        </Text>
        <Text style={styles.body}>{label}</Text>
      </View>
    </View>
  );
}

export function Chart({
  values,
  label,
  unit,
}: {
  values: number[];
  label: string;
  unit: string;
}) {
  const [selected, setSelected] = React.useState<number>();
  React.useEffect(() => setSelected(undefined), [values]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const points = values.map((value, i) => [
    12 + (276 * i) / Math.max(values.length - 1, 1),
    84 - (67 * (value - low)) / Math.max(high - low, 1),
  ]);
  return (
    <View style={styles.heading}>
      <Text style={styles.label}>{label}</Text>
      {values.length === 0 ? (
        <Text style={styles.body}>Waiting for the first reading.</Text>
      ) : (
        <>
          <Svg width="100%" height={98} viewBox="0 0 300 98" accessible={false}>
            {[17, 51, 84].map(y => (
              <Line
                key={y}
                x1={12}
                x2={288}
                y1={y}
                y2={y}
                stroke={colors.border}
              />
            ))}
            <Polyline
              points={points.map(point => point.join(',')).join(' ')}
              fill="none"
              stroke={colors.red}
              strokeWidth={3}
              strokeLinejoin="round"
            />
            {points.map(([x, y], i) => (
              <Circle
                key={i}
                cx={x}
                cy={y}
                r={selected === i ? 6 : 4}
                fill={selected === i ? colors.inkRed : colors.yellow}
              />
            ))}
          </Svg>
          <Text style={styles.body}>
            {selected === undefined
              ? `Latest · ${values[values.length - 1]}${unit}`
              : `Reading ${selected + 1} · ${values[selected]}${unit}`}
          </Text>
          <View style={styles.wrap}>
            {values.map((value, i) => (
              <Pressable
                key={i}
                style={[styles.point, selected === i && styles.selected]}
                accessibilityRole="button"
                accessibilityState={{ selected: selected === i }}
                accessibilityLabel={`Reading ${i + 1}, ${value}${unit}`}
                onPress={() => setSelected(i)}
              >
                <Text style={styles.label}>{i + 1}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export function Feedback({
  pending,
  error,
  refresh,
}: {
  pending: boolean;
  error: string;
  refresh: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        {pending && (
          <ActivityIndicator color={colors.red} style={styles.loader} />
        )}
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {error ||
            (pending
              ? 'Reading Android sensors…'
              : 'Live Android readings · pull to refresh')}
        </Text>
      </View>
      <Pressable
        style={styles.point}
        onPress={refresh}
        accessibilityRole="button"
        accessibilityLabel="Refresh device measurements"
      >
        <Icon name="Refresh" color={colors.inkRed} />
      </Pressable>
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  transparent: { backgroundColor: 'transparent' },
  content: { padding: space.large, gap: space.medium, flexGrow: 1 },
  heading: { gap: space.small },
  title: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -1.1,
  },
  label: { fontSize: 16, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  number: {
    fontSize: 42,
    fontWeight: '800',
    color: colors.ink,
    letterSpacing: -1,
  },
  card: {
    padding: space.medium,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    gap: space.small,
  },
  button: {
    minHeight: 52,
    paddingHorizontal: 20,
    justifyContent: 'center',
    backgroundColor: colors.inkRed,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  buttonText: { color: colors.white, fontWeight: '800', fontSize: 16 },
  secondary: { backgroundColor: colors.rose },
  secondaryText: { color: colors.inkRed },
  pressed: { opacity: 0.75 },
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { color: colors.inkRed, fontWeight: '700', fontSize: 13 },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    borderRadius: radius.card,
  },
  iconDisc: {
    backgroundColor: colors.rose,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 36,
  },
  rowValue: { maxWidth: '57%', textAlign: 'right' },
  gauge: { alignSelf: 'center', margin: 7 },
  gaugeText: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  point: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    backgroundColor: colors.rose,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.yellow },
  loader: { alignSelf: 'flex-start' },
});
