"use client";

import { useSearchParams } from "next/navigation";
import { rememberOrigin } from "./opening";

/** 열린 영화를 주소(?movie=)에 담아, 휴대폰의 뒤로 가기로 영화 창만 닫히게 한다. */
export function useOpenMovie() {
  const openId = Number(useSearchParams().get("movie")) || null;
  return {
    openId,
    /** pressed는 누른 버튼이다. 영화 창이 그 제목에서부터 열린다. */
    open: (id: number, pressed: Element) => {
      rememberOrigin(pressed);
      window.history.pushState({ fromApp: true }, "", `?movie=${id}`);
    },
    close: () => {
      // 주소를 직접 열었다면 돌아갈 화면이 없으니 주소만 되돌린다.
      if (window.history.state?.fromApp) window.history.back();
      else window.history.replaceState(null, "", window.location.pathname);
    },
  };
}
