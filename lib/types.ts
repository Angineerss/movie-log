export type MovieRecord = {
  id: number;
  tmdbId: number | null;
  /** 가져온 파일의 제목. 직접 기록한 영화는 한국어 제목이다. 내보낼 때 그대로 쓴다. */
  title: string;
  director: string;
  /** 화면에 보여주는 영어 제목과 원제, 감독. TMDB와 연결되기 전에는 비어 있다. */
  titleEn: string;
  titleOriginal: string;
  directorEn: string;
  year: number | null;
  posterPath: string | null;
  /** null이면 아직 찾지 않았고, 빈 문자열이면 찾아도 없는 영화다. */
  stillPath: string | null;
  genreIds: number[];
  rating: number | null;
  review: string;
  /** 본 날짜(YYYY-MM-DD) */
  watchedOn: string | null;
};

/** 볼 수 있는 곳. paid면 구독이 아니라 대여하거나 사야 한다. */
export type Stream = { name: string; logoPath: string; paid?: true };

/** 화면에 보여주는 영화. 아직 기록하지 않았으면 recordId가 null이다. */
export type MovieCard = {
  recordId: number | null;
  tmdbId: number | null;
  title: string;
  /** 타이틀 카드에 쓰는 제목 */
  originalTitle: string;
  director: string;
  year: number | null;
  posterPath: string | null;
  /** 스틸컷. 없으면 null, 아직 모르면 undefined다. */
  stillPath?: string | null;
  rating: number | null;
  review: string;
  /** 본 날짜(YYYY-MM-DD) */
  watchedOn?: string | null;
  /** 한국에서 볼 수 있는 곳. 아직 기록하지 않은 영화에만 있다. */
  streams?: Stream[];
  /** 볼 영화로 담았는지 */
  saved?: boolean;
  /** 추천한 이유 */
  reason?: string;
};
