import { useEffect, useRef, useState } from "react";
import {
  fetchJobLogs,
  type JobLogMode,
} from "./api";
import type { BackendStatus } from "./backend";
import "./JobLogsPanel.css";

type Props = {
  backendStatus: BackendStatus;
  jobId: string;
};

export function JobLogsPanel({
  backendStatus,
  jobId,
}: Props) {
  const [content, setContent] = useState("");
  const [mode, setMode] = useState<JobLogMode>("console");
  const [search, setSearch] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const offsetRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let loading = false;

    offsetRef.current = 0;
    setContent("");
    setError(null);

    async function loadLogs() {
      if (loading) return;

      loading = true;

      try {
        let offset = offsetRef.current;

        for (let page = 0; page < 10; page++) {
          const result = await fetchJobLogs(
            backendStatus,
            jobId,
            offset,
            mode,
          );

          if (cancelled) return;

          setContent((current) => current + result.content);

          offset = result.nextOffset;
          offsetRef.current = offset;

          if (!result.hasMore) break;
        }

        setError(null);
      } catch (caught) {
        if (!cancelled) {
          setError(String(caught));
        }
      } finally {
        loading = false;
      }
    }

    void loadLogs();

    const timer = window.setInterval(() => {
      void loadLogs();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [backendStatus.baseUrl, backendStatus.token, jobId, mode]);

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({
        behavior: "auto",
      });
    }
  }, [content, autoScroll]);

  const visibleLines = content
    .split("\n")
    .filter((line) => {
      if (
        errorsOnly &&
        !/\[ERROR\]|Traceback|Exception|Error:/i.test(line)
      ) {
        return false;
      }

      return line
        .toLowerCase()
        .includes(search.toLowerCase());
    });

  return (
    <section className="job-logs-panel">
      <header>
        <h3>Journal d'exécution</h3>
        <p>
          Messages du moteur scientifique, actualisés
          toutes les 2 secondes.
        </p>
      </header>
<div className="job-logs-mode" role="group" aria-label="Mode du journal">
  <button
    type="button"
    className={mode === "console" ? "active" : ""}
    aria-pressed={mode === "console"}
    onClick={() => setMode("console")}
  >
    Standard
  </button>

  <button
    type="button"
    className={mode === "diagnostic" ? "active" : ""}
    aria-pressed={mode === "diagnostic"}
    onClick={() => setMode("diagnostic")}
  >
    Diagnostic
  </button>
</div>
      <div className="job-logs-controls">
        <input
          type="search"
          placeholder="Rechercher dans le journal"
          aria-label="Rechercher dans le journal"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <label>
          <input
            type="checkbox"
            checked={errorsOnly}
            onChange={(event) =>
              setErrorsOnly(event.target.checked)
            }
          />
          Erreurs uniquement
        </label>

        <label>
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(event) =>
              setAutoScroll(event.target.checked)
            }
          />
          Défilement automatique
        </label>
      </div>

      {error && (
        <div className="selection-error" role="alert">
          {error}
        </div>
      )}

      <div
        className="job-logs-output"
        role="log"
        aria-live="off"
      >
        <pre>{visibleLines.join("\n")}</pre>
        <div ref={bottomRef} />
      </div>
    </section>
  );
}
