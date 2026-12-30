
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
    average: Math.round(
      (total / validReadings.length) * 10,
    ) / 10,
    count: validReadings.length,
  };
}
