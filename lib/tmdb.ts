import { textKey } from "./movie.ts";
import { type TmdbImage, byTrust, pickPoster, posterLanguages } from "./poster.ts";
import type { Candidate } from "./recommend.ts";
import type { Stream } from "./types.ts";

type Person = { id: number; name: string };
type Crew = Person & { job: string };
type PersonDetails = Person & { also_known_as: string[]; movie_credits: { crew: (Candidate & { job: string })[] } };
type Provider = { provider_name: string; logo_path: string; display_priority: number };
export type MovieDetails = Omit<Candidate, "genre_ids"> & {
  original_title: string;
  genres: { id: number }[];
  origin_country: string[];
  imdb_id: string | null;
  original_language: string;
  credits: { crew: Crew[] };
  recommendations: { results: Candidate[] };
  translations: { translations: { iso_639_1: string; data: { title: string } }[] };
  "watch/providers": { results: { KR?: { flatrate?: Provider[]; rent?: Provider[]; buy?: Provider[] } } };
};

export class TmdbError extends Error {}
class TmdbNotFoundError extends TmdbError {}

const HANGUL = /\p{Script=Hangul}/u;

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new TmdbError("The TMDB API key is missing.");
  const base = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";
  // 읽기 토큰(JWT)은 헤더로, 짧은 API 키는 주소로 보낸다.
  const isToken = key.startsWith("eyJ");
  const search = new URLSearchParams({ language: "en-US", ...params, ...(isToken ? {} : { api_key: key }) });

  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${base}${path}?${search}`, {
      headers: isToken ? { Authorization: `Bearer ${key}` } : {},
      next: { revalidate: 86400 },
    }).catch(() => {
      throw new TmdbError("Could not reach TMDB.");
    });
    if (response.ok) return (await response.json()) as T;
    if (response.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      continue;
    }
    if (response.status === 404) throw new TmdbNotFoundError("This film is not on TMDB.");
    throw new TmdbError(response.status === 401 ? "The TMDB API key is not valid." : "TMDB is not responding.");
  }
}

/** 한꺼번에 너무 많이 요청하지 않도록 나눠서 실행한다. */
export async function mapLimit<T, R>(list: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (next < list.length) {
        const index = next++;
        results[index] = await run(list[index]);
      }
    }),
  );
  return results;
}

export function getMovie(id: number): Promise<MovieDetails> {
  return tmdb(`/movie/${id}`, { append_to_response: "credits,recommendations,translations,watch/providers" });
}

/** TMDB에서 삭제된 영화 하나 때문에 전체 작업이 멈추지 않도록, 없으면 null을 돌려준다. */
export async function getMovieIfExists(id: number): Promise<MovieDetails | null> {
  try {
    return await getMovie(id);
  } catch (error) {
    if (error instanceof TmdbNotFoundError) return null;
    throw error;
  }
}

export async function findMovies(title: string, { year, language = "en-US" }: { year?: number; language?: string } = {}): Promise<(Candidate & { original_title: string })[]> {
  const params = { query: title, language, include_adult: "false", ...(year ? { year: String(year) } : {}) };
  return (await tmdb<{ results: (Candidate & { original_title: string })[] }>("/search/movie", params)).results;
}

/** 글자가 없는 스틸컷 하나를 고른다. 투표 수까지 함께 봐야 합성한 홍보 이미지보다 실제 장면이 뽑힌다. */
export async function findStill(movieId: number): Promise<string | null> {
  const { backdrops } = await tmdb<{ backdrops: TmdbImage[] }>(`/movie/${movieId}/images`, { include_image_language: "null" });
  const [best] = backdrops.filter((still) => still.iso_639_1 === null).sort(byTrust);
  return best?.file_path ?? null;
}

/** 영화가 만들어진 나라의 포스터. 없으면 TMDB의 기본 포스터를 쓴다. */
export async function findPoster(movie: MovieDetails): Promise<string | null> {
  const { id, origin_country, original_language } = movie;
  const languages = [...posterLanguages(origin_country, original_language), "null"].join(",");
  const { posters } = await tmdb<{ posters: TmdbImage[] }>(`/movie/${id}/images`, { include_image_language: languages });
  return pickPoster(posters, origin_country, original_language) ?? movie.poster_path;
}

function getPerson(id: number): Promise<PersonDetails> {
  return tmdb(`/person/${id}`, { append_to_response: "movie_credits" });
}

/** 한국어 제목. 없으면 영어 제목을 쓴다. */
export function koreanTitle(movie: MovieDetails): string {
  if (movie.original_language === "ko") return movie.original_title;
  return movie.translations.translations.find((t) => t.iso_639_1 === "ko" && t.data.title)?.data.title ?? movie.title;
}

/** 한국에서 구독으로 볼 수 있는 곳. 없으면 대여하거나 살 수 있는 곳을 준다. TMDB가 JustWatch에서 받은 정보다. */
export function streamsOf(movie: Pick<MovieDetails, "watch/providers">): Stream[] {
  const { flatrate = [], rent = [], buy = [] } = movie["watch/providers"].results.KR ?? {};
  const paid = flatrate.length === 0;
  // 대여와 구매를 모두 하는 곳은 한 번만 보여준다.
  const providers = paid ? [...new Map([...rent, ...buy].map((provider) => [provider.provider_name, provider])).values()] : [...flatrate];
  const found = providers.sort((a, b) => a.display_priority - b.display_priority);
  // "Netflix Standard with Ads"처럼 같은 곳의 요금제는 따로 보여주지 않는다.
  return found
    .filter(({ provider_name: name }) => !found.some((other) => name.startsWith(`${other.provider_name} `)))
    .map(({ provider_name, logo_path }) => ({ name: provider_name, logoPath: logo_path, ...(paid && { paid }) }));
}

export function directorOf(movie: MovieDetails): Crew | undefined {
  return movie.credits.crew.find((member) => member.job === "Director");
}

const WRITING = ["Screenplay", "Writer"];

export function writerIdsOf(movie: MovieDetails): number[] {
  return [...new Set(movie.credits.crew.filter((member) => WRITING.includes(member.job)).map((member) => member.id))];
}

export async function writtenMovies(personId: number): Promise<Candidate[]> {
  const { movie_credits } = await getPerson(personId);
  // 한 영화에 Writer와 Screenplay로 두 번 오르기도 한다.
  return [...new Map(movie_credits.crew.filter((movie) => WRITING.includes(movie.job)).map((movie) => [movie.id, movie])).values()];
}

export async function koreanDirector(movie: MovieDetails): Promise<string> {
  const director = directorOf(movie);
  if (!director) return "";
  const person = await tmdb<PersonDetails>(`/person/${director.id}`, { language: "ko-KR" });
  return [person.name, ...person.also_known_as].find((name) => HANGUL.test(name)) ?? person.name;
}

export async function directedMovies(personId: number): Promise<Candidate[]> {
  return directedBy(await getPerson(personId));
}

function directedBy({ movie_credits }: PersonDetails): Candidate[] {
  return movie_credits.crew.filter((movie) => movie.job === "Director").sort((a, b) => b.vote_count - a.vote_count);
}

/** 검색어가 감독 이름이면 그 감독의 연출작을 돌려준다. 한국어 이름으로도 찾는다. */
export async function findByDirector(name: string): Promise<Candidate[]> {
  const params = { query: name, language: "ko-KR", include_adult: "false" };
  const { results } = await tmdb<{ results: (Person & { original_name: string })[] }>("/search/person", params);
  // 배우나 작가로 더 알려진 감독도 있어서, 직업 분류 대신 이름과 연출작으로 찾는다.
  const people = await Promise.all(results.slice(0, 3).map((person) => getPerson(person.id)));
  const named = people.filter((person, i) =>
    [results[i].name, results[i].original_name, person.name, ...person.also_known_as].some((n) => textKey(n) === textKey(name)),
  );
  return named.map(directedBy).find((movies) => movies.length > 0) ?? [];
}
