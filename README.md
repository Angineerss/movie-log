# 영화 기록

본 영화에 별점을 매기고, 그 별점을 바탕으로 다음 영화를 추천받는 개인용 웹앱입니다.

- 한국어나 영어 제목, 감독 이름으로 검색해 0.5점 단위로 별점을 매기고 한 줄 평 기록
- 보고 싶은 영화를 담아두면 빈 검색 화면에서 기다리고, 별점을 매기면 기록으로 옮기기
- 본 날짜를 남기고, 몇 해 전 오늘 본 영화 다시 걸기
- 아직 안 본 영화는 한국에서 구독으로 볼 수 있는 곳 보기
- 좋아한 영화 한 편을 날마다 크게 걸고, 기록은 좋아한 영화일수록 크게 걸린 스틸컷 몽타주로 보기
- CSV·JSON 가져오기(기존 기록과 합치기)와 내보내기
- 높게 평가한 영화, 감독, 장르에 같은 각본가의 영화, MovieLens 이용자들이 함께 좋아한 영화, Trakt의 연관작을 섞은 규칙 기반 추천 (AI 미사용). 마음에 들지 않는 추천은 하나씩 다른 영화로 바꾸기

## 실행

Node.js 22.18 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local   # TMDB_API_KEY 입력
npm run dev
```

로컬에서는 별도 DB 없이 `.data` 폴더에 저장됩니다.

### 추천 데이터 (선택)

[MovieLens 32M](https://grouplens.org/datasets/movielens/32m/)을 내려받아 `.data/movielens/ml-32m`에 풀고 한 번 실행하면 `data/neighbors.bin`이 생깁니다. 1분쯤 걸리고 메모리를 2GB 넘게 씁니다. 이 파일이 없으면 TMDB 정보만으로 추천합니다.

```bash
node scripts/build-neighbors.mjs
```

## 배포 (Vercel + Neon)

환경 변수 `TMDB_API_KEY`, `DATABASE_URL`, `APP_KEY`를 설정합니다. `TRAKT_CLIENT_ID`는 선택입니다. `APP_KEY`가 없으면 배포된 앱은 열리지 않습니다.

앱은 비밀 링크(`https://주소/#키`)로 한 번 연 기기에서만 열립니다. `node scripts/new-link.mjs https://주소`가 키를 새로 만들어 Vercel에 넣고 링크를 `.data/link.txt`에 저장합니다. 다시 배포하면 새 링크가 쓰이고 전에 열어 둔 기기는 막힙니다.

글꼴 Cinema 40s가 저장소에 없으므로, 글꼴까지 담으려면 글꼴이 있는 PC에서 `npx vercel deploy --prod`로 배포합니다. GitHub에 올려도 자동으로 배포되지 않게 `vercel.json`에 정해 두었습니다.

## 가져오기 형식

화면은 영어지만, 내보낸 파일에는 가져온 제목과 감독이 그대로 남습니다. 앱에서 새로 기록한 영화는 한국어 제목으로 내보냅니다.

CSV는 첫 줄에 열 이름이 있어야 하고, JSON은 영화 배열이거나 `movies` 배열을 담은 객체여야 합니다.

내보낸 CSV는 [Letterboxd 가져오기](https://letterboxd.com/import/)에 맞춘 열 이름을 쓰고, JSON은 아래 이름을 씁니다. 가져올 때는 둘 다 읽습니다.

| 열 | CSV로 내보낼 때 | 설명 |
|---|---|---|
| `title` | `Title` | 필수 |
| `director` | `Directors` | 선택 |
| `release_year` | `Year` | 선택 |
| `rating` | `Rating` | 0~5, 0.5 단위. 빈칸은 별점 없음 |
| `review` | `Review` | 선택. 한 줄 평 |
| `watched_on` | `WatchedDate` | 선택. 본 날짜(2026-12-27) |
| `tmdb_id` | `tmdbID` | 선택. 있으면 정확히 연결 |

## 출처

This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

Movie log uses Trakt but is not endorsed or certified by Trakt.

볼 수 있는 곳은 TMDB가 제공하는 JustWatch의 정보입니다.

추천에는 [MovieLens 32M](https://grouplens.org/datasets/movielens/32m/) 데이터를 씁니다. 미네소타대학교나 GroupLens가 이 앱을 보증하지 않으며, 데이터는 저장소에 넣지 않았습니다. 상업적으로 쓰려면 GroupLens의 허가가 필요합니다.
F. Maxwell Harper and Joseph A. Konstan. 2015. The MovieLens Datasets: History and Context. ACM Transactions on Interactive Intelligent Systems (TiiS) 5, 4: 19:1–19:19. https://doi.org/10.1145/2827872

검색창과 영화 제목에 쓴 글꼴 [Cinema 40s](https://galdinootten.com/)는 © Galdino Otten이며 개인 용도로만 무료입니다. 재배포 조건이 있어 이 저장소에는 넣지 않았습니다. 직접 내려받아 `public/fonts/cinema-40s/Cinema40s-Regular.ttf`에 두면 쓰이고, 없으면 기본 글꼴로 보입니다.

맨 아래 화면에 쓴 글꼴 Compagnon Light는 Juliette Duhé와 Léa Pradine이 만들었고 [SIL Open Font License 1.1](public/fonts/compagnon/LICENSE.txt)을 따릅니다.

검색에 쓴 글꼴 Le Murmure는 © Jérémy Landes이며 [SIL Open Font License 1.1](public/fonts/le-murmure/LICENSE.txt)을 따릅니다.
