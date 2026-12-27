import type { Related } from "./picks.ts";

type TraktMovie = { year: number | null; votes: number; released: string | null; ids: { tmdb: number | null } };

/** Trakt의 연관작 20편. 추천을 보충하는 용도라, 키가 없거나 Trakt가 응답하지 않으면 빈 목록을 돌려준다. */
export async function relatedMovies(imdbId: string | null): Promise<Related[]> {
  const key = process.env.TRAKT_CLIENT_ID;
  if (!key || !imdbId) return [];
  try {
    const response = await fetch(`https://api.trakt.tv/movies/${imdbId}/related?limit=20&extended=full`, {
      headers: { "Content-Type": "application/json", "User-Agent": "movie-log/1.0", "trakt-api-version": "2", "trakt-api-key": key },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const movies = (await response.json()) as TraktMovie[];
    return movies.flatMap(({ year, votes, released, ids }) => (ids.tmdb && year ? [{ id: ids.tmdb, year, votes, released }] : []));
  } catch (error) {
    console.error("Trakt:", error instanceof Error ? error.message : "failed");
    return [];
  }
}
