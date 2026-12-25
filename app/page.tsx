import { Wall } from "@/components/wall";
import { dayNumber } from "@/lib/feature";
import { listCards } from "@/lib/records";

export const dynamic = "force-dynamic";

export default async function Page() {
  return <Wall movies={await listCards()} day={dayNumber(Date.now())} />;
}
