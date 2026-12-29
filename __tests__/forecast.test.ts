import {
  forecastHealth,
  fitTrend,
  observedChargingSessions,
} from '../src/services/forecast';
import type { Measurements } from '../src/native/device';
const now = Date.UTC(2026, 11, 29, 12);
const samples = (
  f: (i: number) => Partial<Measurements>,
  n = 16,
  gap = 60000,
): Measurements[] =>
  Array.from({ length: n }, (_, i) => ({
    timestamp: now - (n - 1 - i) * gap,
    chargingStatus: 'Discharging',
    source: 'Unplugged',
    ...f(i),
  }));
const by = (m: Measurements[], id: string) =>
  forecastHealth(m, now).find(f => f.id === id)!;
test('learns a real rising thermal trend and returns a bounded time window', () => {
  const forecast = by(
    samples(i => ({ temperature: 35 + i * 0.4 })),
    'thermal',
  );
  expect(forecast.status).toBe('Risk forecast');
  expect(forecast.etaHours! * 60).toBeCloseTo(5, 1);
  expect(forecast.range![0]).toBeLessThan(forecast.etaHours!);
  expect(forecast.range![1]).toBeGreaterThan(forecast.etaHours!);
});
test('refuses stale, sparse and incompatible data', () => {
  expect(
    by(
      samples(i => ({ temperature: 35 + i * 0.4 }), 16, 10 * 60000),
      'thermal',
    ).status,
  ).toBe('Collecting data');
  expect(
    by(
      samples(i => ({
        temperature: 35 + i * 0.4,
        source: i < 13 ? 'AC adapter' : 'Unplugged',
      })),
      'thermal',
    ).status,
  ).toBe('Collecting data');
  expect(
    by([{ timestamp: now - 600000, temperature: 50 }], 'thermal').status,
  ).toBe('Collecting data');
});
test('does not forecast a flat or cooling temperature; flags observed thresholds', () => {
  expect(
    by(
      samples(i => ({ temperature: 40 - i * 0.1 })),
      'thermal',
    ).status,
  ).toBe('No reliable crossing');
  expect(
    by(
      samples(() => ({ temperature: 44 })),
      'thermal',
    ).status,
  ).toBe('Threshold observed');
});
test('learns storage depletion over multiple days', () => {
  const f = by(
    samples(
      i => ({ storageAvailable: (7 - i * 0.4) * 1024 ** 3 }),
      15,
      12 * 3600000,
    ),
    'storage',
  );
  expect(f.status).toBe('Risk forecast');
  expect(f.etaHours).toBeCloseTo(12);
});
test('robust fit handles one outlier', () => {
  expect(
    fitTrend(
      Array.from({ length: 12 }, (_, i) => ({
        t: now + i * 3600000,
        y: i === 5 ? 100 : i * 2,
      })),
    ).slope,
  ).toBeCloseTo(2);
});
test('no fabricated forecast when sensor is unavailable', () =>
  expect(
    by(
      samples(() => ({})),
      'thermal',
    ).status,
  ).toBe('Collecting data'));

test('capacity trends use comparable daily charge-counter data, not a manufactured health percentage', () => {
  const history: Measurements[] = [];
  for (let d = 0; d < 15; d++) {
    for (let i = 0; i < 4; i++) {
      history.push({
        timestamp: now - (14 - d) * 86400000 - i * 60000,
        batteryPercent: 50,
        temperature: 29,
        chargingStatus: 'Discharging',
        chargeCounterUah: (5000 - d * 60) * 500,
      });
    }
  }
  const forecast = by(history, 'capacity');
  expect(forecast.status).toBe('Risk forecast');
  expect(forecast.count).toBe(15);
  expect(forecast.etaHours).toBeGreaterThan(0);
  expect(
    by(
      history.map(sample => ({ ...sample, chargeCounterUah: undefined })),
      'capacity',
    ).status,
  ).toBe('Collecting data');
});

test('charging history treats gaps and unfinished sessions as incomplete', () => {
  const data = samples(
    i => ({
      chargingStatus: i === 0 || i === 5 ? 'Discharging' : 'Charging',
      source: 'AC adapter',
      batteryPercent: 40 + i,
    }),
    8,
  );
  const sessions = observedChargingSessions(data);
  expect(sessions[0].complete).toBe(false);
  expect(sessions[1].complete).toBe(true);
  expect(sessions[1].percentageChange).toBe(3);
});
