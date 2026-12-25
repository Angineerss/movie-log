"use client";

import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

function Bulbs({ value }: { value: number | null }) {
  return [1, 2, 3, 4, 5].map((n) => (
    <span key={n} className="lamp" data-lit={value !== null && value >= n ? "full" : value === n - 0.5 ? "half" : undefined} />
  ));
}

function labelOf(value: number | null): string {
  return value === null ? "Not rated" : `${value} out of 5`;
}

/** 별점을 객석 등 다섯 개로 보여준다. 0점은 모두 꺼진 등, 별점이 없으면 더 흐린 등이다. */
export function Lamps({ value }: { value: number | null }) {
  return (
    <span className="lamps" data-unrated={value === null || undefined} role="img" aria-label={labelOf(value)}>
      <Bulbs value={value} />
    </span>
  );
}

/**
 * 등을 누르거나 좌우로 밀어 0.5점 단위로 매긴다. 손을 뗄 때 저장된다.
 * 0점은 왼쪽 끝까지 밀거나, 0.5점에서 같은 자리를 한 번 더 누른다.
 */
export function LampInput({ value, label, onRate }: { value: number | null; label: string; onRate: (rating: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const startX = useRef(0);
  const shown = draft ?? value;

  const isDrag = (event: PointerEvent) => Math.abs(event.clientX - startX.current) > 5;
  const ratingAt = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - box.left) / box.width;
    if (isDrag(event) && position < 0.03) return 0;
    // 등 가운데를 누르면 온전히 켜지도록, 왼쪽 가장자리만 반 점으로 본다.
    const lamp = Math.min(4, Math.max(0, Math.floor(position * 5)));
    return lamp + (position * 5 - lamp < 0.4 ? 0.5 : 1);
  };
  const commit = (rating: number) => {
    setDraft(null);
    if (rating !== value) onRate(rating);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, Home: -5, End: 5 }[event.key];
    if (!step) return;
    event.preventDefault();
    commit(Math.min(5, Math.max(0, (value ?? 0) + step)));
  };

  return (
    <div
      className="lamps lamp-input"
      data-unrated={shown === null || undefined}
      role="slider"
      tabIndex={0}
      aria-label={`Rating for ${label}`}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={shown ?? 0}
      aria-valuetext={labelOf(shown)}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        startX.current = event.clientX;
        setDraft(ratingAt(event));
      }}
      onPointerMove={(event) => draft !== null && setDraft(ratingAt(event))}
      onPointerUp={(event) => {
        if (draft === null) return;
        const rating = ratingAt(event);
        commit(!isDrag(event) && rating === 0.5 && value === 0.5 ? 0 : rating);
      }}
      onPointerCancel={() => setDraft(null)}
    >
      <Bulbs value={shown} />
    </div>
  );
}
