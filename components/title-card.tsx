"use client";

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { vividColor } from "@/lib/color";
import { CARD_WIDTH, type Ink, type TitleLine, drawableTitle, layoutTitle } from "@/lib/title";
import { imageUrl } from "./poster";

export const FONT = '100px "Cinema 40s"';

let font: Promise<boolean> | undefined;

/** 글꼴 파일이 없으면 false. 그때는 제목을 본문 글꼴로 쓴다. */
function loadFont(): Promise<boolean> {
  font ??= document.fonts.load(FONT).then((faces) => faces.length > 0, () => false);
  return font;
}

function measurer(): (text: string) => Ink {
  const context = document.createElement("canvas").getContext("2d")!;
  context.font = FONT;
  context.fontKerning = "none";
  return (text) => {
    const box = context.measureText(text);
    return {
      x: -box.actualBoundingBoxLeft,
      width: box.actualBoundingBoxLeft + box.actualBoundingBoxRight,
      top: box.actualBoundingBoxAscent,
      height: box.actualBoundingBoxAscent + box.actualBoundingBoxDescent,
    };
  };
}

/** 제목을 줄마다 나눈 배치. 글꼴이나 글자가 없으면 null이다. */
export async function loadLayout(title: string): Promise<{ lines: TitleLine[]; height: number } | null> {
  const text = (await loadFont()) ? drawableTitle(title) : null;
  return text ? layoutTitle(text, measurer()) : null;
}

const colors = new Map<string, Promise<string | null>>();

/** 포스터에서 뽑은 색. 색이 없거나 불러오지 못하면 null이다. */
export function loadColor(posterPath: string): Promise<string | null> {
  let color = colors.get(posterPath);
  if (!color) {
    color = (async () => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      // 화면에 띄운 크기는 CORS 허용 없이 캐시돼 있어 픽셀을 읽을 수 없다. 다른 데서 쓰지 않는 크기로 받는다.
      image.src = imageUrl(posterPath, "w154");
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: 48, height: 72 });
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0, 48, 72);
      return vividColor(context.getImageData(0, 0, 48, 72).data);
    })().catch(() => {
      colors.delete(posterPath);
      return null;
    });
    colors.set(posterPath, color);
  }
  return color;
}

type Props = {
  title: string;
  posterPath: string | null;
  as?: "h2" | "span";
  /** 네온사인처럼 한 글자씩 켠다. */
  neon?: boolean;
};

/** 누벨바그 영화의 타이틀처럼 너비를 꽉 채운 제목. 글자색은 포스터에서 온다. */
export function TitleCard({ title, posterPath, as: Tag = "h2", neon = false }: Props) {
  const [hasFont, setHasFont] = useState<boolean>();
  const [color, setColor] = useState<string | null>();

  useEffect(() => {
    let active = true;
    void loadFont().then((loaded) => active && setHasFont(loaded));
    if (posterPath === null) setColor(null);
    else void loadColor(posterPath).then((found) => active && setColor(found));
    return () => {
      active = false;
    };
  }, [posterPath]);

  const card = useMemo(() => {
    const text = hasFont ? drawableTitle(title) : null;
    return text ? layoutTitle(text, measurer()) : null;
  }, [hasFont, title]);

  const style = { color: color ?? undefined };
  const ready = (hasFont !== undefined && color !== undefined) || undefined;
  if (!card) return <Tag className="title plain" style={style} data-ready={ready}>{title}</Tag>;
  return (
    <Tag className={neon ? "title neon" : "title"} style={style} data-ready={ready} aria-label={Tag === "h2" ? title : undefined}>
      <svg viewBox={`0 0 ${CARD_WIDTH} ${card.height}`} style={{ aspectRatio: CARD_WIDTH / card.height }} aria-hidden="true">
        {card.lines.map(({ text, size, x, y }) => (
          <text key={y} x={x} y={y} fontSize={size}>{neon ? <Letters text={text} /> : text}</text>
        ))}
      </svg>
    </Tag>
  );
}

/** 켜지는 차례를 섞되, 같은 제목은 늘 같은 차례로 켜지게 한다. */
function Letters({ text }: { text: string }) {
  return [...text].map((letter, i) => (
    <tspan key={i} data-flicker={(i * 7) % 4 === 0 || undefined} style={{ "--delay": `${((i * 5 + text.length * 3) % 11) * 34}ms` } as CSSProperties}>{letter}</tspan>
  ));
}
