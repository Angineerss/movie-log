import { movieKey } from "./movie.ts";

export type Candidate = {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  genre_ids: number[];
  vote_average: number;
  vote_count: number;
};

type Rated = { tmdbId: number | null; title: string; year: number | null; rating: number | null; genreIds: number[] };

/** 높게 평가한 영화 하나와, 거기서 뻗어 나온 후보들 */
export type Seed = {
  title: string;
  rating: number;
  similar: Candidate[];
  sameDirector: Candidate[];
  /** 이 감독의 영화들에 내가 준 평균 별점 */
  directorRating: number;
};

const MIN_VOTES = 50;
const MAX_PER_SEED = 3;
const TYPICAL_SCORE = 6.5;
const TRUSTED_VOTES = 100;

export function yearOf(date: string | undefined): number | null {
  return date ? Number(date.slice(0, 4)) || null : null;
}

/**
 * TMDB 평점이 보통보다 얼마나 높은지. 평가 수가 적으면 덜 믿고 0에 가깝게 줄인다.
 * 평이 나쁜 영화를 거르는 용도라, 유명한 명작을 계속 밀어주지 않도록 상한을 둔다.
 */
function quality(movie: Candidate): number {
  const trust = movie.vote_count / (movie.vote_count + TRUSTED_VOTES);
  return Math.min(1, (movie.vote_average - TYPICAL_SCORE) * trust);
}

/** 장르별로 내 평균보다 얼마나 높게 주는지. 편수가 적은 장르는 0에 가깝게 줄인다. */
export function genreTaste(records: Rated[]): Map<number, number> {
  const rated = records.filter((r): r is Rated & { rating: number } => r.rating !== null);
  const mean = rated.reduce((sum, r) => sum + r.rating, 0) / (rated.length || 1);
  const totals = new Map<number, { sum: number; count: number }>();
  for (const record of rated) {
    for (const genre of record.genreIds) {
      const total = totals.get(genre) ?? { sum: 0, count: 0 };
      total.sum += record.rating - mean;
      total.count += 1;
      totals.set(genre, total);
    }
  }
  return new Map([...totals].map(([genre, { sum, count }]) => [genre, sum / (count + 3)]));
}

type Options = { limit?: number; dismissed?: number[] };

export function rankCandidates(records: Rated[], seeds: Seed[], today: string, { limit = 20, dismissed = [] }: Options = {}) {
  const seenIds = new Set([...records.map((r) => r.tmdbId), ...dismissed]);
  const seenKeys = new Set(records.map((r) => movieKey(r.title, r.year)));
  const taste = genreTaste(records);
  const found = new Map<number, { movie: Candidate; score: number; best: number; seed: string; reason: string }>();

  const addPoints = (movie: Candidate, points: number, seed: string, reason: string) => {
    if (seenIds.has(movie.id) || seenKeys.has(movieKey(movie.title, yearOf(movie.release_date)))) return;
    if (!movie.release_date || movie.release_date > today || movie.vote_count < MIN_VOTES) return;
    const entry = found.get(movie.id) ?? { movie, score: 0, best: -Infinity, seed, reason };
    entry.score += points;
    if (points > entry.best) Object.assign(entry, { best: points, seed, reason });
    found.set(movie.id, entry);
  };

  for (const seed of seeds) {
    const weight = seed.rating - 3;
    seed.similar.forEach((movie, index) => {
      // TMDB의 비슷한 영화 목록에는 엉뚱한 작품도 섞여 있어, 평이 보통보다 낮으면 뺀다.
      if (quality(movie) < 0) return;
      addPoints(movie, weight * (1 - (0.6 * index) / seed.similar.length), seed.title, `Like “${seed.title}”`);
    });
    for (const movie of seed.sameDirector) {
      addPoints(movie, (seed.directorRating - 3) * 1.2, seed.title, `From the director of “${seed.title}”`);
    }
  }

  const ranked = [...found.values()].map((entry) => {
    const genres = entry.movie.genre_ids;
    const genreScore = genres.reduce((sum, id) => sum + (taste.get(id) ?? 0), 0) / (genres.length || 1);
    return { ...entry, score: entry.score + genreScore * 1.5 + quality(entry.movie) * 1.2 };
  });
  ranked.sort((a, b) => b.score - a.score);

  // 한 영화에서 나온 추천이 목록을 독차지하지 않게 한다.
  const perSeed = new Map<string, number>();
  return ranked
    .filter(({ seed }) => {
      const count = perSeed.get(seed) ?? 0;
      perSeed.set(seed, count + 1);
      return count < MAX_PER_SEED;
    })
    .slice(0, limit)
    .map(({ movie, reason }) => ({ movie, reason }));
}
