// MovieLens 32M에서 "함께 좋아한 영화" 목록(data/neighbors.bin)을 만든다. 학습 없이 사람 수만 센다.
// node scripts/build-neighbors.mjs [압축을 푼 ml-32m 폴더]
import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const source = process.argv[2] ?? ".data/movielens/ml-32m";
const LIKED = 4;
const MIN_LIKES = 50; // 좋아한 사람이 이보다 적은 영화는 우연에 휘둘려 뺀다
const MAX_LIKES = 1000; // 거의 모든 영화를 좋아한 사람은 취향을 알려주지 않는다
const SHRINK = 20; // 함께 좋아한 사람이 적으면 덜 믿는다
const FAME = 0.6; // 유명한 영화를 누르는 정도. 0.5는 유명한 명작, 0.7은 옛 예술영화로 기운다
const WIDTH = 100;

/** 사람마다 좋아한 영화 번호 목록을 넘긴다. ratings.csv는 사람 순서로 정렬돼 있다. */
async function eachUser(visit) {
  let user = 0, liked = [], fields = [0, 0, 0], field = 0, header = true;
  for await (const chunk of createReadStream(join(source, "ratings.csv"), { highWaterMark: 1 << 22 })) {
    for (let i = 0; i < chunk.length; i++) {
      const code = chunk[i];
      if (header) header = code !== 10;
      else if (code === 10) {
        if (fields[0] !== user) {
          if (liked.length) visit(liked);
          user = fields[0];
          liked = [];
        }
        if (fields[2] / 10 >= LIKED) liked.push(fields[1]);
        fields = [0, 0, 0];
        field = 0;
      } else if (code === 44) field++;
      // 별점은 늘 "4.0"처럼 적혀 있어, 점을 건너뛰고 40으로 읽는다.
      else if (field < 3 && code !== 46) fields[field] = fields[field] * 10 + code - 48;
    }
  }
  if (liked.length) visit(liked);
}

const lines = async (name) => (await readFile(join(source, name), "utf8")).split(/\r?\n/).slice(1).filter(Boolean);
const tmdbIds = new Map((await lines("links.csv")).map((line) => line.split(",")).filter((row) => row[2]).map((row) => [Number(row[0]), Number(row[2])]));
const years = new Map((await lines("movies.csv")).map((line) => [parseInt(line), Number(line.match(/\((\d{4})\)\s*"?,[^,]*$/)?.[1] ?? 0)]));

const users = [];
const likes = new Map();
await eachUser((liked) => {
  users.push(Uint32Array.from(liked));
  for (const movie of liked) likes.set(movie, (likes.get(movie) ?? 0) + 1);
});

// 같은 TMDB 영화가 두 번 있으면 좋아한 사람이 많은 쪽만 쓴다.
const byTmdb = new Map();
for (const [movie, count] of [...likes].sort((a, b) => b[1] - a[1])) {
  const id = tmdbIds.get(movie);
  if (count >= MIN_LIKES && id && !byTmdb.has(id)) byTmdb.set(id, movie);
}
const movies = [...byTmdb.values()];
const count = movies.length;
const index = new Map(movies.map((movie, i) => [movie, i]));
const together = new Uint32Array(count * count);
for (const liked of users) {
  if (liked.length > MAX_LIKES) continue;
  const known = [...liked].map((movie) => index.get(movie)).filter((i) => i !== undefined);
  for (const a of known) for (const b of known) together[a * count + b]++;
}

const total = movies.map((movie) => likes.get(movie));
const fame = total.map((n) => n ** FAME);
const score = new Float32Array(count * WIDTH);
const near = new Uint16Array(count * WIDTH);
for (let a = 0; a < count; a++) {
  const row = [];
  for (let b = 0; b < count; b++) {
    const n = together[a * count + b];
    if (n && a !== b) row.push([b, (n * n) / (n + SHRINK) / total[a] / fame[b]]);
  }
  row.sort((x, y) => y[1] - x[1]).slice(0, WIDTH).forEach(([b, points], i) => {
    near[a * WIDTH + i] = b;
    score[a * WIDTH + i] = points;
  });
}

// lib/neighbors.ts의 readNeighbors와 순서가 같아야 한다.
const parts = [Uint32Array.of(count, WIDTH), score, Uint32Array.from(byTmdb.keys()), Uint16Array.from(movies, (movie) => years.get(movie) ?? 0), near];
await mkdir("data", { recursive: true });
await writeFile("data/neighbors.bin", Buffer.concat(parts.map((part) => Buffer.from(part.buffer))));
console.log(`users ${users.length}, movies ${count}, without year ${movies.filter((movie) => !years.get(movie)).length}`);
