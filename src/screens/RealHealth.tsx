import React, { useCallback, useState } from 'react';
import { Alert, PermissionsAndroid, Platform, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  Button,
  Card,
  Chart,
  Chip,
  Heading,
  Page,
  Row,
  styles,
} from '../components/UI';
import { deviceBridge, Measurements, utilization } from '../native/device';
import {
  batteryEstimate,
  HealthAlert,
  healthInsights,
  records,
} from '../services/investment';

const ranges = [
  ['Daily', 1],
  ['Weekly', 7],
  ['Monthly', 30],
] as const;
const categories = ['Battery', 'Temperature', 'Memory', 'Storage'] as const;
type Category = (typeof categories)[number];
export const reading = (item: Measurements, category: Category) =>
  ({
    Battery: item.batteryPercent,
    Temperature: item.temperature,
    Memory: utilization(item.ramTotal, item.ramAvailable),
    Storage: utilization(item.storageTotal, item.storageAvailable),
  }[category]);

function useStored<T>(
  table: Parameters<typeof records>[0],
  days: number,
  limit: number,
) {
  const [items, setItems] = useState<T[]>([]);
  const [message, setMessage] = useState('Loading saved readings…');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      setItems([]);
      setMessage('Loading saved readings…');
      records<T>(table, Date.now() - days * 86400000, limit)
        .then(values => {
          if (live) {
            setItems(values);
            setMessage('No records for this period yet.');
          }
        })
        .catch(() => {
          if (live) setMessage('Saved readings could not be loaded.');
        });
      return () => {
        live = false;
      };
    }, [table, days, limit]),
  );
  return { items, message };
}

export function RealHistory() {
  const [days, setDays] = useState(1);
  const [category, setCategory] = useState<Category>('Battery');
  const { items, message } = useStored<Measurements>(
    'health_sample',
    days,
    120000,
  );
  const sessions = useStored<{
    timestamp: number;
    status: string;
    source: string;
  }>('charging_session', days, 1000);
  const values = items
    .slice()
    .reverse()
    .map(item => reading(item, category))
    .filter((value): value is number => value !== undefined);
  const chart =
    values.length <= 12
      ? values
      : Array.from(
          { length: 12 },
          (_, index) => values[Math.round((index * (values.length - 1)) / 11)],
        );
  return (
    <Page>
      <Heading
        title="Health history"
        subtitle="Measurements recorded on this device."
      />
      <View style={styles.wrap}>
        {ranges.map(([label, count]) => (
          <Button
            key={label}
            secondary={days !== count}
            label={label}
            onPress={() => setDays(count)}
          />
        ))}
      </View>
      <View style={styles.wrap}>
        {categories.map(label => (
          <Button
            key={label}
            secondary={category !== label}
            label={label}
            onPress={() => setCategory(label)}
          />
        ))}
      </View>
      <Card>
        {chart.length ? (
          <Chart
            label={`${category} · ${values.length} sampled records`}
            values={chart}
            unit={category === 'Temperature' ? ' °C' : '%'}
          />
        ) : (
          <Text style={styles.body}>
            {items.length
              ? 'This measurement is unavailable for the selected period.'
              : message}
          </Text>
        )}
      </Card>
      <Card>
        <Text style={styles.label}>Charging events</Text>
        <Row
          label="Charging starts observed"
          value={String(
            sessions.items.filter(item => item.status === 'Charging').length,
          )}
        />
        {sessions.items.slice(0, 8).map((event, index) => (
          <Row
            key={index}
            label={new Date(event.timestamp).toLocaleString()}
            value={`${event.status} · ${event.source}`}
          />
        ))}
        {!sessions.items.length && (
          <Text style={styles.body}>{sessions.message}</Text>
        )}
      </Card>
    </Page>
  );
}

export function RuleInsights({ data }: { data: Measurements }) {
  const { items, message } = useStored<Measurements>('health_sample', 1, 3100);
  const samples =
    data.timestamp &&
    data.timestamp !== items[0]?.timestamp &&
    data.timestamp > (items[0]?.timestamp ?? 0)
      ? [data, ...items]
      : items;
  const insights = healthInsights(samples.length ? samples : [data]);
  const charge = batteryEstimate(samples, true);
  const battery = batteryEstimate(samples, false);
  return (
    <Page>
      <Heading
        title="Intelligent health insights"
        subtitle="Rule-based analysis of Android measurements"
      />
      {!insights.length && (
        <Card>
          <Text style={styles.body}>
            {items.length
              ? 'No rules triggered by the available readings.'
              : message}
          </Text>
        </Card>
      )}
      {insights.map(item => (
        <Card key={item.label} tone="cream">
          <Text style={styles.label}>{item.label}</Text>
          <Chip text={item.severity} />
          <Text style={styles.body}>{item.detail}</Text>
          <Text style={styles.body}>
            {new Date(item.timestamp).toLocaleString()}
          </Text>
        </Card>
      ))}
      <Card>
        <Text style={styles.label}>Measurement-based estimates</Text>
        <Row
          label="Charging rate"
          value={charge ? `${charge.rate.toFixed(1)} pp/hour` : undefined}
        />
        <Row
          label="Time to full"
          value={charge ? `About ${charge.minutes} min` : undefined}
        />
        <Row
          label="Discharge rate"
          value={battery ? `${battery.rate.toFixed(1)} pp/hour` : undefined}
        />
        <Row
          label="Remaining battery duration"
          value={battery ? `About ${battery.minutes} min` : undefined}
        />
        <Text style={styles.body}>
          Requires at least four readings covering five minutes, no gaps longer
          than two minutes, and a two-point change in charge. Estimates assume
          similar use and charging conditions.
        </Text>
      </Card>
    </Page>
  );
}

export function RealNotifications({
  read,
  onRead,
}: {
  read: string[];
  onRead: (values: string[]) => void;
}) {
  const { items, message } = useStored<HealthAlert>('health_anomaly', 35, 100);
  const id = (item: HealthAlert) => `${item.timestamp}-${item.label}`;
  return (
    <Page bottom>
      <Heading
        title="Health alerts"
        subtitle="Alerts generated by SmartGuard’s Android sampling rules."
      />
      {!items.length && (
        <Card>
          <Text style={styles.body}>{message}</Text>
        </Card>
      )}
      {items.some(item => !read.includes(id(item))) && (
        <Button
          secondary
          label="Mark all as read"
          onPress={() => onRead([...new Set([...read, ...items.map(id)])])}
        />
      )}
      {items.map(item => (
        <Card key={id(item)} tone={read.includes(id(item)) ? 'white' : 'rose'}>
          <Text style={styles.label}>{item.label}</Text>
          <Text style={styles.body}>{item.detail}</Text>
          <Text style={styles.body}>
            {new Date(item.timestamp).toLocaleString()}
          </Text>
          {read.includes(id(item)) ? (
            <Chip text="Read" tone="green" />
          ) : (
            <Button
              secondary
              label="Mark as read"
              onPress={() => onRead([...read, id(item)])}
            />
          )}
        </Card>
      ))}
    </Page>
  );
}

export function MonitoringControls() {
  const [background, setBackground] = useState(false);
  const [alerts, setAlerts] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        const bridge = deviceBridge();
        const values = await Promise.all([
          bridge.backgroundEnabled(),
          bridge.alertsEnabled(),
        ]);
        if (live) {
          setBackground(values[0]);
          setAlerts(values[1]);
        }
      })().catch(() => {});
      return () => {
        live = false;
      };
    }, []),
  );
  const setSampling = async () => {
    try {
      if (!(await deviceBridge().background(!background)))
        throw new Error('Schedule rejected');
      setBackground(!background);
    } catch {
      Alert.alert('Android could not update background monitoring');
    }
  };
  const toggleAlerts = async () => {
    try {
      if (
        !alerts &&
        Number(Platform.Version) >= 33 &&
        (await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        )) !== PermissionsAndroid.RESULTS.GRANTED
      ) {
        Alert.alert(
          'Notification permission denied',
          'Health alerts remain available inside SmartGuard.',
        );
        return;
      }
      await deviceBridge().enableAlerts(!alerts);
      setAlerts(!alerts);
    } catch {
      Alert.alert('Could not update notification delivery');
    }
  };
  return (
    <Card>
      <Text style={styles.label}>Health history and alerts</Text>
      <Button
        secondary
        label={
          background ? 'Stop background sampling' : 'Enable background sampling'
        }
        onPress={setSampling}
      />
      <Text style={styles.body}>
        Android schedules deferred work roughly every 30 minutes. Battery
        restrictions and Doze can delay it.
      </Text>
      <Button
        secondary
        label={
          alerts
            ? 'Disable Android health notifications'
            : 'Enable Android health notifications'
        }
        onPress={toggleAlerts}
      />
      <Button
        secondary
        label="Delete health history"
        onPress={() =>
          Alert.alert(
            'Delete health history?',
            'Saved inspections and ChargeLab tests are kept. New measurements can still be recorded.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await deviceBridge().clearHealth();
                    Alert.alert('Health history deleted');
                  } catch {
                    Alert.alert('Could not delete health history');
                  }
                },
              },
            ],
          )
        }
      />
    </Card>
  );
}

export function RecordedTrend({ category }: { category: Category }) {
  const { items, message } = useStored<Measurements>('health_sample', 1, 12);
  const values = items
    .slice()
    .reverse()
    .map(item => reading(item, category))
    .filter((value): value is number => value !== undefined);
  return (
    <Card>
      {values.length ? (
        <Chart
          label={`Recorded ${category.toLowerCase()} readings`}
          values={values}
          unit={category === 'Temperature' ? ' °C' : '%'}
        />
      ) : (
        <Text style={styles.body}>
          {items.length
            ? 'This reading is unavailable in the recorded samples.'
            : message}
        </Text>
      )}
    </Card>
  );
}
export function ChargeEstimate() {
  const { items } = useStored<Measurements>('health_sample', 1, 65);
  const estimate = batteryEstimate(items, true);
  return (
    <Row
      label="Estimated time to full"
      value={estimate ? `About ${estimate.minutes} min` : undefined}
    />
  );
}
