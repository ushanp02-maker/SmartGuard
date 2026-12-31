import React from 'react';
import { Text, View } from 'react-native';
import { Illustration, Shield } from '../components/Art';
import {
  summarizeTemperatures,
  getThermalGuidance,
} from '../services/monitoringInsights';
import {
  Button,
  Card,
  Chart,
  Chip,
  Feedback,
  Gauge,
  Heading,
  Metric,
  Page,
  Row,
  styles,
} from '../components/UI';
import { RecordedTrend, ChargeEstimate } from './RealHealth';
import { bytes, format, used, utilization } from '../native/device';
import type { useMonitoring } from '../services/monitoring';

export type Detail = 'Battery' | 'Charging' | 'Thermal' | 'Memory' | 'Storage';
type Monitor = ReturnType<typeof useMonitoring>;
const details: Detail[] = [
  'Battery',
  'Charging',
  'Thermal',
  'Memory',
  'Storage',
];
export const titles: Record<Detail, string> = {
  Battery: 'Battery health',
  Charging: 'Charging analysis',
  Thermal: 'Thermal monitoring',
  Memory: 'Memory health',
  Storage: 'Storage health',
};

function readings(data: Monitor['data']): Record<Detail, string> {
  return {
    Battery: format(data.batteryPercent, '%'),
    Charging: data.chargingStatus ?? 'Unavailable',
    Thermal: format(data.temperature, ' °C'),
    Memory: format(utilization(data.ramTotal, data.ramAvailable), '%'),
    Storage: format(utilization(data.storageTotal, data.storageAvailable), '%'),
  };
}

function alerts(data: Monitor['data']) {
  const warnings: string[] = [];
  if (data.batteryHealth && data.batteryHealth !== 'Good') {
    warnings.push(
      `Android reports battery health as ${data.batteryHealth.toLowerCase()}.`,
    );
  }
  if (
    data.thermal &&
    ['Moderate', 'Severe', 'Critical', 'Emergency', 'Shutdown'].includes(
      data.thermal,
    )
  ) {
    warnings.push(
      `Android reports ${data.thermal.toLowerCase()} thermal pressure.`,
    );
  }
  if (data.lowMemory) {
    warnings.push('Android reports low available memory.');
  }
  if ((utilization(data.storageTotal, data.storageAvailable) ?? 0) >= 90) {
    warnings.push('Internal storage is at least 90% full.');
  }
  return warnings;
}

export function Home({
  monitor,
  name,
  open,
  insights,
  notifications,
  deviceName,
  protection,
}: {
  monitor: Monitor;
  name: string;
  open: (screen: Detail) => void;
  insights: () => void;
  notifications: () => void;
  deviceName?: string;
  protection?: React.ReactNode;
}) {
  const { data } = monitor;
  const values = readings(data);
  const warnings = alerts(data);
  const hasHealth =
    !!data.batteryHealth &&
    !!data.thermal &&
    data.lowMemory !== undefined &&
    data.storageAvailable !== undefined;
  const insight =
    warnings[0] ??
    (data.batteryPercent !== undefined && data.batteryPercent <= 20
      ? 'Battery charge is low. Plan to recharge soon.'
      : 'Review your current readings before making changes to charging habits.');
  return (
    <Page refresh={monitor.refresh} pending={monitor.pending}>
      <Heading
        title={`Hi, ${name}`}
        subtitle={
          deviceName ||
          [data.manufacturer, data.model].filter(Boolean).join(' ') ||
          'Device model unavailable'
        }
      />
      <Card tone="rose">
        <View style={styles.row}>
          <Text style={styles.label}>Device health</Text>
          <Shield size={38} />
        </View>
        <Chip
          text={
            warnings.length
              ? 'Needs attention'
              : hasHealth
              ? 'No active warnings'
              : 'Limited readings'
          }
          tone={warnings.length ? 'cream' : hasHealth ? 'green' : 'rose'}
        />
        <Text style={styles.body}>
          Based on the latest available Android battery, thermal, memory and
          storage readings.
        </Text>
      </Card>
      {protection}
      <Feedback {...monitor} />
      <Text style={styles.label}>Your live readings</Text>
      {details.map(detail => (
        <Metric
          key={detail}
          name={titles[detail]}
          value={values[detail]}
          icon={detail}
          onPress={() => open(detail)}
        />
      ))}
      <Card tone="cream">
        <Text style={styles.label}>Quick health insight</Text>
        <Text style={styles.body}>{insight}</Text>
        <Button
          secondary
          label="Explore rule-based insights"
          onPress={insights}
        />
      </Card>
      <Card>
        <Text style={styles.label}>Recent health alerts</Text>
        {warnings.length ? (
          warnings.map(warning => (
            <Text key={warning} style={styles.body}>
              {warning}
            </Text>
          ))
        ) : (
          <Text style={styles.body}>
            {hasHealth
              ? 'No warnings in the most recent reading.'
              : 'No warnings reported by available readings.'}
          </Text>
        )}
        <Button secondary label="View notifications" onPress={notifications} />
      </Card>
    </Page>
  );
}

export function Overview({
  monitor,
  open,
}: {
  monitor: Monitor;
  open: (screen: Detail) => void;
}) {
  const values = readings(monitor.data);
  return (
    <Page refresh={monitor.refresh} pending={monitor.pending}>
      <Heading
        title="Device monitor"
        subtitle="Explore what Android is reporting about your phone."
      />
      <Feedback {...monitor} />
      {details.map(detail => (
        <Metric
          key={detail}
          name={titles[detail]}
          value={values[detail]}
          icon={detail}
          onPress={() => open(detail)}
        />
      ))}
    </Page>
  );
}

export function DetailScreen({
  kind,
  monitor,
  session,
}: {
  kind: Detail;
  monitor: Monitor;
  session?: number;
}) {
  const { data, history } = monitor;
  const thermalWarning =
    !!data.thermal &&
    ['Moderate', 'Severe', 'Critical', 'Emergency', 'Shutdown'].includes(
      data.thermal,
    );
    const temperatureSummary = summarizeTemperatures(history);
    const thermalGuidance = getThermalGuidance(data.thermal);
  const memory = kind === 'Memory';
  return (
    <Page refresh={monitor.refresh} pending={monitor.pending} bottom>
      <Heading
        title={titles[kind]}
        subtitle={
          kind === 'Charging'
            ? 'Power source and current charging state'
            : undefined
        }
      />
      <Feedback {...monitor} />
      {kind === 'Battery' && (
        <>
          <Card>
            <Gauge value={data.batteryPercent} label="Battery charge" />
            <Row label="Charging status" value={data.chargingStatus} />
            <Row
              label="Battery temperature"
              value={format(data.temperature, ' °C')}
            />
            <Row label="Voltage" value={format(data.voltage, ' V')} />
            <Row label="Android health category" value={data.batteryHealth} />
            <Row label="Charging source" value={data.source} />
            <Text style={styles.body}>
              The Android health category describes battery conditions. Capacity
              degradation requires separate measurements.
            </Text>
          </Card>
          <RecordedTrend category="Battery" />
        </>
      )}
      {kind === 'Charging' && (
        <>
          <Illustration kind="charging" />
          <Card>
            <Gauge value={data.batteryPercent} label="Charge progress" />
            <Row label="Status" value={data.chargingStatus} />
            <Row label="Power source" value={data.source} />
            <ChargeEstimate />
          </Card>
          <Card tone="cream">
            <Text style={styles.label}>Observed charging session</Text>
            <Row
              label="First observed charging"
              value={
                session === undefined
                  ? 'No active session observed'
                  : new Date(session).toLocaleTimeString()
              }
            />
            <Text style={styles.body}>
              The start time records the first charging reading SmartGuard saw
              during this app session.
            </Text>
          </Card>
        </>
      )}
      {kind === 'Thermal' && (
        <>
         <Card tone="rose">
  <Text
    style={
      data.temperature === undefined ? styles.label : styles.number
    }
  >
    {format(data.temperature, ' °C')}
  </Text>

  <Text style={styles.label}>Battery temperature</Text>

  <Row label="Android thermal status" value={data.thermal} />
</Card>
<Card
  tone={
    thermalGuidance.level === 'critical'
      ? 'rose'
      : thermalGuidance.level === 'warning'
        ? 'cream'
        : 'white'
  }
>
  <Text style={styles.label}>
    {thermalGuidance.title}
  </Text>

  <Text style={styles.body}>
    {thermalGuidance.message}
  </Text>
</Card>
          <Card>
            <Chart
              values={history}
              label="Live session temperature · last 12 readings"
              unit=" °C"
            />
          </Card>
          {temperatureSummary ? (
  <Card>
    <Text style={styles.label}>Temperature Summary</Text>

    <Row
      label="Minimum temperature"
      value={`${temperatureSummary.minimum} °C`}
    />

    <Row
      label="Maximum temperature"
      value={`${temperatureSummary.maximum} °C`}
    />

    <Row
      label="Average temperature"
      value={`${temperatureSummary.average} °C`}
    />

    <Row
      label="Total readings"
      value={String(temperatureSummary.count)}
    />
  </Card>
) : (
  <Card>
    <Text style={styles.label}>Temperature Summary</Text>
    <Text style={styles.body}>
      Waiting for temperature readings.
    </Text>
  </Card>
)}
          <Card tone={thermalWarning ? 'cream' : 'white'}>
            <Text style={styles.label}>
              {thermalWarning
                ? 'Elevated thermal status'
                : 'Temperature guidance'}
            </Text>
            <Text style={styles.body}>
              {thermalWarning
                ? 'Pause intensive apps and let the device cool in a shaded, ventilated place.'
                : 'Avoid leaving your phone in direct sunlight, especially while charging.'}
            </Text>
          </Card>
        </>
      )}
      {(memory || kind === 'Storage') && (
        <Resource memory={memory} data={data} />
      )}
    </Page>
  );
}

function Resource({
  memory,
  data,
}: {
  memory: boolean;
  data: Monitor['data'];
}) {
  const total = memory ? data.ramTotal : data.storageTotal;
  const free = memory ? data.ramAvailable : data.storageAvailable;
  return (
    <>
      <Card>
        <Gauge
          value={utilization(total, free)}
          label={memory ? 'RAM used' : 'Storage used'}
        />
        <Row label="Total" value={bytes(total)} />
        <Row label="Available" value={bytes(free)} />
        <Row label="Used" value={bytes(used(total, free))} />
        {memory && (
          <Row
            label="Android low-memory status"
            value={
              data.lowMemory === undefined
                ? undefined
                : data.lowMemory
                ? 'Low memory'
                : 'Normal'
            }
          />
        )}
      </Card>
      <RecordedTrend category={memory ? 'Memory' : 'Storage'} />
      {!memory && (
        <Card tone="cream">
          <Text style={styles.label}>Storage exhaustion prediction</Text>
          <Text style={styles.body}>
            Coming soon. This forecast will use historical device readings.
          </Text>
        </Card>
      )}
    </>
  );
}
