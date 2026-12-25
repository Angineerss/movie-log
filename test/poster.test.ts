import assert from "node:assert/strict";
import { test } from "node:test";
import { type TmdbImage, pickPoster, posterLanguages } from "../lib/poster.ts";

const poster = (file_path: string, language: string | null, country: string | null, vote_average = 5, vote_count = 10): TmdbImage => ({
  file_path, iso_639_1: language, iso_3166_1: country, vote_average, vote_count,
});

test("제작국과 원어로 물어볼 언어를 정한다", () => {
  assert.deepEqual(posterLanguages(["HK"], "cn"), ["zh", "cn"]);
  assert.deepEqual(posterLanguages(["IT"], "en"), ["en", "it"]);
  assert.deepEqual(posterLanguages(["SE", "DK", "NO"], "sv"), ["sv", "da"]);
  assert.deepEqual(posterLanguages(["NO"], "no"), ["no"]);
  assert.deepEqual(posterLanguages(["GB", "US"], "en"), ["en"]);
});

test("제작국 포스터가 먼저이고, 같은 나라에서는 여러 사람이 좋다고 한 것을 고른다", () => {
  const posters = [
    poster("/en", "en", "US", 9, 50), poster("/zh-cn", "zh", "CN", 9, 50),
    poster("/hk-few", "zh", "HK", 10, 1), poster("/hk", "zh", "HK", 6, 20),
  ];
  assert.equal(pickPoster(posters, ["HK"], "cn"), "/hk");
});

test("제작국 포스터가 없으면 원어, 글자 없는 포스터 순으로 대신한다", () => {
  const posters = [poster("/ko", "ko", "KR", 9), poster("/none", null, null, 8), poster("/en", "en", "US")];
  assert.equal(pickPoster(posters, ["GB"], "en"), "/en");
  assert.equal(pickPoster(posters, ["HK"], "cn"), "/none");
  assert.equal(pickPoster([posters[0]], ["HK"], "cn"), null);
});
