import { NativeModules } from 'react-native';
import {
  assess,
  identifyReference,
  validImei,
} from '../src/services/authenticity';
import {
  advisory,
  batteryEstimate,
  chargeStats,
  chargingPower,
  healthInsights,
  records,
  Report,
  reportText,
  saveRecord,
} from '../src/services/investment';
import { verifyPhoto } from '../src/services/referenceImages';
import type { Measurements } from '../src/native/device';

const pixel = {
  model: 'Pixel 8',
  manufacturer: 'Google',
  brand: 'google',
  socModel: 'zuma',
  abis: ['arm64-v8a'],
  ramTotal: 7.5e9,
  storageTotal: 112e9,
  width: 1080,
  height: 2400,
  api: 35,
  fingerprint: 'google/shiba/shiba:15/version',
  buildTags: 'release-keys',
};

test('resolves a model and explains consistent device evidence', () => {
  expect(identifyReference(pixel)?.name).toBe('Pixel 8');
  const result = assess(pixel);
  expect(result.overall).toBe('Available checks consistent — likely genuine');
  expect(result.checks.find(item => item.label === 'Cameras')?.status).toBe(
    'Not applicable',
  );
});

test('accepts regional aliases and reserved memory', () => {
  const result = assess({
    model: 'SM-S921U1',
    manufacturer: 'Samsung',
    brand: 'Samsung',
    socModel: 'SM8650',
    ramTotal: 7.1e9,
    storageTotal: 450e9,
    width: 1080,
    height: 2340,
    api: 34,
    abis: ['arm64-v8a'],
  });
  expect(result.reference?.name).toBe('Galaxy S24');
  expect(
    result.checks.find(item => item.label === 'Physical RAM')?.status,
  ).toBe('Matched');
  expect(
    result.checks.find(item => item.label === 'Internal data volume')?.status,
  ).toBe('Matched');
});

test('flags multiple contradictions but handles firmware modification separately', () => {
  expect(
    assess({ ...pixel, manufacturer: 'Generic', ramTotal: 2e9 }).overall,
  ).toBe('Potential counterfeit device');
  expect(assess({ ...pixel, buildTags: 'test-keys' }).overall).toBe(
    'Further verification required',
  );
});

test('unknown models and unsupported readings do not imply a counterfeit', () => {
  expect(assess({ model: 'Uncatalogued' }).overall).toBe(
    'Insufficient verification data',
  );
  expect(
    assess({ model: 'Pixel 8', socModel: 'unknown' }).checks.find(
      item => item.label === 'Processor',
    )?.status,
  ).toBe('Unavailable');
});

test('validates IMEI length, digits and checksum', () => {
  expect(validImei('490154203237518')).toBe(true);
  for (const input of [
    '490154203237519',
    '49015420323751',
    'abcdefghijklmn1',
    '000000000000000',
  ])
    expect(validImei(input)).toBe(false);
});

test('requires an allowlisted image host and image-specific reusable licence', () => {
  const metadata = {
    url: 'https://upload.wikimedia.org/example.jpg',
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    extmetadata: {
      Artist: { value: '<b>Photographer</b>' },
      LicenseShortName: { value: 'CC BY-SA 4.0' },
    },
  };
  expect(verifyPhoto(metadata)?.credit).toBe('Photographer');
  expect(
    verifyPhoto({
      ...metadata,
      url: 'https://upload.wikimedia.org.attacker.test/example.jpg',
    }),
  ).toBeUndefined();
  expect(
    verifyPhoto({
      ...metadata,
      extmetadata: { LicenseShortName: { value: 'Copyrighted' } },
    }),
  ).toBeUndefined();
});

const report: Report = {
  mode: 'Second-hand',
  timestamp: 1710000000000,
  identity: pixel,
  health: { batteryPercent: 52 },
  results: [
    {
      label: 'Display',
      status: 'User-confirmed',
      detail: 'Patterns inspected.',
    },
    { label: 'Touchscreen', status: 'Passed', detail: '20 of 20 regions.' },
    { label: 'Speaker', status: 'Not tested', detail: 'No result.' },
  ],
};
test('keeps unperformed tests visible and reports failed completed tests', () => {
  expect(advisory(report)).toBe('Insufficient information');
  expect(reportText(report)).toContain('Speaker: Not tested');
  expect(reportText(report)).toContain('Model: Pixel 8');
  expect(
    advisory({
      ...report,
      results: [{ label: 'Display', status: 'Failed', detail: 'Dead pixel' }],
    }),
  ).toBe('Significant issues detected');
});

test('converts microamps into estimated battery-side watts and rejects inverted or unknown current', () => {
  expect(
    chargingPower({
      chargingStatus: 'Charging',
      currentUa: 2000000,
      voltage: 4,
    }),
  ).toBe(8);
  expect(
    chargingPower({
      chargingStatus: 'Charging',
      currentUa: -2000000,
      voltage: 4,
    }),
  ).toBeUndefined();
  expect(
    chargingPower({ chargingStatus: 'Charging', voltage: 4 }),
  ).toBeUndefined();
  expect(
    chargingPower({
      chargingStatus: 'Discharging',
      currentUa: 2000000,
      voltage: 4,
    }),
  ).toBeUndefined();
});

test('computes valid charging sample statistics without counting full charge as interruption', () => {
  const row = { chargingStatus: 'Charging', currentUa: 1000000, voltage: 4 };
  const result = chargeStats([
    { ...row, timestamp: 1000, temperature: 31, batteryPercent: 48 },
    { ...row, timestamp: 2000 },
    { ...row, currentUa: 2000000, timestamp: 3000 },
    {
      chargingStatus: 'Full',
      timestamp: 4000,
      temperature: 33,
      batteryPercent: 49,
    },
  ]);
  expect(result).toMatchObject({
    validPower: 3,
    average: 16 / 3,
    peak: 8,
    interruptions: 0,
    temperatureChange: 2,
    percentageChange: 1,
    duration: 3000,
  });
  expect(
    chargeStats([
      row,
      { chargingStatus: 'Not charging' },
      row,
      { chargingStatus: 'Discharging' },
    ]).interruptions,
  ).toBe(2);
});

test('estimates using sustained contiguous evidence and withholds short, gapped or tapered estimates', () => {
  const samples: Measurements[] = [0, 1, 2, 3].map(index => ({
    timestamp: 600000 - index * 120000,
    batteryPercent: 54 - index,
    chargingStatus: 'Charging',
  }));
  expect(batteryEstimate(samples, true)).toEqual({ rate: 30, minutes: 92 });
  expect(batteryEstimate(samples.slice(0, 3), true)).toBeUndefined();
  expect(
    batteryEstimate(
      samples.map(sample => ({
        ...sample,
        batteryPercent: sample.batteryPercent! + 34,
      })),
      true,
    ),
  ).toBeUndefined();
  expect(
    batteryEstimate(
      samples.map(sample => ({ ...sample, timestamp: sample.timestamp! * 2 })),
      true,
    ),
  ).toBeUndefined();
});

test('detects recurring pressure and recent thermal warnings with evidence', () => {
  const samples = [0, 1, 2].map(index => ({
    timestamp: 100000 - index * 30000,
    thermal: 'Severe',
    temperature: 44 - index,
    lowMemory: true,
  }));
  expect(healthInsights(samples).map(item => item.label)).toEqual([
    'Elevated battery temperature',
    'Recurring thermal stress',
    'Recurring memory pressure',
  ]);
  expect(healthInsights([{ thermal: 'Moderate' }])).toEqual([]);
});

test('requests bounded historical ranges and serializes inspection payloads', async () => {
  const bridge = {
    history: jest
      .fn()
      .mockResolvedValue(
        JSON.stringify([
          JSON.stringify({ timestamp: 123, batteryPercent: 52 }),
        ]),
      ),
    saveRecord: jest.fn().mockResolvedValue(null),
  };
  NativeModules.DeviceHealth = bridge;
  try {
    await expect(records('health_sample', 100, 12)).resolves.toEqual([
      { timestamp: 123, batteryPercent: 52 },
    ]);
    expect(bridge.history).toHaveBeenCalledWith('health_sample', 100, 12);
    await saveRecord('inspection_report', report);
    expect(bridge.saveRecord).toHaveBeenCalledWith(
      'inspection_report',
      JSON.stringify(report),
    );
  } finally {
    delete NativeModules.DeviceHealth;
  }
});
