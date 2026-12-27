import { mkdir } from "node:fs/promises";

type Query = <T>(text: string, params?: unknown[]) => Promise<T[]>;

const SCHEMA = [
  `create table if not exists records (
  id integer generated always as identity primary key,
  tmdb_id integer unique,
  title text not null,
  director text not null default '',
  title_en text not null default '',
  title_original text not null default '',
  director_en text not null default '',
  year integer,
  rating numeric(2, 1) check (rating between 0 and 5 and rating * 2 = floor(rating * 2)),
  review text not null default '',
  poster_path text,
  still_path text,
  genre_ids jsonb not null default '[]',
  synced_at timestamptz,
  match_tried_at timestamptz,
  watched_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
)`,
  // 먼저 만든 DB에도 나중에 생긴 열을 더한다.
  ...["review", "title_en", "title_original", "director_en"].map(
    (column) => `alter table records add column if not exists ${column} text not null default ''`,
  ),
  "alter table records add column if not exists still_path text",
  "alter table records add column if not exists watched_on date",
  // 추천에서 지운 영화는 다시 권하지 않는다.
  "create table if not exists dismissed (tmdb_id integer primary key, created_at timestamptz not null default now())",
  // 볼 영화. 번호만 두고 나머지는 TMDB에서 받는다.
  "create table if not exists saved (tmdb_id integer primary key, created_at timestamptz not null default now())",
];

async function connect(): Promise<Query> {
  let query: Query;
  if (process.env.DATABASE_URL) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(process.env.DATABASE_URL);
    query = async <T>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[];
  } else if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set.");
  } else {
    // 로컬에서는 설치 없이 쓰는 Postgres(PGlite)로 같은 SQL을 실행한다.
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.PGLITE_DIR ?? ".data/pglite";
    await mkdir(dir, { recursive: true });
    const db = await PGlite.create(dir);
    query = async <T>(text: string, params: unknown[] = []) => (await db.query<T>(text, params)).rows;
  }
  for (const statement of SCHEMA) await query(statement);
  return query;
}

// 개발 중 코드가 다시 로드돼도 연결은 하나만 유지한다.
const store = globalThis as typeof globalThis & { movieLogDb?: Promise<Query> };

export async function query<T>(text: string, params?: unknown[]): Promise<T[]> {
  store.movieLogDb ??= connect().catch((error) => {
    store.movieLogDb = undefined;
    throw error;
  });
  return (await store.movieLogDb)<T>(text, params);
}
