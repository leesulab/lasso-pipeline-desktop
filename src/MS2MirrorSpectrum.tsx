import {
  lazy,
  Suspense,
  useMemo,
  useState,
} from "react";
import type {
  Config,
  Data,
  Layout,
} from "plotly.js";
import type { PipelineTableCell } from "./api";

const Plot = lazy(
  () => import("react-plotly.js"),
);

type MS2MirrorSpectrumProps = {
  moleculeName: string;
  experimentalMz: PipelineTableCell | undefined;
  experimentalIntensities:
    PipelineTableCell | undefined;
  referenceMz: PipelineTableCell | undefined;
  referenceIntensities:
    PipelineTableCell | undefined;
  matchedExperimentalIndices:
    PipelineTableCell | undefined;
  matchedReferenceIndices:
    PipelineTableCell | undefined;
  massErrorsDa: PipelineTableCell | undefined;
  massErrorsPpm: PipelineTableCell | undefined;
  similarityScore: number | null;
  collisionEnergy: PipelineTableCell | undefined;
  toleranceMode: PipelineTableCell | undefined;
  toleranceDa: number | null;
  tolerancePpm: number | null;
  toleranceDaMin: number | null;
};

function parseNumberArray(
  value: PipelineTableCell | undefined,
): number[] {
  if (Array.isArray(value)) {
    return value
      .map(Number)
      .filter(Number.isFinite);
  }

  if (
    value === null ||
    value === undefined
  ) {
    return [];
  }

  const text = String(value).trim();

  if (
    !text ||
    text === "[]" ||
    text.toLowerCase() === "null" ||
    text.toLowerCase() === "none"
  ) {
    return [];
  }

  try {
    const parsed = JSON.parse(text);

    if (Array.isArray(parsed)) {
      return parsed
        .map(Number)
        .filter(Number.isFinite);
    }
  } catch {
    // Les tableaux NumPy peuvent être sérialisés sans virgules.
  }

  return text
    .replace(/^array\(/, "")
    .replace(/\)$/, "")
    .replace(/[\[\]]/g, " ")
    .split(/[\s,;]+/)
    .map(Number)
    .filter(Number.isFinite);
}

function normalizePercent(
  values: number[],
): number[] {
  const maximum = Math.max(
    0,
    ...values.map((value) => Math.abs(value)),
  );

  if (maximum <= 0) {
    return values.map(() => 0);
  }

  return values.map(
    (value) => Math.abs(value) / maximum * 100,
  );
}

function stemCoordinates(
  mzValues: number[],
  intensityValues: number[],
  direction: 1 | -1,
): {
  x: Array<number | null>;
  y: Array<number | null>;
} {
  const x: Array<number | null> = [];
  const y: Array<number | null> = [];

  mzValues.forEach((mz, index) => {
    x.push(mz, mz, null);
    y.push(
      0,
      direction * (intensityValues[index] ?? 0),
      null,
    );
  });

  return { x, y };
}

function toleranceLabel(
  mode: string,
  toleranceDa: number | null,
  tolerancePpm: number | null,
  toleranceDaMin: number | null,
): string {
  if (mode === "hybrid_ppm") {
    return [
      tolerancePpm !== null
        ? `${tolerancePpm} ppm`
        : null,
      toleranceDaMin !== null
        ? `plancher ${toleranceDaMin} Da`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return toleranceDa !== null
    ? `${toleranceDa} Da`
    : "Non renseignée";
}

export function MS2MirrorSpectrum({
  moleculeName,
  experimentalMz,
  experimentalIntensities,
  referenceMz,
  referenceIntensities,
  matchedExperimentalIndices,
  matchedReferenceIndices,
  massErrorsDa,
  massErrorsPpm,
  similarityScore,
  collisionEnergy,
  toleranceMode,
  toleranceDa,
  tolerancePpm,
  toleranceDaMin,
}: MS2MirrorSpectrumProps) {
  const [open, setOpen] = useState(false);

  const data = useMemo(() => {
    const experimentalMzs =
      parseNumberArray(experimentalMz);
    const experimentalValues = normalizePercent(
      parseNumberArray(experimentalIntensities),
    );

    const referenceMzs =
      parseNumberArray(referenceMz);
    const referenceValues = normalizePercent(
      parseNumberArray(referenceIntensities),
    );

    const experimentalMatches = new Set(
      parseNumberArray(
        matchedExperimentalIndices,
      ).map(Math.trunc),
    );

    const referenceMatches = new Set(
      parseNumberArray(
        matchedReferenceIndices,
      ).map(Math.trunc),
    );

    const errorsDa =
      parseNumberArray(massErrorsDa);
    const errorsPpm =
      parseNumberArray(massErrorsPpm);

    const matchedExperimental = experimentalMzs
      .map((mz, index) => ({
        mz,
        intensity:
          experimentalValues[index] ?? 0,
        originalIndex: index,
      }))
      .filter((peak) =>
        experimentalMatches.has(
          peak.originalIndex,
        ),
      );

    const unmatchedExperimental = experimentalMzs
      .map((mz, index) => ({
        mz,
        intensity:
          experimentalValues[index] ?? 0,
        originalIndex: index,
      }))
      .filter((peak) =>
        !experimentalMatches.has(
          peak.originalIndex,
        ),
      );

    const matchedReference = referenceMzs
      .map((mz, index) => ({
        mz,
        intensity:
          referenceValues[index] ?? 0,
        originalIndex: index,
      }))
      .filter((peak) =>
        referenceMatches.has(
          peak.originalIndex,
        ),
      );

    const unmatchedReference = referenceMzs
      .map((mz, index) => ({
        mz,
        intensity:
          referenceValues[index] ?? 0,
        originalIndex: index,
      }))
      .filter((peak) =>
        !referenceMatches.has(
          peak.originalIndex,
        ),
      );

    const matchedExperimentalCoordinates =
      stemCoordinates(
        matchedExperimental.map(
          (peak) => peak.mz,
        ),
        matchedExperimental.map(
          (peak) => peak.intensity,
        ),
        1,
      );

    const unmatchedExperimentalCoordinates =
      stemCoordinates(
        unmatchedExperimental.map(
          (peak) => peak.mz,
        ),
        unmatchedExperimental.map(
          (peak) => peak.intensity,
        ),
        1,
      );

    const matchedReferenceCoordinates =
      stemCoordinates(
        matchedReference.map(
          (peak) => peak.mz,
        ),
        matchedReference.map(
          (peak) => peak.intensity,
        ),
        -1,
      );

    const unmatchedReferenceCoordinates =
      stemCoordinates(
        unmatchedReference.map(
          (peak) => peak.mz,
        ),
        unmatchedReference.map(
          (peak) => peak.intensity,
        ),
        -1,
      );

    const errorByExperimentalIndex =
      new Map<number, {
        da: number | undefined;
        ppm: number | undefined;
      }>();

    [...experimentalMatches].forEach(
      (index, position) => {
        errorByExperimentalIndex.set(index, {
          da: errorsDa[position],
          ppm: errorsPpm[position],
        });
      },
    );

    const matchedHover = matchedExperimental
      .map((peak) => {
        const error =
          errorByExperimentalIndex.get(
            peak.originalIndex,
          );

        return [
          "Expérimental apparié",
          `m/z : ${peak.mz.toFixed(5)}`,
          `Intensité : ${peak.intensity.toFixed(1)} %`,
          error?.da !== undefined
            ? `Erreur : ${error.da.toFixed(5)} Da`
            : null,
          error?.ppm !== undefined
            ? `Erreur : ${error.ppm.toFixed(2)} ppm`
            : null,
        ]
          .filter(Boolean)
          .join("<br>");
      });

    const traces: Data[] = [
      {
        type: "scatter",
        mode: "lines",
        name: "Expérimental apparié",
        x: matchedExperimentalCoordinates.x,
        y: matchedExperimentalCoordinates.y,
        line: {
          color: "#0f766e",
          width: 3,
        },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "markers",
        name: "Détails expérimentaux appariés",
        showlegend: false,
        x: matchedExperimental.map(
          (peak) => peak.mz,
        ),
        y: matchedExperimental.map(
          (peak) => peak.intensity,
        ),
        marker: {
          color: "#0f766e",
          size: 7,
        },
        text: matchedHover,
        hovertemplate:
          "%{text}<extra></extra>",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Expérimental non apparié",
        x: unmatchedExperimentalCoordinates.x,
        y: unmatchedExperimentalCoordinates.y,
        line: {
          color: "#d97706",
          width: 2,
        },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Référence appariée",
        x: matchedReferenceCoordinates.x,
        y: matchedReferenceCoordinates.y,
        line: {
          color: "#0f766e",
          width: 3,
        },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Référence non appariée",
        x: unmatchedReferenceCoordinates.x,
        y: unmatchedReferenceCoordinates.y,
        line: {
          color: "#64748b",
          width: 2,
        },
        hoverinfo: "skip",
      },
    ];

    return {
      experimentalMzs,
      referenceMzs,
      experimentalMatches,
      traces,
    };
  }, [
    experimentalMz,
    experimentalIntensities,
    referenceMz,
    referenceIntensities,
    matchedExperimentalIndices,
    matchedReferenceIndices,
    massErrorsDa,
    massErrorsPpm,
  ]);

  if (
    data.experimentalMzs.length === 0 ||
    data.referenceMzs.length === 0
  ) {
    return null;
  }

  const layout: Partial<Layout> = {
    autosize: true,
    height: 480,
    margin: {
      l: 70,
      r: 30,
      t: 35,
      b: 70,
    },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    hovermode: "closest",
    xaxis: {
      title: {
        text: "m/z des fragments",
      },
      automargin: true,
    },
    yaxis: {
      title: {
        text: "Intensité relative (%)",
      },
      range: [-110, 110],
      tickvals: [-100, -50, 0, 50, 100],
      ticktext: ["100", "50", "0", "50", "100"],
      zeroline: true,
      zerolinecolor: "#334155",
      zerolinewidth: 1,
      automargin: true,
    },
    legend: {
      orientation: "h",
      x: 0,
      y: 1.13,
    },
  };

  const config: Partial<Config> = {
    responsive: true,
    displaylogo: false,
    scrollZoom: true,
    doubleClick: "reset",
    modeBarButtonsToRemove: [
      "select2d",
      "lasso2d",
    ],
    toImageButtonOptions: {
      format: "png",
      filename: (
        `spectre_ms2_${moleculeName}`
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9_-]+/g, "_")
      ),
      width: 1600,
      height: 1000,
      scale: 1,
    },
  };

  return (
    <details
      className="molecule-ms2-spectrum-details"
      open={open}
      onToggle={(event) =>
        setOpen(event.currentTarget.open)
      }
    >
      <summary>
        <span>
          Spectres MS2 expérimental et de référence
        </span>

        <strong>
          {similarityScore !== null
            ? `Score ${similarityScore.toFixed(3)}`
            : "Score non calculé"}
        </strong>
      </summary>

      {open && (
        <div className="molecule-ms2-spectrum-content">
          <div className="molecule-ms2-spectrum-summary">
            <span>
              Pics appariés :
              {" "}
              <strong>
                {data.experimentalMatches.size}
              </strong>
              {" / "}
              {data.experimentalMzs.length}
              {" expérimentaux"}
            </span>

            <span>
              Référence :
              {" "}
              <strong>
                {data.referenceMzs.length} pics
              </strong>
            </span>

            <span>
              Énergie :
              {" "}
              <strong>
                {collisionEnergy === null ||
                collisionEnergy === undefined
                  ? "Non renseignée"
                  : String(collisionEnergy)}
              </strong>
            </span>

            <span>
              Tolérance :
              {" "}
              <strong>
                {toleranceLabel(
                  String(
                    toleranceMode ??
                    "absolute_da",
                  ),
                  toleranceDa,
                  tolerancePpm,
                  toleranceDaMin,
                )}
              </strong>
            </span>
          </div>

          <Suspense
            fallback={
              <div className="scientific-results-empty">
                Chargement du graphique MS2…
              </div>
            }
          >
            <Plot
              data={data.traces}
              layout={layout}
              config={config}
              useResizeHandler
              style={{
                width: "100%",
                height: "480px",
              }}
            />
          </Suspense>
        </div>
      )}
    </details>
  );
}
