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
  width?: number;
  height?: number;
  density?: number;
  refreshRate?: number;
  features?: string[];
  sensors?: string[];
  cameras?: string[];
};
type Reference = {
  name: string;
  maker: string;
  brand: string;
  ids: string[];
  source: string;
  ram: number[];
  storage: number[];
  minimumApi: number;
  display?: [number, number];
  soc?: string[];
  images?: { label: string; url: string; credit: string }[];
};
const catalogue: Reference[] = [
  {
    name: 'Xiaomi 14',
    maker: 'Xiaomi',
    brand: 'Xiaomi',
    ids: ['23127PN0CG'],
    source: 'https://www.mi.com/global/xiaomi-14/specs/',
    ram: [12],
    storage: [256, 512],
    minimumApi: 34,
    display: [1200, 2670],
    soc: ['SM8650', 'Snapdragon 8 Gen 3'],
  },
  {
    name: 'Redmi Note 13 Pro 5G',
    maker: 'Xiaomi',
    brand: 'Redmi',
    ids: ['2312DRA50G'],
    source: 'https://www.mi.com/global/product/redmi-note-13-pro-5g/specs',
    ram: [8, 12],
    storage: [256, 512],
    minimumApi: 33,
    display: [1220, 2712],
    soc: ['SM7435', 'Snapdragon 7s Gen 2'],
  },
  {
    name: 'POCO F6',
    maker: 'Xiaomi',
    brand: 'POCO',
    ids: ['24069PC21G'],
    source: 'https://www.po.co/global/product/poco-f6/specs',
    ram: [8, 12],
    storage: [256, 512],
    minimumApi: 34,
    display: [1220, 2712],
    soc: ['SM8635', 'Snapdragon 8s Gen 3'],
  },

  {
    name: 'Pixel 8',
    maker: 'Google',
    brand: 'Google',
    ids: ['Pixel 8', 'G9BQD', 'GKWS6', 'GZPF0'],
    source: 'https://support.google.com/pixelphone/answer/7158570',
    ram: [8],
    storage: [128, 256],
    minimumApi: 34,
    display: [1080, 2400],
    soc: ['Tensor G3', 'zuma', 'S5P9865'],
  },
  {
    name: 'Pixel 8 Pro',
    maker: 'Google',
    brand: 'Google',
    ids: ['Pixel 8 Pro', 'GC3VE', 'G1MNW', 'GE9DP'],
    source: 'https://support.google.com/pixelphone/answer/7158570',
    ram: [12],
    storage: [128, 256, 512, 1024],
    minimumApi: 34,
    display: [1344, 2992],
    soc: ['Tensor G3', 'zuma', 'S5P9865'],
  },
  {
    name: 'Galaxy S24',
    maker: 'Samsung',
    brand: 'Samsung',
    ids: [
      'SM-S921B',
      'SM-S921B/DS',
      'SM-S921U',
      'SM-S921U1',
      'SM-S921W',
      'SM-S9210',
      'SM-S921N',
    ],
    source: 'https://www.samsung.com/global/galaxy/galaxy-s24/specs/',
    ram: [8],
    storage: [128, 256, 512],
    minimumApi: 34,
    display: [1080, 2340],
    soc: ['Exynos 2400', 's5e9945', 'Snapdragon 8 Gen 3', 'SM8650'],
  },
  {
    name: 'Nothing Phone (2)',
    maker: 'Nothing',
    brand: 'Nothing',
    ids: ['A065'],
    source: 'https://nothing.tech/pages/phone-2',
    ram: [8, 12],
    storage: [128, 256, 512],
    minimumApi: 33,
    display: [1080, 2412],
    soc: ['SM8475', 'Snapdragon 8+ Gen 1'],
  },
  {
    name: 'OnePlus 12',
    maker: 'OnePlus',
    brand: 'OnePlus',
    ids: ['CPH2573', 'CPH2581', 'CPH2583', 'PJD110'],
    source: 'https://www.oneplus.com/global/12/specs',
    ram: [12, 16, 24],
    storage: [256, 512, 1024],
    minimumApi: 34,
    display: [1440, 3168],
    soc: ['SM8650', 'Snapdragon 8 Gen 3'],
  },
];
const normalize = (value?: string) => value?.trim().toLowerCase();
export function identifyReference(identity: Identity) {
  return catalogue.find(ref =>
    ref.ids.some(id => normalize(id) === normalize(identity.model)),
  );
}
export type CheckStatus =
  | 'Matched'
  | 'Mismatch detected'
  | 'Unavailable'
  | 'Not applicable'
  | 'Further verification required';
export function assess(identity: Identity) {
  const reference = identifyReference(identity);
  const checks: {
    label: string;
    observed: string;
    expected: string;
    status: CheckStatus;
    reason: string;
    hardware: boolean;
  }[] = [];
  const check = (
    label: string,
    observed: unknown,
    expected: unknown,
    matches: boolean,
    reason: string,
    hardware = true,
    uncertain = false,
  ) => {
    const status =
      expected === undefined
        ? 'Not applicable'
        : observed === undefined || observed === ''
        ? 'Unavailable'
        : matches
        ? 'Matched'
        : uncertain
        ? 'Further verification required'
        : 'Mismatch detected';
    checks.push({
      label,
      observed: String(observed ?? 'Unavailable'),
      expected: String(expected ?? 'No comparable reference'),
      status,
      reason,
      hardware,
    });
  };
  const available = (value?: string) =>
    normalize(value) === 'unknown' ? undefined : value;
  if (reference) {
    check(
      'Manufacturer',
      available(identity.manufacturer),
      reference.maker,
      normalize(identity.manufacturer) === normalize(reference.maker),
      'Compares the Android manufacturer string.',
    );
    check(
      'Brand',
      available(identity.brand),
      reference.brand,
      [reference.brand, reference.maker].some(
        brand => normalize(identity.brand) === normalize(brand),
      ),
      'Compares the Android brand string.',
    );
    check(
      'Model identifier',
      identity.model,
      reference.ids.join(', '),
      true,
      'Exact match against a catalogued model or regional alias.',
    );
    const soc = available(identity.socModel);
    check(
      'Processor',
      soc,
      reference.soc?.join(' / '),
      !!reference.soc?.some(item => normalize(item) === normalize(soc)),
      'Region-specific chips and Android aliases are possible.',
      true,
      true,
    );
    check(
      'CPU architecture',
      identity.abis?.join(', '),
      'arm64-v8a',
      !!identity.abis?.includes('arm64-v8a'),
      'Android reports supported application ABIs, which can differ from the physical CPU.',
      true,
      true,
    );
    const ram =
      identity.ramTotal === undefined ? undefined : identity.ramTotal / 1e9;
    const storage =
      identity.storageTotal === undefined
        ? undefined
        : identity.storageTotal / 1e9;
    check(
      'Physical RAM',
      ram?.toFixed(1),
      reference.ram.join(' / ') + ' GB',
      ram !== undefined &&
        reference.ram.some(size => ram >= size * 0.74 && ram <= size * 1.12),
      'Allows for reserved memory and all listed configurations.',
    );
    check(
      'Internal data volume',
      storage?.toFixed(1),
      reference.storage.join(' / ') + ' GB advertised',
      storage !== undefined &&
        reference.storage.some(
          size => storage >= size * 0.6 && storage <= size * 1.07,
        ),
      'Android data volumes exclude partitions. Review unusual volumes manually.',
      true,
      true,
    );
    const resolution =
      identity.width && identity.height
        ? `${identity.width}×${identity.height}`
        : undefined;
    check(
      'Active display mode',
      resolution,
      reference.display?.join('×'),
      resolution === reference.display?.join('×'),
      'A legitimate phone can select a lower display mode.',
      true,
      true,
    );
    check(
      'Android API',
      identity.api,
      `Launch API ${reference.minimumApi} or later`,
      (identity.api ?? 0) >= reference.minimumApi,
      'Older or custom firmware needs separate review.',
      false,
      true,
    );
    check(
      'Build fingerprint',
      identity.fingerprint,
      `Brand prefix ${reference.brand}`,
      !!normalize(identity.fingerprint)?.startsWith(
        normalize(reference.brand) + '/',
      ),
      'Custom firmware can change the fingerprint. The string can also be spoofed.',
      false,
      true,
    );
  }
  check(
    'Firmware tags',
    identity.buildTags,
    'release-keys',
    identity.buildTags === 'release-keys',
    'Build tags are an advisory firmware signal, not hardware-backed attestation.',
    false,
    true,
  );
  check(
    'Hardware features',
    identity.features?.join(', '),
    undefined,
    false,
    'No reliable per-variant feature comparison.',
  );
  check(
    'Physical sensors',
    identity.sensors?.join(', '),
    undefined,
    false,
    'Sensor names can differ by supplier and firmware.',
  );
  check(
    'Cameras',
    identity.cameras?.join(', '),
    undefined,
    false,
    'Accessible camera metadata may omit physical lenses.',
  );
  const hard = checks.filter(
    item => item.hardware && item.status === 'Mismatch detected',
  );
  const strongMatches = checks.filter(
    item => item.hardware && item.status === 'Matched',
  );
  const uncertain = checks.some(
    item => item.status === 'Further verification required',
  );
  const overall = !reference
    ? 'Insufficient verification data'
    : hard.length >= 2
    ? 'Potential counterfeit device'
    : hard.length || uncertain
    ? 'Further verification required'
    : strongMatches.length >= 4
    ? 'Available checks consistent — likely genuine'
    : 'Insufficient verification data';
  return { reference, checks, overall };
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
