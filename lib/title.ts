/** 글꼴 크기 100일 때 글자가 실제로 차지하는 자리. x는 왼쪽 여백, top은 기준선 위 높이다. */
export type Ink = { x: number; width: number; top: number; height: number };
export type TitleLine = { text: string; size: number; x: number; y: number };

/** 카드 너비를 100으로 보고 잡은 값 */
export const CARD_WIDTH = 100;
const GAP = 2.6;
const MAX_HEIGHT = 72;
const MAX_LINE = 50;
/** F1처럼 짧은 제목이 한 줄로 화면을 덮지 않게 한다. */
const MAX_SINGLE = 32;
const MAX_LINES = 5;

/** Cinema 40s에 있는 글자. 악센트는 라틴 문자 기본 구역까지만 있다. */
const DRAWABLE = /^[ -~¡-ÿ–—‘’“”…]$/;

/** 타이틀 카드에 쓸 대문자 제목. 글꼴에 없는 글자가 남으면 null이다. */
export function drawableTitle(title: string): string | null {
  const letters = [...title.normalize("NFC").toUpperCase().replaceAll("Œ", "OE")].map((letter) =>
    DRAWABLE.test(letter) ? letter : letter.normalize("NFD").replace(/\p{M}/gu, ""),
  );
  return letters.every((letter) => DRAWABLE.test(letter)) ? letters.join("").trim() : null;
}

/** 단어 순서를 지키며 count줄로 나누는 모든 방법 */
function splits(words: string[], count: number): string[][] {
  if (count === 1) return [[words.join(" ")]];
  return Array.from({ length: words.length - count + 1 }, (_, i) =>
    splits(words.slice(i + 1), count - 1).map((rest) => [words.slice(0, i + 1).join(" "), ...rest]),
  ).flat();
}

/** 줄마다 너비를 꽉 채운다. 아주 짧은 제목만 예외다. 카드를 크게 채우면서 줄 높이가 서로 비슷한 나눔을 고른다. */
export function layoutTitle(title: string, measure: (text: string) => Ink): { lines: TitleLine[]; height: number } {
  // 아주 긴 제목은 나누는 방법이 너무 많아져서, 단어를 미리 묶어 수를 줄인다.
  let words = title.split(/\s+/);
  while (words.length > 12) {
    words = Array.from({ length: Math.ceil(words.length / 2) }, (_, i) => words.slice(i * 2, i * 2 + 2).join(" "));
  }
  const inks = new Map<string, Ink>();
  const inkOf = (text: string) => inks.get(text) ?? inks.set(text, measure(text)).get(text)!;
  const heightOf = (text: string) => (inkOf(text).height * CARD_WIDTH) / inkOf(text).width;

  let best = { texts: [words.join(" ")], score: -Infinity };
  for (let count = 1; count <= Math.min(MAX_LINES, words.length); count++) {
    for (const texts of splits(words, count)) {
      const heights = texts.map(heightOf);
      const height = heights.reduce((sum, h) => sum + h, GAP * (count - 1));
      if (height > MAX_HEIGHT || Math.max(...heights) > MAX_LINE) continue;
      const score = height - 11 * (Math.max(...heights) / Math.min(...heights));
      if (score > best.score) best = { texts, score };
    }
  }

  let y = 0;
  const lines = best.texts.map((text) => {
    const ink = inkOf(text);
    const scale = Math.min(CARD_WIDTH / ink.width, best.texts.length === 1 ? MAX_SINGLE / ink.height : Infinity);
    const line = { text, size: 100 * scale, x: -ink.x * scale, y: y + ink.top * scale };
    y += ink.height * scale + GAP;
    return line;
  });
  return { lines, height: y - GAP };
}

/** 글자 속에서 가장자리와 가장 먼 자리. 비슷하게 넓으면 가운데에 가까운 쪽을 고른다. */
export function deepestInk(alpha: ArrayLike<number>, width: number, height: number): { x: number; y: number; radius: number } {
  // 위왼쪽에서 한 번, 아래오른쪽에서 한 번 훑으면 가장자리까지의 거리를 어림할 수 있다.
  const depth = new Float32Array(width * height);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : depth[y * width + x]);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x] < 128) continue;
      depth[y * width + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + Math.SQRT2, at(x + 1, y - 1) + Math.SQRT2);
    }
  }
  let best = { x: width / 2, y: height / 2, radius: 1, score: -Infinity };
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (depth[i] === 0) continue;
      depth[i] = Math.min(depth[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + Math.SQRT2, at(x - 1, y + 1) + Math.SQRT2);
      const score = depth[i] - 0.035 * Math.hypot(x - width / 2, y - height / 2);
      if (score > best.score) best = { x: x + 0.5, y: y + 0.5, radius: depth[i], score };
    }
  }
  return { x: best.x, y: best.y, radius: best.radius };
}
