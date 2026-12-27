import assert from "node:assert/strict";
import { test } from "node:test";
import { streamsOf } from "../lib/tmdb.ts";

const provider = (provider_name: string, display_priority: number) => ({ provider_name, display_priority, logo_path: `/${provider_name}.jpg` });

test("볼 수 있는 곳: 순서대로 보여주고, 같은 곳의 다른 요금제는 뺀다", () => {
  const flatrate = [provider("Netflix Standard with Ads", 9), provider("Watcha", 3), provider("Netflix", 0)];
  assert.deepEqual(streamsOf({ "watch/providers": { results: { KR: { flatrate } } } }).map(({ name }) => name), ["Netflix", "Watcha"]);
  assert.deepEqual(streamsOf({ "watch/providers": { results: {} } }), []);
});

test("볼 수 있는 곳: 구독으로 볼 수 없을 때만 대여와 구매를 한 번씩 보여준다", () => {
  const [wavve, watcha, google] = [provider("wavve", 7), provider("Watcha", 8), provider("Google Play Movies", 5)];
  const shown = (KR: object) => streamsOf({ "watch/providers": { results: { KR } } }).map(({ name, paid }) => [name, paid ?? false]);
  assert.deepEqual(shown({ rent: [wavve], buy: [wavve, google] }), [["Google Play Movies", true], ["wavve", true]]);
  assert.deepEqual(shown({ flatrate: [watcha], rent: [wavve] }), [["Watcha", false]]);
});
