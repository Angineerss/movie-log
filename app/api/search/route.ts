import { handle } from "@/lib/http";
import { searchMovies } from "@/lib/records";

export function GET(request: Request) {
  return handle(async () => {
    const text = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    return Response.json({ movies: text ? await searchMovies(text) : [] });
  });
}
