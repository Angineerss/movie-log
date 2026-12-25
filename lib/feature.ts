import type { MovieCard } from "./types.ts";

const MAX = 24;
const ENOUGH = 3;

/** 크게 걸 영화. 4.5점 이상에서 고르고, 몇 편 안 되면 3.5점 이상까지 넓힌다. */
export function pickFeatured(movies: MovieCard[]): MovieCard[] {
  const above = (rating: number) => movies.filter((movie) => movie.tmdbId !== null && movie.rating !== null && movie.rating >= rating);
  const best = above(4.5);
  return (best.length >= ENOUGH ? best : above(3.5)).slice(0, MAX);
}

/** 1970년부터 센 날짜. 한국 시간 자정에 넘어간다. */
export function dayNumber(now: number): number {
  return Math.floor((now + 9 * 3_600_000) / 86_400_000);
}
