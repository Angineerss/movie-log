// 앱을 여는 비밀 링크를 새로 만든다. 전에 만든 링크와 그 링크로 연 기기는 다음 배포부터 막힌다.
// 사용법: node scripts/new-link.mjs https://배포된-주소
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";

const origin = new URL(process.argv[2]).origin;
const key = randomBytes(24).toString("base64url");
const added = spawnSync(
  "npx --yes vercel@69.10.0 env add APP_KEY --environment production --sensitive --force --yes",
  { shell: true, input: key, stdio: ["pipe", "ignore", "inherit"] },
);
if (added.status !== 0) process.exit(1);

mkdirSync(".data", { recursive: true });
writeFileSync(".data/link.txt", `${origin}/#${key}\n`);
console.log("새 링크를 .data/link.txt에 저장했습니다. 다시 배포하면 이 링크로 열립니다.");
