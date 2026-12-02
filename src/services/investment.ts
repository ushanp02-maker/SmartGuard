import { bytes, deviceBridge, format, Measurements } from '../native/device';
import { assess, Identity } from './authenticity';

export type Collection =
  | 'health_sample'
  | 'charging_session'
  | 'charge_test'
  | 'diagnostic_result'
  | 'inspection_report'
  | 'health_anomaly';
export async function records<T>(
  table: Collection,
  since = 0,
  limit = 500,
): Promise<T[]> {
  const bridge = deviceBridge();
  if (typeof bridge.history !== 'function') return [];
  const rows: string[] = JSON.parse(await bridge.history(table, since, limit));
  return rows.map(row => JSON.parse(row) as T);
}
export const saveRecord = (table: Collection, data: unknown): Promise<void> =>
  deviceBridge().saveRecord(table, JSON.stringify(data));

export function chargingPower(sample: Measurements) {
  const { currentUa, voltage, chargingStatus } = sample;
  return chargingStatus === 'Charging' &&
    currentUa !== undefined &&
    voltage !== undefined &&
    currentUa > 0 &&
    voltage > 0
    ? (currentUa / 1e6) * voltage
    : undefined;
}
const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
const change = (values: (number | undefined)[]) => {
  const valid = values.filter((value): value is number => value !== undefined);
  return valid.length >= 2 ? valid[valid.length - 1] - valid[0] : undefined;
};
export function chargeStats(samples: Measurements[]) {
  const power = samples
    .map(chargingPower)
    .filter((value): value is number => value !== undefined);
  const average = mean(power);
  const interruptions = samples.filter(
    (sample, i) =>
      i > 0 &&
      samples[i - 1].chargingStatus === 'Charging' &&
      sample.chargingStatus !== undefined &&
      !['Charging', 'Full'].includes(sample.chargingStatus),
  ).length;
  const temperatureChange = change(samples.map(sample => sample.temperature));
  const hot = samples.some(sample => (sample.temperature ?? 0) >= 43);
  const variability =
    average && power.length >= 3
      ? Math.sqrt(mean(power.map(value => (value - average) ** 2)) ?? 0)
      : undefined;
  return {
    samples: samples.length,
    validPower: power.length,
    interruptions,
    temperatureChange,
    variability,
    average: power.length >= 3 ? average : undefined,
    peak: power.length ? Math.max(...power) : undefined,
    current:
      power.length >= 3
        ? mean(
            samples
              .filter(sample => chargingPower(sample) !== undefined)
              .map(sample => sample.currentUa! / 1000),
          )
        : undefined,
    percentageChange: change(samples.map(sample => sample.batteryPercent)),
    duration: change(samples.map(sample => sample.timestamp)),
    recommendation: hot
      ? 'Elevated temperature observed'
      : interruptions >= 2
      ? 'Repeated interruptions detected'
      : power.length < 3
      ? 'Insufficient measurement data'
      : variability !== undefined &&
        average !== undefined &&
        variability / average > 0.25
      ? 'Variable charging observed. Repeat under comparable conditions.'
      : 'Charging performance appears stable in the observed samples.',
  };
}
export type ChargeTest = {
  charger: string;
  cable: string;
  timestamp: number;
  stats: ReturnType<typeof chargeStats>;
};
export type DiagnosticStatus =
  | 'Passed'
  | 'Failed'
  | 'User-confirmed'
  | 'Not supported'
  | 'Permission denied'
  | 'Not tested'
  | 'Inconclusive';
export type DiagnosticResult = {
  label: string;
  status: DiagnosticStatus;
  detail: string;
};
export type Report = {
  mode: string;
  timestamp: number;
  identity: Identity;
  health: Measurements;
  results: DiagnosticResult[];
};

export function advisory(report: Report) {
  const result = assess(report.identity);
  const verified = report.results.filter(item =>
    ['Passed', 'User-confirmed', 'Failed'].includes(item.status),
  );
  if (
    result.overall === 'Potential counterfeit device' ||
    verified.some(item => item.status === 'Failed') ||
    (report.health.temperature ?? 0) >= 43 ||
    (report.health.batteryHealth && report.health.batteryHealth !== 'Good')
  ) {
    return 'Significant issues detected';
  }
  if (verified.length < 3) return 'Insufficient information';
  return result.overall === 'Available checks consistent — likely genuine' &&
    verified.length === report.results.length
    ? 'No significant issues detected in completed checks'
    : 'Further inspection recommended';
}
export function reportText(report: Report) {
  const authenticity = assess(report.identity);
  return [
    'SmartGuard BuySafe inspection',
    report.mode,
    new Date(report.timestamp).toLocaleString(),
    `Device: ${
      authenticity.reference?.name ?? report.identity.model ?? 'Unavailable'
    } · ${report.identity.manufacturer ?? 'Unavailable'}`,
    `Model: ${report.identity.model ?? 'Unavailable'}`,
    `Reference: ${authenticity.reference?.source ?? 'Unavailable'}`,
    `Authenticity: ${authenticity.overall}`,
    ...authenticity.checks.map(
      check =>
        `${check.label}: ${check.observed} / ${check.expected} · ${check.status}`,
    ),
    `Battery: ${format(report.health.batteryPercent, '%')} · ${
      report.health.batteryHealth ?? 'Unavailable'
    }`,
    `Battery temperature: ${
      report.health.temperature ?? 'Unavailable'
    } °C · thermal status ${report.health.thermal ?? 'Unavailable'}`,
    `Charging: ${report.health.chargingStatus ?? 'Unavailable'} · ${
      report.health.source ?? 'Unavailable'
    }`,
    `Available RAM: ${bytes(report.health.ramAvailable)} · total ${bytes(
      report.health.ramTotal,
    )}`,
    `Available internal storage: ${bytes(
      report.health.storageAvailable,
    )} · total ${bytes(report.health.storageTotal)}`,
    ...report.results.map(
      test => `${test.label}: ${test.status} · ${test.detail}`,
    ),
    advisory(report),
    'Review unverified checks with the seller or manufacturer before buying. This is an inspection summary, not manufacturer certification.',
  ].join('\n');
}

export function batteryEstimate(samples: Measurements[], charging: boolean) {
  const latest = samples[0];
  if (latest?.timestamp === undefined || latest.batteryPercent === undefined)
    return undefined;
  const group: Measurements[] = [];
  for (const sample of samples) {
    if (
      sample.chargingStatus !== (charging ? 'Charging' : 'Discharging') ||
      sample.timestamp === undefined ||
      sample.batteryPercent === undefined ||
      latest.timestamp - sample.timestamp > 30 * 60000
    )
      break;
    group.push(sample);
  }
  if (
    group.length < 4 ||
    group.some(
      (sample, index) =>
        index > 0 && group[index - 1].timestamp! - sample.timestamp! > 120000,
    )
  )
    return undefined;
  const first = group[group.length - 1];
  const hours = (latest.timestamp - first.timestamp!) / 3600000;
  const delta =
    (latest.batteryPercent - first.batteryPercent!) * (charging ? 1 : -1);
  if (hours < 5 / 60 || delta < 2 || (charging && latest.batteryPercent >= 85))
    return undefined;
  const rate = delta / hours;
  return {
    rate,
    minutes: Math.round(
      ((charging ? 100 - latest.batteryPercent : latest.batteryPercent) /
        rate) *
        60,
    ),
  };
}

export type HealthAlert = { label: string; detail: string; timestamp: number };
export function healthInsights(
  samples: Measurements[],
): Array<HealthAlert & { severity: string }> {
  if (!samples.length) return [];
  const now = samples[0];
  const timestamp = now.timestamp ?? Date.now();
  const recent = samples.filter(
    sample =>
      sample.timestamp !== undefined && timestamp - sample.timestamp <= 3600000,
  );
  const alerts: Array<HealthAlert & { severity: string }> = [];
  const add = (label: string, detail: string, severity = 'Review') =>
    alerts.push({ label, detail, severity, timestamp });
  if ((now.temperature ?? 0) >= 43)
    add(
      'Elevated battery temperature',
      `Latest reading: ${now.temperature} °C. Pause intensive tasks and allow the device to cool.`,
      'High',
    );
  if (
    recent.filter(sample =>
      ['Moderate', 'Severe', 'Critical', 'Emergency', 'Shutdown'].includes(
        sample.thermal ?? '',
      ),
    ).length >= 3
  )
    add(
      'Recurring thermal stress',
      'At least three recent samples showed thermal pressure. Review charging, ambient heat and app use.',
    );
  if (recent.filter(sample => sample.lowMemory).length >= 3)
    add(
      'Recurring memory pressure',
      'Android reported low memory at least three times in the past hour. Review apps running during the slowdown.',
    );
  if (now.storageAvailable !== undefined && now.storageAvailable < 1024 ** 3)
    add(
      'Low available storage',
      'Less than 1 GiB remains. Back up files and review large downloads.',
      'High',
    );
  if (now.batteryHealth && now.batteryHealth !== 'Good')
    add(
      'Android battery warning',
      `Android reports ${now.batteryHealth}. Seek service if it persists.`,
      'High',
    );
  const discharge = batteryEstimate(samples, false);
  if (discharge && discharge.rate >= 30)
    add(
      'Rapid observed discharge',
      `Observed ${discharge.rate.toFixed(
        1,
      )} percentage points per hour. Review Android battery usage and repeat during similar activity.`,
    );
  const intervals = recent.filter(
    (sample, index) =>
      sample.chargingStatus === 'Not charging' &&
      sample.source &&
      sample.source !== 'Unplugged' &&
      recent[index + 1]?.chargingStatus === 'Charging',
  ).length;
  if (intervals >= 2)
    add(
      'Repeated charging interruptions',
      `${intervals} observed transitions in the past hour. Repeat with a known-good cable and charger.`,
    );
  const comparable = samples.filter(
    sample =>
      sample.source &&
      sample.source === now.source &&
      sample.temperature !== undefined &&
      sample.temperature >= 20 &&
      sample.temperature <= 40 &&
      sample.batteryPercent !== undefined &&
      sample.batteryPercent >= 20 &&
      sample.batteryPercent <= 75,
  );
  const currentPower = comparable
    .filter(
      sample =>
        sample.timestamp !== undefined &&
        timestamp - sample.timestamp <= 300000,
    )
    .map(chargingPower)
    .filter((value): value is number => value !== undefined);
  const historicalPower = comparable
    .filter(
      sample =>
        sample.timestamp !== undefined &&
        timestamp - sample.timestamp > 3600000,
    )
    .map(chargingPower)
    .filter((value): value is number => value !== undefined);
  if (
    now.chargingStatus === 'Charging' &&
    currentPower.length >= 3 &&
    historicalPower.length >= 10
  ) {
    const observed = mean(currentPower)!;
    const baseline = mean(historicalPower)!;
    if (observed < baseline * 0.5)
      add(
        'Reduced charging rate observed',
        `Recent battery-side power averaged ${observed.toFixed(
          1,
        )} W versus ${baseline.toFixed(
          1,
        )} W in comparable earlier samples. Repeat under similar device use.`,
      );
  }
  return alerts;
}
