export const demoSeries = {
  Battery: [
    [82, 79, 71, 68, 57, 51, 74],
    [72, 58, 83, 77, 54, 66, 80],
    [55, 81, 72, 67, 86, 71, 77],
  ],
  Temperature: [
    [29, 30, 29, 32, 35, 33, 31],
    [33, 31, 37, 34, 36, 31, 30],
    [30, 31, 32, 32, 34, 34, 33],
  ],
  Memory: [
    [43, 48, 51, 43, 60, 58, 55],
    [51, 63, 61, 70, 58, 64, 58],
    [44, 40, 45, 51, 57, 56, 60],
  ],
  Storage: [
    [69, 69, 70, 71, 71, 72, 72],
    [65, 65, 67, 69, 70, 70, 72],
    [56, 59, 60, 63, 67, 70, 72],
  ],
};
export const predictions = [
  ['Battery degradation', 'Low', 'Limit prolonged exposure to heat.'],
  [
    'Overheating',
    'Moderate',
    'Take a break from intensive apps if the phone feels hot.',
  ],
  [
    'Charging anomaly',
    'Low',
    'Use a compatible charger and inspect the cable if charging is intermittent.',
  ],
  [
    'Abnormal discharge',
    'Low',
    'Review battery usage in Android settings if drain increases.',
  ],
  [
    'Storage exhaustion',
    'Moderate',
    'Review large downloads and back up files before removing them.',
  ],
];
export const demoNotifications = [
  ['Thermal alert', 'Sample alert for sustained high battery temperature.'],
  ['Battery update', 'Sample notice for a completed charging session.'],
  ['Health warning', 'Sample reminder to review available storage.'],
  [
    'AI prediction',
    'Sample recommendation to review intensive background apps.',
  ],
];
