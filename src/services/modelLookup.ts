import AsyncStorage from '@react-native-async-storage/async-storage';

export const nameSource =
  'https://support.google.com/googleplay/answer/1727131';
const dataUrl =
  'https://storage.googleapis.com/play_public/supported_devices.csv';
const maxBytes = 12_000_000;
const normalize = (value: string) => value.trim().toLowerCase();
const validName = (value: string) =>
  !!value &&
  value.length <= 120 &&
  [...value].every(character => character.charCodeAt(0) >= 32);

export function lookupModelName(
  csv: string,
  manufacturer: string,
  model: string,
) {
  const [header, ...lines] = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^Retail Branding,Marketing Name,Device,Model$/i.test(header.trim()))
    return undefined;
  const names = new Set<string>();
  for (const line of lines) {
    const columns = Array.from(
      line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g),
      match => (match[1]?.replace(/""/g, '"') ?? match[2]).trim(),
    );
    const [brand, name, , identifier] = columns;
    if (
      columns.length === 4 &&
      normalize(brand) === normalize(manufacturer) &&
      normalize(identifier) === normalize(model) &&
      validName(name)
    )
      names.add(name);
    if (names.size > 1) return undefined;
  }
  return names.size === 1 ? names.values().next().value : undefined;
}

function decodeCatalogue(bytes: Uint8Array) {
  if (bytes[0] !== 255 || bytes[1] !== 254) return undefined;
  const units = [];
  let content = '';
  for (let index = 2; index + 1 < bytes.length; index += 2) {
    units.push(bytes[index] + bytes[index + 1] * 256);
    if (units.length === 4096) {
      content += String.fromCharCode(...units);
      units.length = 0;
    }
  }
  return content + String.fromCharCode(...units);
}

export async function fetchModelName(
  manufacturer: string,
  model: string,
  signal: AbortSignal,
) {
  const key = `smartguard.model-name.${encodeURIComponent(
    normalize(manufacturer),
  )}.${encodeURIComponent(normalize(model))}`;
  try {
    const cached = await AsyncStorage.getItem(key);
    if (cached && validName(cached)) return cached;
  } catch {
    // A cache failure does not prevent an online lookup.
  }
  try {
    const response = await fetch(dataUrl, { signal });
    if (
      !response.ok ||
      Number(response.headers.get('Content-Length')) > maxBytes
    )
      return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes) return undefined;
    const csv = decodeCatalogue(bytes);
    if (!csv || signal.aborted) return undefined;
    const name = lookupModelName(csv, manufacturer, model);
    if (name) await AsyncStorage.setItem(key, name).catch(() => {});
    return name;
  } catch {
    return undefined;
  }
}
