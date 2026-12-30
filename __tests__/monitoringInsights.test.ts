
import { summarizeTemperatures } from '../src/services/monitoringInsights';

describe('summarizeTemperatures', () => {
  test('calculates minimum, maximum and average temperatures', () => {
    const result = summarizeTemperatures([30, 32, 35, 31, 34]);

    expect(result).toEqual({
      minimum: 30,
      maximum: 35,
      average: 32.4,
      count: 5,
    });
  });

  test('handles a single temperature reading', () => {
    const result = summarizeTemperatures([28]);

    expect(result).toEqual({
      minimum: 28,
      maximum: 28,
      average: 28,
      count: 1,
    });
  });

  test('returns undefined when there are no readings', () => {
    const result = summarizeTemperatures([]);

    expect(result).toBeUndefined();
  });

  test('ignores invalid temperature readings', () => {
    const result = summarizeTemperatures([30, NaN, 35]);

    expect(result).toEqual({
      minimum: 30,
      maximum: 35,
      average: 32.5,
      count: 2,
    });
  });
});
