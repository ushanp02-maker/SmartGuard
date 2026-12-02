import AsyncStorage from '@react-native-async-storage/async-storage';

export type ReferencePhoto = {
  uri: string;
  source: string;
  credit: string;
  license: string;
};
const ttl = 30 * 86400000;
const userAgent =
  'SmartGuardAI/0.0.1 (https://github.com/ushanp02-maker/SmartGuard)';
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const allowed = (url: string, host: string) =>
  url.startsWith(`https://${host}/`);
const clean = (value: unknown) =>
  text(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
export function verifyPhoto(
  metadata:
    | {
        url?: unknown;
        descriptionurl?: unknown;
        extmetadata?: Record<string, { value?: unknown }>;
      }
    | undefined,
): ReferencePhoto | undefined {
  const uri = text(metadata?.url);
  const source = text(metadata?.descriptionurl);
  const license = clean(metadata?.extmetadata?.LicenseShortName?.value);
  const credit = clean(metadata?.extmetadata?.Artist?.value);
  if (
    !allowed(uri, 'upload.wikimedia.org') ||
    !allowed(source, 'commons.wikimedia.org') ||
    !/^(CC BY(?:-SA)? [234]\.0|CC0|Public domain)$/i.test(license) ||
    !credit
  )
    return undefined;
  return { uri, source, credit, license };
}
async function api(
  host: string,
  parameters: Record<string, string>,
  signal: AbortSignal,
) {
  const query = Object.entries({ ...parameters, format: 'json', origin: '*' })
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  const response = await fetch(`https://${host}/w/api.php?${query}`, {
    headers: { 'Api-User-Agent': userAgent },
    signal,
  });
  if (!response.ok) throw new Error('Reference service unavailable');
  return response.json();
}
export async function referencePhoto(
  name: string,
  maker: string,
  signal: AbortSignal,
) {
  const key = `smartguard.photo.v1.${maker}.${name}`;
  let cached: { saved: number; photo: ReferencePhoto } | undefined;
  try {
    const json = await AsyncStorage.getItem(key);
    if (json) {
      const value = JSON.parse(json);
      if (
        allowed(text(value?.photo?.uri), 'upload.wikimedia.org') &&
        allowed(text(value?.photo?.source), 'commons.wikimedia.org') &&
        typeof value.photo.credit === 'string' &&
        typeof value.photo.license === 'string' &&
        typeof value.saved === 'number'
      )
        cached = value;
    }
  } catch {}
  if (cached && Date.now() - cached.saved < ttl) return cached.photo;
  try {
    const search = await api(
      'www.wikidata.org',
      {
        action: 'wbsearchentities',
        language: 'en',
        type: 'item',
        search: name,
        limit: '8',
      },
      signal,
    );
    const candidates = Array.isArray(search.search)
      ? search.search.filter(
          (entry: { id?: unknown; label?: unknown; description?: unknown }) =>
            /^Q[1-9]\d*$/.test(text(entry.id)) &&
            text(entry.label).toLowerCase() === name.toLowerCase() &&
            text(entry.description)
              .toLowerCase()
              .includes(maker.toLowerCase()) &&
            /smartphone|mobile phone/i.test(text(entry.description)),
        )
      : [];
    if (candidates.length !== 1) return cached?.photo;
    const item = await api(
      'www.wikidata.org',
      { action: 'wbgetentities', ids: candidates[0].id, props: 'claims' },
      signal,
    );
    const claims = item.entities?.[candidates[0].id]?.claims?.P18;
    const preferred = Array.isArray(claims)
      ? claims.find((claim: { rank?: string }) => claim.rank === 'preferred') ??
        claims.find((claim: { rank?: string }) => claim.rank === 'normal')
      : undefined;
    const file = text(preferred?.mainsnak?.datavalue?.value);
    if (!file || !/\.(jpg|jpeg|png|webp)$/i.test(file)) return cached?.photo;
    const commons = await api(
      'commons.wikimedia.org',
      {
        action: 'query',
        titles: `File:${file}`,
        prop: 'imageinfo',
        iiprop: 'url|extmetadata',
        iiurlwidth: '900',
      },
      signal,
    );
    const pages = Object.values(commons.query?.pages ?? {}) as Array<{
      imageinfo?: Array<
        Parameters<typeof verifyPhoto>[0] & { thumburl?: string }
      >;
    }>;
    const info = pages[0]?.imageinfo?.[0];
    const photo =
      info && verifyPhoto({ ...info, url: info.thumburl ?? info.url });
    if (!photo) return cached?.photo;
    await AsyncStorage.setItem(
      key,
      JSON.stringify({ saved: Date.now(), photo }),
    ).catch(() => {});
    return photo;
  } catch {
    return cached?.photo;
  }
}
