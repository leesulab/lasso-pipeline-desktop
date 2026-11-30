import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Config,
  Data,
  Layout,
} from "plotly.js";
import { save } from "@tauri-apps/plugin-dialog";
import { Download } from "lucide-react";

const Plot = lazy(
  () => import("react-plotly.js"),
);
import {
  fetchSampleScatter,
  type SampleScatterPoint,
} from "./api";
import {
  writeGeneratedPng,
  type BackendStatus,
} from "./backend";

type Props = {
  backendStatus: BackendStatus;
  jobId: string;
  sampleNames: string[];
};

const colors: Record<string, string> = {
  "1": "#1b9e77",
  "2": "#66a61e",
  "3": "#e6ab02",
  "4": "#d95f02",
  "5": "#7570b3",
  unidentified: "#94a3b8",
};

function groupKey(point: SampleScatterPoint): string {
  return point.confidenceLevel === null
    ? "unidentified"
    : String(point.confidenceLevel);
}

function groupLabel(key: string): string {
  return key === "unidentified"
    ? "Non identifié"
    : `Niveau ${key}`;
}



function sanitizeFilenamePart(
  value: string,
): string {
  const sanitized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return sanitized || "echantillon";
}


function FeatureMap({
  sampleName,
  groups,
}: {
  sampleName: string;
  groups: Array<{
    key: string;
    points: SampleScatterPoint[];
  }>;
}) {
  const graphRef =
    useRef<HTMLElement | null>(null);

  const [exporting, setExporting] =
    useState(false);

  const [exportError, setExportError] =
    useState<string | null>(null);

  const traces = useMemo<Data[]>(() => {
    const allIntensities = groups.flatMap(
      (group) =>
        group.points.map(
          (point) =>
            Math.log10(point.intensity + 1),
        ),
    );

    const minimumLogIntensity =
      allIntensities.length > 0
        ? Math.min(...allIntensities)
        : 0;

    const maximumLogIntensity =
      allIntensities.length > 0
        ? Math.max(...allIntensities)
        : 1;

    const intensityRange = Math.max(
      0.000001,
      maximumLogIntensity - minimumLogIntensity,
    );

    return groups.map((group) => ({
      type: "scattergl",
      mode: "markers",
      name: groupLabel(group.key),
      x: group.points.map(
        (point) => point.retentionTime,
      ),
      y: group.points.map(
        (point) => point.mz,
      ),
      text: group.points.map(
        (point) =>
          point.matchName ??
          "Feature non identifiée",
      ),
      customdata: group.points.map(
        (point) => [
          point.featureIdx,
          point.intensity,
          point.confidenceLevel,
          point.globalScore,
        ],
      ),
      marker: {
        color: colors[group.key] ?? "#64748b",
        opacity: 0.72,
        line: {
          color: colors[group.key] ?? "#64748b",
          width: 0.5,
        },
        size: group.points.map((point) => {
          const logIntensity = Math.log10(
            point.intensity + 1,
          );

          return (
            6 +
            (
              (logIntensity - minimumLogIntensity) /
              intensityRange
            ) * 16
          );
        }),
      },
      hovertemplate: [
        "<b>%{text}</b>",
        "Feature %{customdata[0]}",
        "RT : %{x:.2f} min",
        "m/z : %{y:.4f}",
        "Intensité : %{customdata[1]:.3e}",
        "Confiance : %{customdata[2]}",
        "Score global : %{customdata[3]:.3f}",
        "<extra></extra>",
      ].join("<br>"),
    }));
  }, [groups]);

  const layout = useMemo<Partial<Layout>>(
    () => ({
      autosize: true,
      height: 620,
      margin: {
        l: 78,
        r: 28,
        t: 52,
        b: 72,
      },
      paper_bgcolor: "#ffffff",
      plot_bgcolor: "#ffffff",
      dragmode: "zoom",
      hovermode: "closest",
      legend: {
        orientation: "h",
        x: 0,
        y: 1.08,
      },
      xaxis: {
        title: {
          text: "Temps de rétention (min)",
        },
        gridcolor: "#e2e8f0",
        zeroline: false,
        fixedrange: false,
      },
      yaxis: {
        title: {
          text: "m/z",
        },
        gridcolor: "#e2e8f0",
        zeroline: false,
        fixedrange: false,
      },
      uirevision: sampleName,
    }),
    [sampleName],
  );

  const config = useMemo<Partial<Config>>(
    () => ({
      responsive: true,
      displaylogo: false,
      scrollZoom: true,
      doubleClick: "reset",
      modeBarButtonsToRemove: [
        "select2d",
        "lasso2d",
        "toImage",
      ],
    }),
    [sampleName],
  );

  async function exportPng() {
    if (!graphRef.current || exporting) {
      return;
    }

    const suggestedFilename =
      `carte_rt_mz_${
        sanitizeFilenamePart(sampleName)
      }.png`;

    const destinationPath = await save({
      title: "Exporter la carte RT × m/z",
      defaultPath: suggestedFilename,
      filters: [
        {
          name: "Image PNG",
          extensions: ["png"],
        },
      ],
    });

    if (!destinationPath) {
      return;
    }

    setExporting(true);
    setExportError(null);

    try {
      const plotlyModule = await import(
        "plotly.js-dist-min"
      );

      const plotly =
        plotlyModule.default ?? plotlyModule;

      const dataUrl = await plotly.toImage(
        graphRef.current,
        {
          format: "png",
          width: 1800,
          height: 1200,
          scale: 1,
        },
      );

      if (
        typeof dataUrl !== "string" ||
        !dataUrl.startsWith(
          "data:image/png;base64,",
        )
      ) {
        throw new Error(
          "Plotly n’a pas produit une image PNG valide.",
        );
      }

      const response = await fetch(dataUrl);

      if (!response.ok) {
        throw new Error(
          "Impossible de convertir l’image Plotly.",
        );
      }

      const buffer = await response.arrayBuffer();

      const pngBytes = Array.from(
        new Uint8Array(buffer),
      );

      await writeGeneratedPng(
        destinationPath,
        pngBytes,
      );
    } catch (error) {
      setExportError(String(error));
    } finally {
      setExporting(false);
    }
  }


  return (
    <article className="sample-scatter-chart">
      <header className="sample-scatter-chart-header">
        <div>
          <h5>
            Carte RT × m/z · {sampleName}
          </h5>

          <p>
            Cliquez-glissez pour zoomer sur une zone.
            Double-cliquez pour revenir à la vue complète.
            La taille représente l’intensité logarithmique.
          </p>
        </div>

        <button
          type="button"
          className="sample-scatter-export"
          disabled={exporting}
          onClick={() => void exportPng()}
        >
          <Download size={15} />

          {exporting
            ? "Export…"
            : "Exporter PNG"}
        </button>
      </header>

      {exportError && (
        <div className="sample-scatter-export-error">
          Export PNG impossible : {exportError}
        </div>
      )}

      <div className="sample-plotly-chart">
        <Suspense
          fallback={
            <div className="scientific-results-empty">
              Chargement du graphique interactif…
            </div>
          }
        >
          <Plot
            data={traces}
            layout={layout}
            config={config}
            useResizeHandler
            onInitialized={(_, graphElement) => {
              graphRef.current = graphElement;
            }}
            onUpdate={(_, graphElement) => {
              graphRef.current = graphElement;
            }}
            onPurge={() => {
              graphRef.current = null;
            }}
            style={{
              width: "100%",
              height: "620px",
            }}
          />
        </Suspense>
      </div>
    </article>
  );
}

export function SampleScatterAnalysis({
  backendStatus,
  jobId,
  sampleNames,
}: Props) {
  const [selectedSample, setSelectedSample] =
    useState(sampleNames[0] ?? "");
  const [points, setPoints] =
    useState<SampleScatterPoint[]>([]);
  const [sourceCount, setSourceCount] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    if (!sampleNames.includes(selectedSample)) {
      setSelectedSample(sampleNames[0] ?? "");
    }
  }, [sampleNames, selectedSample]);

  useEffect(() => {
    if (
      !backendStatus.running ||
      !jobId ||
      !selectedSample
    ) {
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await fetchSampleScatter(
          backendStatus,
          jobId,
          selectedSample,
        );

        if (!cancelled) {
          setPoints(result.points);
          setSourceCount(result.sourceCount);
          setTruncated(result.truncated);
        }
      } catch (loadError) {
        if (!cancelled) {
          setPoints([]);
          setError(String(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [backendStatus, jobId, selectedSample]);

  const groups = useMemo(() => {
    const grouped = new Map<
      string,
      SampleScatterPoint[]
    >();

    for (const point of points) {
      const key = groupKey(point);
      const values = grouped.get(key) ?? [];
      values.push(point);
      grouped.set(key, values);
    }

    return [...grouped.entries()]
      .sort(([left], [right]) => {
        if (left === "unidentified") return 1;
        if (right === "unidentified") return -1;
        return Number(left) - Number(right);
      })
      .map(([key, values]) => ({
        key,
        points: values,
      }));
  }, [points]);

  if (sampleNames.length === 0) {
    return null;
  }

  return (
    <article className="sample-scatter-analysis">
      <header className="sample-scatter-analysis-header">
        <div>
          <h4>Analyse détaillée par échantillon</h4>
          <p>
            Masse, temps de rétention et intensité des
            features.
          </p>
        </div>

        <label>
          <span>Échantillon</span>
          <select
            value={selectedSample}
            disabled={loading}
            onChange={(event) =>
              setSelectedSample(event.target.value)
            }
          >
            {sampleNames.map((name) => (
              <option value={name} key={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </header>

      {loading && (
        <div className="scientific-results-empty">
          Préparation des graphiques…
        </div>
      )}

      {error && (
        <div className="scientific-summary-error">
          <div>
            <strong>
              Impossible de charger les graphiques
            </strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      {!loading && !error && points.length === 0 && (
        <div className="scientific-results-empty">
          Aucune feature exploitable.
        </div>
      )}

      {!loading && !error && points.length > 0 && (
        <>
          <div className="sample-scatter-meta">
            <span>{points.length} point(s)</span>
            <span>{sourceCount} feature(s)</span>

            {truncated && (
              <strong>
                Série réduite à 5 000 points
              </strong>
            )}
          </div>

          <div className="sample-scatter-grid">
            <FeatureMap
              sampleName={selectedSample}
              groups={groups}
            />
          </div>
        </>
      )}
    </article>
  );
}
