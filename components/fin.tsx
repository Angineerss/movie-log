"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { loadColor } from "./title-card";

/** Cinema 40s에서 글자가 실제로 차지하는 자리(글꼴 크기 100). gap은 앞 글자와의 간격이다. */
const LETTERS = {
  F: { x: 6.1, width: 68.3, gap: 0 },
  I: { x: 6.2, width: 27.7, gap: 8.6 },
  N: { x: 6.1, width: 66.4, gap: 12.3 },
};
const HEIGHT = 68.4;

type Props = { posterPath: string | null; busy: boolean; onChoose: (file: File) => void };

/** 영화가 끝나는 화면. 끝까지 내리면 켜지고, F는 가져오기, I와 N은 내보내기다. */
export function Fin({ posterPath, busy, onChoose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [color, setColor] = useState<string | null>(null);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    let active = true;
    if (posterPath) void loadColor(posterPath).then((found) => active && setColor(found));
    return () => {
      active = false;
    };
  }, [posterPath]);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setLit(true);
      observer.disconnect();
    }, { threshold: 0.8 });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="fin" lang="fr" ref={box} data-lit={lit || undefined} data-busy={busy || undefined} style={color ? ({ "--fin": color } as CSSProperties) : undefined}>
      <label className="fin-letter" style={sizeOf("F")}>
        <Letter letter="F" />
        <span>Lire</span>
        <input
          type="file"
          aria-label="Lire un fichier CSV ou JSON"
          accept=".csv,.json,text/csv,application/json"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onChoose(file);
          }}
        />
      </label>
      <a className="fin-letter" style={sizeOf("I")} href="/api/export?format=csv" download aria-label="Exporter CSV">
        <i />
        <Letter letter="I" />
        <span>CSV</span>
      </a>
      <a className="fin-letter" style={sizeOf("N")} href="/api/export?format=json" download aria-label="Exporter JSON">
        <Letter letter="N" />
        <span>JSON</span>
      </a>
    </div>
  );
}

function sizeOf(letter: keyof typeof LETTERS): CSSProperties {
  const { width, gap } = LETTERS[letter];
  return { "--width": width, "--gap": gap } as CSSProperties;
}

function Letter({ letter }: { letter: keyof typeof LETTERS }): ReactNode {
  const { x, width } = LETTERS[letter];
  return (
    <svg viewBox={`${x} ${-HEIGHT} ${width} ${HEIGHT}`} aria-hidden="true">
      <text>{letter}</text>
    </svg>
  );
}
