import { fail, handle } from "@/lib/http";
import { cleanReview, isDay, isRating, isReview } from "@/lib/movie";
import { deleteRecord, updateRecord } from "@/lib/records";

type Context = { params: Promise<{ id: string }> };

export function PATCH(request: Request, { params }: Context) {
  return handle(async () => {
    const id = Number((await params).id);
    const { rating, review, watchedOn } = await request.json().catch(() => ({}));
    const isEmpty = rating === undefined && review === undefined && watchedOn === undefined;
    const isBadDay = watchedOn !== undefined && watchedOn !== null && !isDay(watchedOn);
    if (isEmpty || isBadDay || (rating !== undefined && !isRating(rating)) || (review !== undefined && !isReview(review))) {
      return fail("There is nothing valid to save.", 400);
    }
    if (!Number.isInteger(id)) return fail("This film is no longer in your log.", 404);
    return (await updateRecord(id, { rating, review: review && cleanReview(review), watchedOn })) ? Response.json({ ok: true }) : fail("This film is no longer in your log.", 404);
  });
}

export function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    const id = Number((await params).id);
    if (!Number.isInteger(id)) return fail("This film is no longer in your log.", 404);
    return (await deleteRecord(id)) ? Response.json({ ok: true }) : fail("This film is no longer in your log.", 404);
  });
}
