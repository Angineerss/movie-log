"use client";

import { useEffect, useRef, useState } from "react";
import { yearsSince } from "@/lib/feature";
import type { MovieCard } from "@/lib/types";
import { Lamps } from "./lamps";
import { imageUrl } from "./poster";
import { TitleCard, loadColor } from "./title-card";
import { type Reel, clamp, useBrowserLayoutEffect, useReel } from "./use-reel";

/** 장면 사이로 지나가는 검은 선 */
const FRAME_LINE = 16;

let introPlayed = false;

/** start는 처음에 걸 영화의 자리다. */
type Props = { movies: MovieCard[]; start: number; day: number; onOpen: (movie: MovieCard, pressed: Element) => void };

/** 크게 걸리는 영화 한 편. 장면이나 아래 빛을 좌우로 밀면 다음 필름이 걸린다. */
export function Feature({ movies, start: first, day, onOpen }: Props) {
  const last = movies.length - 1;
  const [start] = useState(first);
  const [near, setNear] = useState(start);
  /** 제목과 별점에 불이 들어온 영화 */
  const [lit, setLit] = useState<number | null>(null);
  const [reach, setReach] = useState(1);
  const shake = useRef(0);

  const gate = useRef<HTMLButtonElement>(null);
  const roll = useRef<HTMLSpanElement>(null);
  const shutter = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLElement>(null);

  const place = ({ position }: Reel) => {
    if (!gate.current || !roll.current) return;
    const width = gate.current.clientWidth + FRAME_LINE;
    for (const scene of roll.current.children as HTMLCollectionOf<HTMLElement>) {
      const offset = Number(scene.dataset.index) - position;
      scene.style.visibility = Math.abs(offset) < 1.05 ? "visible" : "hidden";
      scene.style.transform = `translate3d(${offset * width}px, 0, 0)`;
    }
    if (light.current && line.current) {
      light.current.style.transform = `translate3d(${(clamp(position, 0, last) / last) * line.current.clientWidth}px, 0, 0)`;
    }
    setNear(clamp(Math.round(position), 0, last));
  };

  const draw = (reel: Reel, seconds: number, now: number) => {
    const { position, target, speed, held } = reel;
    if (!held && Math.abs(target - position) < 0.3 && Math.abs(speed) < 4.5) {
      if (lit !== target) shake.current = 1;
      setLit(target);
    } else if (lit !== null && Math.abs(position - lit) > 0.14) setLit(null);
    shake.current *= Math.exp(-seconds * 5.5);
    place(reel);
    if (roll.current && shutter.current) {
      const time = now / 1000;
      const sway = shake.current < 0.02 ? 0 : shake.current;
      roll.current.style.transform = `translate3d(${Math.sin(time * 23) * sway * 1.6}px, ${Math.sin(time * 31) * sway * 5}px, 0)`;
      // 넘어가는 동안 영사기 셔터처럼 깜빡인다.
      const pace = held || speed ? Math.min(1, Math.abs(speed) / 7) : 0;
      shutter.current.style.opacity = String(pace * 0.38 * (0.5 + 0.5 * Math.sin(time * 75)));
    }
    return shake.current >= 0.02;
  };

  const { reel, dragged, go, handlers, onKeyDown } = useReel({ last, start, draw, onGrab: () => setReach(movies.length) });

  useEffect(() => {
    if (!introPlayed) reel.current.position = Math.max(0, start - 2.4);
    introPlayed = true;
  }, [reel, start]);

  // 별점을 바꾸거나 지워서 목록이 달라져도 보던 영화를 그대로 건다.
  const shownId = useRef(movies[start].tmdbId);
  useBrowserLayoutEffect(() => {
    const index = movies.findIndex((movie) => movie.tmdbId === shownId.current);
    const target = index >= 0 ? index : clamp(reel.current.target, 0, last);
    if (target === reel.current.target) return;
    Object.assign(reel.current, { target, position: target, speed: 0 });
    setLit(target);
  }, [movies, last, reel]);
  useEffect(() => {
    if (lit !== null && movies[lit]) shownId.current = movies[lit].tmdbId;
  }, [lit, movies]);

  // 지금 장면과 옆 장면만 먼저 받고, 밀기 시작하면 나머지도 받는다.
  useEffect(() => {
    movies.forEach(({ posterPath }, index) => {
      if (posterPath && Math.abs(index - near) <= reach) void loadColor(posterPath);
    });
  }, [movies, near, reach]);
  // 새로 받은 장면도 제자리에 놓고 나서 그린다.
  useBrowserLayoutEffect(() => place(reel.current), [movies, near, reach]);

  const shown = movies[near] ?? movies[last];
  const years = yearsSince(shown.watchedOn, day);
  const current = lit === null ? null : (movies[lit] ?? null);

  return (
    <section className="feature">
      <button
        className="gate"
        ref={gate}
        aria-label={shown.title}
        onClick={(event) => !dragged.current && onOpen(movies[clamp(reel.current.target, 0, last)], event.currentTarget)}
        {...handlers(() => -gate.current!.clientWidth * 0.8)}
      >
        <span className="roll" ref={roll}>
          {movies.map((movie, index) => {
            const path = movie.stillPath ?? movie.posterPath;
            return path && Math.abs(index - near) <= reach ? (
              <img
                key={movie.tmdbId}
                data-index={index}
                src={imageUrl(path, "w1280")}
                srcSet={`${imageUrl(path, "w780")} 780w, ${imageUrl(path, "w1280")} 1280w`}
                sizes="(min-width: 760px) 100vw, 60vw"
                alt=""
                draggable={false}
              />
            ) : null;
          })}
        </span>
        <span className="shutter" ref={shutter} />
        <span className="grain" />
      </button>
      <div className="feature-title">{current && <TitleCard key={current.tmdbId} title={current.originalTitle} posterPath={current.posterPath} neon />}</div>
      <div className="feature-credits" data-lit={current ? "" : undefined} data-anniversary={movies.some((movie) => yearsSince(movie.watchedOn, day) > 0) || undefined} aria-hidden={!current}>
        <p>
          {[shown.director, shown.year].filter(Boolean).join(", ")}
          {years > 0 && <span>{years === 1 ? "A year" : `${years} years`} ago today</span>}
        </p>
        <Lamps value={current ? current.rating : 0} />
      </div>
      {last > 0 && (
        <div
          className="light-line"
          ref={line}
          role="slider"
          tabIndex={0}
          aria-label="Featured film"
          aria-valuemin={1}
          aria-valuemax={movies.length}
          aria-valuenow={near + 1}
          aria-valuetext={shown.title}
          onKeyDown={onKeyDown}
          {...handlers(
            () => line.current!.clientWidth / last,
            ({ clientX }) => {
              const box = line.current!.getBoundingClientRect();
              go(Math.round(((clientX - box.left) / box.width) * last));
            },
          )}
        >
          <i ref={light} />
        </div>
      )}
    </section>
  );
}
