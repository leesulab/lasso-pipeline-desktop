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
  experimentalIntensities: PipelineTableCell | undefined;
  referenceMz: PipelineTableCell | undefined;
  referenceIntensities: PipelineTableCell | undefined;
  matchedExperimentalIndices: PipelineTableCell | undefined;
  matchedReferenceIndices: PipelineTableCell | undefined;
  massErrorsDa: PipelineTableCell | undefined;
  massErrorsPpm: PipelineTableCell | undefined;
  similarityScore: number | null;
  collisionEnergy: PipelineTableCell | undefined;
  toleranceMode: PipelineTableCell | undefined;
  toleranceDa: number | null;
  tolerancePpm: number | null;
  toleranceDaMin: number | null;
};

type MatchedPair = {
  experimentalIndex: number;
  referenceIndex: number;
  experimentalMz: number;
  referenceMz: number;
  experimentalIntensity: number;
  referenceIntensity: number;
  errorDa?: number;
  errorPpm?: number;
};

type CsvCell = string | number | undefined;

function parseNumberArray(
  value: PipelineTableCell | undefined,
): number[] {
  if (Array.isArray(value)) {
    return value.map(Number).filter(Number.isFinite);
  }

  if (value === null || value === undefined) {
    return [];
  }

  const text = String(value).trim();
  if (
    !text ||
    text === "[]" ||
    ["null", "none", "nan"].includes(text.toLowerCase())
  ) {
    return [];
  }

  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return parsed.map(Number).filter(Number.isFinite);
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

function normalizePercent(values: number[]): number[] {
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

function pairCoordinates(pairs: MatchedPair[]): {
  x: Array<number | null>;
  y: Array<number | null>;
} {
  const x: Array<number | null> = [];
  const y: Array<number | null> = [];

  pairs.forEach((pair) => {
    x.push(
      pair.experimentalMz,
      pair.referenceMz,
      null,
    );
    y.push(
      pair.experimentalIntensity,
      -pair.referenceIntensity,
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

function medianAbsolute(values: number[]): number | null {
  const finite = values
    .filter(Number.isFinite)
    .map(Math.abs)
    .sort((left, right) => left - right);

  if (finite.length === 0) {
    return null;
  }

  const middle = Math.floor(finite.length / 2);
  return finite.length % 2 === 0
    ? (finite[middle - 1] + finite[middle]) / 2
    : finite[middle];
}

function signedNumber(
  value: number | undefined,
  digits: number,
): string {
  if (
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "Non disponible";
  }

  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: "always",
  }).format(value);
}

function csvEscape(value: string | number | undefined): string {
  if (value === undefined) {
    return "";
  }
  const text = String(value);
  return /[";,\n]/.test(text)
    ? `"${text.replace(/"/g, '""')}"`
    : text;
}

function safeFilename(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "") || "molecule";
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
    const experimentalMzs = parseNumberArray(experimentalMz);
    const experimentalValues = normalizePercent(
      parseNumberArray(experimentalIntensities),
    );
    const referenceMzs = parseNumberArray(referenceMz);
    const referenceValues = normalizePercent(
      parseNumberArray(referenceIntensities),
    );
    const experimentalIndices = parseNumberArray(
      matchedExperimentalIndices,
    ).map(Math.trunc);
    const referenceIndices = parseNumberArray(
      matchedReferenceIndices,
    ).map(Math.trunc);
    const errorsDa = parseNumberArray(massErrorsDa);
    const errorsPpm = parseNumberArray(massErrorsPpm);

    const pairCount = Math.min(
      experimentalIndices.length,
      referenceIndices.length,
    );

    const pairs: MatchedPair[] = [];
    for (let position = 0; position < pairCount; position += 1) {
      const experimentalIndex = experimentalIndices[position];
      const referenceIndex = referenceIndices[position];
      const experimentalPeakMz = experimentalMzs[experimentalIndex];
      const referencePeakMz = referenceMzs[referenceIndex];

      if (
        experimentalPeakMz === undefined ||
        referencePeakMz === undefined
      ) {
        continue;
      }

      pairs.push({
        experimentalIndex,
        referenceIndex,
        experimentalMz: experimentalPeakMz,
        referenceMz: referencePeakMz,
        experimentalIntensity:
          experimentalValues[experimentalIndex] ?? 0,
        referenceIntensity:
          referenceValues[referenceIndex] ?? 0,
        errorDa: errorsDa[position],
        errorPpm: errorsPpm[position],
      });
    }

    const experimentalMatches = new Set(
      pairs.map((pair) => pair.experimentalIndex),
    );
    const referenceMatches = new Set(
      pairs.map((pair) => pair.referenceIndex),
    );

    const experimentalPeaks = experimentalMzs.map((mz, index) => ({
      mz,
      intensity: experimentalValues[index] ?? 0,
      originalIndex: index,
    }));
    const referencePeaks = referenceMzs.map((mz, index) => ({
      mz,
      intensity: referenceValues[index] ?? 0,
      originalIndex: index,
    }));

    const matchedExperimental = experimentalPeaks.filter((peak) =>
      experimentalMatches.has(peak.originalIndex),
    );
    const unmatchedExperimental = experimentalPeaks.filter((peak) =>
      !experimentalMatches.has(peak.originalIndex),
    );
    const matchedReference = referencePeaks.filter((peak) =>
      referenceMatches.has(peak.originalIndex),
    );
    const unmatchedReference = referencePeaks.filter((peak) =>
      !referenceMatches.has(peak.originalIndex),
    );

    const matchedExperimentalCoordinates = stemCoordinates(
      matchedExperimental.map((peak) => peak.mz),
      matchedExperimental.map((peak) => peak.intensity),
      1,
    );
    const unmatchedExperimentalCoordinates = stemCoordinates(
      unmatchedExperimental.map((peak) => peak.mz),
      unmatchedExperimental.map((peak) => peak.intensity),
      1,
    );
    const matchedReferenceCoordinates = stemCoordinates(
      matchedReference.map((peak) => peak.mz),
      matchedReference.map((peak) => peak.intensity),
      -1,
    );
    const unmatchedReferenceCoordinates = stemCoordinates(
      unmatchedReference.map((peak) => peak.mz),
      unmatchedReference.map((peak) => peak.intensity),
      -1,
    );
    const connections = pairCoordinates(pairs);

    const pairByExperimentalIndex = new Map(
      pairs.map((pair) => [pair.experimentalIndex, pair]),
    );
    const pairByReferenceIndex = new Map(
      pairs.map((pair) => [pair.referenceIndex, pair]),
    );

    const experimentalHover = matchedExperimental.map((peak) => {
      const pair = pairByExperimentalIndex.get(peak.originalIndex);
      return [
        "Expérimental apparié",
        `m/z : ${peak.mz.toFixed(5)}`,
        `Intensité : ${peak.intensity.toFixed(1)} %`,
        pair ? `Référence : ${pair.referenceMz.toFixed(5)}` : null,
        pair?.errorDa !== undefined
          ? `Erreur : ${pair.errorDa.toFixed(5)} Da`
          : null,
        pair?.errorPpm !== undefined
          ? `Erreur : ${pair.errorPpm.toFixed(2)} ppm`
          : null,
      ].filter(Boolean).join("<br>");
    });

    const referenceHover = matchedReference.map((peak) => {
      const pair = pairByReferenceIndex.get(peak.originalIndex);
      return [
        "Référence appariée",
        `m/z : ${peak.mz.toFixed(5)}`,
        `Intensité : ${peak.intensity.toFixed(1)} %`,
        pair ? `Expérimental : ${pair.experimentalMz.toFixed(5)}` : null,
        pair?.errorDa !== undefined
          ? `Erreur exp. - réf. : ${pair.errorDa.toFixed(5)} Da`
          : null,
        pair?.errorPpm !== undefined
          ? `Erreur exp. - réf. : ${pair.errorPpm.toFixed(2)} ppm`
          : null,
      ].filter(Boolean).join("<br>");
    });

    const traces: Data[] = [
      {
        type: "scatter",
        mode: "lines",
        name: "Paires appariées",
        x: connections.x,
        y: connections.y,
        line: {
          color: "rgba(15, 118, 110, 0.30)",
          width: 1,
          dash: "dot",
        },
        hoverinfo: "skip",
        showlegend: false,
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Expérimental apparié",
        x: matchedExperimentalCoordinates.x,
        y: matchedExperimentalCoordinates.y,
        line: { color: "#0f766e", width: 3 },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "markers",
        name: "Détails expérimentaux appariés",
        showlegend: false,
        x: matchedExperimental.map((peak) => peak.mz),
        y: matchedExperimental.map((peak) => peak.intensity),
        marker: { color: "#0f766e", size: 7 },
        text: experimentalHover,
        hovertemplate: "%{text}<extra></extra>",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Expérimental non apparié",
        x: unmatchedExperimentalCoordinates.x,
        y: unmatchedExperimentalCoordinates.y,
        line: { color: "#d97706", width: 2 },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Référence appariée",
        x: matchedReferenceCoordinates.x,
        y: matchedReferenceCoordinates.y,
        line: { color: "#0f766e", width: 3 },
        hoverinfo: "skip",
      },
      {
        type: "scatter",
        mode: "markers",
        name: "Détails référence appariée",
        showlegend: false,
        x: matchedReference.map((peak) => peak.mz),
        y: matchedReference.map((peak) => -peak.intensity),
        marker: { color: "#0f766e", size: 7 },
        text: referenceHover,
        hovertemplate: "%{text}<extra></extra>",
      },
      {
        type: "scatter",
        mode: "lines",
        name: "Référence non appariée",
        x: unmatchedReferenceCoordinates.x,
        y: unmatchedReferenceCoordinates.y,
        line: { color: "#64748b", width: 2 },
        hoverinfo: "skip",
      },
    ];

    return {
      experimentalMzs,
      experimentalValues,
      referenceMzs,
      referenceValues,
      pairs,
      medianAbsolutePpm: medianAbsolute(errorsPpm),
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

  function exportComparisonCsv() {
    const pairByExperimentalIndex = new Map(
      data.pairs.map((pair) => [pair.experimentalIndex, pair]),
    );
    const pairByReferenceIndex = new Map(
      data.pairs.map((pair) => [pair.referenceIndex, pair]),
    );

  const rows: CsvCell[][] = [
      [
        "spectrum",
        "index",
        "mz",
        "relative_intensity_percent",
        "matched",
        "paired_index",
        "paired_mz",
        "mass_error_da",
        "mass_error_ppm",
      ],
    ];

    data.experimentalMzs.forEach((mz, index) => {
      const pair = pairByExperimentalIndex.get(index);
      rows.push([
        "experimental",
        index,
        mz,
        data.experimentalValues[index] ?? 0,
        pair ? "true" : "false",
        pair?.referenceIndex,
        pair?.referenceMz,
        pair?.errorDa,
        pair?.errorPpm,
      ]);
    });

    data.referenceMzs.forEach((mz, index) => {
      const pair = pairByReferenceIndex.get(index);
      rows.push([
        "reference",
        index,
        mz,
        data.referenceValues[index] ?? 0,
        pair ? "true" : "false",
        pair?.experimentalIndex,
        pair?.experimentalMz,
        pair?.errorDa,
        pair?.errorPpm,
      ]);
    });

    const csv = rows
      .map((row) => row.map(csvEscape).join(";"))
      .join("\n");
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `comparaison_ms2_${safeFilename(moleculeName)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  if (
    data.experimentalMzs.length === 0 ||
    data.referenceMzs.length === 0
  ) {
    return null;
  }

  const layout: Partial<Layout> = {
    autosize: true,
    height: 480,
    margin: { l: 70, r: 30, t: 35, b: 70 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    hovermode: "closest",
    xaxis: {
      title: { text: "m/z des fragments" },
      automargin: true,
    },
    yaxis: {
      title: { text: "Intensité relative (%)" },
      range: [-110, 110],
      tickvals: [-100, -50, 0, 50, 100],
      ticktext: ["100", "50", "0", "50", "100"],
      zeroline: true,
      zerolinecolor: "#334155",
      zerolinewidth: 1,
      automargin: true,
    },
    legend: { orientation: "h", x: 0, y: 1.13 },
  };

  const config: Partial<Config> = {
    responsive: true,
    displaylogo: false,
    scrollZoom: true,
    doubleClick: "reset",
    modeBarButtonsToRemove: ["select2d", "lasso2d"],
    toImageButtonOptions: {
      format: "png",
      filename: `spectre_ms2_${safeFilename(moleculeName)}`,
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
        <span>Spectres MS2 expérimental et de référence</span>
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
              Pics appariés : <strong>{data.pairs.length}</strong>
              {" / "}{data.experimentalMzs.length}{" expérimentaux"}
            </span>
            <span>
              Référence : <strong>{data.referenceMzs.length} pics</strong>
            </span>
            <span>
              Énergie :{" "}
              <strong>
                {collisionEnergy === null || collisionEnergy === undefined
                  ? "Non renseignée"
                  : String(collisionEnergy)}
              </strong>
            </span>
            <span>
              Tolérance :{" "}
              <strong>
                {toleranceLabel(
                  String(toleranceMode ?? "absolute_da"),
                  toleranceDa,
                  tolerancePpm,
                  toleranceDaMin,
                )}
              </strong>
            </span>
            <span>
              Erreur absolue médiane :{" "}
              <strong>
                {data.medianAbsolutePpm !== null
                  ? `${data.medianAbsolutePpm.toFixed(2)} ppm`
                  : "Non disponible"}
              </strong>
            </span>
            <button
              type="button"
              className="molecule-ms2-csv-button"
              onClick={exportComparisonCsv}
            >
              Exporter CSV
            </button>
          </div>

          {data.pairs.length === 0 && (
            <div className="molecule-ms2-no-match">
              Le spectre de référence est disponible, mais aucun fragment
              n’est apparié dans la tolérance sélectionnée.
            </div>
          )}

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
              style={{ width: "100%", height: "480px" }}
            />
          </Suspense>
                  {data.pairs.length > 0 && (
            <div className="molecule-ms2-pair-table">
              <header>
                <div>
                  <strong>
                    Fragments appariés
                  </strong>

                  <span>
                    Appariement univoque retenu pour
                    le calcul du score cosinus
                  </span>
                </div>

                <span>
                  {data.pairs.length} paire(s)
                </span>
              </header>

              <div className="molecule-ms2-pair-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Pic</th>
                      <th>m/z expérimental</th>
                      <th>m/z référence</th>
                      <th>Erreur Da</th>
                      <th>Erreur ppm</th>
                      <th>Intensité exp.</th>
                      <th>Intensité réf.</th>
                    </tr>
                  </thead>

                  <tbody>
                    {data.pairs
                      .slice()
                      .sort(
                        (left, right) =>
                          Math.abs(
                            left.errorPpm ??
                            Number.POSITIVE_INFINITY,
                          )
                          -
                          Math.abs(
                            right.errorPpm ??
                            Number.POSITIVE_INFINITY,
                          ),
                      )
                      .map((pair, index) => (
                        <tr
                          key={
                            `${pair.experimentalIndex}-`
                            + `${pair.referenceIndex}`
                          }
                        >
                          <td>{index + 1}</td>

                          <td>
                            {pair.experimentalMz.toFixed(5)}
                          </td>

                          <td>
                            {pair.referenceMz.toFixed(5)}
                          </td>

                          <td
                            className={
                              pair.errorDa === undefined
                                ? ""
                                : pair.errorDa >= 0
                                  ? "is-positive"
                                  : "is-negative"
                            }
                          >
                            {signedNumber(
                              pair.errorDa,
                              5,
                            )}
                          </td>

                          <td
                            className={
                              pair.errorPpm === undefined
                                ? ""
                                : pair.errorPpm >= 0
                                  ? "is-positive"
                                  : "is-negative"
                            }
                          >
                            {signedNumber(
                              pair.errorPpm,
                              2,
                            )}
                          </td>

                          <td>
                            {pair.experimentalIntensity
                              .toFixed(1)}
                            {" %"}
                          </td>

                          <td>
                            {pair.referenceIntensity
                              .toFixed(1)}
                            {" %"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
