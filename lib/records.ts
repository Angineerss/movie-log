import { query } from "./db.ts";
import { dateOf, dayNumber } from "./feature.ts";
import { type ImportItem, type ImportPlan, planImport } from "./import.ts";
import { cardTitle, textKey } from "./movie.ts";
import { loadNeighbors, rankNeighbors } from "./neighbors.ts";
import { type Suggestion, type Writer, mixPicks, rankRelated, rankWritten } from "./picks.ts";
import { type Seed, rankCandidates, yearOf } from "./recommend.ts";
import {
  type MovieDetails, directedMovies, directorOf, findByDirector, findMovies, findPoster, findStill, getMovie,
  getMovieIfExists, koreanDirector, koreanTitle, mapLimit, streamsOf, writerIdsOf, writtenMovies,
} from "./tmdb.ts";
import { relatedMovies } from "./trakt.ts";
import type { MovieCard, MovieRecord } from "./types.ts";

const COLUMNS = `id, tmdb_id as "tmdbId", title, director, title_en as "titleEn",
  title_original as "titleOriginal", director_en as "directorEn", year, poster_path as "posterPath",
  still_path as "stillPath",
  genre_ids as "genreIds", rating::float8 as rating, review, to_char(watched_on, 'YYYY-MM-DD') as "watchedOn"`;
// TMDB 약관상 정보를 6개월 넘게 보관할 수 없어 그 전에 새로 받는다.
const NEEDS_SYNC = `(tmdb_id is null and (match_tried_at is null or match_tried_at < now() - interval '30 days'))
  or (tmdb_id is not null and (title_en = '' or still_path is null or synced_at is null or synced_at < now() - interval '150 days'))`;

export function listRecords(): Promise<MovieRecord[]> {
  return query(`select ${COLUMNS} from records order by rating desc nulls last, year desc nulls last, coalesce(nullif(title_en, ''), title)`);
}

export async function listCards(): Promise<MovieCard[]> {
  return (await listRecords()).map((record) => ({
    recordId: record.id, tmdbId: record.tmdbId, title: record.titleEn || record.title,
    originalTitle: cardTitle(record.titleEn || record.title, record.titleOriginal), director: record.directorEn || record.director,
    year: record.year, posterPath: record.posterPath, stillPath: record.stillPath === null ? undefined : record.stillPath || null, rating: record.rating, review: record.review,
    watchedOn: record.watchedOn,
  }));
}

/** 아직 기록하지 않은 영화를 화면에 보여줄 모양으로 바꾼다. */
async function toCard(movie: MovieDetails): Promise<MovieCard> {
  return {
    recordId: null, tmdbId: movie.id, title: movie.title, originalTitle: cardTitle(movie.title, movie.original_title),
    director: directorOf(movie)?.name ?? "", year: yearOf(movie.release_date), posterPath: await findPoster(movie),
    rating: null, review: "", streams: streamsOf(movie),
  };
}

/** 넘긴 값만 바꾼다. 본 날짜는 null을 넘기면 지운다. */
export async function updateRecord(id: number, change: { rating?: number; review?: string; watchedOn?: string | null }): Promise<boolean> {
  const updated = await query(
    `update records set rating = coalesce($2::numeric, rating), review = coalesce($3::text, review),
      watched_on = case when $4::boolean then $5::date else watched_on end, updated_at = now()
      where id = $1 returning id`,
    [id, change.rating ?? null, change.review ?? null, change.watchedOn !== undefined, change.watchedOn ?? null],
  );
  return updated.length > 0;
}

export async function deleteRecord(id: number): Promise<boolean> {
  return (await query("delete from records where id = $1 returning id", [id])).length > 0;
}

/** 다른 기록이 이미 같은 영화에 연결돼 있으면 바꾸지 않고 false를 돌려준다. */
async function link(record: MovieRecord, movie: MovieDetails): Promise<boolean> {
  const updated = await query(
    `update records set tmdb_id = $2, poster_path = $3, genre_ids = $4::jsonb, synced_at = now(),
      title_en = $5, title_original = $6, director_en = $7,
      director = case when director = '' then $8 else director end, year = coalesce(year, $9::int), still_path = $10
      where id = $1 and not exists (select 1 from records other where other.tmdb_id = $2 and other.id <> $1)
      returning id`,
    [
      record.id, movie.id, await findPoster(movie), JSON.stringify(movie.genres.map((g) => g.id)),
      movie.title, movie.original_title, directorOf(movie)?.name ?? "",
      record.director || (await koreanDirector(movie)), yearOf(movie.release_date), (await findStill(movie.id)) ?? "",
    ],
  );
  return updated.length > 0;
}

type Rated = { id: number; watchedOn: string | null };

/** 별점을 저장하고 기록 번호와 본 날짜를 돌려준다. */
export async function rateMovie(tmdbId: number, rating: number): Promise<Rated> {
  const [records, saved] = await Promise.all([listRecords(), savedIds()]);
  const linked = records.find((record) => record.tmdbId === tmdbId);
  if (linked) {
    await updateRecord(linked.id, { rating });
    return { id: linked.id, watchedOn: linked.watchedOn };
  }
  const movie = await getMovie(tmdbId);
  // 파일에서 가져와 아직 연결되지 않은 같은 영화가 있으면 중복으로 만들지 않는다.
  const unlinked = findUnlinked(records, movie);
  if (unlinked) {
    await link(unlinked, movie);
    await updateRecord(unlinked.id, { rating });
    return { id: unlinked.id, watchedOn: unlinked.watchedOn };
  }
  // 담아둔 영화는 방금 본 것이다. 검색해서 매긴 영화는 예전에 봤을 수 있어 날짜를 비워 둔다.
  const watchedOn = saved.includes(tmdbId) ? dateOf(dayNumber(Date.now())) : null;
  const [rated] = await query<Rated>(
    `insert into records
      (tmdb_id, title, director, title_en, title_original, director_en, year, rating, poster_path, genre_ids, watched_on, synced_at)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::date, now())
      on conflict (tmdb_id) do update set rating = excluded.rating, updated_at = now()
      returning id, to_char(watched_on, 'YYYY-MM-DD') as "watchedOn"`,
    [
      movie.id, koreanTitle(movie), await koreanDirector(movie), movie.title, movie.original_title, directorOf(movie)?.name ?? "",
      yearOf(movie.release_date), rating, await findPoster(movie), JSON.stringify(movie.genres.map((g) => g.id)), watchedOn,
    ],
  );
  return rated;
}

function isSameMovie(record: { title: string; year: number | null }, title: string, year: number | null): boolean {
  if (textKey(record.title) !== textKey(title)) return false;
  return record.year === null || year === null || Math.abs(record.year - year) <= 1;
}

/** 파일에서 가져와 아직 TMDB와 연결되지 않은 같은 영화 */
function findUnlinked(records: MovieRecord[], movie: MovieDetails): MovieRecord | undefined {
  const titles = [koreanTitle(movie), movie.title, movie.original_title];
  const year = yearOf(movie.release_date);
  return records.find((record) => record.tmdbId === null && titles.some((title) => isSameMovie(record, title, year)));
}

export async function searchMovies(text: string): Promise<MovieCard[]> {
  const [directed, titled, records, saved] = await Promise.all([findByDirector(text), findMovies(text), listRecords(), savedIds()]);
  const today = new Date().toISOString().slice(0, 10);
  const found = new Map([...directed.slice(0, 20), ...titled.slice(0, 20)].map((movie) => [movie.id, movie]));
  const released = [...found.values()].filter((movie) => movie.release_date && movie.release_date <= today);
  return mapLimit(released, 10, async ({ id }) => {
    const movie = await getMovie(id);
    const record = records.find((r) => r.tmdbId === id) ?? findUnlinked(records, movie);
    return {
      ...(await toCard(movie)), recordId: record?.id ?? null, rating: record?.rating ?? null, review: record?.review ?? "",
      watchedOn: record?.watchedOn ?? null, saved: saved.includes(id),
    };
  });
}

/** 담아둔 영화 번호. 최근에 담은 순서다. 기록한 영화는 빼고, 그 기록을 지우면 다시 나온다. */
async function savedIds(): Promise<number[]> {
  const rows = await query<{ id: number }>(
    `select tmdb_id as id from saved where not exists (select 1 from records where records.tmdb_id = saved.tmdb_id)
      order by created_at desc`,
  );
  return rows.map(({ id }) => id);
}

export async function listSaved(): Promise<MovieCard[]> {
  const cards = await mapLimit(await savedIds(), 8, async (id) => {
    const movie = await getMovieIfExists(id);
    return movie && { ...(await toCard(movie)), saved: true };
  });
  return cards.filter((card) => card !== null);
}

export async function setSaved(tmdbId: number, saved: boolean): Promise<void> {
  await query(saved ? "insert into saved (tmdb_id) values ($1) on conflict do nothing" : "delete from saved where tmdb_id = $1", [tmdbId]);
}

export async function importItems(
  items: ImportItem[], apply: boolean, overwriteIds: number[],
): Promise<ImportPlan> {
  const plan = planImport(await listRecords(), items);
  if (!apply) return plan;

  // 한 영화의 별점은 고르고 한 줄 평은 채우는 경우처럼, 바뀌는 값이 여럿이어도 영화마다 하나로 모은다.
  const changes = new Map<number, { id: number; rating?: number; review?: string; watchedOn?: string }>();
  for (const { title, ...change } of plan.fill) changes.set(change.id, change);
  for (const { id, incoming } of plan.conflicts) {
    if (overwriteIds.includes(id)) changes.set(id, { ...changes.get(id), ...incoming, id });
  }
  // 일부만 저장되는 일이 없도록 한 문장으로 처리한다.
  await query(
    `with changed as (
      update records set rating = coalesce(c.rating, records.rating), review = coalesce(c.review, records.review),
        watched_on = coalesce(c."watchedOn", records.watched_on), updated_at = now()
      from jsonb_to_recordset($1::jsonb) as c(id int, rating numeric, review text, "watchedOn" date) where records.id = c.id
    )
    insert into records (tmdb_id, title, director, year, rating, review, watched_on)
      select "tmdbId", title, director, year, rating, review, "watchedOn"
      from jsonb_to_recordset($2::jsonb) as i("tmdbId" int, title text, director text, year int, rating numeric, review text, "watchedOn" date)
      on conflict (tmdb_id) do nothing`,
    [JSON.stringify([...changes.values()]), JSON.stringify(plan.create)],
  );
  return plan;
}

/** 파일에서 가져온 기록에 TMDB 포스터와 장르를 붙인다. 남은 편수를 돌려준다. */
export async function syncBatch(): Promise<number> {
  const batch = await query<MovieRecord>(`select ${COLUMNS} from records where ${NEEDS_SYNC} order by rating desc nulls last, id limit 8`);
  await mapLimit(batch, 4, async (record) => {
    const tmdbId = record.tmdbId ?? (await matchMovie(record));
    const movie = tmdbId === null ? null : await getMovieIfExists(tmdbId);
    if (movie && (await link(record, movie))) return;
    // 찾지 못한 기록은 한동안 다시 시도하지 않는다.
    await query("update records set tmdb_id = null, poster_path = null, match_tried_at = now() where id = $1", [record.id]);
  });
  const [{ count }] = await query<{ count: number }>(`select count(*)::int as count from records where ${NEEDS_SYNC}`);
  return count;
}

async function matchMovie(record: MovieRecord): Promise<number | null> {
  let matches: Awaited<ReturnType<typeof findMovies>> = [];
  // 파일의 제목은 한국어일 수도 영어일 수도 있다.
  for (const language of ["ko-KR", "en-US"]) {
    for (const year of record.year ? [record.year, undefined] : [undefined]) {
      if (matches.length === 0) matches = (await findMovies(record.title, { year, language })).filter((movie) => isMatch(record, movie));
    }
  }
  const yearGap = (date?: string) => Math.abs((yearOf(date) ?? 0) - (record.year ?? yearOf(date) ?? 0));
  matches.sort((a, b) => yearGap(a.release_date) - yearGap(b.release_date) || b.vote_count - a.vote_count);
  return matches[0]?.id ?? null;
}

function isMatch(record: MovieRecord, movie: { title: string; original_title: string; release_date?: string }): boolean {
  const year = yearOf(movie.release_date);
  return isSameMovie(record, movie.title, year) || isSameMovie(record, movie.original_title, year);
}

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
}

// 추천 목록들을 섞기 전에 각각 이만큼 뽑는다.
const POOL = 200;

type Liked = { title: string; rating: number; movie: MovieDetails };

/** 좋아한 영화들의 각본가와, 그들이 쓴 영화 */
async function writersOf(liked: Liked[]): Promise<Writer[]> {
  const films = new Map<number, Writer["films"]>();
  for (const { title, rating, movie } of liked) {
    for (const id of writerIdsOf(movie)) films.set(id, [...(films.get(id) ?? []), { title, rating }]);
  }
  return mapLimit([...films], 8, async ([id, own]) => ({ films: own, written: await writtenMovies(id) }));
}

async function rankMovies(limit: number): Promise<{ records: MovieRecord[]; ranked: Suggestion[] }> {
  const isLiked = (r: MovieRecord) => r.rating !== null && r.rating >= 3.5;
  let records = await listRecords();
  if (records.some(isLiked) && !records.some((r) => isLiked(r) && r.tmdbId !== null)) {
    // 아직 TMDB와 연결되기 전이면 별점 높은 영화부터 연결한다. 키가 없으면 여기서 이유를 알린다.
    await syncBatch();
    records = await listRecords();
  }
  const favorites = records.filter((r) => isLiked(r) && r.tmdbId !== null).slice(0, 50);
  const found = await mapLimit(favorites, 8, async (record) => {
    const movie = await getMovieIfExists(record.tmdbId!);
    return movie && { title: record.titleEn || record.title, rating: record.rating!, director: record.director, movie };
  });
  const liked = found.filter((film) => film !== null);
  const usedDirectors = new Set<number>();
  const [seeds, writers, related, neighbors, dismissed] = await Promise.all([
    mapLimit(liked.slice(0, 25), 8, async ({ title, rating, director: name, movie }): Promise<Seed> => {
      const director = directorOf(movie);
      const directorRating = average(records.filter((r) => r.director === name).flatMap((r) => r.rating ?? []));
      let sameDirector: Seed["sameDirector"] = [];
      if (director && directorRating >= 3.5 && !usedDirectors.has(director.id)) {
        usedDirectors.add(director.id);
        sameDirector = (await directedMovies(director.id)).slice(0, 8);
      }
      return { title, rating, similar: movie.recommendations.results, sameDirector, directorRating };
    }),
    writersOf(liked),
    mapLimit(liked, 8, async ({ title, rating, movie }) => ({ title, rating, related: await relatedMovies(movie.imdb_id) })),
    loadNeighbors(),
    // 담아둔 영화도 이미 골랐으니 다시 권하지 않는다.
    query<{ id: number }>("select tmdb_id as id from dismissed union select tmdb_id from saved").then((rows) => rows.map(({ id }) => id)),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const seen = [...records.map((r) => r.tmdbId), ...dismissed];
  const titled = records.map((r) => ({ ...r, title: r.titleEn || r.title }));
  const ranked = mixPicks(
    rankCandidates(records, seeds, today, { limit: POOL, dismissed }).map(({ movie, reason }) => ({ id: movie.id, reason })),
    neighbors ? rankNeighbors(titled, neighbors, seen, POOL) : [],
    rankWritten(writers, seen, today, POOL),
    rankRelated(related, seen, today, POOL),
  );
  return { records, ranked: ranked.slice(0, limit) };
}

/** 이미 기록했거나 TMDB에서 사라진 영화면 null */
async function toRecommendation(records: MovieRecord[], { id, reason, year }: Suggestion): Promise<MovieCard | null> {
  const details = await getMovieIfExists(id);
  if (!details || findUnlinked(records, details)) return null;
  const released = yearOf(details.release_date);
  // 같은 각본가가 먼저 만든 단편처럼, 본 영화와 제목이 같은 다른 판은 뺀다.
  if (records.some((record) => isSameMovie({ title: record.titleEn, year: record.year }, details.title, released))) return null;
  // MovieLens에는 TV 작품 번호도 섞여 있어, 같은 번호의 엉뚱한 영화가 나오면 뺀다.
  if (year && Math.abs((released ?? 0) - year) > 2) return null;
  return { ...(await toCard(details)), stillPath: await findStill(details.id), reason };
}

export async function recommend(): Promise<MovieCard[]> {
  const { records, ranked } = await rankMovies(20);
  const cards = await mapLimit(ranked, 8, (candidate) => toRecommendation(records, candidate));
  return cards.filter((card) => card !== null);
}

/** 추천에서 영화 하나를 지우고, 지금 보이지 않는 다음 영화를 돌려준다. 더 권할 영화가 없으면 null이다. */
export async function replaceRecommendation(tmdbId: number, shown: number[]): Promise<MovieCard | null> {
  await query("insert into dismissed (tmdb_id) values ($1) on conflict do nothing", [tmdbId]);
  const { records, ranked } = await rankMovies(shown.length + 20);
  for (const candidate of ranked) {
    const card = shown.includes(candidate.id) ? null : await toRecommendation(records, candidate);
    if (card) return card;
  }
  return null;
}

/** 지운 추천을 되돌린다. */
export async function restoreRecommendation(tmdbId: number): Promise<void> {
  await query("delete from dismissed where tmdb_id = $1", [tmdbId]);
}
