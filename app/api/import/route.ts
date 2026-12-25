import { fail, handle } from "@/lib/http";
import { isImportItem } from "@/lib/import";
import { importItems } from "@/lib/records";

export function POST(request: Request) {
  return handle(async () => {
    const { items, apply, overwriteIds } = await request.json().catch(() => ({}));
    if (!Array.isArray(items) || items.length > 10000 || !items.every(isImportItem)) {
      return fail("Could not read this file.", 400);
    }
    return Response.json(await importItems(items, apply === true, Array.isArray(overwriteIds) ? overwriteIds : []));
  });
}
