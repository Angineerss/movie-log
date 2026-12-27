import assert from "node:assert/strict";
import { test } from "node:test";
import { mixPicks, rankRelated, rankWritten } from "../lib/picks.ts";
import type { Candidate } from "../lib/recommend.ts";

const movie = (id: number, extra: Partial<Candidate> = {}): Candidate => ({
  id, title: `영화 ${id}`, release_date: "2010-01-01", poster_path: null, genre_ids: [], vote_average: 7, vote_count: 500, ...extra,
});
const TODAY = "2026-01-01";
const ids = (list: { id: number }[]) => list.map((pick) => pick.id);

test("여러 목록에 있는 영화가 앞서고, 먼저 넘긴 목록의 이유를 쓴다", () => {
  const result = mixPicks([{ id: 1, reason: "a" }, { id: 2, reason: "a" }], [{ id: 3, reason: "b" }, { id: 2, reason: "b" }]);
  assert.deepEqual(result.map(({ id, reason }) => [id, reason]), [[2, "a"], [1, "a"], [3, "b"]]);
});

test("좋아한 영화를 여러 편 쓴 각본가가 앞서고, 가장 좋아한 영화를 이유로 적는다", () => {
  const result = rankWritten([
    { films: [{ title: "A", rating: 5 }], written: [movie(1), movie(9)] },
    { films: [{ title: "B", rating: 4 }, { title: "C", rating: 4.5 }], written: [movie(2)] },
  ], [9], TODAY, 10);
  assert.deepEqual(result, [{ id: 2, reason: "From the writer of “C”" }, { id: 1, reason: "From the writer of “A”" }]);
});

test("각본가의 영화 중 미개봉작, 평가가 거의 없는 영화, 평이 나쁜 영화는 뺀다", () => {
  const written = [movie(1, { release_date: "2030-01-01" }), movie(2, { vote_count: 3 }), movie(3, { vote_average: 5 }), movie(4)];
  assert.deepEqual(ids(rankWritten([{ films: [{ title: "A", rating: 5 }], written }], [], TODAY, 10)), [4]);
});

test("Trakt 연관작은 여러 영화에서 겹칠수록 앞서고, 본 영화와 미개봉작은 뺀다", () => {
  const film = (id: number, extra = {}) => ({ id, year: 2010, votes: 500, released: "2010-01-01", ...extra });
  const result = rankRelated([
    { title: "A", rating: 5, related: [film(1), film(2), film(3, { released: "2030-01-01" }), film(4, { votes: 1 })] },
    { title: "B", rating: 4, related: [film(2), film(5)] },
  ], [5], TODAY, 10);
  assert.deepEqual(result.map(({ id, reason }) => [id, reason]), [[2, "Like “A”"], [1, "Like “A”"]]);
});
