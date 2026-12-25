import assert from "node:assert/strict";
import { test } from "node:test";
import { vividColor } from "../lib/color.ts";
import { CARD_WIDTH, deepestInk, drawableTitle, layoutTitle } from "../lib/title.ts";

/** 모든 글자가 정사각형인 글꼴 */
const measure = (text: string) => ({ x: 5, width: text.length * 70, top: 70, height: 70 });

test("제목은 단어 순서를 지키며 줄마다 너비를 꽉 채운다", () => {
  const { lines, height } = layoutTitle("IN THE MOOD FOR LOVE", measure);
  assert.equal(lines.map((line) => line.text).join(" "), "IN THE MOOD FOR LOVE");
  assert.ok(lines.length > 1 && height <= 72);
  for (const { text, size } of lines) assert.ok(Math.abs((measure(text).width * size) / 100 - CARD_WIDTH) < 1e-9);
});

test("한 단어나 아주 긴 제목도 한 번에 배치한다", () => {
  assert.equal(layoutTitle("INTERSTELLAR", measure).lines.length, 1);
  const long = Array.from({ length: 40 }, (_, i) => `WORD${i}`).join(" ");
  assert.equal(layoutTitle(long, measure).lines.map((line) => line.text).join(" "), long);
});

test("글꼴에 없는 악센트는 떼고, 그릴 수 없는 글자가 있으면 null이다", () => {
  assert.equal(drawableTitle("Le Mépris"), "LE MÉPRIS");
  assert.equal(drawableTitle("Sirāt"), "SIRAT");
  assert.equal(drawableTitle("Cœur"), "COEUR");
  assert.equal(drawableTitle("경멸"), null);
});

test("포스터에서 뚜렷한 색을 고르고, 흑백이면 색이 없다", () => {
  const fill = (...rgb: number[]) => Array.from({ length: 100 }, () => [...rgb, 255]).flat();
  const [r, g, b] = vividColor([...fill(20, 20, 20), ...fill(200, 20, 20)])!.match(/\w\w/g)!.map((c) => parseInt(c, 16));
  assert.ok(r > 200 && g < 110 && b < 110);
  assert.equal(vividColor(fill(128, 128, 128)), null);
});

test("글자 속 가장 넓은 자리는 늘 글자 안이고, 비슷하면 가운데 쪽이다", () => {
  const ink = (boxes: number[][]) => Array.from({ length: 60 * 20 }, (_, i) => (boxes.some(([l, r]) => i % 60 >= l && i % 60 < r) ? 255 : 0));
  const wide = deepestInk(ink([[2, 6], [40, 56]]), 60, 20);
  assert.ok(wide.x > 44 && wide.x < 52 && wide.radius >= 7);
  const middle = deepestInk(ink([[0, 12], [24, 36], [48, 60]]), 60, 20);
  assert.ok(middle.x > 26 && middle.x < 34);
});
