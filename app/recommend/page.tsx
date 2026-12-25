import { Suspense } from "react";
import { Recommendations } from "@/components/recommendations";

export default function Page() {
  return (
    <Suspense>
      <Recommendations />
    </Suspense>
  );
}
