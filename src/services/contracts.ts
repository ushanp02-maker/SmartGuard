import type { Measurements } from '../native/device';

export type User = { name: string; email: string };

export interface Authentication {
  signIn(email: string, password: string): Promise<User>;
  register(name: string, email: string, password: string): Promise<User>;
}

export interface HealthHistoryStore {
  append(timestamp: number, measurement: Measurements): Promise<void>;
  read(
    from: number,
    to: number,
  ): Promise<Array<{ timestamp: number; measurement: Measurements }>>;
}

export interface PredictionService {
  evaluate(
    samples: Measurements[],
  ): Promise<Array<{ label: string; risk: string; recommendation: string }>>;
}

export interface BackgroundMonitoring {
  start(): Promise<void>;
  stop(): Promise<void>;
}
