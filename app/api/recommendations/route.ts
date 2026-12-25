import { fail, handle } from "@/lib/http";
import { recommend, replaceRecommendation, restoreRecommendation } from "@/lib/records";

export const dynamic = "force-dynamic";

const isId = (value: unknown) => Number.isInteger(value) && (value as number) > 0;

export function GET() {
  return handle(async () => Response.json({ movies: await recommend() }));
}

/** 추천 하나를 지우고 새 추천 하나를 받는다. shown은 지금 화면에 있는 영화들이다. */
export function POST(request: Request) {
  return handle(async () => {
    const { tmdbId, shown } = await request.json().catch(() => ({}));
    if (!isId(tmdbId) || !Array.isArray(shown) || shown.length > 100 || !shown.every(isId)) {
      return fail("This film could not be replaced.", 400);
    }
    return Response.json({ movie: await replaceRecommendation(tmdbId, shown) });
  });
}

export function DELETE(request: Request) {
  return handle(async () => {
    const { tmdbId } = await request.json().catch(() => ({}));
    if (!isId(tmdbId)) return fail("This film could not be brought back.", 400);
    await restoreRecommendation(tmdbId);
    return Response.json({ ok: true });
  });
}
