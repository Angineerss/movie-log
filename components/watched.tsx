"use client";

import { useEffect, useState } from "react";
import { dateOf, dayNumber } from "@/lib/feature";
import { isDay } from "@/lib/movie";
import { CalendarIcon } from "./icons";

const FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** 본 날짜. 누르면 기기의 달력이 열린다. 날짜가 없으면 아이콘만 보인다. */
export function Watched({ value, onPick }: { value: string | null; onPick: (value: string | null) => void }) {
  // 글자판으로 고치는 동안에는 아직 날짜가 아닌 값도 그대로 두어야 이어서 쓸 수 있다.
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const today = dateOf(dayNumber(Date.now()));
  const shown = isDay(draft) && draft <= today ? draft : value;

  return (
    <label className="watched" data-empty={shown === null || undefined}>
      {shown === null ? <CalendarIcon /> : FORMAT.format(new Date(`${shown}T00:00:00Z`))}
      <input
        type="date"
        aria-label="Date watched"
        max={today}
        value={draft}
        onClick={(event) => {
          // PC에서는 글자를 눌러도 달력이 열리게 한다. 지원하지 않는 브라우저는 원래대로 동작한다.
          try {
            event.currentTarget.showPicker();
          } catch {}
        }}
        onChange={({ currentTarget: { value: picked, validity } }) => {
          setDraft(picked);
          if (validity.badInput || (picked !== "" && (!isDay(picked) || picked > today))) return;
          if (picked !== (value ?? "")) onPick(picked || null);
        }}
        onBlur={() => setDraft(value ?? "")}
      />
    </label>
  );
}
