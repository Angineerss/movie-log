import { CARD_WIDTH, type TitleLine, deepestInk } from "@/lib/title";
import { FONT } from "./title-card";

type Box = { left: number; top: number; width: number; height: number };

/** 방금 누른 제목의 자리. 주소를 바로 열었거나 오래됐으면 움직임 없이 연다. */
let origin: { box: Box; time: number } | null = null;

export function rememberOrigin(pressed: Element): void {
  const title = pressed.querySelector(".title svg") ?? pressed.closest(".feature")?.querySelector(".feature-title svg");
  let { left, top, width, height } = (title ?? pressed).getBoundingClientRect();
  if (!title) [left, width] = [left + width * 0.1, width * 0.8];
  origin = { box: { left, top, width, height }, time: performance.now() };
}

export function currentOrigin(): Box | null {
  if (!origin || performance.now() - origin.time > 1000) return null;
  return origin.box;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);
const span = (time: number, from: number, to: number) => Math.min(1, Math.max(0, (time - from) / (to - from)));

/** 매 프레임 그린다. signal이 끊기면 바로 멈춘다. */
function animate(duration: number, signal: AbortSignal, draw: (time: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      if (signal.aborted) return resolve();
      const time = Math.min(duration, Math.max(0, now - start));
      draw(time);
      if (time < duration) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

type Card = { lines: TitleLine[]; height: number };

function drawTitle(context: CanvasRenderingContext2D, { lines }: Card): void {
  context.font = FONT;
  context.fontKerning = "none";
  for (const { text, size, x, y } of lines) {
    context.save();
    context.translate(x, y);
    context.scale(size / 100, size / 100);
    context.fillText(text, 0, 0);
    context.restore();
  }
}

/** 글자 속으로 들어갈 자리를 카드 좌표로 찾는다. */
function findEntrance(card: Card): { x: number; y: number; radius: number } {
  const scale = 4;
  const [width, height] = [CARD_WIDTH * scale, Math.ceil(card.height * scale)];
  const context = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true })!;
  context.scale(scale, scale);
  drawTitle(context, card);
  const alpha = context.getImageData(0, 0, width, height).data.filter((_, i) => i % 4 === 3);
  const { x, y, radius } = deepestInk(alpha, width, height);
  return { x: x / scale, y: y / scale, radius: radius / scale };
}

type Scene = {
  canvas: HTMLCanvasElement;
  picture: HTMLImageElement;
  from: Box;
  card: Card;
  color: string;
  /** 장면을 받을 때까지 기다린다. false면 장면 없이 연다. */
  ready: Promise<boolean>;
  /** 뒤의 화면이 다 가려졌을 때 */
  onCovered: () => void;
  /** 장면이 놓일 자리 */
  target: () => Box;
  signal: AbortSignal;
};

/** 제목만 남기고 어두워진 뒤, 글자 안에 비친 장면 속으로 들어간다. */
export async function playOpening({ canvas, picture, from, card, color, ready, onCovered, target, signal }: Scene): Promise<void> {
  const context = canvas.getContext("2d")!;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [width, height] = [window.innerWidth, window.innerHeight];
  Object.assign(canvas, { width: width * ratio, height: height * ratio });
  Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });

  const small = Math.min(from.width / CARD_WIDTH, from.height / card.height);
  const corner = {
    x: from.left + (from.width - CARD_WIDTH * small) / 2,
    y: from.top + (from.height - card.height * small) / 2,
  };
  const entrance = findEntrance(card);
  const large = (Math.hypot(width, height) * 0.56) / entrance.radius;

  /** zoom은 글자 속으로 들어간 정도, dark는 뒤 화면을 가린 정도, tint는 남은 글자색이다. */
  const draw = (zoom: number, dark: number, tint: number) => {
    const scale = small * (large / small) ** (zoom * zoom * (1.6 - 0.6 * zoom));
    const move = ease(Math.min(1, zoom * 1.4));
    const x = mix(corner.x + entrance.x * small, width / 2, move) - entrance.x * scale;
    const y = mix(corner.y + entrance.y * small, height / 2, move) - entrance.y * scale;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.globalAlpha = 1;
    context.clearRect(0, 0, width, height);
    context.fillStyle = `rgb(6 6 7 / ${dark})`;
    context.fillRect(0, 0, width, height);
    context.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
    if (tint < 1) {
      context.globalCompositeOperation = "destination-out";
      context.fillStyle = "#000";
      drawTitle(context, card);
      context.globalCompositeOperation = "source-over";
    }
    if (tint === 0) return;
    context.globalAlpha = tint;
    context.fillStyle = color;
    drawTitle(context, card);
  };
  const frame = (box: Box) => Object.assign(picture.style, {
    left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
  });

  await animate(180, signal, (time) => draw(0, time / 180, 1));
  if (signal.aborted) return;
  onCovered();
  if (!(await ready) || signal.aborted) return;

  const full = { left: 0, top: 0, width: canvas.parentElement!.clientWidth, height };
  frame(full);
  picture.style.visibility = "visible";
  await animate(900, signal, (time) => {
    const zoom = span(time, 60, 900);
    draw(zoom, 1, 1 - ease(span(time, 0, 320)));
    picture.style.transform = `scale(${1.16 - 0.16 * ease(zoom)})`;
  });
  if (signal.aborted) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  const end = target();
  await animate(380, signal, (time) => {
    const k = ease(time / 380);
    frame({
      left: mix(full.left, end.left, k), top: mix(full.top, end.top, k),
      width: mix(full.width, end.width, k), height: mix(full.height, end.height, k),
    });
  });
}
