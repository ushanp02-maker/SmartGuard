// Advertised capacities are SKU-specific. Add regional configurations only with a source.
export type Reference = {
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
  socAliases?: string[];
  localImageSet?: string;
  refreshHz?: number;
  features?: string[];
  sensors?: string[];
  camerasMp?: [number, number];
};
export const catalogue: Reference[] = [
  {
    name: 'OPPO Find X8',
    maker: 'OPPO',
    brand: 'OPPO',
    ids: ['CPH2651'],
    source: 'https://www.oppo.com/en/smartphones/series-find-x/find-x8/specs/',
    ram: [12, 16],
    storage: [256, 512],
    minimumApi: 35,
    display: [1256, 2760],
    soc: ['MediaTek Dimensity 9400', 'MT6991'],
    refreshHz: 120,
  },
  {
    name: 'vivo X200 Pro',
    maker: 'vivo',
    brand: 'vivo',
    ids: ['V2413'],
    source: 'https://www.vivo.com/en/products/param/x200-pro',
    ram: [16],
    storage: [512],
    minimumApi: 35,
    display: [1260, 2800],
    soc: ['MediaTek Dimensity 9400', 'MT6991'],
    refreshHz: 120,
  },
  {
    name: 'realme GT 7 Pro',
    maker: 'realme',
    brand: 'realme',
    ids: ['RMX5011'],
    source: 'https://www.realme.com/global/realme-gt-7-pro/specs',
    ram: [12, 16],
    storage: [256, 512],
    minimumApi: 35,
    display: [1264, 2780],
    soc: ['Snapdragon 8 Elite', 'SM8750'],
    refreshHz: 120,
  },

  {
    name: 'Samsung Galaxy A16 5G',
    maker: 'Samsung',
    brand: 'Samsung',
    ids: ['SM-A166B', 'SM-A166B/DS'],
    source:
      'https://www.samsung.com/uk/business/smartphones/galaxy-a/galaxy-a16-5g-blue-black-128gb-sm-a166bzkdeub/',
    ram: [4],
    storage: [128],
    minimumApi: 34,
    display: [1080, 2340],
    soc: ['Samsung Exynos 1330'],
    socAliases: ['Exynos 1330', 'Exynos1330', 'S5E8535'],
    localImageSet: 'sm-a166b',
    refreshHz: 90,
    features: ['android.hardware.camera', 'android.hardware.camera.front'],
    sensors: [
      'android.hardware.sensor.accelerometer',
      'android.hardware.sensor.compass',
    ],
    camerasMp: [13, 50],
  },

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
