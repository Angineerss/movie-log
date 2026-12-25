"use client";

import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** position은 필름의 위치다. 2.5면 세 번째와 네 번째 장면 사이가 걸려 있다. */
export type Reel = { position: number; target: number; speed: number; held: boolean };
type Drag = { pointer: number; x: number; from: number; size: number; moved: number; lastX: number; time: number };

/** 이만큼 움직이면 누르는 것이 아니라 넘기는 것으로 본다. */
const DRAG_START = 6;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Options = {
  last: number;
  start: number;
  /** 움직이는 동안 매 프레임 그린다. true를 돌려주면 멈춘 뒤에도 계속 부른다. */
  draw: (reel: Reel, seconds: number, now: number) => boolean | void;
  onGrab?: () => void;
};

/** 손을 따라 움직이다가, 놓으면 탄성으로 가까운 장면에 걸리는 필름 */
export function useReel({ last, start, draw, onGrab }: Options) {
  const reel = useRef<Reel>({ position: start, target: start, speed: 0, held: false });
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const frame = useRef(0);
  const latestDraw = useRef(draw);
  useBrowserLayoutEffect(() => {
    latestDraw.current = draw;
  });

  const run = useCallback(() => {
    if (frame.current) return;
    let before = performance.now();
    const step = (now: number) => {
      const state = reel.current;
      const seconds = clamp((now - before) / 1000, 0, 0.032);
      before = now;
      if (!state.held) {
        // 한 번에 계산하면 튀어서 반씩 나눈다.
        for (let half = 0; half < 2; half++) {
          state.speed += ((state.target - state.position) * 150 - state.speed * 19) * (seconds / 2);
          state.position += state.speed * (seconds / 2);
        }
        if (Math.abs(state.target - state.position) < 0.0005 && Math.abs(state.speed) < 0.005) {
          Object.assign(state, { position: state.target, speed: 0 });
        }
      }
      const resting = state.held || (state.position === state.target && state.speed === 0);
      const busy = latestDraw.current(state, seconds, now);
      frame.current = resting && !busy ? 0 : requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);

  const go = (index: number) => {
    reel.current.target = clamp(index, 0, last);
    run();
  };

  useEffect(() => {
    run();
    addEventListener("resize", run);
    return () => {
      removeEventListener("resize", run);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [run]);

  const release = (event: PointerEvent<HTMLElement>, finished: boolean, onTap?: (event: PointerEvent<HTMLElement>) => void) => {
    const held = drag.current;
    if (!held || held.pointer !== event.pointerId) return;
    drag.current = null;
    // 끌고 나서 바로 오는 click만 무시한다.
    setTimeout(() => (dragged.current = false));
    const state = reel.current;
    state.held = false;
    const base = Math.round(held.from);
    if (!finished) {
      state.speed = 0;
      go(base);
    } else if (held.moved > DRAG_START) {
      const fling = event.timeStamp - held.time > 90 ? 0 : clamp(state.speed * 0.22, -3, 3);
      let index = Math.round(state.position + fling);
      if (index === base && Math.abs(state.position - base) > 0.12) index = base + Math.sign(state.position - base);
      go(index);
    } else {
      onTap?.(event);
      run();
    }
  };

  /** size는 한 장면을 넘기는 데 끄는 거리다. 음수면 필름을 끄는 방향으로 움직인다. */
  const handlers = (size: () => number, onTap?: (event: PointerEvent<HTMLElement>) => void) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || last === 0) return;
      dragged.current = false;
      onGrab?.();
      drag.current = {
        pointer: event.pointerId, x: event.clientX, from: reel.current.position, size: size(), moved: 0,
        lastX: event.clientX, time: event.timeStamp,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const held = drag.current;
      if (!held || held.pointer !== event.pointerId) return;
      const distance = event.clientX - held.x;
      if (held.moved <= DRAG_START && Math.abs(distance) > DRAG_START) event.currentTarget.setPointerCapture(event.pointerId);
      held.moved = Math.max(held.moved, Math.abs(distance));
      if (held.moved <= DRAG_START) return;
      dragged.current = true;
      const state = reel.current;
      state.held = true;
      let position = held.from + distance / held.size;
      // 처음과 끝을 지나면 뻑뻑해진다.
      if (position < 0) position *= 0.3;
      if (position > last) position = last + (position - last) * 0.3;
      const seconds = Math.max(0.001, (event.timeStamp - held.time) / 1000);
      state.speed = 0.6 * state.speed + 0.4 * ((event.clientX - held.lastX) / held.size / seconds);
      Object.assign(held, { lastX: event.clientX, time: event.timeStamp });
      state.position = position;
      run();
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => release(event, true, onTap),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => release(event, false),
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const now = reel.current.target;
    const index = { ArrowRight: now + 1, ArrowUp: now + 1, ArrowLeft: now - 1, ArrowDown: now - 1, Home: 0, End: last }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    onGrab?.();
    go(index);
  };

  return { reel, dragged, run, go, handlers, onKeyDown };
}
