import {
  Download,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
} from "react";

const MIN_SCALE = 0.25;
const MAX_SCALE = 6;
const SCALE_STEP = 0.25;

type ScientificImageLightboxProps = {
  imageUrl: string;
  title: string;
  filename: string;
  onExport: () => Promise<void>;
};

function boundedScale(
  value: number,
): number {
  return Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, value),
  );
}

export function ScientificImageLightbox({
  imageUrl,
  title,
  filename,
  onExport,
}: ScientificImageLightboxProps) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [exporting, setExporting] =
    useState(false);

  const imageContainerRef =
    useRef<HTMLDivElement | null>(null);

  function close() {
    setOpen(false);
    setScale(1);
  }

  function reset() {
    setScale(1);

    if (imageContainerRef.current) {
      imageContainerRef.current.scrollTo({
        left: 0,
        top: 0,
        behavior: "smooth",
      });
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        close();
        return;
      }

      if (
        event.key === "+" ||
        event.key === "="
      ) {
        setScale((current) =>
          boundedScale(
            current + SCALE_STEP,
          ),
        );
        return;
      }

      if (event.key === "-") {
        setScale((current) =>
          boundedScale(
            current - SCALE_STEP,
          ),
        );
        return;
      }

      if (event.key === "0") {
        reset();
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown,
    );

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown,
      );

      document.body.style.overflow =
        previousOverflow;
    };
  }, [open]);

  async function handleExport() {
    if (exporting) {
      return;
    }

    setExporting(true);

    try {
      await onExport();
    } finally {
      setExporting(false);
    }
  }

  function handleWheel(
    event: React.WheelEvent,
  ) {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }

    event.preventDefault();

    setScale((current) =>
      boundedScale(
        current +
          (
            event.deltaY < 0
              ? SCALE_STEP
              : -SCALE_STEP
          ),
      ),
    );
  }

  return (
    <>
      <button
        type="button"
        className="scientific-image-expand"
        title="Afficher l’image en plein écran"
        onClick={() => setOpen(true)}
      >
        <Maximize2 size={14} />
        Plein écran
      </button>

      {open && (
        <div
          className="scientific-image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Visualisation de ${title}`}
        >
          <header>
            <div>
              <strong>{title}</strong>

              <span>
                Zoom{" "}
                {Math.round(scale * 100)} %
              </span>
            </div>

            <div className="scientific-image-lightbox-actions">
              <button
                type="button"
                title="Réduire le zoom"
                disabled={scale <= MIN_SCALE}
                onClick={() =>
                  setScale((current) =>
                    boundedScale(
                      current - SCALE_STEP,
                    ),
                  )
                }
              >
                <Minus size={16} />
              </button>

              <button
                type="button"
                title="Réinitialiser le zoom"
                onClick={reset}
              >
                <RotateCcw size={16} />
                100 %
              </button>

              <button
                type="button"
                title="Agrandir le zoom"
                disabled={scale >= MAX_SCALE}
                onClick={() =>
                  setScale((current) =>
                    boundedScale(
                      current + SCALE_STEP,
                    ),
                  )
                }
              >
                <Plus size={16} />
              </button>

              <button
                type="button"
                title={`Exporter ${filename}`}
                disabled={exporting}
                onClick={() =>
                  void handleExport()
                }
              >
                <Download size={16} />
                {exporting
                  ? "Export…"
                  : "Exporter"}
              </button>

              <button
                type="button"
                title="Fermer"
                aria-label="Fermer le plein écran"
                onClick={close}
              >
                <X size={18} />
              </button>
            </div>
          </header>

          <div
            ref={imageContainerRef}
            className="scientific-image-lightbox-canvas"
            onWheel={handleWheel}
          >
            <div
              className="scientific-image-lightbox-stage"
              style={{
                width: `${scale * 100}%`,
              }}
            >
              <img
                src={imageUrl}
                alt={title}
                draggable={false}
              />
            </div>
          </div>

          <footer>
            Utilisez Ctrl + molette, +, − ou 0.
            Faites défiler la zone pour explorer une
            image agrandie.
          </footer>
        </div>
      )}
    </>
  );
}
