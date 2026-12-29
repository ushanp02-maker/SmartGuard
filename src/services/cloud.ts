import { deviceBridge, Measurements } from '../native/device';
import { records } from './investment';

export type CloudSession = { endpoint: string; token: string };
export type CloudDevice = { id: string; label: string; updated: number };
export function endpoint(value: string) {
  const result = value.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[a-z0-9/_-]+)?$/i.test(result)) {
    throw new Error('Enter a trusted HTTPS SmartGuard server URL.');
  }
  return result;
}
async function request<T>(
  base: string,
  path: string,
  method = 'GET',
  body?: unknown,
  token?: string,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint(base) + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'Server request failed.');
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
export async function authenticate(
  base: string,
  register: boolean,
  name: string,
  email: string,
  password: string,
) {
  const url = endpoint(base);
  const result = await request<{ token: string; name: string; email: string }>(
    url,
    register ? '/register' : '/login',
    'POST',
    { name, email, password },
  );
  if (!result.token || !result.email || !result.name)
    throw new Error('Invalid server response.');
  return {
    name: result.name,
    email: result.email,
    cloud: { endpoint: url, token: result.token },
  };
}
export async function signOut(cloud: CloudSession) {
  await request(cloud.endpoint, '/logout', 'POST', {}, cloud.token);
}
export async function syncHealth(cloud: CloudSession, label: string) {
  const id: string = await deviceBridge().installationId();
  const samples = await records<Measurements>(
    'health_sample',
    Date.now() - 30 * 86400000,
    120000,
  );
  for (let i = 0; i < Math.max(1, samples.length); i += 500) {
    await request(
      cloud.endpoint,
      '/sync',
      'POST',
      { id, label, samples: samples.slice(i, i + 500) },
      cloud.token,
    );
  }
  return samples.length;
}
export async function cloudDevices(cloud: CloudSession) {
  return (
    await request<{ devices: CloudDevice[] }>(
      cloud.endpoint,
      '/devices',
      'GET',
      undefined,
      cloud.token,
    )
  ).devices;
}
export async function cloudSamples(cloud: CloudSession, id: string) {
  return (
    await request<{ samples: Measurements[] }>(
      cloud.endpoint,
      '/samples?device=' + encodeURIComponent(id),
      'GET',
      undefined,
      cloud.token,
    )
  ).samples;
}
export async function deleteCloudDevice(cloud: CloudSession, id: string) {
  await request(
    cloud.endpoint,
    '/devices?device=' + encodeURIComponent(id),
    'DELETE',
    undefined,
    cloud.token,
  );
}
