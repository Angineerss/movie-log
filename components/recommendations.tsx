"use client";

import { type WheelEvent, useEffect, useRef, useState } from "react";
import { api, messageOf, saveForLater } from "@/lib/client";
import type { MovieCard } from "@/lib/types";
import { Film } from "./film";
import { CloseIcon, ReelIcon, TicketIcon, UndoIcon } from "./icons";
import { imageUrl } from "./poster";
import { TitleCard } from "./title-card";
import { useOpenMovie } from "./use-open-movie";
import { type Reel, clamp, useBrowserLayoutEffect, useReel } from "./use-reel";

/** 지운 추천과 그 자리. replacedBy는 대신 온 영화다. */
type Removed = { movie: MovieCard; index: number; replacedBy: number | null };

/** 되돌리기를 띄워 두는 시간. CSS의 undo 애니메이션과 같아야 한다. */
const UNDO_TIME = 6000;

/** 다음에 볼 영화. 나란히 걸린 장면을 옆으로 넘긴다. */
export function Recommendations() {
  const { openId, open, close } = useOpenMovie();
  const [movies, setMovies] = useState<MovieCard[] | null>(null);
  // 별점을 주면 목록에서 빠지므로, 열려 있는 영화는 따로 들고 있는다.
  const [opened, setOpened] = useState<MovieCard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ movies: MovieCard[] }>("/api/recommendations")
      .then((result) => setMovies(result.movies))
      .catch((cause) => setError(messageOf(cause, "Could not load recommendations.")));
  }, []);

  // 바꾸는 동안 또 지워도 같은 영화가 두 번 오지 않게 차례로 처리한다.
  const queue = useRef(Promise.resolve());
  const latest = useRef(movies);
  useEffect(() => {
    latest.current = movies;
  }, [movies]);
  const [leaving, setLeaving] = useState<ReadonlySet<number>>(new Set());
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [restored, setRestored] = useState<MovieCard | null>(null);

  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), UNDO_TIME);
    return () => clearTimeout(timer);
  }, [removed]);

  /** 사라질 영화의 불을 끄는 동안 서버에 묻고, 답을 받아 목록을 고친다. */
  const change = (leavingId: number | null, ask: () => Promise<(list: MovieCard[]) => MovieCard[]>, failure: string) => {
    setError("");
    setRemoved(null);
    if (leavingId !== null) setLeaving((ids) => new Set(ids).add(leavingId));
    const faded = new Promise((resolve) => setTimeout(resolve, 380));
    queue.current = queue.current.then(async () => {
      try {
        const update = await ask();
        await faded;
        latest.current = update(latest.current ?? []);
        setMovies(latest.current);
      } catch (cause) {
        setError(messageOf(cause, failure));
      }
      setLeaving((ids) => new Set([...ids].filter((id) => id !== leavingId)));
    });
  };

  const replace = (movie: MovieCard) =>
    change(movie.tmdbId, async () => {
      const shown = (latest.current ?? []).map(({ tmdbId }) => tmdbId);
      const { movie: next } = await api<{ movie: MovieCard | null }>("/api/recommendations", "POST", { tmdbId: movie.tmdbId, shown });
      return (list) => {
        const index = list.findIndex(({ tmdbId }) => tmdbId === movie.tmdbId);
        setRemoved({ movie, index, replacedBy: next?.tmdbId ?? null });
        return list.flatMap((shownMovie) => (shownMovie.tmdbId !== movie.tmdbId ? [shownMovie] : next ? [next] : []));
      };
    }, "Could not replace this film.");

  const undo = ({ movie, index, replacedBy }: Removed) =>
    change(replacedBy, async () => {
      await api("/api/recommendations", "DELETE", { tmdbId: movie.tmdbId });
      return (list) => {
        setRestored({ ...movie });
        const place = list.findIndex(({ tmdbId }) => tmdbId === replacedBy);
        // 대신 온 영화가 그새 빠졌으면 원래 순서에 끼워 넣는다.
        return place >= 0 ? list.with(place, movie) : list.toSpliced(index, 0, movie);
      };
    }, "Could not bring this film back.");

  const showSaved = (tmdbId: number | null, saved: boolean) =>
    setMovies((list) => list && list.map((movie) => (movie.tmdbId === tmdbId ? { ...movie, saved } : movie)));

  /** 담은 영화는 볼 때까지 검색 화면에 둔다. 여기서는 다음에 열 때 빠진다. */
  const keep = async ({ tmdbId, saved }: MovieCard) => {
    setError("");
    showSaved(tmdbId, !saved);
    try {
      await saveForLater(tmdbId!, !saved);
    } catch (cause) {
      showSaved(tmdbId, saved ?? false);
      setError(messageOf(cause, "Could not save."));
    }
  };

  const selected = openId === null ? null : [opened, ...(movies ?? [])].find((movie) => movie?.tmdbId === openId);

  return (
    <main className="room">
      <h1 className="sr-only">What to watch</h1>
      {error && <p className="error page-message" role="alert">{error}</p>}
      {!movies && !error && (
        <p className="empty" role="status"><ReelIcon className="spin" /><span className="sr-only">Choosing films</span></p>
      )}
      {movies?.length === 0 && <p className="empty">Rate more films 3.5 or higher.</p>}
      {movies && movies.length > 0 && (
        <Deck
          movies={movies}
          leaving={leaving}
          restored={restored}
          onReplace={replace}
          onKeep={(movie) => void keep(movie)}
          onOpen={(movie, pressed) => {
            setOpened(movie);
            open(movie.tmdbId!, pressed);
          }}
        />
      )}

      {removed && (
        <button key={removed.movie.tmdbId} className="undo" onClick={() => undo(removed)} aria-label={`Bring back ${removed.movie.title}`}>
          <UndoIcon />Undo
        </button>
      )}

      {selected && (
        <Film
          key={selected.tmdbId}
          movie={selected}
          // 별점을 주면 본 영화가 되므로 추천에서 뺀다. 창은 한 줄 평을 쓸 수 있게 열어 둔다.
          onChange={() => {
            setOpened((current) => current ?? selected);
            setMovies((list) => list && list.filter((movie) => movie.tmdbId !== selected.tmdbId));
          }}
          onSave={(saved) => showSaved(selected.tmdbId, saved)}
          onClose={close}
        />
      )}
    </main>
  );
}

/** 가운데 한 편만 또렷하고, 옆 영화는 흐리고 어둡다. */
type DeckProps = {
  movies: MovieCard[];
  /** 다른 영화로 바뀌는 중인 영화 */
  leaving: ReadonlySet<number>;
  /** 방금 되돌린 영화. 그 자리로 돌아가 보여준다. */
  restored: MovieCard | null;
  onReplace: (movie: MovieCard) => void;
  onKeep: (movie: MovieCard) => void;
  onOpen: (movie: MovieCard, pressed: Element) => void;
};

function Deck({ movies, leaving, restored, onReplace, onKeep, onOpen }: DeckProps) {
  const last = movies.length - 1;
  const [near, setNear] = useState(0);
  const cards = useRef<HTMLUListElement>(null);
  const wheel = useRef({ distance: 0, time: 0 });

  const place = ({ position }: Reel) => {
    const list = cards.current;
    if (!list?.firstElementChild) return;
    const gap = list.clientWidth * 1.08;
    for (const [index, card] of [...(list.children as HTMLCollectionOf<HTMLElement>)].entries()) {
      const offset = index - position;
      const away = Math.abs(offset);
      card.style.visibility = away < 2.4 ? "visible" : "hidden";
      card.style.transform = `translate3d(${offset * gap}px, 0, 0) scale(${1 - Math.min(away, 1) * 0.06})`;
      card.style.opacity = String(1 - Math.min(away, 1.2) * 0.56);
      card.style.filter = away > 0.04 ? `blur(${Math.min(away, 1) * 2.4}px)` : "none";
      // 카드보다 장면이 천천히 움직여, 창밖을 지나가는 것처럼 보인다.
      const scene = card.querySelector("img");
      if (scene) scene.style.transform = `translate3d(${offset * 30}px, 0, 0)`;
    }
    setNear(clamp(Math.round(position), 0, last));
  };

  const { reel, dragged, go, handlers, onKeyDown } = useReel({ last, start: 0, draw: place });

  useBrowserLayoutEffect(() => {
    // 마지막 영화가 목록에서 빠지면 그 앞 영화로 간다.
    if (reel.current.target > last) Object.assign(reel.current, { target: last, position: last, speed: 0 });
    place(reel.current);
  }, [movies, near]);

  const goTo = useRef(go);
  useBrowserLayoutEffect(() => {
    goTo.current = go;
  });
  useEffect(() => {
    const index = movies.findIndex((movie) => movie.tmdbId === restored?.tmdbId);
    if (index >= 0) goTo.current(index);
    // 목록이 바뀔 때마다가 아니라 되돌렸을 때만 움직인다.
  }, [restored]);

  // 트랙패드는 한 번 밀어도 신호가 길게 이어져, 잠깐 쉬었다가 다시 받는다.
  const onWheel = ({ deltaX, deltaY, timeStamp }: WheelEvent) => {
    const state = wheel.current;
    if (timeStamp - state.time < 0) return;
    state.distance += Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    if (Math.abs(state.distance) < 50) return;
    go(reel.current.target + Math.sign(state.distance));
    Object.assign(state, { distance: 0, time: timeStamp + 260 });
  };

  return (
    <div className="deck" onWheel={onWheel} {...handlers(() => -cards.current!.clientWidth * 1.08)}>
      <ul ref={cards}>
        {movies.map((movie, index) => {
          const path = movie.stillPath ?? movie.posterPath;
          return (
            <li key={movie.tmdbId} data-leaving={leaving.has(movie.tmdbId!) || undefined}>
              <button
                className="deck-card"
                tabIndex={index === near ? undefined : -1}
                aria-label={movie.title}
                onClick={(event) => {
                  if (dragged.current || leaving.has(movie.tmdbId!)) return;
                  if (index === near) onOpen(movie, event.currentTarget);
                  else go(index);
                }}
              >
                <span className="deck-scene">
                  {path && Math.abs(index - near) <= 3 && <img src={imageUrl(path, "w1280")} alt="" draggable={false} />}
                </span>
                <span className="deck-text">
                  <TitleCard as="span" title={movie.originalTitle} posterPath={movie.posterPath} />
                  <span className="deck-credit"><span>{movie.director}</span><span>{movie.year}</span></span>
                </span>
              </button>
              {index === near && !leaving.has(movie.tmdbId!) && (
                <span className="deck-actions">
                  <button
                    className="ticket"
                    aria-pressed={movie.saved ?? false}
                    onClick={() => !dragged.current && onKeep(movie)}
                    aria-label={`Save ${movie.title} for later`}
                    title="Save for later"
                  >
                    <TicketIcon />
                  </button>
                  <button
                    onClick={() => !dragged.current && onReplace(movie)}
                    aria-label={`Replace ${movie.title} with another film`}
                    title="Another film"
                  >
                    <CloseIcon />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {last > 0 && (
        <div
          className="ticks"
          role="slider"
          tabIndex={0}
          aria-label="Recommended film"
          aria-valuemin={1}
          aria-valuemax={movies.length}
          aria-valuenow={near + 1}
          aria-valuetext={(movies[near] ?? movies[last]).title}
          onKeyDown={onKeyDown}
        >
          {movies.map((movie, index) => <i key={movie.tmdbId} data-on={index === near || undefined} />)}
        </div>
      )}
    </div>
  );
}
