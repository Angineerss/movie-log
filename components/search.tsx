"use client";

import { useEffect, useState } from "react";
import { api, loadStill, messageOf, saveMovie } from "@/lib/client";
import type { MovieCard } from "@/lib/types";
import { Film } from "./film";
import { LampInput } from "./lamps";
import { Glow, Poster } from "./poster";
import { useOpenMovie } from "./use-open-movie";

export function Search() {
  const { openId, open, close } = useOpenMovie();
  const [text, setText] = useState("");
  const [movies, setMovies] = useState<MovieCard[] | null>(null);
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const query = text.trim();
    setError("");
    setSearching(query !== "");
    if (!query) {
      setMovies(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await api<{ movies: MovieCard[] }>(`/api/search?q=${encodeURIComponent(query)}`, "GET", undefined, controller.signal);
        setMovies(result.movies);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setMovies(null);
        setError(messageOf(cause, "Could not search."));
      }
      if (!controller.signal.aborted) setSearching(false);
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  const update = (tmdbId: number | null, change: Partial<MovieCard>) =>
    setMovies((list) => list && list.map((movie) => (movie.tmdbId === tmdbId ? { ...movie, ...change } : movie)));

  const rate = async (movie: MovieCard, rating: number) => {
    setError("");
    update(movie.tmdbId, { rating });
    try {
      update(movie.tmdbId, { recordId: await saveMovie(movie, { rating }) });
    } catch (cause) {
      update(movie.tmdbId, { rating: movie.rating });
      setError(messageOf(cause, "Could not save."));
    }
  };

  const selected = movies?.find((movie) => movie.tmdbId === openId);

  return (
    <main className="search">
      <h1 className="sr-only">Rate a film</h1>
      <div className="search-field" aria-busy={searching}>
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Rêve" aria-label="Search by film or director" autoComplete="off" spellCheck={false} enterKeyHint="search" />
      </div>
      {error && <p className="error page-message" role="alert">{error}</p>}
      {movies?.length === 0 && <p className="empty">No films found.</p>}
      <ul className="results">
        {movies?.map((movie) => (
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
          onDelete={() => {
            close();
            update(selected.tmdbId, { recordId: null, rating: null, review: "" });
          }}
          onClose={close}
        />
      )}
    </main>
  );
}
