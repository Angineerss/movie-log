"use client";

import Link from "next/link";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { deleteMovie, loadStill, messageOf, saveForLater, saveMovie } from "@/lib/client";
import { cleanReview } from "@/lib/movie";
import type { MovieCard } from "@/lib/types";
import { Dialog } from "./dialog";
import { CloseIcon, TicketIcon, TrashIcon } from "./icons";
import { LampInput } from "./lamps";
import { currentOrigin, playOpening } from "./opening";
import { imageUrl } from "./poster";
import { Streams } from "./streams";
import { TitleCard, loadColor, loadLayout } from "./title-card";
import { Watched } from "./watched";

type Props = {
  movie: MovieCard;
  /** 저장된 값만 넘긴다. */
  onChange?: (change: Partial<MovieCard>) => void;
  /** 볼 영화로 담거나 뺐을 때. 실패하면 되돌린 값으로 한 번 더 부른다. */
  onSave?: (saved: boolean) => void;
  onDelete?: () => void;
  onClose: () => void;
};

/** 저장하지 못한 한 줄 평. 영화를 다시 열면 이어서 쓸 수 있다. */
const unsavedReviews = new Map<number, string>();

/** 영화 한 편의 타이틀 카드. 한 줄 평은 스틸컷 위의 자막이 된다. */
export function Film({ movie: initial, onChange, onSave, onDelete, onClose }: Props) {
  const [movie, setMovie] = useState(initial);
  const [review, setReview] = useState(unsavedReviews.get(initial.recordId ?? 0) ?? initial.review);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [still, setStill] = useState(initial.tmdbId === null ? null : initial.stillPath);
  const [stillReady, setStillReady] = useState(false);
  // 제목을 눌러 열었으면 그 글자 속으로 들어가는 움직임부터 보여준다. covered는 뒤 화면이 다 가려진 다음이다.
  const [opening, setOpening] = useState<"fading" | "covered" | null>(() => (typeof window !== "undefined" && currentOrigin() ? "fading" : null));
  const [opened] = useState(opening !== null);
  const stage = useRef<HTMLCanvasElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const reviewSave = useRef(Promise.resolve(true));
  const dateSave = useRef<Promise<unknown>>(Promise.resolve());
  const warnedReview = useRef<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const latest = useRef({ movie, review });

  useEffect(() => {
    let active = true;
    void loadStill(initial).then((path) => active && setStill(path));
    return () => {
      active = false;
    };
    // 창을 연 영화가 바뀌면 key가 달라져 새로 만들어진다.
  }, []);

  const playing = useRef<AbortController>(undefined);
  const skipOpening = () => {
    playing.current?.abort();
    setOpening(null);
  };
  useEffect(() => {
    const from = currentOrigin();
    if (!opened || !from) return;
    const controller = new AbortController();
    const { signal } = controller;
    playing.current = controller;
    const wait = (time: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), time));
    void (async () => {
      const card = await loadLayout(initial.originalTitle);
      if (card && !signal.aborted) {
        const color = initial.posterPath && (await Promise.race([loadColor(initial.posterPath), wait(250)]));
        const load = async () => {
          const path = await loadStill(initial);
          if (!path || !picture.current) return false;
          picture.current.src = imageUrl(path, "w1280");
          return picture.current.decode().then(() => true, () => false);
        };
        await playOpening({
          canvas: stage.current!, picture: picture.current!, from, card, color: color || "#ffe7bd",
          // 장면이 늦으면 오래 붙잡지 않고 바로 연다.
          ready: Promise.race([load(), wait(1200).then(() => false)]),
          onCovered: () => setOpening("covered"), target: () => frame.current!.getBoundingClientRect(), signal,
        });
      }
      if (!signal.aborted) setOpening(null);
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    latest.current = { movie, review };
  });
  // 뒤로 가기로 창이 바로 사라져도 쓰던 한 줄 평은 저장한다.
  useEffect(
    () => () => {
      const { movie, review } = latest.current;
      const text = cleanReview(review);
      if (movie.recordId === null || text === movie.review) return;
      const { recordId } = movie;
      saveMovie(movie, { review: text }).then(
        () => unsavedReviews.delete(recordId),
        () => unsavedReviews.set(recordId, text),
      );
    },
    [],
  );

  // 글이 길어지면 자막 칸도 위로 늘어난다. 높이는 창이 열린 뒤에야 잴 수 있다.
  useEffect(() => {
    if (!field.current) return;
    field.current.style.height = "auto";
    field.current.style.height = `${field.current.scrollHeight}px`;
  }, [review, movie.recordId]);

  // 화면을 먼저 바꾸고, 저장에 실패하면 그 값만 되돌린다.
  const save = async (change: { rating?: number; review?: string; watchedOn?: string | null }) => {
    const { rating, review, watchedOn } = movie;
    const before = { rating, review, watchedOn };
    setError("");
    setMovie((current) => ({ ...current, ...change }));
    try {
      const saved = await saveMovie(movie, change);
      if ("review" in change) unsavedReviews.delete(saved.recordId);
      setMovie((current) => ({ ...current, ...saved }));
      onChange?.({ ...change, ...saved });
      return true;
    } catch (cause) {
      setMovie((current) => ({
        ...current,
        ...("rating" in change ? { rating: before.rating } : "review" in change ? { review: before.review } : { watchedOn: before.watchedOn }),
      }));
      setError(messageOf(cause, "Could not save."));
      return false;
    }
  };

  const keep = async (saved: boolean) => {
    const show = (value: boolean) => {
      setMovie((current) => ({ ...current, saved: value }));
      onSave?.(value);
    };
    setError("");
    show(saved);
    try {
      await saveForLater(movie.tmdbId!, saved);
    } catch (cause) {
      show(!saved);
      setError(messageOf(cause, "Could not save."));
    }
  };

  const saveReview = () => {
    const text = cleanReview(review);
    if (movie.recordId !== null && text !== movie.review) {
      setReview(text);
      reviewSave.current = save({ review: text });
    }
    return reviewSave.current;
  };

  // 저장하지 못한 한 줄 평이 말없이 사라지지 않게 한다. 한 번은 창을 열어 둔 채 알리고, 또 닫으면 그때 닫는다.
  const close = async () => {
    if ((await saveReview()) || warnedReview.current === review) onClose();
    else warnedReview.current = review;
  };

  const remove = async () => {
    if (!confirming || movie.recordId === null) {
      setConfirming(true);
      return;
    }
    setError("");
    try {
      await deleteMovie(movie.recordId);
      onDelete?.();
    } catch (cause) {
      setError(messageOf(cause, "Could not delete."));
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // 한글을 조합하는 중의 Enter는 글자 확정이라 건너뛴다.
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    field.current?.blur();
  };

  const scene = still ?? (still === null ? movie.posterPath : null);

  return (
    <Dialog className="film" label={movie.title} opening={opening} onClose={() => void close()}>
      {opening && (
        <div className="opening" onPointerDown={skipOpening}>
          <img ref={picture} alt="" />
          <canvas ref={stage} />
        </div>
      )}
      <div className="film-body">
        <button className="close" aria-label="Close" onClick={() => void close()}><CloseIcon /></button>

        <TitleCard title={movie.originalTitle} posterPath={movie.posterPath} neon={opened} />

        <div className="still" ref={frame}>
          {scene && (
            <img
              className={still ? "scene" : "scene whole"}
              src={imageUrl(scene, still ? "w1280" : "w500")}
              alt={`A scene from ${movie.title}`}
              data-ready={stillReady || undefined}
              onLoad={() => setStillReady(true)}
            />
          )}
          {movie.recordId !== null ? (
            <textarea
              ref={field}
              className="subtitle"
              rows={1}
              maxLength={200}
              value={review}
              onChange={(event) => setReview(event.target.value)}
              onBlur={() => void saveReview()}
              onKeyDown={onKeyDown}
              placeholder="your line"
              aria-label="Your one-line review"
              enterKeyHint="done"
            />
          ) : (
            movie.reason && <p className="subtitle reason">{movie.reason}</p>
          )}
        </div>

        <div className="credits">
          <p>
            {movie.director && <Link href={`/search?q=${encodeURIComponent(movie.director)}`} aria-label={`Films by ${movie.director}`}>{movie.director}</Link>}
            {movie.director && movie.year && ", "}
            {movie.year}
          </p>
          {movie.recordId === null ? (
            <Streams streams={movie.streams} />
          ) : (
            // 달력을 굴리면 값이 연달아 오므로, 마지막에 고른 날이 남게 차례로 저장한다.
            <Watched value={movie.watchedOn ?? null} onPick={(watchedOn) => (dateSave.current = dateSave.current.then(() => save({ watchedOn })))} />
          )}
        </div>
        <div className="rate">
          <LampInput value={movie.rating} label={movie.title} onRate={(rating) => void save({ rating })} />
          {onSave && movie.recordId === null && movie.tmdbId !== null && (
            <button className="ticket" aria-pressed={movie.saved ?? false} onClick={() => void keep(!movie.saved)} aria-label="Save for later" title="Save for later">
              <TicketIcon />
            </button>
          )}
          {onDelete && movie.recordId !== null && (
            <button
              className={confirming ? "delete confirming" : "delete"}
              onClick={() => void remove()}
              onBlur={() => setConfirming(false)}
              aria-label={confirming ? "Press again to delete" : "Delete this film"}
            >
              <TrashIcon />
              {confirming && "Delete"}
            </button>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </div>
    </Dialog>
  );
}
