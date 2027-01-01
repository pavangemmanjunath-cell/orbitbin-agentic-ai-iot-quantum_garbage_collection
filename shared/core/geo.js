// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Places: wards, distances, and reading a location out of text or a photo.
import { CONFIG } from "./config.js";
import { WARDS } from "./wards.js";

const rad = (d) => (d * Math.PI) / 180;
export function km(a, b) {
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function wardAt(lat, lon) {
  return WARDS.find(({ ring }) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }) || null;
}

export function nearestAirfield(lat, lon) {
  return CONFIG.airfields.map(([name, a, b]) => ({ name, km: Math.round(km([lat, lon], [a, b]) * 10) / 10 })).sort((x, y) => x.km - y.km)[0];
}

// Accepts "12.91, 77.63", or a Google Maps or OpenStreetMap link that holds the coordinates.
export function readLocation(text) {
  const t = decodeURIComponent(String(text).trim().replace(/%(?![0-9a-f]{2})/gi, "%25"));
  const n = "(-?\\d{1,3}\\.\\d+)";
  const tries = [`!3d${n}!4d${n}`, `[?&](?:q|query|ll|destination)=(?:loc:)?${n}\\s*,\\s*\\+?${n}`, `@${n},${n}`, `#map=\\d+/${n}/${n}`, `^${n}\\s*[, ]\\s*${n}$`];
  for (const re of tries) {
    const m = t.match(new RegExp(re));
    if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) return { lat: +m[1], lon: +m[2] };
  }
  return null;
}

// Reads the GPS position a phone camera stores in a JPEG. Returns null when there is none.
export function photoLocation(buffer) {
  const v = new DataView(buffer);
  try {
    if (v.getUint16(0) !== 0xffd8) return null;
    let p = 2;
    while (p < v.byteLength - 4) {
      const mark = v.getUint16(p);
      if (mark === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return gps(v, p + 10);
      if ((mark & 0xff00) !== 0xff00) return null;
      p += 2 + v.getUint16(p + 2);
    }
  } catch { /* a damaged photo has no usable position */ }
  return null;
}
function gps(v, base) {
  const le = v.getUint16(base) === 0x4949;
  const u16 = (o) => v.getUint16(base + o, le);
  const u32 = (o) => v.getUint32(base + o, le);
  const entries = (o) => Array.from({ length: u16(o) }, (_, i) => o + 2 + i * 12);
  const at = entries(u32(4)).find((e) => u16(e) === 0x8825);
  if (at === undefined) return null;
  const f = Object.fromEntries(entries(u32(at + 8)).map((e) => [u16(e), e]));
  if (!f[2] || !f[4]) return null;
  const dms = (e) => { const o = u32(e + 8); return [0, 8, 16].reduce((s, d, i) => s + u32(o + d) / (u32(o + d + 4) || 1) / 60 ** i, 0); };
  const ref = (e) => String.fromCharCode(v.getUint8(base + e + 8));
  const lat = dms(f[2]) * (ref(f[1]) === "S" ? -1 : 1);
  const lon = dms(f[4]) * (ref(f[3]) === "W" ? -1 : 1);
  return Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon) ? { lat, lon } : null;
}
