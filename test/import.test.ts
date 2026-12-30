import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeFile, parseFile, planImport } from "../lib/import.ts";

test("CSV: 빈 열과 빈 줄은 무시하고 따옴표 안 쉼표를 지킨다", () => {
  const { items, invalid } = parseFile(
    "a.csv",
    '\uFEFFid,title,director,release_year,rating,,,\n1,"광해, 왕이 된 남자",추창민,2012,2.5,,,\n2,슈렉,앤드류 애덤슨,2001,0,,,\n81,,,,,,,\n',
  );
  assert.deepEqual(invalid, []);
  assert.deepEqual(items, [
    { tmdbId: null, title: "광해, 왕이 된 남자", director: "추창민", year: 2012, rating: 2.5, review: "", watchedOn: null },
    { tmdbId: null, title: "슈렉", director: "앤드류 애덤슨", year: 2001, rating: 0, review: "", watchedOn: null },
  ]);
});

test("JSON: movies 배열과 맨 배열을 모두 읽는다", () => {
  const movie = { title: "대부", director: "코폴라", release_year: 1972, rating: 4 };
  assert.equal(parseFile("a.json", JSON.stringify({ movies: [movie] })).items.length, 1);
  assert.equal(parseFile("a.json", JSON.stringify([movie])).items.length, 1);
  assert.throws(() => parseFile("a.json", "{}"));
  assert.throws(() => parseFile("a.json", "{oops"));
});

test("0은 최저점이고 빈칸은 별점 없음이다", () => {
  assert.deepEqual(parseFile("a.csv", "title,rating\nA,0\nB,\n").items.map((i) => i.rating), [0, null]);
  const json = JSON.stringify([{ title: "A", rating: 0 }, { title: "B", rating: null }, { title: "C" }]);
  assert.deepEqual(parseFile("a.json", json).items.map((i) => i.rating), [0, null, null]);
});

test("0.5 단위가 아니거나 범위를 벗어난 별점은 따로 알린다", () => {
  const { items, invalid } = parseFile("a.csv", "title,rating\nA,4.3\nB,8\nC,abc\nE,-1\nD,4.5\n");
  assert.deepEqual(invalid, ["A", "B", "C", "E"]);
  assert.deepEqual(items.map((i) => i.title), ["D"]);
});

test("EUC-KR로 저장된 파일을 읽는다", () => {
  assert.equal(decodeFile(new Uint8Array([0xb4, 0xeb, 0xba, 0xce]).buffer), "대부");
});

test("합치기: 새 영화, 빈 별점 채우기, 충돌, 동일을 나눈다", () => {
  const item = (title: string, rating: number | null, tmdbId: number | null = null) => ({
    title, rating, tmdbId, director: "", year: 2000, review: "", watchedOn: null,
  });
  const plan = planImport(
    [{ id: 1, ...item("가", 5) }, { id: 2, ...item("나", null) }, { id: 3, ...item("다", 3) }, { id: 4, ...item("라", 2, 77) }],
    [item("가 ", 5), item("나", 1.5), item("다", 4), item("다른 제목", 2.5, 77), item("마", null), item("가!", null)],
  );
  assert.deepEqual(plan.create.map((i) => i.title), ["마"]);
  assert.deepEqual(plan.fill, [{ id: 2, title: "나", rating: 1.5 }]);
  assert.deepEqual(plan.conflicts.map((c) => [c.id, c.current, c.incoming]), [[3, { rating: 3 }, { rating: 4 }], [4, { rating: 2 }, { rating: 2.5 }]]);
  assert.equal(plan.same, 2);
});

test("합치기: 0점도 별점이라 다른 별점과 충돌하고, 별점 없음은 0점으로 채운다", () => {
  const item = (title: string, rating: number | null) => ({ title, rating, tmdbId: null, director: "", year: 2000, review: "", watchedOn: null });
  const plan = planImport(
    [{ id: 1, ...item("가", 0) }, { id: 2, ...item("나", 1.5) }, { id: 3, ...item("다", null) }],
    [item("가", 2), item("나", 0), item("다", 0)],
  );
  assert.deepEqual(plan.conflicts.map((c) => [c.id, c.current, c.incoming]), [[1, { rating: 0 }, { rating: 2 }], [2, { rating: 1.5 }, { rating: 0 }]]);
  assert.deepEqual(plan.fill, [{ id: 3, title: "다", rating: 0 }]);
});

test("한 줄 평: 줄바꿈은 한 줄로 합치고, 쉼표와 따옴표를 지킨다", () => {
  const { items } = parseFile("a.csv", 'title,rating,review\n대부,4,"첫 줄,\n""둘째"" 줄"\n슈렉,0,\n');
  assert.deepEqual(items.map((i) => i.review), ['첫 줄, "둘째" 줄', ""]);
  assert.equal(parseFile("a.json", JSON.stringify([{ title: "A", 한줄평: " 좋다 " }])).items[0].review, "좋다");
  assert.deepEqual(parseFile("a.json", JSON.stringify([{ title: "A", review: "가".repeat(1001) }])).invalid, ["A"]);
});

test("합치기: 한 줄 평도 빈칸은 채우고, 서로 다르면 고르게 하고, 파일이 비었으면 그대로 둔다", () => {
  const item = (title: string, rating: number | null, review: string) => ({ title, rating, review, tmdbId: null, director: "", year: 2000, watchedOn: null });
  const plan = planImport(
    [{ id: 1, ...item("가", 4, "") }, { id: 2, ...item("나", 4, "지금 평") }, { id: 3, ...item("다", 4, "지금 평") }, { id: 4, ...item("라", 4, "") }],
    [item("가", 4, "파일 평"), item("나", 4, "파일 평"), item("다", null, ""), item("라", 2, "파일 평")],
  );
  assert.deepEqual(plan.fill, [{ id: 1, title: "가", review: "파일 평" }, { id: 4, title: "라", review: "파일 평" }]);
  assert.deepEqual(plan.conflicts.map(({ id, current, incoming }) => ({ id, current, incoming })), [
    { id: 2, current: { review: "지금 평" }, incoming: { review: "파일 평" } },
    { id: 4, current: { rating: 4 }, incoming: { rating: 2 } },
  ]);
  assert.equal(plan.same, 1);
});

test("본 날짜: 엑셀이 바꾼 모양도 읽고, 달력에 없는 날은 따로 알린다", () => {
  const { items, invalid } = parseFile("a.csv", "title,watched_on\nA,2026-12-27\nB,2026. 1. 5\nC,2026/3/14\nD,\nE,2026-02-30\nF,어제\n");
  assert.deepEqual(items.map((i) => i.watchedOn), ["2026-12-27", "2026-01-05", "2026-03-14", null]);
  assert.deepEqual(invalid, ["E", "F"]);
});

test("합치기: 본 날짜도 빈칸은 채우고, 서로 다르면 고르게 한다", () => {
  const item = (title: string, watchedOn: string | null) => ({ title, watchedOn, rating: 4, review: "", tmdbId: null, director: "", year: 2000 });
  const plan = planImport(
    [{ id: 1, ...item("가", null) }, { id: 2, ...item("나", "2025-01-01") }, { id: 3, ...item("다", "2025-01-01") }],
    [item("가", "2026-12-27"), item("나", "2026-12-27"), item("다", null)],
  );
  assert.deepEqual(plan.fill, [{ id: 1, title: "가", watchedOn: "2026-12-27" }]);
  assert.deepEqual(plan.conflicts.map(({ current, incoming }) => [current, incoming]), [[{ watchedOn: "2025-01-01" }, { watchedOn: "2026-12-27" }]]);
  assert.equal(plan.same, 1);
});

test("내보낸 CSV의 Letterboxd 열 이름을 다시 읽는다", () => {
  const { items } = parseFile("a.csv", "\uFEFFid,Title,Directors,Year,Rating,Review,WatchedDate,tmdbID\n1,대부,코폴라,1972,0,좋다,2026-12-27,238\n");
  assert.deepEqual(items, [{ tmdbId: 238, title: "대부", director: "코폴라", year: 1972, rating: 0, review: "좋다", watchedOn: "2026-12-27" }]);
});
