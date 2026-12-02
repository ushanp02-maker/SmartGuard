import { NativeModules } from 'react-native';

export type Measurements = {
  timestamp?: number;
  currentUa?: number;
  averageCurrentUa?: number;
  chargeCounterUah?: number;
  batteryPercent?: number;
  temperature?: number;
  voltage?: number;
  chargingStatus?: string;
  source?: string;
  batteryHealth?: string;
  thermal?: string;
  ramTotal?: number;
  ramAvailable?: number;
  lowMemory?: boolean;
  storageTotal?: number;
  storageAvailable?: number;
  manufacturer?: string;
  model?: string;
  android?: string;
};

export async function readDevice(): Promise<Measurements> {
  const monitor = NativeModules.DeviceHealth;
  if (!monitor) {
    throw new Error(
      'Device measurements require the SmartGuard Android build.',
    );
  }
  return monitor.read();
}

export function utilization(total?: number, free?: number) {
  return total && free !== undefined
    ? Math.round((100 * (total - free)) / total)
    : undefined;
}

export function format(value?: number, suffix = '') {
  return value === undefined ? 'Unavailable' : `${value}${suffix}`;
}

export function bytes(value?: number) {
  return value === undefined
    ? 'Unavailable'
    : `${(value / 1024 ** 3).toFixed(2)} GiB`;
}

export function used(total?: number, free?: number) {
  return total === undefined || free === undefined ? undefined : total - free;
}

export const deviceBridge = () => {
  const bridge = NativeModules.DeviceHealth;
  if (!bridge) {
    throw new Error('This feature requires the SmartGuard Android build.');
  }
  return bridge;
};
