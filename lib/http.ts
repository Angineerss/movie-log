import { TmdbError } from "./tmdb.ts";

export function fail(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

/** TMDB 오류는 이유를 알려주고, 그 밖의 오류는 서버 로그에만 자세히 남긴다. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof TmdbError) return fail(error.message, 502);
    console.error(error);
    return fail("Something went wrong. Please try again in a moment.", 500);
  }
}
