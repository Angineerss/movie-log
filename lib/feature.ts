import type { MovieCard } from "./types.ts";

const MAX = 24;
const ENOUGH = 3;

/** 크게 걸 영화. 4.5점 이상에서 고르고, 몇 편 안 되면 3.5점 이상까지 넓힌다. */
export function pickFeatured(movies: MovieCard[]): MovieCard[] {
  const above = (rating: number) => movies.filter((movie) => movie.tmdbId !== null && movie.rating !== null && movie.rating >= rating);
  const best = above(4.5);
  return (best.length >= ENOUGH ? best : above(3.5)).slice(0, MAX);
}

/** 오늘 걸 영화들과 그중 처음 보여줄 자리. 몇 해 전 오늘 본 좋아한 영화가 있으면 그 영화부터 건다. */
export function hangToday(movies: MovieCard[], day: number): { films: MovieCard[]; start: number } {
  const films = pickFeatured(movies);
  const seen = movies.find((movie) => movie.tmdbId !== null && movie.rating !== null && movie.rating >= 3.5 && yearsSince(movie.watchedOn, day) > 0);
  if (!seen) return { films, start: films.length ? day % films.length : 0 };
  return films.includes(seen) ? { films, start: films.indexOf(seen) } : { films: [seen, ...films], start: 0 };
}

/** 본 날이 몇 해 전 오늘인지. 날짜가 다르거나 올해면 0이다. */
export function yearsSince(watchedOn: string | null | undefined, day: number): number {
  const today = dateOf(day);
  return watchedOn?.slice(4) === today.slice(4) ? Math.max(0, Number(today.slice(0, 4)) - Number(watchedOn.slice(0, 4))) : 0;
}

/** 1970년부터 센 날짜. 한국 시간 자정에 넘어간다. */
export function dayNumber(now: number): number {
  return Math.floor((now + 9 * 3_600_000) / 86_400_000);
}

/** dayNumber로 센 날을 YYYY-MM-DD로 바꾼다. */
export function dateOf(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}
