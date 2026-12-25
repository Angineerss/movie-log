import { fail, handle } from "@/lib/http";
import { findStill } from "@/lib/tmdb";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) return fail("This film could not be found.", 404);
    return Response.json({ path: await findStill(id) }, { headers: { "Cache-Control": "private, max-age=86400" } });
  });
}
