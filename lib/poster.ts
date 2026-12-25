export type TmdbImage = {
  file_path: string;
  iso_639_1: string | null;
  iso_3166_1?: string | null;
  vote_average: number;
  vote_count: number;
};

/** 한두 명이 만점을 준 이미지보다 여러 사람이 좋다고 한 이미지가 앞선다. */
export function byTrust(a: TmdbImage, b: TmdbImage): number {
  const trust = ({ vote_average, vote_count }: TmdbImage) => (vote_average * vote_count) / (vote_count + 5);
  return trust(b) - trust(a);
}

function languageOf(country: string): string {
  const language = new Intl.Locale(`und-${country}`).maximize().language;
  return language === "nb" ? "no" : language;
}

/** 제작국 포스터를 찾을 때 물어볼 언어. TMDB는 한 번에 몇 개만 받아서 꼭 필요한 것만 고른다. */
export function posterLanguages(countries: string[], originalLanguage: string): string[] {
  const languages = [originalLanguage, ...countries.slice(0, 2).map(languageOf)];
  // TMDB는 광둥어 영화의 언어를 cn으로 적지만, 포스터에는 대개 zh를 붙인다.
  return [...new Set(languages.flatMap((language) => (language === "cn" ? ["zh", "cn"] : [language])))];
}

/** 제작국 포스터, 원어 포스터, 글자 없는 포스터 순으로 고른다. */
export function pickPoster(posters: TmdbImage[], countries: string[], originalLanguage: string): string | null {
  const ranked = [...posters].sort(byTrust);
  const languages = posterLanguages([], originalLanguage);
  const best =
    countries.map((country) => ranked.find((poster) => poster.iso_3166_1 === country)).find(Boolean) ??
    ranked.find((poster) => poster.iso_639_1 !== null && languages.includes(poster.iso_639_1)) ??
    ranked.find((poster) => poster.iso_639_1 === null);
  return best?.file_path ?? null;
}
