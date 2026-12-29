import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
const derive = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const metricKeys = [
  'timestamp',
  'batteryPercent',
  'temperature',
  'voltage',
  'currentUa',
  'averageCurrentUa',
  'chargeCounterUah',
  'chargingStatus',
  'source',
  'batteryHealth',
  'thermal',
  'ramTotal',
  'ramAvailable',
  'lowMemory',
  'storageTotal',
  'storageAvailable',
  'manufacturer',
  'model',
  'android',
];
const normalize = input =>
  Object.fromEntries(
    metricKeys
      .filter(
        key =>
          ['number', 'string', 'boolean'].includes(typeof input[key]) &&
          (typeof input[key] !== 'number' || Number.isFinite(input[key])) &&
          (typeof input[key] !== 'string' || input[key].length <= 120),
      )
      .map(key => [key, input[key]]),
  );
export function createApp(path = 'smartguard-server.sqlite') {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS devices(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,id TEXT NOT NULL,label TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(user_id,id));
    CREATE TABLE IF NOT EXISTS samples(user_id TEXT NOT NULL,device_id TEXT NOT NULL,timestamp INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(user_id,device_id,timestamp),FOREIGN KEY(user_id,device_id) REFERENCES devices(user_id,id) ON DELETE CASCADE);`);
  const attempts = new Map();
  const cap = 1024 * 1024;
  const send = (res, status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(data));
  };
  async function read(req) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > cap)
        throw Object.assign(new Error('Request too large'), { status: 413 });
      chunks.push(chunk);
    }
    try {
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data))
        throw Error();
      return data;
    } catch {
      throw Object.assign(new Error('Invalid JSON'), { status: 400 });
    }
  }
  function throttle(ip) {
    const now = Date.now();
    for (const [key, value] of attempts)
      if (value.until < now) attempts.delete(key);
    if (attempts.size > 10000 && !attempts.has(ip)) return false;
    const state = attempts.get(ip) ?? { count: 0, until: now + 15 * 60000 };
    state.count++;
    attempts.set(ip, state);
    return state.count <= 15;
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;
      if (req.method === 'GET' && route === '/health')
        return send(res, 200, { status: 'ok' });
      if (req.method === 'POST' && ['/register', '/login'].includes(route)) {
        if (!throttle(req.socket.remoteAddress))
          return send(res, 429, { error: 'Too many attempts; try later.' });
        const { email, password, name } = await read(req);
        if (
          typeof email !== 'string' ||
          email.length > 254 ||
          !/^\S+@\S+\.\S+$/.test(email.trim()) ||
          typeof password !== 'string' ||
          password.length < 8 ||
          password.length > 128
        )
          return send(res, 400, { error: 'Invalid email or password format.' });
        const address = email.trim().toLowerCase();
        let user = db.prepare('SELECT * FROM users WHERE email=?').get(address);
        if (route === '/register') {
          if (typeof name !== 'string' || !name.trim() || name.length > 100)
            return send(res, 400, { error: 'Enter a valid name.' });
          if (user)
            return send(res, 409, {
              error: 'Registration unavailable for this email.',
            });
          const salt = randomBytes(24).toString('hex');
          const hash = (await derive(password, salt, 64)).toString('hex');
          const id = randomUUID();
          try {
            db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(
              id,
              address,
              name.trim(),
              salt,
              hash,
            );
          } catch (e) {
            if (String(e).includes('UNIQUE'))
              return send(res, 409, { error: 'Registration unavailable.' });
            throw e;
          }
          user = { id, email: address, name: name.trim(), hash, salt };
        } else {
          const computed = await derive(
            password,
            user?.salt ?? 'invalid-user-dummy-salt',
            64,
          );
          if (
            !user ||
            !timingSafeEqual(computed, Buffer.from(user.hash, 'hex'))
          )
            return send(res, 401, { error: 'Invalid email or password.' });
        }
        const token = randomBytes(32).toString('hex');
        db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
          digest(token),
          user.id,
          Date.now() + 24 * 3600000,
        );
        return send(res, 200, { token, name: user.name, email: user.email });
      }
      const bearer = req.headers.authorization;
      if (!bearer?.startsWith('Bearer ') || bearer.length !== 71)
        return send(res, 401, { error: 'Sign in required.' });
      const tokenHash = digest(bearer.slice(7));
      const session = db
        .prepare('SELECT user_id FROM sessions WHERE hash=? AND expires>?')
        .get(tokenHash, Date.now());
      if (!session)
        return send(res, 401, { error: 'Session expired. Sign in again.' });
      const uid = session.user_id;
      if (route === '/logout' && req.method === 'POST') {
        db.prepare('DELETE FROM sessions WHERE hash=?').run(tokenHash);
        return send(res, 200, { ok: true });
      }
      if (route === '/devices' && req.method === 'GET')
        return send(res, 200, {
          devices: db
            .prepare(
              'SELECT id,label,updated FROM devices WHERE user_id=? ORDER BY updated DESC',
            )
            .all(uid),
        });
      if (route === '/sync' && req.method === 'POST') {
        const { id, label, samples } = await read(req);
        if (
          typeof id !== 'string' ||
          !/^[a-f0-9-]{36}$/i.test(id) ||
          typeof label !== 'string' ||
          !label.trim() ||
          label.length > 120 ||
          !Array.isArray(samples) ||
          samples.length > 1000
        )
          return send(res, 400, { error: 'Invalid sync payload.' });
        if (
          !db
            .prepare('SELECT 1 FROM devices WHERE user_id=? AND id=?')
            .get(uid, id) &&
          db
            .prepare('SELECT count(*) AS n FROM devices WHERE user_id=?')
            .get(uid).n >= 20
        )
          return send(res, 409, { error: 'Device limit reached.' });
        const valid = samples
          .filter(
            x =>
              x &&
              typeof x === 'object' &&
              Number.isSafeInteger(x.timestamp) &&
              x.timestamp > 0 &&
              x.timestamp <= Date.now() + 60000 &&
              x.timestamp >= Date.now() - 90 * 86400000,
          )
          .map(normalize);
        if (valid.length !== samples.length)
          return send(res, 400, { error: 'Invalid sample timestamp.' });
        db.exec('BEGIN');
        try {
          db.prepare(
            'INSERT INTO devices VALUES(?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET label=excluded.label,updated=excluded.updated',
          ).run(uid, id, label, Date.now());
          const insert = db.prepare(
            'INSERT INTO samples VALUES(?,?,?,?) ON CONFLICT(user_id,device_id,timestamp) DO UPDATE SET payload=excluded.payload',
          );
          for (const sample of valid)
            insert.run(uid, id, sample.timestamp, JSON.stringify(sample));
          db.prepare('DELETE FROM samples WHERE user_id=? AND timestamp<?').run(
            uid,
            Date.now() - 90 * 86400000,
          );
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
        return send(res, 200, { accepted: valid.length });
      }
      if (route === '/samples' && req.method === 'GET') {
        const id = url.searchParams.get('device');
        return send(res, 200, {
          samples: db
            .prepare(
              'SELECT payload FROM samples WHERE user_id=? AND device_id=? ORDER BY timestamp DESC LIMIT 3600',
            )
            .all(uid, id)
            .map(x => JSON.parse(x.payload)),
        });
      }
      if (route === '/devices' && req.method === 'DELETE') {
        db.prepare('DELETE FROM devices WHERE user_id=? AND id=?').run(
          uid,
          url.searchParams.get('device'),
        );
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'Not found.' });
    } catch (err) {
      return send(res, err.status ?? 500, {
        error: err.status ? err.message : 'Server request failed.',
      });
    }
  });
  server.requestTimeout = 15000;
  return {
    server,
    close: () => {
      server.close();
      db.close();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { server } = createApp(
    process.env.SMARTGUARD_DB ?? 'smartguard-server.sqlite',
  );
  server.listen(
    Number(process.env.PORT ?? 8787),
    process.env.HOST ?? '127.0.0.1',
    () =>
      console.log(
        'SmartGuard API listening (use an HTTPS reverse proxy for devices).',
      ),
  );
}
