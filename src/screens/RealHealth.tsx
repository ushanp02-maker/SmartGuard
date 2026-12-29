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
import {
  forecastHealth,
  observedChargingSessions,
  timeLabel,
} from '../services/forecast';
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
const categories = [
  'Battery',
  'Temperature',
  'Memory',
  'Storage',
  'Voltage',
  'Current',
] as const;
type Category = (typeof categories)[number];
export const reading = (item: Measurements, category: Category) =>
  ({
    Battery: item.batteryPercent,
    Temperature: item.temperature,
    Memory: utilization(item.ramTotal, item.ramAvailable),
    Storage: utilization(item.storageTotal, item.storageAvailable),
    Voltage: item.voltage,
    Current: item.currentUa === undefined ? undefined : item.currentUa / 1000,
  }[category]);

function useStored<T>(
  table: Parameters<typeof records>[0],
  days: number,
  limit: number,
  refreshKey = 0,
) {
  const [items, setItems] = useState<T[]>([]);
  const [message, setMessage] = useState('Loading saved readings…');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      setItems([]);
      setMessage(
        refreshKey ? 'Refreshing saved readings…' : 'Loading saved readings…',
      );
      const load = () =>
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
      load();
      const timer = setInterval(load, 60000);
      return () => {
        live = false;
        clearInterval(timer);
      };
    }, [table, days, limit, refreshKey]),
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
  const chargingRuns = observedChargingSessions(items);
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
            unit={
              category === 'Temperature'
                ? ' °C'
                : category === 'Voltage'
                ? ' V'
                : category === 'Current'
                ? ' mA'
                : '%'
            }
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
        <Text style={styles.label}>Observed charging sessions</Text>
        {chargingRuns.slice(0, 8).map(run => (
          <Card key={run.start}>
            <Row
              label={new Date(run.start).toLocaleString()}
              value={
                run.complete ? 'Observed start and end' : 'Partial observation'
              }
            />
            <Row
              label="Observed duration"
              value={
                run.end === run.start
                  ? 'Single reading'
                  : timeLabel((run.end - run.start) / 3600000)
              }
            />
            <Row
              label="Battery change"
              value={
                run.percentageChange === undefined
                  ? undefined
                  : `${run.percentageChange} percentage points`
              }
            />
            <Row label="Charging source" value={run.source} />
          </Card>
        ))}
        {!chargingRuns.length && (
          <Text style={styles.body}>
            No recorded charging sessions in this range.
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
  const [refresh, setRefresh] = useState(0);
  const { items, message } = useStored<Measurements>(
    'health_sample',
    1,
    3100,
    refresh,
  );
  const longer = useStored<Measurements>('health_sample', 30, 120000, refresh);
  const samples =
    data.timestamp &&
    data.timestamp !== items[0]?.timestamp &&
    data.timestamp > (items[0]?.timestamp ?? 0)
      ? [data, ...items]
      : items;
  const predictions = forecastHealth([...longer.items, ...samples]);
  const insights = healthInsights(samples.length ? samples : [data]);
  const charge = batteryEstimate(samples, true);
  const battery = batteryEstimate(samples, false);
  return (
    <Page>
      <Heading
        title="Predictive maintenance"
        subtitle="Personalized trends learned from this phone’s recorded measurements"
      />
      <Button
        secondary
        label="Refresh forecasts"
        onPress={() => setRefresh(value => value + 1)}
      />
      <Card>
        <Text style={styles.label}>Forecast evidence</Text>
        <Row label="Recent samples" value={String(samples.length)} />
        <Row label="Long-term samples" value={String(longer.items.length)} />
        <Text style={styles.body}>
          Crossing estimates are advisory risk thresholds, not exact dates of
          component failure. The model checks held-out observations before
          showing an estimate.
        </Text>
      </Card>
      {predictions.map(item => (
        <Card
          key={item.id}
          tone={
            item.status === 'Risk forecast' ||
            item.status === 'Threshold observed'
              ? 'cream'
              : undefined
          }
        >
          <Text style={styles.label}>{item.title}</Text>
          <Chip text={item.status} />
          <Row
            label="Latest measurement"
            value={
              item.current === undefined
                ? undefined
                : `${item.current.toFixed(1)} ${item.unit}`
            }
          />
          <Row
            label="Advisory threshold"
            value={`${item.threshold} ${item.unit}`}
          />
          <Row
            label="Samples / observed span"
            value={`${item.count} / ${
              item.spanHours > 0 ? timeLabel(item.spanHours) : '0 min'
            }`}
          />
          {item.etaHours !== undefined && (
            <>
              <Row
                label="Estimated time to threshold"
                value={timeLabel(item.etaHours)}
              />
              <Row
                label="Estimated crossing"
                value={new Date(
                  Date.now() + item.etaHours * 3600000,
                ).toLocaleString()}
              />
              {item.range && (
                <Row
                  label="Sensitivity window"
                  value={`${timeLabel(item.range[0])} – ${timeLabel(
                    item.range[1],
                  )}`}
                />
              )}
            </>
          )}
          {item.slope !== undefined && (
            <Row
              label="Learned trend / hour"
              value={`${item.slope.toFixed(2)} ${item.unit}`}
            />
          )}
          {item.validationMae !== undefined && (
            <Row
              label="Held-out mean error"
              value={`${item.validationMae.toFixed(2)} ${item.unit}`}
            />
          )}
          <Text style={styles.body}>{item.reason}</Text>
          <Text style={styles.body}>{item.recommendation}</Text>
        </Card>
      ))}
      <Heading title="Observed health warnings" />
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
        Android schedules deferred work at a requested 15-minute interval.
        Battery restrictions and Doze can delay it.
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
          unit={
            category === 'Temperature'
              ? ' °C'
              : category === 'Voltage'
              ? ' V'
              : category === 'Current'
              ? ' mA'
              : '%'
          }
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
