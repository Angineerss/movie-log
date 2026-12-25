const HUES = 24;
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encoded = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 사람 눈에 고르게 느껴지는 색 공간(OKLCH)으로 바꾼다. */
function toLch(red: number, green: number, blue: number): [number, number, number] {
  const [r, g, b] = [red, green, blue].map((c) => linear(c / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}

function toRgb(L: number, C: number, h: number): number[] {
  const [A, B] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** 포스터(RGBA 픽셀)에서 가장 뚜렷한 색을 어둠 위에서 읽히는 밝기로 고른다. 색이 거의 없으면 null이다. */
export function vividColor(pixels: ArrayLike<number>): string | null {
  const hues = Array.from({ length: HUES }, () => ({ weight: 0, L: 0, C: 0, x: 0, y: 0 }));
  for (let i = 0; i < pixels.length; i += 4) {
    const [L, C, h] = toLch(pixels[i], pixels[i + 1], pixels[i + 2]);
    if (C < 0.055 || L < 0.25) continue;
    const weight = C * C * Math.min(1, L * 1.4);
    const hue = hues[Math.floor(((h + Math.PI) / (2 * Math.PI)) * HUES) % HUES];
    hue.weight += weight;
    hue.L += L * weight;
    hue.C += C * weight;
    hue.x += Math.cos(h) * weight;
    hue.y += Math.sin(h) * weight;
  }
  const top = hues.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (top.weight / (pixels.length / 4) < 0.0012) return null;

  const h = Math.atan2(top.y, top.x);
  const L = clamp((1.04 * top.L) / top.weight, 0.63, 0.9);
  let C = clamp((1.12 * top.C) / top.weight, 0.12, 0.23);
  let rgb = toRgb(L, C, h);
  // 화면이 낼 수 없는 색이면 채도를 낮춘다.
  while (C > 0.03 && rgb.some((c) => c < -0.002 || c > 1.002)) rgb = toRgb(L, (C -= 0.008), h);
  return `#${rgb.map((c) => encoded(c).toString(16).padStart(2, "0")).join("")}`;
}
