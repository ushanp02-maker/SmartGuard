import { catalogue } from './deviceCatalogue';

export type Identity = {
  manufacturer?: string;
  brand?: string;
  model?: string;
  device?: string;
  product?: string;
  board?: string;
  hardware?: string;
  android?: string;
  api?: number;
  fingerprint?: string;
  securityPatch?: string;
  buildTags?: string;
  socManufacturer?: string;
  socModel?: string;
  abis?: string[];
  cores?: number;
  ramTotal?: number;
  storageTotal?: number;
  storageDeviceTotal?: number;
  displayModes?: string[];
  width?: number;
  height?: number;
  density?: number;
  refreshRate?: number;
  peakRefreshRate?: number;
  features?: string[];
  sensors?: string[];
  cameras?: string[];
};
const normalize = (value?: string) => value?.trim().toLowerCase();
const available = (value?: string) => {
  const normalized = normalize(value);
  return normalized &&
    !['unknown', 'unavailable', 'n/a', 'null', 'none'].includes(normalized)
    ? value?.trim()
    : undefined;
};
const plausible = (value?: number) =>
  value !== undefined && Number.isFinite(value) && value > 0
    ? value
    : undefined;
const normalizeSoc = (value?: string) =>
  normalize(value)?.replace(/[^a-z0-9]/g, '');

export function identifyReference(identity: Identity) {
  const model = normalize(identity.model);
  return model
    ? catalogue.find(ref => ref.ids.some(id => normalize(id) === model))
    : undefined;
}

export type CheckStatus =
  | 'Matched'
  | 'Mismatch detected'
  | 'Further verification required'
  | 'Unavailable';
type Check = {
  label: string;
  observed: string;
  expected: string;
  status: CheckStatus;
  reason: string;
};

export function assess(identity: Identity) {
  const reference = identifyReference(identity);
  const checks: Check[] = [];
  const check = (
    label: string,
    observed: string | undefined,
    expected: string | undefined,
    matches: boolean,
    reason: string,
    advisory = false,
  ) => {
    checks.push({
      label,
      observed: observed ?? 'Unavailable',
      expected: expected ?? 'No comparable reference',
      status:
        !observed || !expected
          ? 'Unavailable'
          : matches
          ? 'Matched'
          : advisory
          ? 'Further verification required'
          : 'Mismatch detected',
      reason,
    });
  };
  const compareText = (
    label: string,
    value: string | undefined,
    expected: string[] | undefined,
    reason: string,
  ) =>
    check(
      label,
      available(value),
      expected?.join(' / '),
      !!expected?.some(item => normalize(item) === normalize(value)),
      reason,
    );
  compareText(
    'Manufacturer',
    identity.manufacturer,
    reference && [reference.maker],
    'Android manufacturer compared with the catalogue.',
  );
  compareText(
    'Brand',
    identity.brand,
    reference && [...new Set([reference.brand, reference.maker])],
    'Android brand compared with the catalogue.',
  );
  compareText(
    'Model number',
    identity.model,
    reference?.ids,
    'Exact match against a documented model identifier.',
  );
  const maker = normalize(available(identity.manufacturer));
  const verifiedName =
    reference && maker === normalize(reference.maker)
      ? reference.name
      : undefined;
  check(
    'Commercial model name',
    verifiedName,
    reference?.name,
    !!verifiedName,
    'Resolved locally from the Android manufacturer and model. This uses the same evidence as the identity rows.',
  );
  check(
    'Product name',
    available(identity.product),
    undefined,
    false,
    'Android reports an internal firmware product name. Manufacturer retail specifications do not publish a corresponding value.',
  );
  check(
    'Hardware identifier',
    available(identity.hardware),
    undefined,
    false,
    'Android reports a platform identifier. Manufacturer retail specifications do not publish a corresponding value.',
  );

  const socNames = [
    ...(reference?.soc ?? []),
    ...(reference?.socAliases ?? []),
  ];
  const hardwareAlias = available(identity.hardware);
  const soc =
    available(identity.socModel) ??
    (hardwareAlias &&
    socNames.some(name => normalizeSoc(name) === normalizeSoc(hardwareAlias))
      ? hardwareAlias
      : undefined);
  check(
    'Chipset',
    soc,
    reference?.soc?.join(' / '),
    !!soc && socNames.some(name => normalizeSoc(name) === normalizeSoc(soc)),
    'Compares the Android SoC name or a known platform alias. OEM naming may require manual review.',
  );

  const physicalRam = plausible(identity.ramTotal);
  const ramGiB =
    physicalRam === undefined ? undefined : physicalRam / 1024 ** 3;
  check(
    'Physical RAM',
    ramGiB === undefined ? undefined : `${ramGiB.toFixed(2)} GiB usable`,
    reference && `${reference.ram.join(' / ')} GB installed`,
    ramGiB !== undefined &&
      !!reference?.ram.some(
        size => ramGiB >= size * 0.74 && ramGiB <= size * 1.05,
      ),
    'Android excludes reserved memory. A missing regional RAM configuration can need manual review.',
  );

  const physical = plausible(identity.storageDeviceTotal);
  const volume = plausible(identity.storageTotal);
  const capacity = physical ?? volume;
  const storageGB = capacity === undefined ? undefined : capacity / 1e9;
  check(
    'Internal storage',
    storageGB === undefined
      ? undefined
      : `${storageGB.toFixed(1)} GB ${
          physical ? 'device capacity' : 'data volume'
        }`,
    reference && `${reference.storage.join(' / ')} GB advertised`,
    storageGB !== undefined &&
      !!reference?.storage.some(
        size =>
          storageGB >= size * (physical !== undefined ? 0.89 : 0.65) &&
          storageGB <= size * 1.07,
      ),
    'Uses Android’s device capacity when accessible. A data-volume fallback allows for space used by system partitions.',
  );

  const width = plausible(identity.width);
  const height = plausible(identity.height);
  const active =
    width && height
      ? `${Math.min(width, height)}×${Math.max(width, height)}`
      : undefined;
  const expected = reference?.display?.join('×');
  const modes = [
    ...new Set(
      [active, ...(identity.displayModes ?? [])].filter(
        (value): value is string => !!value,
      ),
    ),
  ];
  check(
    'Screen resolution',
    modes.join(' / ') || undefined,
    expected,
    !!expected && modes.includes(expected),
    'Checks the active resolution and any other modes reported by Android. Reduced active resolution alone can be a display setting.',
  );

  const abi = identity.abis?.join(', ') || undefined;
  check(
    'CPU architecture',
    abi,
    reference?.soc && 'arm64-v8a',
    !!identity.abis?.includes('arm64-v8a'),
    'Android exposes supported application ABIs. A 32-bit build can hide the physical CPU architecture.',
    true,
  );
  const peak = plausible(identity.peakRefreshRate);
  const refresh = peak ?? plausible(identity.refreshRate);
  check(
    'Refresh rate',
    refresh === undefined
      ? undefined
      : `${Math.round(refresh)} Hz ${peak ? 'supported' : 'active'}`,
    reference?.refreshHz ? `Up to ${reference.refreshHz} Hz` : undefined,
    !!refresh &&
      !!reference?.refreshHz &&
      Math.abs(refresh - reference.refreshHz) < 2,
    'Refresh rates depend on display modes, software policy and power settings.',
    true,
  );
  check(
    'Android version',
    identity.api
      ? `${identity.android ?? 'Android'} (API ${identity.api})`
      : available(identity.android),
    reference && `Launch API ${reference.minimumApi} or later`,
    (identity.api ?? 0) >= (reference?.minimumApi ?? Infinity),
    'Firmware changes and OS upgrades are legitimate.',
    true,
  );
  const fingerprint = available(identity.fingerprint);
  check(
    'Firmware fingerprint',
    fingerprint,
    reference && `${reference.brand} or ${reference.maker} brand prefix`,
    !!reference &&
      [reference.brand, reference.maker].some(brand =>
        normalize(fingerprint)?.startsWith(normalize(brand) + '/'),
      ),
    'This checks a manufacturer prefix only. Regional and custom firmware can differ.',
    true,
  );
  const observedFeatures = identity.features;
  const listFeatures = (
    label: string,
    expectedFeatures: string[] | undefined,
    observed: string[] | undefined,
  ) => {
    check(
      label,
      observed ? observed.join(', ') || 'None reported' : undefined,
      expectedFeatures?.join(', '),
      !!expectedFeatures?.every(feature => observed?.includes(feature)),
      'Android availability may vary by firmware. Missing flags call for physical verification.',
      true,
    );
  };
  listFeatures(
    'Hardware features',
    reference?.features,
    observedFeatures?.filter(feature =>
      feature.startsWith('android.hardware.camera'),
    ),
  );
  const sensorFlags = observedFeatures?.filter(feature =>
    feature.startsWith('android.hardware.sensor.'),
  );
  listFeatures('Physical sensors', reference?.sensors, sensorFlags);
  for (const [view, index] of [
    ['Front', 0],
    ['Rear', 1],
  ] as const) {
    const dimensions =
      identity.cameras
        ?.filter(camera => camera.startsWith(view))
        .map(camera => camera.match(/(\d+)×(\d+)/))
        .filter(match => match !== null)
        .map(match => (Number(match[1]) * Number(match[2])) / 1e6) ?? [];
    const megapixels = dimensions.length ? Math.max(...dimensions) : undefined;
    const expectedMp = reference?.camerasMp?.[index];
    check(
      `${view} camera`,
      megapixels === undefined
        ? undefined
        : `${megapixels.toFixed(1)} MP reported`,
      expectedMp === undefined ? undefined : `${expectedMp} MP advertised`,
      megapixels !== undefined &&
        expectedMp !== undefined &&
        Math.abs(megapixels - expectedMp) <= expectedMp * 0.15,
      'Android may expose binned output or hide physical lenses. Review differences using the camera app.',
      true,
    );
  }
  const hardwareChecks = checks.filter(item =>
    [
      'Chipset',
      'Physical RAM',
      'Internal storage',
      'Screen resolution',
    ].includes(item.label),
  );
  const matched = checks.filter(item => item.status === 'Matched').length;
  const mismatches = checks.filter(
    item => item.status === 'Mismatch detected',
  ).length;
  const review = checks.some(
    item => item.status === 'Further verification required',
  );
  const overall = !reference
    ? available(identity.model)
      ? 'Unsupported device model'
      : 'Insufficient comparison data'
    : mismatches
    ? 'Specification mismatch — further review needed'
    : review
    ? 'Further verification required'
    : hardwareChecks.some(item => item.status === 'Matched') && matched >= 5
    ? 'Available specifications are consistent'
    : 'Insufficient comparison data';
  return { reference, verifiedName, checks, overall, matched, mismatches };
}

export function validImei(value: string) {
  if (!/^\d{15}$/.test(value) || /^0+$/.test(value)) {
    return false;
  }
  return (
    [...value].reduce((sum, digit, index) => {
      const number = Number(digit) * (index % 2 === 0 ? 1 : 2);
      return sum + (number > 9 ? number - 9 : number);
    }, 0) %
      10 ===
    0
  );
}
