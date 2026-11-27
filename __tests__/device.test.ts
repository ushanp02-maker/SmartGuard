import { NativeModules } from 'react-native';
import {
  bytes,
  format,
  readDevice,
  used,
  utilization,
} from '../src/native/device';

test('retains zeroes and leaves unsupported readings unavailable', () => {
  expect(format(0, '%')).toBe('0%');
  expect(format(undefined, '%')).toBe('Unavailable');
  expect(bytes(0)).toBe('0.00 GiB');
  expect(used(100, 100)).toBe(0);
  expect(utilization(100, 30)).toBe(70);
  expect(utilization(100)).toBeUndefined();
});

test('the JS bridge returns Android readings and preserves absent metrics', async () => {
  NativeModules.DeviceHealth = {
    read: jest.fn().mockResolvedValue({ batteryPercent: 62 }),
  };
  await expect(readDevice()).resolves.toEqual({ batteryPercent: 62 });
  delete NativeModules.DeviceHealth;
  await expect(readDevice()).rejects.toThrow(
    'require the SmartGuard Android build',
  );
});
