import type { Stream } from "@/lib/types";
import { imageUrl } from "./poster";

/** 볼 수 있는 곳의 로고. 대여하거나 사야 하는 곳은 불이 꺼진 듯 어둡게 보여준다. */
export function Streams({ streams }: { streams?: Stream[] }) {
  if (!streams?.length) return null;
  return (
    <span className="streams">
      {streams.map(({ name, logoPath, paid }) => {
        const label = paid ? `${name}, rent or buy` : name;
        return <img key={name} src={imageUrl(logoPath, "w92")} alt={label} title={label} data-paid={paid} />;
      })}
    </span>
  );
}
