import { fail, handle } from "@/lib/http";
import { listSaved, setSaved } from "@/lib/records";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(async () => Response.json({ movies: await listSaved() }));
}

function change(request: Request, saved: boolean) {
  return handle(async () => {
    const { tmdbId } = await request.json().catch(() => ({}));
    if (!Number.isInteger(tmdbId) || tmdbId <= 0) return fail("This film could not be saved.", 400);
    await setSaved(tmdbId, saved);
    return Response.json({ ok: true });
  });
}

export function PUT(request: Request) {
  return change(request, true);
}

export function DELETE(request: Request) {
  return change(request, false);
}
