// OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
// Counts coloured bags in a picture. Plain colour analysis, not a trained model:
// it finds large patches of strong green, blue, red or yellow. It cannot count paper or
// bottles and it cannot see inside a bag, so a person decides whenever it is unsure.

const W = 120;

function colourOf(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max ? (max - min) / max : 0;
  if (sat < 0.5 || max < 45) return null;
  const d = max - min;
  let h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 12 || h > 345) return "sanitary";
  if (h > 38 && h < 62) return "special";
  if (h > 95 && h < 170) return "wet";
  if (h > 200 && h < 250) return "dry";
  return null;
}

// Group neighbouring pixels for which same(i, j) holds.
function patches(width, height, use, same) {
  const seen = new Uint8Array(width * height);
  const out = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || !use(s)) continue;
    const list = [s];
    seen[s] = 1;
    for (let q = 0; q < list.length; q++) {
      const i = list[q];
      const x = i % width;
      for (const n of [x + 1 < width ? i + 1 : -1, x ? i - 1 : -1, i + width, i - width]) {
        if (n >= 0 && n < seen.length && !seen[n] && use(n) && same(i, n)) { seen[n] = 1; list.push(n); }
      }
    }
    out.push(list);
  }
  return out;
}

// Two bags that touch make one patch with a narrow waist. Peel the patch from the outside,
// one layer at a time, and keep the moment when it falls into the most pieces.
function split(list, width, height, smallest) {
  const inside = new Uint8Array(width * height);
  for (const i of list) inside[i] = 1;
  let best = { parts: [list], peeled: 0 };
  for (let layer = 1; layer < 40; layer++) {
    const edge = list.filter((i) => inside[i] && !(inside[i + 1] && inside[i - 1] && inside[i + width] && inside[i - width]));
    for (const i of edge) inside[i] = 0;
    const parts = patches(width, height, (i) => inside[i], () => true).filter((l) => l.length > smallest / 3);
    if (!parts.length) break;
    if (parts.length > best.parts.length) best = { parts, peeled: layer };
  }
  return best;
}

// data: RGBA bytes of a picture already scaled to width x height.
export function analysePixels(data, width, height) {
  const kind = new Array(width * height);
  let light = 0;
  for (let i = 0; i < kind.length; i++) {
    const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    light += (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    kind[i] = colourOf(r, g, b);
  }
  const found = { wet: 0, dry: 0, sanitary: 0, special: 0 };
  const boxes = [];
  const smallest = kind.length * 0.006;
  for (const list of patches(width, height, (i) => kind[i], (i, j) => kind[i] === kind[j])) {
    if (list.length < smallest) continue;
    const { parts, peeled } = split(list, width, height, smallest);
    for (const part of parts) {
      const xs = part.map((i) => i % width);
      const ys = part.map((i) => Math.floor(i / width));
      const x0 = Math.max(0, Math.min(...xs) - peeled);
      const x1 = Math.min(width, Math.max(...xs) + 1 + peeled);
      const y0 = Math.max(0, Math.min(...ys) - peeled);
      const y1 = Math.min(height, Math.max(...ys) + 1 + peeled);
      found[kind[list[0]]]++;
      boxes.push({ stream: kind[list[0]], x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height });
    }
  }
  return { found, boxes, light: Math.round((light / kind.length) * 100) / 100 };
}

// Browser only: shrink the picture, analyse it, and keep a small copy for the person who checks.
export async function analyseImage(source) {
  const img = await createImageBitmap(source);
  const ratio = img.height / img.width;
  const draw = (w) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = Math.max(1, Math.round(w * ratio));
    c.getContext("2d", { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
    return c;
  };
  const small = draw(W);
  const px = small.getContext("2d").getImageData(0, 0, small.width, small.height);
  return { ...analysePixels(px.data, small.width, small.height), picture: draw(360).toDataURL("image/jpeg", 0.72) };
}
