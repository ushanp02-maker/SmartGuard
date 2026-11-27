import React, { useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { Illustration, Shield } from '../components/Art';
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
import { demoNotifications, demoSeries, predictions } from '../mocks/demo';
import { utilization } from '../native/device';
import type { Measurements } from '../native/device';
import { colors } from '../theme';

export function Insights({ data }: { data: Measurements }) {
  const guidance: string[] = [];
  if (data.batteryPercent !== undefined && data.batteryPercent <= 20) {
    guidance.push('Your battery is at 20% or lower. Recharge when you can.');
  }
  if (data.thermal && !['None', 'Light'].includes(data.thermal)) {
    guidance.push(
      'Android reports elevated thermal pressure. Pause intensive apps and let the phone cool.',
    );
  }
  if ((utilization(data.storageTotal, data.storageAvailable) ?? 0) >= 90) {
    guidance.push(
      'Your internal storage is at least 90% full. Review large downloads and backed-up media.',
    );
  }
  if (data.lowMemory) {
    guidance.push(
      'Android reports low available RAM. Close apps you no longer need if the phone slows down.',
    );
  }
  return (
    <Page>
      <Heading
        title="AI insights"
        subtitle="Explore how predictive maintenance could help you care for your phone."
      />
      <Illustration kind="assistant" />
      <Card tone="rose">
        <Text style={styles.label}>Suggestions from your readings</Text>
        <Text style={styles.body}>
          These tips use simple thresholds on your current Android readings.
        </Text>
        {guidance.length ? (
          guidance.map(tip => (
            <Text key={tip} style={styles.body}>
              {tip}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>
            No suggestions triggered by the available readings.
          </Text>
        )}
      </Card>
      <Chip text="Simulated predictions" tone="cream" />
      <Text style={styles.body}>
        These examples use demonstration data. Risk labels are independent of
        your device readings.
      </Text>
      {predictions.map(([label, risk, recommendation]) => (
        <Card key={label} tone={risk === 'Moderate' ? 'cream' : 'white'}>
          <Text style={styles.label}>{label}</Text>
          <Chip
            text={`${risk} risk`}
            tone={risk === 'Low' ? 'green' : 'cream'}
          />
          <Text style={styles.body}>{recommendation}</Text>
        </Card>
      ))}
    </Page>
  );
}

const periods = ['Daily', 'Weekly', 'Monthly'];
const categories = Object.keys(demoSeries) as (keyof typeof demoSeries)[];
export function History() {
  const [period, setPeriod] = useState(0);
  const [category, setCategory] = useState<keyof typeof demoSeries>('Battery');
  return (
    <Page>
      <Heading
        title="Health history"
        subtitle="Explore sample changes over time."
      />
      <Chip text="Demonstration records" tone="cream" />
      <View style={styles.wrap}>
        {periods.map((label, index) => (
          <Filter
            key={label}
            label={label}
            selected={period === index}
            onPress={() => setPeriod(index)}
          />
        ))}
      </View>
      <View style={styles.wrap}>
        {categories.map(label => (
          <Filter
            key={label}
            label={label}
            selected={category === label}
            onPress={() => setCategory(label)}
          />
        ))}
      </View>
      <Card>
        <Chart
          values={demoSeries[category][period]}
          label={`${periods[period]} ${category.toLowerCase()} · sample trend`}
          unit={category === 'Temperature' ? ' °C' : '%'}
        />
      </Card>
      <Card tone="rose">
        <Text style={styles.label}>Sample charging summary</Text>
        <Row label="Charging sessions" value={['1', '5', '21'][period]} />
        <Row
          label="Average session"
          value={['42 min', '51 min', '48 min'][period]}
        />
      </Card>
    </Page>
  );
}

function Filter({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.point, selected && styles.selected]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

export function Notifications({
  read,
  onRead,
}: {
  read: number[];
  onRead: (ids: number[]) => void;
}) {
  return (
    <Page bottom>
      <Heading
        title="Notifications"
        subtitle="Sample updates from SmartGuard AI."
      />
      <Chip text="Demonstration notifications" tone="cream" />
      {read.length < demoNotifications.length && (
        <Button
          secondary
          label="Mark all as read"
          onPress={() => onRead(demoNotifications.map((_, i) => i))}
        />
      )}
      {demoNotifications.map(([title, message], i) => {
        const isRead = read.includes(i);
        return (
          <Card key={title} tone={isRead ? 'white' : 'rose'}>
            <Text style={styles.label}>{title}</Text>
            <Text style={styles.body}>{message}</Text>
            {isRead ? (
              <Chip text="Read" tone="green" />
            ) : (
              <Button
                secondary
                label={`Mark ${title.toLowerCase()} as read`}
                onPress={() => onRead([...read, i])}
              />
            )}
          </Card>
        );
      })}
    </Page>
  );
}

export function Settings({
  data,
  auto,
  updateAuto,
  alerts,
  updateAlerts,
  logout,
}: {
  data: Measurements;
  auto: boolean;
  updateAuto: (value: boolean) => void;
  alerts: boolean;
  updateAlerts: (value: boolean) => void;
  logout: () => void;
}) {
  return (
    <Page>
      <Heading
        title="Settings"
        subtitle="Choose how SmartGuard works on this device."
      />
      <Card>
        <Text style={styles.label}>Monitoring</Text>
        <View style={styles.row}>
          <Text style={[styles.body, styles.flex]}>
            Refresh automatically in the foreground
          </Text>
          <Switch
            accessibilityLabel="Refresh automatically in the foreground"
            value={auto}
            onValueChange={updateAuto}
            trackColor={{ true: colors.inkRed }}
          />
        </View>
      </Card>
      <Card>
        <Text style={styles.label}>Notifications</Text>
        <View style={styles.row}>
          <Text style={[styles.body, styles.flex]}>
            Show unread demo alert count
          </Text>
          <Switch
            accessibilityLabel="Show unread demo alert count"
            value={alerts}
            onValueChange={updateAlerts}
            trackColor={{ true: colors.inkRed }}
          />
        </View>
        <Text style={styles.body}>
          Android push notifications are coming in a future milestone.
        </Text>
      </Card>
      <Card>
        <Text style={styles.label}>Appearance</Text>
        <Row label="Theme" value="SmartGuard light" />
        <Text style={styles.body}>Additional themes are coming soon.</Text>
      </Card>
      <Card>
        <Text style={styles.label}>Data and privacy</Text>
        <Text style={styles.body}>
          Live measurements stay on this device and are kept in memory during
          the app session. A remembered demo profile stores only the name and
          email locally.
        </Text>
      </Card>
      <Card>
        <Text style={styles.label}>Device information</Text>
        <Row label="Manufacturer" value={data.manufacturer} />
        <Row label="Model" value={data.model} />
        <Row label="Android" value={data.android} />
      </Card>
      <Card tone="rose">
        <Shield size={40} />
        <Text style={styles.label}>About SmartGuard AI</Text>
        <Text style={styles.body}>HDSE final project · Milestone 1</Text>
      </Card>
      <Button
        label="Log out"
        onPress={() =>
          Alert.alert(
            'Log out?',
            'Your remembered demo profile will be cleared.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Log out', onPress: logout },
            ],
          )
        }
      />
    </Page>
  );
}
