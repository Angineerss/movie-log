/** 띄어쓰기·문장부호·악센트 차이를 무시하고 제목이나 이름을 비교하기 위한 값 */
export function textKey(text: string): string {
  // NFKD로 글자와 악센트를 분리하면, 글자와 숫자만 남길 때 악센트가 빠진다.
  return text.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").normalize("NFC");
}

/** 타이틀 카드에는 원제를 쓰되, 로마자가 아닌 원제는 영어 제목으로 바꾼다. */
export function cardTitle(english: string, original: string): string {
  return /\p{L}|\p{N}/u.test(original) && !/(?!\p{Script=Latin})\p{L}/u.test(original) ? original : english;
}

export function movieKey(title: string, year: number | null): string {
  return `${textKey(title)}|${year ?? ""}`;
}

const MAX_REVIEW = 1000;

export function isReview(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_REVIEW;
}

/** 한 줄 평이라 줄바꿈과 겹친 공백을 한 칸으로 줄인다. */
export function cleanReview(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** 달력에 있는 날짜(YYYY-MM-DD)인지 */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^(19|20)\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function isRating(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 5 && Number.isInteger(value * 2);
}
