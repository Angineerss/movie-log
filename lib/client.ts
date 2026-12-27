import type { MovieCard } from "./types";

/** 화면에서 쓰는 API 호출. 실패하면 서버가 준 안내 문구로 오류를 던진다. */
export async function api<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method,
    signal,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  }).catch(() => {
    throw new Error("Could not connect.");
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Could not connect.");
  return data as T;
}

export function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

let recordsChanged = false;

/** 마지막으로 물어본 뒤에 기록이 바뀌었는지. 기록 화면으로 돌아왔을 때 새로 불러올지 정한다. */
export function takeRecordsChanged(): boolean {
  const changed = recordsChanged;
  recordsChanged = false;
  return changed;
}

/** 바뀐 값을 저장하고 기록 번호를 돌려준다. 처음 기록했으면 서버가 정한 본 날짜도 함께 준다. */
export async function saveMovie(
  movie: { recordId: number | null; tmdbId: number | null },
  change: { rating?: number; review?: string; watchedOn?: string | null },
): Promise<{ recordId: number; watchedOn?: string | null }> {
  recordsChanged = true;
  if (movie.recordId === null) {
    const { id, watchedOn } = await api<{ id: number; watchedOn: string | null }>("/api/records", "PUT", { tmdbId: movie.tmdbId, ...change });
    return { recordId: id, watchedOn };
  }
  await api(`/api/records/${movie.recordId}`, "PATCH", change);
  return { recordId: movie.recordId };
}

export async function deleteMovie(recordId: number): Promise<void> {
  recordsChanged = true;
  await api(`/api/records/${recordId}`, "DELETE");
}

let saving: Promise<unknown> = Promise.resolve();

/** 볼 영화로 담거나 뺀다. 연달아 눌러도 마지막에 누른 대로 남게 차례로 보낸다. */
export async function saveForLater(tmdbId: number, saved: boolean): Promise<void> {
  const request = saving.then(() => api("/api/saved", saved ? "PUT" : "DELETE", { tmdbId }));
  saving = request.catch(() => {});
  await request;
}

/** 담아둔 영화. 방금 담은 영화가 빠지지 않게 저장이 끝난 뒤 불러온다. */
export async function loadSaved(): Promise<MovieCard[]> {
  await saving;
  return (await api<{ movies: MovieCard[] }>("/api/saved")).movies;
}

const stills = new Map<number, Promise<string | null>>();

/** 스틸컷 주소. 기록에 있으면 그대로 쓰고, 처음 보는 영화만 물어본다. 없거나 불러오지 못하면 null이고, 실패는 다음에 다시 시도한다. */
export function loadStill({ tmdbId, stillPath }: { tmdbId: number | null; stillPath?: string | null }): Promise<string | null> {
  if (stillPath !== undefined || tmdbId === null) return Promise.resolve(stillPath ?? null);
  let still = stills.get(tmdbId);
  if (!still) {
    still = api<{ path: string | null }>(`/api/stills/${tmdbId}`)
      .then(({ path }) => path)
      .catch(() => {
        stills.delete(tmdbId);
        return null;
      });
    stills.set(tmdbId, still);
  }
  return still;
}
