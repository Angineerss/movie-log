import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOf, dayNumber, hangToday, pickFeatured, yearsSince } from "../lib/feature.ts";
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

test("몇 해 전 오늘 본 좋아한 영화가 있으면 그 영화부터 건다", () => {
  const day = dayNumber(Date.parse("2026-12-27T03:00:00Z"));
  assert.equal(dateOf(day), "2026-12-27");
  assert.deepEqual(["2025-12-27", "2023-12-27", "2026-12-27", "2025-12-26", null].map((date) => yearsSince(date, day)), [1, 3, 0, 0, 0]);

  const best = [movie(1, 5), movie(2, 5), movie(3, 4.5)];
  const hung = (movies: MovieCard[]) => {
    const { films, start } = hangToday(movies, day);
    return [films.length, films[start]?.recordId];
  };
  assert.deepEqual(hung(best), [3, best[day % 3].recordId]);
  assert.deepEqual(hung([best[0], { ...best[1], watchedOn: "2025-12-27" }, best[2]]), [3, 2]);
  assert.deepEqual(hung([...best, { ...movie(4, 3.5), watchedOn: "2024-12-27" }]), [4, 4]);
  assert.deepEqual(hung([...best, { ...movie(4, 3), watchedOn: "2024-12-27" }]), [3, best[day % 3].recordId]);
  assert.deepEqual(hangToday([], day), { films: [], start: 0 });
});
