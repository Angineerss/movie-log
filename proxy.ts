import { NextResponse, type NextRequest } from "next/server";

/** 개인용 앱이라 비밀번호 하나로 전체를 막는다. 배포 환경에서 비밀번호가 없으면 열지 않는다. */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    return process.env.VERCEL
      ? new NextResponse("APP_PASSWORD is not set.", { status: 503 })
      : NextResponse.next();
  }
  const [scheme, encoded] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme === "Basic" && encoded) {
    try {
      const decoded = new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
      if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
    } catch {
      // 잘못된 헤더는 아래에서 거절
    }
  }
  return new NextResponse("Please sign in.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="movie-log", charset="UTF-8"' },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
