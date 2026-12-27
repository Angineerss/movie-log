"use client";

import { useState } from "react";
import { api, messageOf } from "@/lib/client";
import { type ImportPlan, type ParsedFile, decodeFile, parseFile } from "@/lib/import";
import { Dialog } from "./dialog";
import { Fin } from "./fin";

/** 기록의 끝. FIN의 글자로 파일을 가져오고 내보낸다. */
export function Files({ posterPath, onImported }: { posterPath: string | null; onImported: () => void }) {
  const [file, setFile] = useState<ParsedFile | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [overwrite, setOverwrite] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(messageOf(cause, "Could not read this file."));
    } finally {
      setBusy(false);
    }
  };

  const choose = (picked: File) =>
    void run(async () => {
      const parsed = parseFile(picked.name, decodeFile(await picked.arrayBuffer()));
      if (!parsed.items.length) throw new Error("No films found in this file.");
      setPlan(await api<ImportPlan>("/api/import", "POST", { items: parsed.items }));
      setFile(parsed);
      setOverwrite(new Set());
    });

  const close = () => {
    setPlan(null);
    setError("");
  };

  const apply = () =>
    run(async () => {
      await api("/api/import", "POST", { items: file!.items, apply: true, overwriteIds: [...overwrite] });
      close();
      onImported();
    });

  const pick = (id: number, useFile: boolean) =>
    setOverwrite((current) => {
      const next = new Set(current);
      if (useFile) next.add(id);
      else next.delete(id);
      return next;
    });

  const changed = new Set([...(plan?.fill ?? []).map(({ id }) => id), ...overwrite]);
  const changes = (plan?.create.length ?? 0) + changed.size;

  return (
    <footer className="reel-end">
      <Fin posterPath={posterPath} busy={busy && !plan} onChoose={choose} />
      {error && !plan && <p className="error" role="alert">{error}</p>}
      {/* TMDB 규정상 로고는 색과 비율을 바꿀 수 없어, 공식 로고 중 한 줄짜리를 작게 쓴다. */}
      <div className="tmdb">
        <p>This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p>
        <img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_long_2-9665a76b1ae401a510ec1e0ca40ddcb3b0cfe45f1d51b77a308fea0845885648.svg" alt="TMDB" loading="lazy" />
        <p>Movie log uses Trakt but is not endorsed or certified by Trakt.</p>
        <p>Streaming availability is provided by JustWatch.</p>
      </div>

      {plan && file && (
        <Dialog className="panel" label="Review import" onClose={close}>
          <div className="panel-body">
            <dl className="summary">
              {plan.create.length > 0 && <div><dt>New</dt><dd>{plan.create.length}</dd></div>}
              {plan.fill.length > 0 && <div><dt>Filled in</dt><dd>{plan.fill.length}</dd></div>}
              {plan.same > 0 && <div><dt>Unchanged</dt><dd>{plan.same}</dd></div>}
            </dl>
            {file.invalid.length > 0 && <p className="error">Skipped, invalid values: {file.invalid.join(", ")}</p>}
            {plan.conflicts.length > 0 && (
              <section className="conflicts">
                <header>
                  <h2>Different in this file: {plan.conflicts.length}</h2>
                  <button onClick={() => setOverwrite(new Set(overwrite.size === plan.conflicts.length ? [] : plan.conflicts.map((c) => c.id)))}>
                    {overwrite.size === plan.conflicts.length ? "Keep all mine" : "Use all from file"}
                  </button>
                </header>
                <ul>
                  {plan.conflicts.map(({ id, title, current, incoming }) => (
                    <li key={id}>
                      <fieldset>
                        <legend>
                          {title}
                          {(incoming.review || incoming.watchedOn) && (
                            <small>{[overwrite.has(id) ? incoming : current].flatMap(({ watchedOn, review }) => [watchedOn, review]).filter(Boolean).join(", ")}</small>
                          )}
                        </legend>
                        <label><input type="radio" name={`c${id}`} checked={!overwrite.has(id)} onChange={() => pick(id, false)} /><span>Mine {current.rating}</span></label>
                        <label><input type="radio" name={`c${id}`} checked={overwrite.has(id)} onChange={() => pick(id, true)} /><span>File {incoming.rating}</span></label>
                      </fieldset>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button" onClick={changes ? apply : close} disabled={busy}>
              {busy ? "Merging" : changes ? `Merge ${changes} ${changes === 1 ? "film" : "films"}` : "Nothing to change, close"}
            </button>
          </div>
        </Dialog>
      )}
    </footer>
  );
}
