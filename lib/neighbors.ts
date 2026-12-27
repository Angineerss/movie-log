import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { type Suggestion, Tally } from "./picks.ts";

/**
 * MovieLens 이용자들이 함께 좋아한 영화 목록. scripts/build-neighbors.mjs가 만든다.
 * ids[i]와 함께 좋아한 영화는 near와 score의 i * width부터 width칸에 들어 있다.
 */
export type Neighbors = { ids: Uint32Array; years: Uint16Array; width: number; near: Uint16Array; score: Float32Array };

type Rated = { tmdbId: number | null; title: string; rating: number | null };

/** 파일 순서: 영화 수, width(각 u32), score, ids, years, near. 빈칸은 score가 0이다. */
export function readNeighbors(file: Uint8Array): Neighbors {
  const buffer = new Uint8Array(file).buffer;
  const [count, width] = new Uint32Array(buffer, 0, 2);
  const score = new Float32Array(buffer, 8, count * width);
  const ids = new Uint32Array(buffer, 8 + score.byteLength, count);
  const years = new Uint16Array(buffer, ids.byteOffset + ids.byteLength, count);
  const near = new Uint16Array(buffer, years.byteOffset + years.byteLength, count * width);
  return { ids, years, width, near, score };
}

let loaded: Promise<Neighbors | null> | undefined;

/** 데이터 파일은 저장소에 없다. 파일이 없으면 null을 돌려주고, 추천은 TMDB만으로 만든다. */
export function loadNeighbors(): Promise<Neighbors | null> {
  loaded ??= readFile(join(process.cwd(), "data", "neighbors.bin")).then(readNeighbors, (error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    loaded = undefined;
    throw error;
  });
  return loaded;
}

/** 내가 좋아한 영화를 좋아한 사람들이 함께 좋아한 영화를, 내 별점이 높은 쪽에 무게를 두고 고른다. */
export function rankNeighbors(records: Rated[], neighbors: Neighbors, seen: Iterable<number | null>, limit: number): Suggestion[] {
  const { ids, years, width, near, score } = neighbors;
  const indexOf = new Map([...ids].map((id, index) => [id, index]));
  const tally = new Tally(seen);
  for (const { tmdbId, title, rating } of records) {
    const index = tmdbId === null ? undefined : indexOf.get(tmdbId);
    if (index === undefined || rating === null || rating < 3.5) continue;
    for (let i = index * width; i < (index + 1) * width && score[i] > 0; i++) {
      tally.add({ id: ids[near[i]], year: years[near[i]], reason: `Like “${title}”` }, (rating - 3) * score[i]);
    }
  }
  return tally.top(limit);
}
