import assert from "node:assert/strict";
import { test } from "node:test";
import { dayNumber, pickFeatured } from "../lib/feature.ts";
import type { MovieCard } from "../lib/types.ts";

const movie = (recordId: number, rating: number | null, tmdbId: number | null = recordId): MovieCard => ({
  recordId, tmdbId, title: "", originalTitle: "", director: "", year: null, posterPath: null, rating, review: "",
});
const ids = (movies: MovieCard[]) => pickFeatured(movies).map(({ recordId }) => recordId);

test("크게 거는 영화는 4.5점 이상이고, 세 편이 안 되면 3.5점까지 넓힌다", () => {
  assert.deepEqual(ids([movie(1, 5), movie(2, 4.5), movie(3, 5), movie(4, 4)]), [1, 2, 3]);
  assert.deepEqual(ids([movie(1, 5), movie(2, 4), movie(3, 3.5), movie(4, 3), movie(5, null)]), [1, 2, 3]);
  assert.deepEqual(ids([movie(1, 5, null), movie(2, 2)]), []);
});

test("날짜는 한국 시간 자정에 바뀐다", () => {
  assert.equal(dayNumber(Date.parse("2026-12-25T15:00:00Z")) - dayNumber(Date.parse("2026-12-25T14:59:59Z")), 1);
});
