"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, loadSaved, loadStill, messageOf, saveMovie } from "@/lib/client";
import type { MovieCard } from "@/lib/types";
import { Film } from "./film";
import { LampInput } from "./lamps";
import { Glow, Poster } from "./poster";
import { Streams } from "./streams";
import { rememberQuery, useOpenMovie } from "./use-open-movie";

export function Search() {
  const { openId, open, close } = useOpenMovie();
  const asked = useSearchParams().get("q") ?? "";
  const [text, setText] = useState(asked);
  /** 주소에 담긴 검색어. 직접 쓴 글이 아니라 감독 이름을 누르거나 뒤로 가서 바뀐 것을 가려낸다. */
  const address = useRef(asked);
  const [movies, setMovies] = useState<MovieCard[] | null>(null);
  /** 담아둔 영화. 검색어가 없을 때 보여준다. */
  const [saved, setSaved] = useState<MovieCard[] | null>(null);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (asked === address.current) return;
    address.current = asked;
    setText(asked);
    setMovies(null);
  }, [asked]);

  useEffect(() => {
    const query = text.trim();
    const typed = query !== address.current;
    const remember = () => {
      address.current = query;
      rememberQuery(query);
    };
    setError("");
    setSearching(query !== "");
    if (!query) {
      remember();
      setMovies(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      remember();
      try {
        const result = await api<{ movies: MovieCard[] }>(`/api/search?q=${encodeURIComponent(query)}`, "GET", undefined, controller.signal);
        setMovies(result.movies);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setMovies(null);
        setError(messageOf(cause, "Could not search."));
      }
      if (!controller.signal.aborted) setSearching(false);
    }, typed ? 350 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  useEffect(() => {
    let active = true;
    loadSaved().then(
      // 불러오는 사이에 담은 영화는 맨 앞에 둔다.
      (loaded) => active && setSaved((added) => [...(added ?? []), ...loaded.filter(({ tmdbId }) => !added?.some((movie) => movie.tmdbId === tmdbId))]),
      (cause) => active && setError(messageOf(cause, "Could not load saved films.")),
    );
    return () => {
      active = false;
    };
  }, []);

  const update = (tmdbId: number | null, change: Partial<MovieCard>) => {
    const apply = (list: MovieCard[] | null) => list && list.map((movie) => (movie.tmdbId === tmdbId ? { ...movie, ...change } : movie));
    setMovies(apply);
    setSaved(apply);
  };

  const keep = (movie: MovieCard, saved: boolean) => {
    update(movie.tmdbId, { saved });
    if (saved) setSaved((list) => (list?.some(({ tmdbId }) => tmdbId === movie.tmdbId) ? list : [{ ...movie, saved }, ...(list ?? [])]));
  };

  const rate = async (movie: MovieCard, rating: number) => {
    setError("");
    update(movie.tmdbId, { rating });
    try {
      update(movie.tmdbId, await saveMovie(movie, { rating }));
    } catch (cause) {
      update(movie.tmdbId, { rating: movie.rating });
      setError(messageOf(cause, "Could not save."));
    }
  };

  const isBlank = text.trim() === "";
  // 별점을 준 영화는 고쳐 매길 수 있게, 화면을 떠날 때까지 그 자리에 둔다.
  const shown = isBlank ? saved?.filter((movie) => movie.saved) : movies;
  const selected = [...(movies ?? []), ...(saved ?? [])].find((movie) => movie.tmdbId === openId);

  return (
    <main className="search">
      <h1 className="sr-only">Rate a film</h1>
      <div className="search-field" aria-busy={searching}>
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Rêve" aria-label="Search by film or director" autoComplete="off" spellCheck={false} enterKeyHint="search" />
      </div>
      {error && <p className="error page-message" role="alert">{error}</p>}
      {movies?.length === 0 && <p className="empty">No films found.</p>}
      <ul key={isBlank ? "saved" : "found"} className={isBlank ? "results saved" : "results"} aria-label={isBlank ? "Saved for later" : undefined}>
        {shown?.map((movie) => (
          <li key={movie.tmdbId}>
            <Glow posterPath={movie.posterPath} />
            <button
              onClick={(event) => open(movie.tmdbId!, event.currentTarget)}
              onPointerDown={() => void loadStill(movie)}
              aria-label={[movie.title, movie.director, movie.year].filter(Boolean).join(", ")}
            >
              <Poster title={movie.title} posterPath={movie.posterPath} />
            </button>
            <div>
              <h2>{movie.title}</h2>
              {isBlank && movie.recordId === null && <Streams streams={movie.streams} />}
              <LampInput value={movie.rating} label={movie.title} onRate={(rating) => void rate(movie, rating)} />
            </div>
          </li>
        ))}
      </ul>
      {selected && (
        <Film
          key={selected.tmdbId}
          movie={selected}
          onChange={(change) => update(selected.tmdbId, change)}
          onSave={(saved) => keep(selected, saved)}
          onDelete={() => {
            close();
            update(selected.tmdbId, { recordId: null, rating: null, review: "", watchedOn: null });
          }}
          onClose={close}
        />
      )}
    </main>
  );
}
