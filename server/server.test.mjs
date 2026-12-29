import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './server.mjs';
test('registration, credentials, scoped sync, deduplication, logout and delete', async () => {
  const app = createApp(':memory:');
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const request = async (path, method = 'GET', body, token) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return [response.status, await response.json()];
  };
  try {
    const a = await request('/register', 'POST', {
      name: 'A',
      email: 'a@example.com',
      password: 'password-1',
    });
    const b = await request('/register', 'POST', {
      name: 'B',
      email: 'b@example.com',
      password: 'password-2',
    });
    assert.equal(a[0], 200);
    assert.equal(b[0], 200);
    assert.equal(
      (
        await request('/login', 'POST', {
          email: 'a@example.com',
          password: 'bad-password',
        })
      )[0],
      401,
    );
    const login = await request('/login', 'POST', {
      email: 'a@example.com',
      password: 'password-1',
    });
    assert.equal(login[0], 200);
    const token = login[1].token;
    const device = '11111111-1111-4111-8111-111111111111';
    const payload = {
      id: device,
      label: 'Test phone',
      samples: [
        { timestamp: Date.now(), temperature: 32, imei: 'never upload' },
      ],
    };
    assert.equal((await request('/sync', 'POST', payload, token))[0], 200);
    await request('/sync', 'POST', payload, token);
    const result = await request(
      '/samples?device=' + device,
      'GET',
      null,
      token,
    );
    assert.equal(result[1].samples.length, 1);
    assert.equal(result[1].samples[0].imei, undefined);
    assert.equal(
      (await request('/devices', 'GET', null, b[1].token))[1].devices.length,
      0,
    );
    assert.equal(
      (await request('/samples?device=' + device, 'GET', null, b[1].token))[1]
        .samples.length,
      0,
    );
    await request('/devices?device=' + device, 'DELETE', null, token);
    assert.equal(
      (await request('/devices', 'GET', null, token))[1].devices.length,
      0,
    );
    await request('/logout', 'POST', {}, token);
    assert.equal((await request('/devices', 'GET', null, token))[0], 401);
  } finally {
    app.close();
  }
});
