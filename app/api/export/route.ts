import Papa from "papaparse";
import { handle } from "@/lib/http";
import { listRecords } from "@/lib/records";

export function GET(request: Request) {
  return handle(async () => {
    const movies = (await listRecords()).map((record, index) => ({
      id: index + 1,
      title: record.title,
      director: record.director,
      release_year: record.year,
      rating: record.rating,
      review: record.review,
      watched_on: record.watchedOn,
      tmdb_id: record.tmdbId,
    }));
    const json = new URL(request.url).searchParams.get("format") === "json";
    // 엑셀이 한글을 바로 읽도록 CSV 앞에 BOM을 붙인다.
    const body = json ? JSON.stringify({ movies }, null, 2) : `\uFEFF${Papa.unparse(movies)}`;
    return new Response(body, {
      headers: {
        "Content-Type": json ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="movies-${new Date().toISOString().slice(0, 10)}.${json ? "json" : "csv"}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
