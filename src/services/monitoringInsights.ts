
export type TemperatureSummary = {
  minimum: number;
  maximum: number;
  average: number;
  count: number;
};

export function summarizeTemperatures(
  readings: number[],
): TemperatureSummary | undefined {
  const validReadings = readings.filter(Number.isFinite);

  if (validReadings.length === 0) {
    return undefined;
  }

  const total = validReadings.reduce(
    (sum, value) => sum + value,
    0,
  );

  return {
    minimum: Math.min(...validReadings),
    maximum: Math.max(...validReadings),
    average:
      Math.round((total / validReadings.length) * 10) / 10,
    count: validReadings.length,
  };
}

export type ThermalGuidance = {
  title: string;
  message: string;
  level: 'normal' | 'warning' | 'critical';
};

export function getThermalGuidance(
  status?: string,
): ThermalGuidance {
  switch (status?.toLowerCase()) {
    case 'moderate':
      return {
        title: 'Moderate thermal warning',
        message:
          'Your device is getting warm. Reduce intensive app usage and keep it in a cool, ventilated place.',
        level: 'warning',
      };

    case 'severe':
    case 'critical':
      return {
        title: 'High thermal warning',
        message:
          'Your device is reporting high thermal pressure. Stop intensive activities and allow the device to cool down.',
        level: 'critical',
      };

    case 'emergency':
    case 'shutdown':
      return {
        title: 'Critical thermal condition',
        message:
          'Your device reports an emergency thermal condition. Stop using it and allow it to cool down safely.',
        level: 'critical',
      };

    default:
      return {
        title: 'Temperature guidance',
        message:
          'Avoid leaving your phone in direct sunlight, especially while charging.',
        level: 'normal',
      };
  }
}