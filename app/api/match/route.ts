import { handle } from "@/lib/http";
import { syncBatch } from "@/lib/records";

export function POST() {
  return handle(async () => Response.json({ remaining: await syncBatch() }));
}
