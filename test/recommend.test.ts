import assert from "node:assert/strict";
import { test } from "node:test";
import { type Candidate, genreTaste, rankCandidates } from "../lib/recommend.ts";

const movie = (id: number, extra: Partial<Candidate> = {}): Candidate => ({
  id, title: `영화 ${id}`, release_date: "2010-01-01", poster_path: null, genre_ids: [], vote_average: 7, vote_count: 500, ...extra,
});
const record = (tmdbId: number | null, title: string, rating: number | null, genreIds: number[] = []) => ({
  tmdbId, title, rating, genreIds, year: 2010,
});
const ids = (list: { movie: Candidate }[]) => list.map((r) => r.movie.id);

test("이미 본 영화, 미개봉작, 평가가 거의 없는 영화는 뺀다", () => {
  const similar = [
    movie(1), movie(2, { title: "연결 안 된 영화" }), movie(3, { release_date: "2030-01-01" }),
    movie(4, { vote_count: 3 }), movie(5, { release_date: "" }), movie(6),
  ];
  const result = rankCandidates(
    [record(1, "본 영화", 5), record(null, "연결 안 된 영화", 5)],
    [{ title: "본 영화", rating: 5, similar, sameDirector: [], directorRating: 0 }], "2026-01-01",
  );
  assert.deepEqual(ids(result), [6]);
});

test("더 높게 평가한 영화에서 나온 추천이 앞선다", () => {
  const result = rankCandidates([], [
    { title: "좋음", rating: 4, similar: [movie(1)], sameDirector: [], directorRating: 0 },
    { title: "최고", rating: 5, similar: [movie(2)], sameDirector: [], directorRating: 0 },
  ], "2026-01-01");
  assert.deepEqual(ids(result), [2, 1]);
  assert.equal(result[0].reason, "Like “최고”");
});

test("낮게 준 장르는 뒤로 밀린다", () => {
  const records = [...Array(6)].flatMap((_, i) => [record(100 + i, `a${i}`, 5, [18]), record(200 + i, `b${i}`, 1, [28])]);
  assert.ok(genreTaste(records).get(18)! > 0 && genreTaste(records).get(28)! < 0);
  const result = rankCandidates(records, [
    { title: "s", rating: 5, similar: [movie(1, { genre_ids: [28] }), movie(2, { genre_ids: [18] })], sameDirector: [], directorRating: 0 },
  ], "2026-01-01");
  assert.deepEqual(ids(result), [2, 1]);
});

test("영화 하나당 추천은 3편까지", () => {
  const result = rankCandidates([], [
    { title: "s", rating: 5, similar: [1, 2, 3, 4, 5].map((id) => movie(id)), sameDirector: [], directorRating: 0 },
  ], "2026-01-01");
  assert.equal(result.length, 3);
});

test("평이 낮은 비슷한 영화보다 평이 좋은 영화가 앞서고, 평가가 적은 고평점은 덜 믿는다", () => {
  const similar = [
    movie(1, { vote_average: 6.6 }), movie(2, { vote_average: 8 }), movie(3, { vote_average: 8.5, vote_count: 50 }),
  ];
  const result = rankCandidates([], [{ title: "s", rating: 5, similar, sameDirector: [], directorRating: 0 }], "2026-01-01");
  // 목록에서는 뒤에 있던 2번이 앞서고, 평점은 더 높지만 평가가 적은 3번은 2번을 넘지 못한다.
  assert.deepEqual(ids(result), [2, 1, 3]);
});

test("같은 감독 점수는 그 감독에게 준 평균 별점을 따른다", () => {
  const result = rankCandidates([], [
    { title: "가끔 좋은 감독", rating: 5, similar: [], sameDirector: [movie(1)], directorRating: 3.5 },
    { title: "늘 좋은 감독", rating: 4, similar: [], sameDirector: [movie(2)], directorRating: 4.5 },
  ], "2026-01-01");
  assert.deepEqual(ids(result), [2, 1]);
  assert.equal(result[0].reason, "From the director of “늘 좋은 감독”");
});

test("아주 유명한 명작이라고 계속 더 밀어주지 않는다", () => {
  const similar = [movie(1, { vote_average: 7.8, vote_count: 900 }), movie(2, { vote_average: 8.7, vote_count: 40000 })];
  const result = rankCandidates([], [{ title: "s", rating: 5, similar, sameDirector: [], directorRating: 0 }], "2026-01-01");
  assert.deepEqual(ids(result), [1, 2]);
});

test("평이 보통보다 낮으면 비슷한 영화에서는 빼고, 좋아하는 감독의 작품이면 남긴다", () => {
  const low = (id: number) => movie(id, { vote_average: 6.1 });
  const result = rankCandidates([], [{ title: "s", rating: 5, similar: [low(1)], sameDirector: [low(2)], directorRating: 5 }], "2026-01-01");
  assert.deepEqual(ids(result), [2]);
});

test("지운 영화는 빼고, 그 자리를 다음 후보로 채운다", () => {
  const seeds = [{ title: "s", rating: 5, similar: [1, 2, 3, 4].map((id) => movie(id)), sameDirector: [], directorRating: 0 }];
  assert.deepEqual(ids(rankCandidates([], seeds, "2026-01-01")), [1, 2, 3]);
  assert.deepEqual(ids(rankCandidates([], seeds, "2026-01-01", { dismissed: [2] })), [1, 3, 4]);
});
