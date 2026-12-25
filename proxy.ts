import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "movie-log";
/** 브라우저가 허용하는 가장 긴 기간. 앱을 열 때마다 다시 늘어난다. */
const YEAR = 400 * 24 * 60 * 60;

/**
 * 개인용 앱이라 비밀 링크(주소#키)로 한 번 연 기기에서만 열린다.
 * # 뒤는 서버로 보내지지 않으므로, 막힌 화면의 스크립트가 키를 꺼내 POST로 보내고 쿠키를 받는다.
 */
export async function proxy(request: NextRequest) {
  const key = process.env.APP_KEY;
  if (!key) {
    return process.env.VERCEL
      ? new NextResponse("APP_KEY is not set.", { status: 503 })
      : NextResponse.next();
  }
  const pass = await digest(key);

  if (request.method === "POST" && request.nextUrl.pathname === "/api/enter") {
    const given = (await request.text()).slice(0, 200);
    if ((await digest(given)) !== pass) return new NextResponse(null, { status: 401 });
    return remember(new NextResponse(null, { status: 204 }), pass, request);
  }

  if (request.cookies.get(COOKIE)?.value === pass) {
    const response = NextResponse.next();
    return request.headers.get("sec-fetch-dest") === "document" ? remember(response, pass, request) : response;
  }
  return new NextResponse(CLOSED, {
    status: 401,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function remember(response: NextResponse, pass: string, request: NextRequest) {
  response.cookies.set(COOKIE, pass, {
    httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: YEAR,
  });
  return response;
}

async function digest(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const CLOSED = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Movie log</title>
<style>html { height: 100%; background: #060607; } body { display: grid; place-items: center; height: 100%; margin: 0; color: #a39a8d; font: 15px/1.5 serif; }</style>
<body>
<p id="closed" hidden>This screening is private.</p>
<script>
  const key = decodeURIComponent(location.hash.slice(1));
  const closed = () => { document.getElementById("closed").hidden = false; };
  if (!key) closed();
  else fetch("/api/enter", { method: "POST", body: key })
    .then((response) => (response.ok ? location.replace(location.pathname + location.search) : closed()), closed);
</script>
`;

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
