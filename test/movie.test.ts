import assert from "node:assert/strict";
import { test } from "node:test";
import { cardTitle, isRating, textKey } from "../lib/movie.ts";

test("띄어쓰기, 문장부호, 악센트가 달라도 같은 이름으로 본다", () => {
  assert.equal(textKey("Agnès Varda"), textKey("agnes varda"));
  assert.equal(textKey("원스 어폰 어 타임 인... 할리우드"), textKey("원스 어폰 어 타임 인… 할리우드"));
  assert.equal(textKey("킬 빌: 1부"), "킬빌1부");
  assert.notEqual(textKey("대부"), textKey("대부 2"));
});

test("별점은 0점부터 5점까지 0.5점 단위다", () => {
  assert.deepEqual([0, 0.5, 5].map(isRating), [true, true, true]);
  assert.deepEqual([-0.5, 5.5, 4.3, NaN, "4", null].map(isRating), [false, false, false, false, false, false]);
});

test("타이틀 카드는 로마자 원제를 쓰고, 다른 문자면 영어 제목을 쓴다", () => {
  assert.equal(cardTitle("Contempt", "Le Mépris"), "Le Mépris");
  assert.equal(cardTitle("The Boy and the Heron", "君たちはどう生きるか"), "The Boy and the Heron");
  assert.equal(cardTitle("8½", "8½"), "8½");
  assert.equal(cardTitle("경멸", ""), "경멸");
});
