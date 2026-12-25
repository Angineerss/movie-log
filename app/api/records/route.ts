import { fail, handle } from "@/lib/http";
import { isRating } from "@/lib/movie";
import { rateMovie } from "@/lib/records";

export function PUT(request: Request) {
  return handle(async () => {
    const { tmdbId, rating } = await request.json().catch(() => ({}));
    if (!Number.isInteger(tmdbId) || !isRating(rating)) return fail("This is not a valid rating.", 400);
    return Response.json({ id: await rateMovie(tmdbId, rating) });
  });
}
