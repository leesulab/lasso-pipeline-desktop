import {
  ExternalLink,
  Maximize2,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
} from "react";
import {
  fetchPipelineResultBlob,
  type PipelineResultEntry,
} from "./api";
import type { BackendStatus } from "./backend";

type ScientificHtmlPreviewProps = {
  backendStatus: BackendStatus;
  jobId: string;
  result: PipelineResultEntry;
  onOpen: (
    relativePath: string,
  ) => Promise<void>;
};

export function ScientificHtmlPreview({
  backendStatus,
  jobId,
  result,
  onOpen,
}: ScientificHtmlPreviewProps) {
  const containerRef =
    useRef<HTMLDivElement | null>(null);
  const closeButtonRef =
    useRef<HTMLButtonElement | null>(null);

  const [visible, setVisible] = useState(false);
  const [html, setHtml] =
    useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] =
    useState<string | null>(null);
  const [fullscreen, setFullscreen] =
    useState(false);

  useEffect(() => {
    const element = containerRef.current;

    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) => entry.isIntersecting,
          )
        ) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {
        rootMargin: "150px",
      },
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (
      !visible ||
      !backendStatus.running ||
      result.kind !== "html"
    ) {
      return;
    }

    let cancelled = false;

    async function loadHtml() {
      setLoading(true);
      setError(null);

      try {
        const blob = await fetchPipelineResultBlob(
          backendStatus,
          jobId,
          result.relativePath,
        );
        const content = await blob.text();

        if (!cancelled) {
          setHtml(content);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(String(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadHtml();

    return () => {
      cancelled = true;
    };
  }, [
    backendStatus,
    jobId,
    result.kind,
    result.relativePath,
    visible,
  ]);

  useEffect(() => {
    if (!fullscreen) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function handleKeyDown(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        setFullscreen(false);
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown,
    );

    closeButtonRef.current?.focus();

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown,
      );

      document.body.style.overflow =
        previousOverflow;
    };
  }, [fullscreen]);

  function renderFrame(
    className: string,
  ) {
    if (!html) {
      return null;
    }

    return (
      <iframe
        className={className}
        title={result.title}
        srcDoc={html}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="scientific-html-preview"
    >
      {!visible && (
        <span>
          Visualisation interactive en attente…
        </span>
      )}

      {visible && loading && (
        <span>
          Chargement de la visualisation…
        </span>
      )}

      {error && (
        <span className="scientific-html-error">
          Aperçu impossible : {error}
        </span>
      )}

      {html && (
        <>
          {renderFrame(
            "scientific-html-preview-frame",
          )}

          <div className="scientific-html-preview-actions">
            <button
              type="button"
              onClick={() =>
                setFullscreen(true)
              }
            >
              <Maximize2 size={14} />
              Plein écran
            </button>

            <button
              type="button"
              onClick={() =>
                void onOpen(
                  result.relativePath,
                )
              }
            >
              <ExternalLink size={14} />
              Ouvrir
            </button>
          </div>
        </>
      )}

      {fullscreen && html && (
        <div
          className="scientific-html-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Visualisation de ${result.title}`}
        >
          <header>
            <strong>{result.title}</strong>

            <button
              ref={closeButtonRef}
              type="button"
              title="Fermer"
              aria-label="Fermer le plein écran"
              onClick={() =>
                setFullscreen(false)
              }
            >
              <X size={18} />
            </button>
          </header>

          {renderFrame(
            "scientific-html-lightbox-frame",
          )}

          <footer>
            Visualisation Plotly isolée du
            contexte de l’application.
          </footer>
        </div>
      )}
    </div>
  );
}
