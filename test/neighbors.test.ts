import assert from "node:assert/strict";
import { test } from "node:test";
import { type Neighbors, rankNeighbors, readNeighbors } from "../lib/neighbors.ts";

// 영화 10, 20, 30, 40. 10은 30·20과, 20은 40·10과 함께 좋아한 사람이 많다.
const neighbors: Neighbors = {
  ids: Uint32Array.of(10, 20, 30, 40), years: Uint16Array.of(2001, 2002, 2003, 2004), width: 2,
  near: Uint16Array.of(2, 1, 3, 0, 0, 0, 0, 0), score: Float32Array.of(0.5, 0.25, 0.5, 0.25, 0, 0, 0, 0),
};
const record = (tmdbId: number | null, title: string, rating: number | null) => ({ tmdbId, title, rating });
const ids = (list: { id: number }[]) => list.map((pick) => pick.id);

test("더 높게 평가한 영화의 이웃이 앞서고, 이유에 그 영화를 적는다", () => {
  const result = rankNeighbors([record(10, "A", 4), record(20, "B", 5)], neighbors, [10, 20], 10);
  assert.deepEqual(result, [{ id: 40, year: 2004, reason: "Like “B”" }, { id: 30, year: 2003, reason: "Like “A”" }]);
});

test("본 영화와 지운 영화는 빼고, 별점이 낮거나 없는 영화에서는 뻗지 않는다", () => {
  assert.deepEqual(ids(rankNeighbors([record(10, "A", 5)], neighbors, [10, 30], 10)), [20]);
  assert.deepEqual(rankNeighbors([record(10, "A", 3), record(20, "B", null), record(null, "C", 5), record(99, "D", 5)], neighbors, [], 10), []);
});

test("저장한 파일을 그대로 읽는다", () => {
  const { ids, years, near, score, width } = neighbors;
  const file = Buffer.concat([Uint32Array.of(ids.length, width), score, ids, years, near].map((part) => Buffer.from(part.buffer)));
  assert.deepEqual(readNeighbors(file), neighbors);
});
