// 운영 앱의 기록을 .data/backups에 날짜별 파일로 저장한다. Windows 작업 스케줄러가 매주 실행한다.
// 되살릴 때는 이 파일을 앱의 FIN 화면에서 F로 가져온다. saved(볼 영화 번호)는 가져오기가 읽지 않는다.
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const data = join(import.meta.dirname, "..", ".data");
const folder = join(data, "backups");
const TRIES = 5;

async function fetchRecords() {
  const link = new URL(readFileSync(join(data, "link.txt"), "utf8").trim());
  const ask = async (path, options) => {
    const response = await fetch(new URL(path, link.origin), { ...options, signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`${path} ${response.status}`);
    return response;
  };
  const entered = await ask("/api/enter", { method: "POST", body: decodeURIComponent(link.hash.slice(1)) });
  const headers = { cookie: entered.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ") };
  const { movies } = await (await ask("/api/export?format=json", { headers })).json();
  const { movies: saved } = await (await ask("/api/saved", { headers })).json();
  // 빈 사본을 정상 백업으로 착각하지 않게 한다.
  if (!Array.isArray(movies) || movies.length === 0) throw new Error("기록이 비어 있습니다.");
  return { movies, saved: saved.map(({ tmdbId }) => tmdbId) };
}

function log(text) {
  appendFileSync(join(folder, "log.txt"), `${new Date().toLocaleString("sv-SE")} ${text}\n`);
  console.log(text);
}

mkdirSync(folder, { recursive: true });
for (let attempt = 1; ; attempt++) {
  try {
    const records = await fetchRecords();
    const file = join(folder, `movies-${new Date().toLocaleDateString("sv-SE")}.json`);
    // 쓰다가 멈춰도 깨진 파일이 남지 않게 다 쓴 뒤 이름을 바꾼다.
    writeFileSync(`${file}.tmp`, JSON.stringify(records, null, 2));
    renameSync(`${file}.tmp`, file);
    log(`저장함: 기록 ${records.movies.length}편, 볼 영화 ${records.saved.length}편`);
    break;
  } catch (error) {
    log(`실패 ${attempt}/${TRIES}: ${error.message}`);
    if (attempt === TRIES) process.exit(1);
    // PC를 막 켜서 인터넷이 아직 안 될 수 있다.
    await wait(60_000);
  }
}
