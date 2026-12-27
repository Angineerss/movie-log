"use client";

import { useSearchParams } from "next/navigation";
import { rememberOrigin } from "./opening";

/** 주소의 값 하나를 바꾼 새 주소. 검색어(?q=)와 열린 영화(?movie=)는 함께 있을 수 있다. */
function addressWith(name: string, value: string): string {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set(name, value);
  else params.delete(name);
  return window.location.pathname + (params.size ? `?${params}` : "");
}

/** 검색어를 주소에 담아, 다른 화면에서 돌아와도 찾던 목록이 그대로 나오게 한다. */
export function rememberQuery(query: string): void {
  if ((new URLSearchParams(window.location.search).get("q") ?? "") === query) return;
  window.history.replaceState(window.history.state?.fromApp ? { fromApp: true } : null, "", addressWith("q", query));
}

/** 열린 영화를 주소(?movie=)에 담아, 휴대폰의 뒤로 가기로 영화 창만 닫히게 한다. */
export function useOpenMovie() {
  const openId = Number(useSearchParams().get("movie")) || null;
  return {
    openId,
    /** pressed는 누른 버튼이다. 영화 창이 그 제목에서부터 열린다. */
    open: (id: number, pressed: Element) => {
      rememberOrigin(pressed);
      window.history.pushState({ fromApp: true }, "", addressWith("movie", String(id)));
    },
    close: () => {
      // 주소를 직접 열었다면 돌아갈 화면이 없으니 주소만 되돌린다.
      if (window.history.state?.fromApp) window.history.back();
      else window.history.replaceState(null, "", addressWith("movie", ""));
    },
  };
}
