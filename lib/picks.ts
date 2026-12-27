import type { Candidate } from "./recommend.ts";

/** 추천 후보. year가 있으면 TMDB에서 찾은 영화가 맞는지 확인하는 데 쓴다. */
export type Suggestion = { id: number; reason: string; year?: number };

type Entry = { score: number; best: number; pick: Suggestion };

/** 여러 영화에서 온 점수를 더하고, 가장 크게 기여한 쪽의 이유를 남긴다. */
export class Tally {
  #seen: Set<number | null>;
  #found = new Map<number, Entry>();

  constructor(seen: Iterable<number | null>) {
    this.#seen = new Set(seen);
  }

  add(pick: Suggestion, points: number): void {
    if (this.#seen.has(pick.id) || points <= 0) return;
    const entry = this.#found.get(pick.id) ?? { score: 0, best: 0, pick };
    entry.score += points;
    if (points > entry.best) Object.assign(entry, { best: points, pick });
    this.#found.set(pick.id, entry);
  }

  top(limit: number): Suggestion[] {
    return [...this.#found.values()].sort((a, b) => b.score - a.score).slice(0, limit).map(({ pick }) => pick);
  }
}

/** 점수 단위가 다른 목록들을 순위만으로 합친다. 여러 목록에 있는 영화가 앞서고, 이유는 먼저 넘긴 목록의 것을 쓴다. */
export function mixPicks(...lists: Suggestion[][]): Suggestion[] {
  const mixed = new Map<number, { pick: Suggestion; score: number }>();
  for (const list of lists) {
    list.forEach((pick, index) => {
      const entry = mixed.get(pick.id) ?? { pick, score: 0 };
      entry.score += 1 / (61 + index);
      mixed.set(pick.id, entry);
    });
  }
  return [...mixed.values()].sort((a, b) => b.score - a.score).map(({ pick }) => pick);
}

const MIN_VOTES = 50;

/** films는 내가 좋아한 이 각본가의 영화, written은 이 각본가가 쓴 모든 영화 */
export type Writer = { films: { title: string; rating: number }[]; written: Candidate[] };

/** 좋아한 영화를 여러 편 쓴 각본가일수록, TMDB 평이 좋은 영화일수록 앞선다. */
export function rankWritten(writers: Writer[], seen: Iterable<number | null>, today: string, limit: number): Suggestion[] {
  const tally = new Tally(seen);
  for (const { films, written } of writers) {
    const weight = films.reduce((sum, film) => sum + film.rating - 3, 0);
    const favorite = films.reduce((best, film) => (film.rating > best.rating ? film : best));
    for (const movie of written) {
      if (!movie.release_date || movie.release_date > today || movie.vote_count < MIN_VOTES) continue;
      const quality = ((movie.vote_average - 5.5) * movie.vote_count) / (movie.vote_count + 100);
      tally.add({ id: movie.id, reason: `From the writer of “${favorite.title}”` }, weight * quality);
    }
  }
  return tally.top(limit);
}

export type Related = { id: number; year: number; votes: number; released: string | null };

/** 내가 좋아한 영화마다 Trakt가 꼽은 연관작. 목록 앞쪽일수록 점수가 높다. */
export function rankRelated(seeds: { title: string; rating: number; related: Related[] }[], seen: Iterable<number | null>, today: string, limit: number): Suggestion[] {
  const tally = new Tally(seen);
  for (const { title, rating, related } of seeds) {
    related.forEach(({ id, year, votes, released }, index) => {
      if (!released || released > today || votes < MIN_VOTES) return;
      tally.add({ id, year, reason: `Like “${title}”` }, (rating - 3) * (1 - (0.6 * index) / related.length));
    });
  }
  return tally.top(limit);
}
