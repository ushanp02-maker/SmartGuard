
import { summarizeTemperatures,
         getThermalGuidance, }
   from '../src/services/monitoringInsights';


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
  describe('getThermalGuidance', () => {
  it('returns normal guidance for normal status', () => {
    const result = getThermalGuidance('Normal');

    expect(result.level).toBe('normal');
    expect(result.title).toBe('Temperature guidance');
  });

  it('returns a warning for moderate thermal status', () => {
    const result = getThermalGuidance('Moderate');

    expect(result.level).toBe('warning');
    expect(result.title).toBe('Moderate thermal warning');
  });

  it('returns critical guidance for severe thermal status', () => {
    const result = getThermalGuidance('Severe');

    expect(result.level).toBe('critical');
    expect(result.title).toBe('High thermal warning');
  });

  it('returns critical guidance for emergency thermal status', () => {
    const result = getThermalGuidance('Emergency');

    expect(result.level).toBe('critical');
    expect(result.title).toBe('Critical thermal condition');
  });

  it('handles an undefined thermal status', () => {
    const result = getThermalGuidance(undefined);

    expect(result.level).toBe('normal');
  });
});
});
