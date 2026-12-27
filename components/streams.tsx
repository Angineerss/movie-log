import type { Stream } from "@/lib/types";
import { imageUrl } from "./poster";

/** 구독으로 볼 수 있는 곳의 로고 */
export function Streams({ streams }: { streams?: Stream[] }) {
  if (!streams?.length) return null;
  return (
    <span className="streams">
      {streams.map(({ name, logoPath }) => <img key={name} src={imageUrl(logoPath, "w92")} alt={name} title={name} />)}
    </span>
  );
}
