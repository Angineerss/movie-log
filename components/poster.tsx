export function imageUrl(path: string, size: "w92" | "w154" | "w185" | "w300" | "w500" | "w780" | "w1280"): string {
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function Poster({ title, posterPath }: { title: string; posterPath: string | null }) {
  return (
    <span className="poster">
      {posterPath ? <img src={imageUrl(posterPath, "w185")} alt={title} loading="lazy" /> : <span className="poster-title">{title}</span>}
    </span>
  );
}

/** 포스터 색이 어둠 속으로 번지는 빛 */
export function Glow({ posterPath }: { posterPath: string | null }) {
  return posterPath && <img className="glow" src={imageUrl(posterPath, "w92")} alt="" loading="lazy" />;
}
