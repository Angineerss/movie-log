import Papa from "papaparse";
import { cleanReview, isDay, isRating, isReview, movieKey } from "./movie.ts";

export type ImportItem = {
  tmdbId: number | null;
  title: string;
  director: string;
  year: number | null;
  rating: number | null;
  review: string;
  watchedOn: string | null;
};

export type ParsedFile = { items: ImportItem[]; invalid: string[] };

type Existing = ImportItem & { id: number; titleEn?: string };

/** 별점, 한 줄 평, 본 날짜 중 바뀌는 것만 담는다. */
type Values = { rating?: number; review?: string; watchedOn?: string };

export type ImportPlan = {
  create: ImportItem[];
  /** 기록에서 비어 있던 값을 파일 값으로 채우는 영화 */
  fill: ({ id: number; title: string } & Values)[];
  /** 기록과 파일의 값이 서로 다른 영화 */
  conflicts: { id: number; title: string; year: number | null; current: Values; incoming: Values }[];
  same: number;
};

const FIELDS = {
  tmdbId: ["tmdb_id", "tmdbid"],
  title: ["title", "제목", "name"],
  director: ["director", "directors", "감독"],
  year: ["release_year", "year", "연도", "개봉연도"],
  rating: ["rating", "별점"],
  review: ["review", "한줄평", "한 줄 평", "comment"],
  watchedOn: ["watched_on", "watcheddate", "watched date", "본 날짜"],
};

/** 엑셀에서 저장한 한글 CSV는 UTF-8이 아닐 수 있다. */
export function decodeFile(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

export function parseFile(name: string, text: string): ParsedFile {
  return toItems(name.toLowerCase().endsWith(".json") ? readJson(text) : readCsv(text));
}

function readJson(text: string): unknown[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This is not a valid JSON file.");
  }
  const list = Array.isArray(data) ? data : (data as { movies?: unknown } | null)?.movies;
  if (!Array.isArray(list)) throw new Error("No list of films in this JSON file.");
  return list;
}

function readCsv(text: string): unknown[] {
  const { data, meta } = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
  });
  const headers = (meta.fields ?? []).map((field) => field.trim().toLowerCase());
  if (!FIELDS.title.some((field) => headers.includes(field))) {
    throw new Error("The first line of the CSV needs a title column.");
  }
  return data;
}

function toItems(rows: unknown[]): ParsedFile {
  const items = new Map<string, ImportItem>();
  const invalid: string[] = [];

  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const fields = new Map(Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]));
    const read = (names: string[]) => {
      for (const name of names) {
        const value = fields.get(name);
        if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
      }
      return "";
    };

    const title = read(FIELDS.title);
    if (!title) continue;

    const year = Number(read(FIELDS.year)) || null;
    // 0은 가장 낮은 별점이고, 빈칸은 별점을 매기지 않은 영화다.
    const ratingText = read(FIELDS.rating);
    const rating = ratingText === "" ? null : Number(ratingText);
    const review = cleanReview(read(FIELDS.review));
    const watchedOn = readDay(read(FIELDS.watchedOn));
    if ((rating !== null && !isRating(rating)) || (year !== null && !isYear(year)) || !isReview(review) || (watchedOn !== null && !isDay(watchedOn))) {
      invalid.push(title);
      continue;
    }
    const tmdbId = Number(read(FIELDS.tmdbId));
    const key = movieKey(title, year);
    if (items.has(key)) continue;
    items.set(key, {
      tmdbId: Number.isInteger(tmdbId) && tmdbId > 0 ? tmdbId : null,
      title,
      director: read(FIELDS.director),
      year,
      rating,
      review,
      watchedOn,
    });
  }
  return { items: [...items.values()], invalid };
}

/** 엑셀이 2026.12.27이나 2026/12/27로 바꿔 저장한 날짜도 읽는다. */
function readDay(text: string): string | null {
  const parts = text.match(/^(\d{4})[-./] ?(\d{1,2})[-./] ?(\d{1,2})(?!\d)/);
  return parts ? [parts[1], parts[2].padStart(2, "0"), parts[3].padStart(2, "0")].join("-") : text || null;
}

function isYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1870 && value <= 2100;
}

export function isImportItem(value: unknown): value is ImportItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.title === "string" &&
    item.title.trim() !== "" &&
    typeof item.director === "string" &&
    (item.year === null || (typeof item.year === "number" && isYear(item.year))) &&
    (item.rating === null || isRating(item.rating)) &&
    isReview(item.review) &&
    (item.watchedOn === null || isDay(item.watchedOn)) &&
    (item.tmdbId === null || (Number.isInteger(item.tmdbId) && (item.tmdbId as number) > 0))
  );
}

export function planImport(existing: Existing[], items: ImportItem[]): ImportPlan {
  const byTmdbId = new Map(existing.filter((r) => r.tmdbId !== null).map((r) => [r.tmdbId, r]));
  const byKey = new Map(existing.map((r) => [movieKey(r.title, r.year), r]));
  const plan: ImportPlan = { create: [], fill: [], conflicts: [], same: 0 };
  const usedTmdbIds = new Set<number>();

  for (const item of items) {
    const match = (item.tmdbId !== null && byTmdbId.get(item.tmdbId)) || byKey.get(movieKey(item.title, item.year));
    if (!match) {
      if (item.tmdbId !== null) {
        if (usedTmdbIds.has(item.tmdbId)) continue;
        usedTmdbIds.add(item.tmdbId);
      }
      plan.create.push(item);
      continue;
    }

    const { id, year } = match;
    const title = match.titleEn || match.title;
    const fill: Values = {};
    const current: Values = {};
    const incoming: Values = {};
    if (item.rating !== null && item.rating !== match.rating) {
      if (match.rating === null) fill.rating = item.rating;
      else [current.rating, incoming.rating] = [match.rating, item.rating];
    }
    if (item.review && item.review !== match.review) {
      if (!match.review) fill.review = item.review;
      else [current.review, incoming.review] = [match.review, item.review];
    }
    if (item.watchedOn && item.watchedOn !== match.watchedOn) {
      if (!match.watchedOn) fill.watchedOn = item.watchedOn;
      else [current.watchedOn, incoming.watchedOn] = [match.watchedOn, item.watchedOn];
    }
    const fills = Object.keys(fill).length > 0;
    const conflicts = Object.keys(incoming).length > 0;
    if (fills) plan.fill.push({ id, title, ...fill });
    if (conflicts) plan.conflicts.push({ id, title, year, current, incoming });
    if (!fills && !conflicts) plan.same += 1;
  }
  return plan;
}
