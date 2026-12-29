import type { Measurements } from '../native/device';

const minute = 60000;
const hour = 60 * minute;
const day = 24 * hour;
type Point = { t: number; y: number };
export type Forecast = {
  id: string;
  title: string;
  unit: string;
  threshold: number;
  current?: number;
  count: number;
  spanHours: number;
  status:
    | 'Collecting data'
    | 'No reliable crossing'
    | 'Risk forecast'
    | 'Threshold observed';
  etaHours?: number;
  range?: [number, number];
  slope?: number;
  validationMae?: number;
  horizonHours: number;
  reason: string;
  recommendation: string;
};
type Specification = {
  id: string;
  title: string;
  unit: string;
  threshold: number;
  direction: 1 | -1;
  window: number;
  duration: number;
  gap: number;
  horizon: number;
  min: number;
  movement: number;
  maxError: number;
  value: (m: Measurements) => number | undefined;
  compatible?: (m: Measurements, latest: Measurements) => boolean;
  recommendation: string;
};
const finite = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const percentUsed = (total?: number, free?: number) =>
  finite(total) && total > 0 && finite(free) && free >= 0 && free <= total
    ? (100 * (total - free)) / total
    : undefined;
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
};
// Robust Theil–Sen regression: median pairwise slope, median intercept.
export function fitTrend(points: Point[]) {
  const origin = points[0].t;
  const slopes: number[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (points[j].t > points[i].t)
        slopes.push(
          (points[j].y - points[i].y) / ((points[j].t - points[i].t) / hour),
        );
    }
  }
  const slope = slopes.length ? median(slopes) : 0;
  const intercept = median(
    points.map(p => p.y - (slope * (p.t - origin)) / hour),
  );
  return {
    slope,
    predict: (t: number) => intercept + (slope * (t - origin)) / hour,
  };
}
const specs: Specification[] = [
  {
    id: 'thermal',
    title: 'Battery overheating',
    unit: '°C',
    threshold: 43,
    direction: 1,
    window: hour,
    duration: 5 * minute,
    gap: 3 * minute,
    horizon: 2,
    min: 8,
    movement: 0.8,
    maxError: 1.5,
    value: m =>
      finite(m.temperature) && m.temperature >= -20 && m.temperature <= 90
        ? m.temperature
        : undefined,
    compatible: (m, l) =>
      m.chargingStatus === l.chargingStatus && m.source === l.source,
    recommendation:
      'Reduce intensive use and review charging and ambient temperature.',
  },
  {
    id: 'battery',
    title: 'Battery depletion',
    unit: '%',
    threshold: 10,
    direction: -1,
    window: 2 * hour,
    duration: 10 * minute,
    gap: 3 * minute,
    horizon: 12,
    min: 8,
    movement: 3,
    maxError: 4,
    value: m =>
      m.chargingStatus === 'Discharging' &&
      finite(m.batteryPercent) &&
      m.batteryPercent >= 0 &&
      m.batteryPercent <= 100
        ? m.batteryPercent
        : undefined,
    compatible: (m, l) =>
      m.chargingStatus === l.chargingStatus && m.source === l.source,
    recommendation: 'Plan a recharge and review unusually fast discharge.',
  },
  {
    id: 'charge',
    title: 'Charging target (85%)',
    unit: '%',
    threshold: 85,
    direction: 1,
    window: hour,
    duration: 10 * minute,
    gap: 3 * minute,
    horizon: 4,
    min: 8,
    movement: 3,
    maxError: 4,
    value: m =>
      m.chargingStatus === 'Charging' &&
      finite(m.batteryPercent) &&
      m.batteryPercent >= 0 &&
      m.batteryPercent <= 100
        ? m.batteryPercent
        : undefined,
    compatible: (m, l) =>
      m.chargingStatus === l.chargingStatus && m.source === l.source,
    recommendation:
      'Charging speeds vary; the estimate is not a time-to-full guarantee.',
  },
  {
    id: 'storage',
    title: 'Critical storage pressure',
    unit: 'GiB free',
    threshold: 1,
    direction: -1,
    window: 30 * day,
    duration: 3 * day,
    gap: 2 * day,
    horizon: 30 * 24,
    min: 12,
    movement: 0.25,
    maxError: 1,
    value: m =>
      finite(m.storageAvailable) && m.storageAvailable >= 0
        ? m.storageAvailable / 1024 ** 3
        : undefined,
    recommendation:
      'Back up important files and remove unnecessary downloads before storage runs low.',
  },
  {
    id: 'memory',
    title: 'High memory utilization',
    unit: '%',
    threshold: 90,
    direction: 1,
    window: 30 * minute,
    duration: 5 * minute,
    gap: 3 * minute,
    horizon: 0.5,
    min: 8,
    movement: 5,
    maxError: 8,
    value: m => percentUsed(m.ramTotal, m.ramAvailable),
    recommendation:
      'Review running applications; Android manages RAM dynamically.',
  },
];
function thin(points: Point[], n = 80) {
  return points.length <= n
    ? points
    : Array.from(
        { length: n },
        (_, i) => points[Math.round((i * (points.length - 1)) / (n - 1))],
      );
}
export function forecastHealth(
  samples: Measurements[],
  now = Date.now(),
): Forecast[] {
  const distinct = new Map<number, Measurements>();
  for (const m of samples)
    if (finite(m.timestamp) && m.timestamp <= now && m.timestamp > 0)
      distinct.set(m.timestamp, m);
  const ordered = [...distinct.values()].sort(
    (a, b) => b.timestamp! - a.timestamp!,
  );
  const shortForecasts = specs.map(spec => {
    const latest = ordered[0];
    const current = latest ? spec.value(latest) : undefined;
    const points: Point[] = [];
    if (latest && finite(current) && now - latest.timestamp! <= spec.gap) {
      for (const m of ordered) {
        if (latest.timestamp! - m.timestamp! > spec.window) break;
        if (spec.compatible && !spec.compatible(m, latest)) break;
        const y = spec.value(m);
        if (!finite(y)) continue;
        if (
          points.length &&
          points[points.length - 1].t - m.timestamp! > spec.gap
        )
          break;
        points.push({ t: m.timestamp!, y });
      }
    }
    points.reverse();
    const span =
      points.length > 1 ? points[points.length - 1].t - points[0].t : 0;
    const base = {
      id: spec.id,
      title: spec.title,
      unit: spec.unit,
      threshold: spec.threshold,
      current,
      count: points.length,
      spanHours: span / hour,
      horizonHours: spec.horizon,
      recommendation: spec.recommendation,
    };
    const result = (
      status: Forecast['status'],
      reason: string,
      extra: Partial<Forecast> = {},
    ): Forecast => ({ ...base, status, reason, ...extra });
    if (!points.length)
      return result(
        'Collecting data',
        'No sufficiently recent compatible reading.',
      );
    if ((current! - spec.threshold) * spec.direction >= 0)
      return result(
        'Threshold observed',
        'Latest measurement is already at or beyond the advisory threshold.',
      );
    if (points.length < spec.min || span < spec.duration)
      return result(
        'Collecting data',
        'More continuous, compatible observations are needed.',
      );
    const series = thin(points);
    const split = Math.floor(series.length * 0.75);
    const train = series.slice(0, split);
    const validation = series.slice(split);
    const initial = fitTrend(train);
    const errors = validation.map(p => Math.abs(initial.predict(p.t) - p.y));
    const mae = errors.reduce((a, b) => a + b, 0) / errors.length;
    const model = fitTrend(series);
    const slope = model.slope;
    const extra = { slope, validationMae: mae };
    if (
      mae > spec.maxError ||
      slope * spec.direction <= 0 ||
      initial.slope * spec.direction <= 0 ||
      (slope * spec.direction * span) / hour < spec.movement
    )
      return result(
        'No reliable crossing',
        'Trend is weak, unstable, moving away, or did not predict held-out readings accurately.',
        extra,
      );
    // Use measured current as starting point; uncertainty is a sensitivity band, not a calibrated confidence interval.
    const distance = (spec.threshold - current!) * spec.direction;
    const speed = slope * spec.direction;
    const eta = distance / speed;
    const slopeError = Math.max(
      Math.abs(initial.slope - slope),
      mae / (span / hour),
      speed * 0.1,
    );
    if (
      eta > spec.horizon ||
      eta > Math.max((span / hour) * 4, spec.duration / hour) ||
      speed <= slopeError
    )
      return result(
        'No reliable crossing',
        'Estimated crossing is outside the supported forecast window or rate is too uncertain.',
        extra,
      );
    const lower = Math.max(0, (distance - mae) / (speed + slopeError));
    const upper = (distance + mae) / (speed - slopeError);
    if (upper > spec.horizon)
      return result(
        'No reliable crossing',
        'Uncertainty extends beyond the supported forecast horizon.',
        extra,
      );
    return result(
      'Risk forecast',
      'Personalized robust trend fitted to real readings; assumes similar conditions.',
      { ...extra, etaHours: eta, range: [lower, upper] },
    );
  });
  return [...shortForecasts, ...longTermForecasts(ordered, now)];
}
// Daily medians avoid giving heavily sampled days disproportionate weight.
function longTermForecasts(ordered: Measurements[], now: number): Forecast[] {
  const source = ordered.find(
    m =>
      m.chargingStatus === 'Charging' && m.source && m.source !== 'Unplugged',
  )?.source;
  const metrics = [
    {
      id: 'capacity',
      title: 'Battery capacity proxy decline',
      recommendation:
        'Compare repeated charge-cycle measurements or ask a technician to measure battery capacity.',
      measure: (m: Measurements) =>
        m.chargingStatus === 'Discharging' &&
        finite(m.batteryPercent) &&
        m.batteryPercent >= 40 &&
        m.batteryPercent <= 70 &&
        finite(m.chargeCounterUah) &&
        m.chargeCounterUah > 0
          ? m.chargeCounterUah / (m.batteryPercent / 100)
          : undefined,
      detail:
        'Android remaining charge divided by state of charge is only a capacity proxy, not measured state of health.',
    },
    {
      id: 'charging-performance',
      title: 'Charging performance decline',
      recommendation:
        'Repeat comparable ChargeLab tests with a known-good charger and cable. The cause cannot be identified from this trend alone.',
      measure: (m: Measurements) =>
        source &&
        m.source === source &&
        m.chargingStatus === 'Charging' &&
        finite(m.batteryPercent) &&
        m.batteryPercent >= 30 &&
        m.batteryPercent <= 55 &&
        finite(m.currentUa) &&
        m.currentUa > 0 &&
        finite(m.voltage) &&
        m.voltage > 0
          ? (m.currentUa * m.voltage) / 1000000
          : undefined,
      detail:
        'Battery-side watts at similar charge levels, temperature and source; charger, cable and phone activity may still differ.',
    },
  ];
  return metrics.map(metric => {
    const buckets = new Map<number, number[]>();
    for (const item of ordered) {
      if (
        now - item.timestamp! > 30 * day ||
        !finite(item.temperature) ||
        item.temperature < 22 ||
        item.temperature > 36
      )
        continue;
      const value = metric.measure(item);
      if (!finite(value) || value <= 0) continue;
      const bucket = Math.floor(item.timestamp! / day) * day;
      const values = buckets.get(bucket) ?? [];
      values.push(value);
      buckets.set(bucket, values);
    }
    const daily = [...buckets.entries()]
      .filter(([, v]) => v.length >= 3)
      .map(([t, v]) => ({ t, y: median(v) }))
      .sort((a, b) => a.t - b.t);
    const baseline =
      daily.length >= 3 ? median(daily.slice(0, 3).map(p => p.y)) : undefined;
    const points = baseline
      ? daily.map(p => ({ t: p.t, y: (p.y / baseline) * 100 }))
      : [];
    const current = points.length
      ? median(points.slice(-3).map(p => p.y))
      : undefined;
    const span =
      daily.length > 1 ? (daily[daily.length - 1].t - daily[0].t) / hour : 0;
    const base: Forecast = {
      id: metric.id,
      title: metric.title,
      unit: '% of initial baseline',
      threshold: 80,
      current,
      count: daily.length,
      spanHours: span,
      horizonHours: 30 * 24,
      status: 'Collecting data',
      reason:
        metric.detail +
        ' Requires at least 10 comparable daily medians across 10 days.',
      recommendation: metric.recommendation,
    };
    if (
      daily.length < 10 ||
      span < 9 * 24 ||
      now - daily[daily.length - 1].t > 3 * day ||
      daily.some((p, i) => i > 0 && p.t - daily[i - 1].t > 4 * day) ||
      current === undefined
    )
      return base;
    const split = Math.floor(points.length * 0.75);
    const train = fitTrend(points.slice(0, split));
    const check = points.slice(split);
    const mae =
      check.reduce((sum, p) => sum + Math.abs(train.predict(p.t) - p.y), 0) /
      check.length;
    const model = fitTrend(points);
    const speed = -model.slope;
    const slopeError = Math.max(
      Math.abs(train.slope - model.slope),
      mae / span,
      Math.abs(speed) * 0.1,
    );
    const evaluated = { ...base, slope: model.slope, validationMae: mae };
    if (current <= 80 && points.slice(-3).every(p => p.y <= 80))
      return {
        ...evaluated,
        status: 'Threshold observed',
        reason:
          metric.detail +
          ' Three comparable daily medians are at least 20% below the initial baseline.',
      };
    if (
      mae > 8 ||
      train.slope >= 0 ||
      speed <= slopeError ||
      speed * span < 5 ||
      current <= 80
    )
      return {
        ...evaluated,
        status: 'No reliable crossing',
        reason:
          metric.detail +
          ' No consistent, validated decline towards the advisory threshold.',
      };
    const eta = (current - 80) / speed;
    const lower = Math.max(0, (current - 80 - mae) / (speed + slopeError));
    const upper = (current - 80 + mae) / (speed - slopeError);
    if (eta > span * 2 || upper > 30 * 24)
      return {
        ...evaluated,
        status: 'No reliable crossing',
        reason:
          metric.detail + ' Crossing is beyond the supported forecast horizon.',
      };
    return {
      ...evaluated,
      status: 'Risk forecast',
      etaHours: eta,
      range: [lower, upper],
      reason:
        metric.detail +
        ' Forecast of a 20% decline from this phone’s observed baseline, not an exact hardware failure date.',
    };
  });
}

export function timeLabel(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

// Group only contiguous charging observations, preserving incomplete sessions.
export function observedChargingSessions(samples: Measurements[]) {
  const ordered = [
    ...new Map(
      samples.filter(m => finite(m.timestamp)).map(m => [m.timestamp!, m]),
    ).values(),
  ].sort((a, b) => a.timestamp! - b.timestamp!);
  const result: Array<{
    start: number;
    end: number;
    source?: string;
    percentageChange?: number;
    complete: boolean;
    count: number;
  }> = [];
  let group: Measurements[] = [];
  let startObserved = false;
  const flush = (endObserved: boolean) => {
    if (!group.length) return;
    const first = group[0],
      last = group[group.length - 1];
    result.push({
      start: first.timestamp!,
      end: last.timestamp!,
      source: first.source,
      count: group.length,
      percentageChange:
        finite(first.batteryPercent) && finite(last.batteryPercent)
          ? last.batteryPercent - first.batteryPercent
          : undefined,
      complete: startObserved && endObserved && group.length >= 2,
    });
    group = [];
    startObserved = false;
  };
  for (let i = 0; i < ordered.length; i++) {
    const m = ordered[i],
      previous = ordered[i - 1];
    const continuous =
      !!previous && m.timestamp! - previous.timestamp! <= 3 * minute;
    if (!continuous) flush(false);
    if (m.chargingStatus === 'Charging') {
      if (group.length && group[0].source !== m.source) flush(false);
      if (!group.length)
        startObserved =
          continuous &&
          previous.chargingStatus !== undefined &&
          previous.chargingStatus !== 'Charging';
      group.push(m);
    } else if (group.length) {
      flush(continuous && m.chargingStatus !== undefined);
    }
  }
  flush(false);
  return result.reverse();
}
