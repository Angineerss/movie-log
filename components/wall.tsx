"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, takeRecordsChanged } from "@/lib/client";
import { hangToday } from "@/lib/feature";
import type { MovieCard } from "@/lib/types";
import { Feature } from "./feature";
import { Files } from "./files";
import { Film } from "./film";
import { Lamps } from "./lamps";
import { imageUrl } from "./poster";
import { TitleCard } from "./title-card";
import { useOpenMovie } from "./use-open-movie";

/** 좋아한 영화일수록 크게 건다. 3.5점 이하는 흑백 밀착 인화처럼 작게 모은다. */
function sizeOf(rating: number | null): "large" | "medium" | "small" | "tiny" {
  if (rating === null || rating < 4) return "tiny";
  return rating === 5 ? "large" : rating === 4.5 ? "medium" : "small";
}

export function Wall({ movies: cards, day }: { movies: MovieCard[]; day: number }) {
  const router = useRouter();
  const { openId, open, close } = useOpenMovie();
  const [syncRound, setSyncRound] = useState(0);

  // 영화 창이나 다른 화면에서 기록을 바꾸고 돌아왔으면 새로 불러온다.
  useEffect(() => {
    if (openId === null && takeRecordsChanged()) router.refresh();
  }, [openId, router]);

  // 포스터가 없는 기록을 조금씩 TMDB와 연결한다. 키가 없거나 실패하면 제목으로 보여준다.
  useEffect(() => {
    let active = true;
    (async () => {
      let remaining = Infinity;
      while (active && remaining > 0) {
        const before = remaining;
        ({ remaining } = await api<{ remaining: number }>("/api/match", "POST"));
        if (active && (remaining > 0 || before !== Infinity)) router.refresh();
        if (remaining >= before) break;
      }
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [router, syncRound]);

  const groups = useMemo(() => {
    const byRating = new Map<number | null, MovieCard[]>();
    for (const card of cards) byRating.set(card.rating, [...(byRating.get(card.rating) ?? []), card]);
    return [...byRating];
  }, [cards]);

  const { films: featured, start } = useMemo(() => hangToday(cards, day), [cards, day]);
  const selected = cards.find((card) => card.recordId === openId);

  return (
    <main className="home">
      <h1 className="sr-only">My films</h1>
      {cards.length === 0 && <p className="empty">No films yet.</p>}

      {featured.length > 0 && <Feature movies={featured} start={start} day={day} onOpen={(movie, pressed) => open(movie.recordId!, pressed)} />}

      {groups.map(([rating, movies]) => (
        <section className="shelf" key={rating ?? "none"}>
          <h2><Lamps value={rating} /></h2>
          <ul className="montage" data-size={sizeOf(rating)}>
            {movies.map((movie) => (
              <li key={movie.recordId}>
                <button onClick={(event) => open(movie.recordId!, event.currentTarget)} aria-label={movie.title}>
                  <Shot movie={movie} size={sizeOf(rating)} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Files
        posterPath={featured[start]?.posterPath ?? null}
        onImported={() => {
          router.refresh();
          setSyncRound((round) => round + 1);
        }}
      />

      {selected && <Film key={selected.recordId} movie={selected} onDelete={close} onClose={close} />}
    </main>
  );
}

/** 스틸컷 한 장과 사진 밖으로 걸친 제목. 스틸컷이 없으면 포스터를, 그것도 없으면 제목만 건다. */
function Shot({ movie, size }: { movie: MovieCard; size: "large" | "medium" | "small" | "tiny" }) {
  const path = movie.stillPath ?? movie.posterPath;
  return (
    <>
      {path ? (
        <img
          src={imageUrl(path, size === "tiny" ? "w300" : "w780")}
          srcSet={size === "large" ? `${imageUrl(path, "w780")} 780w, ${imageUrl(path, "w1280")} 1280w` : undefined}
          sizes={size === "large" ? "(min-width: 760px) 62vw, 92vw" : undefined}
          alt=""
          loading="lazy"
        />
      ) : (
        <span className="blank" />
      )}
      {(size !== "tiny" || !path) && <TitleCard as="span" title={movie.originalTitle} posterPath={movie.posterPath} />}
    </>
  );
}
