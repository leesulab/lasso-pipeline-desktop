import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  Config,
  Data,
  Layout,
} from "plotly.js";
import {
  fetchSampleJaccard,
  type SampleJaccardResult,
} from "./api";
import type { BackendStatus } from "./backend";

const Plot = lazy(
  () => import("react-plotly.js"),
);

type SampleJaccardHeatmapProps = {
  backendStatus: BackendStatus;
  jobId: string;
  sampleNames: string[];
};

const confidenceLabels: Record<number, string> = {
  1: "Niveau 1",
  2: "Niveau 2",
  3: "Niveau 3",
  4: "Niveau 4",
  5: "Niveau 5",
};

export function SampleJaccardHeatmap({
  backendStatus,
  jobId,
  sampleNames,
}: SampleJaccardHeatmapProps) {
  const [selectedLevels, setSelectedLevels] =
    useState<number[]>([1, 2, 3]);

  const [selectedSamples, setSelectedSamples] =
    useState<string[]>(sampleNames);

  const [result, setResult] =
    useState<SampleJaccardResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    setSelectedSamples((current) => {
      const retained = current.filter(
        (sample) => sampleNames.includes(sample),
      );

      return retained.length >= 2
        ? retained
        : sampleNames;
    });
  }, [sampleNames]);

  useEffect(() => {
    if (
      !backendStatus.running ||
      !jobId ||
      selectedLevels.length === 0 ||
      selectedSamples.length < 2
    ) {
      setResult(null);
      return;
    }

    let cancelled = false;

    async function loadMatrix() {
      setLoading(true);
      setError(null);

      try {
        const loaded = await fetchSampleJaccard(
          backendStatus,
          jobId,
          selectedLevels,
          selectedSamples,
        );

        if (!cancelled) {
          setResult(loaded);
        }
      } catch (loadError) {
        if (!cancelled) {
          setResult(null);
          setError(String(loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMatrix();

    return () => {
      cancelled = true;
    };
  }, [
    backendStatus,
    jobId,
    selectedLevels,
    selectedSamples,
  ]);

  const trace = useMemo<Data[]>(() => {
    if (!result) {
      return [];
    }

    const customData = result.matrix.map(
      (row, leftIndex) =>
        row.map((_, rightIndex) => [
          result.intersectionCounts[
            leftIndex
          ][rightIndex],
          result.unionCounts[
            leftIndex
          ][rightIndex],
          result.moleculeCounts[
            result.samples[leftIndex]
          ] ?? 0,
          result.moleculeCounts[
            result.samples[rightIndex]
          ] ?? 0,
        ]),
    );

    return [
      {
        type: "heatmap",
        x: result.samples,
        y: result.samples,
        z: result.matrix,
        zmin: 0,
        zmax: 1,
        colorscale: "Viridis",
        /*
         * Plotly accepte une valeur customdata composée pour
         * chaque cellule de heatmap. Les types publiés ne
         * modélisent pas ce tableau tridimensionnel.
         */
        customdata: customData as never,
        text: result.matrix.map((row) =>
          row.map((value) => value.toFixed(3)),
        ),
        texttemplate: "%{text}",
        hovertemplate: [
          "<b>%{y} ↔ %{x}</b>",
          "Jaccard : %{z:.3f}",
          "Molécules communes : %{customdata[0]}",
          "Union : %{customdata[1]}",
          "Molécules dans %{y} : %{customdata[2]}",
          "Molécules dans %{x} : %{customdata[3]}",
          "<extra></extra>",
        ].join("<br>"),
        colorbar: {
          title: {
            text: "Jaccard",
          },
        },
      },
    ];
  }, [result]);

  const layout = useMemo<Partial<Layout>>(
    () => ({
      autosize: true,
      height: Math.max(
        520,
        selectedSamples.length * 52 + 180,
      ),
      margin: {
        l: 150,
        r: 90,
        t: 55,
        b: 145,
      },
      paper_bgcolor: "#ffffff",
      plot_bgcolor: "#ffffff",
      xaxis: {
        side: "bottom",
        tickangle: -35,
        automargin: true,
      },
      yaxis: {
        autorange: "reversed",
        automargin: true,
      },
      hovermode: "closest",
    }),
    [selectedSamples.length],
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
      ],
      toImageButtonOptions: {
        format: "png",
        filename: "matrice_jaccard",
        width: 1600,
        height: 1200,
        scale: 1,
      },
    }),
    [],
  );

  function toggleLevel(level: number) {
    setSelectedLevels((current) =>
      current.includes(level)
        ? current.filter((value) => value !== level)
        : [...current, level].sort(),
    );
  }

  function toggleSample(sampleName: string) {
    setSelectedSamples((current) =>
      current.includes(sampleName)
        ? current.filter(
            (value) => value !== sampleName,
          )
        : [...current, sampleName],
    );
  }

  if (sampleNames.length < 2) {
    return null;
  }

  return (
    <section className="sample-jaccard-panel">
      <header>
        <div>
          <h4>Similarité moléculaire de Jaccard</h4>
          <p>
            Chaque échantillon est représenté par ses noms
            de molécules identifiées uniques. Les adduits
            multiples ne sont comptés qu’une fois.
          </p>
        </div>
      </header>

      <div className="sample-jaccard-controls">
        <fieldset>
          <legend>Niveaux de confiance</legend>

          <div>
            {[1, 2, 3, 4, 5].map((level) => (
              <label key={level}>
                <input
                  type="checkbox"
                  checked={selectedLevels.includes(level)}
                  onChange={() => toggleLevel(level)}
                />
                {confidenceLabels[level]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Échantillons comparés</legend>

          <div>
            {sampleNames.map((sampleName) => (
              <label key={sampleName}>
                <input
                  type="checkbox"
                  checked={
                    selectedSamples.includes(sampleName)
                  }
                  onChange={() =>
                    toggleSample(sampleName)
                  }
                />
                {sampleName}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {selectedLevels.length === 0 && (
        <div className="scientific-results-empty">
          Sélectionnez au moins un niveau de confiance.
        </div>
      )}

      {selectedSamples.length < 2 && (
        <div className="scientific-results-empty">
          Sélectionnez au moins deux échantillons.
        </div>
      )}

      {loading && (
        <div className="scientific-results-empty">
          Calcul de la matrice de Jaccard…
        </div>
      )}

      {error && (
        <div className="scientific-summary-error">
          <div>
            <strong>
              Impossible de calculer la similarité
            </strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      {!loading && !error && result && (
        <>
          <div className="sample-jaccard-counts">
            {result.samples.map((sample) => (
              <span key={sample}>
                <strong>
                  {result.moleculeCounts[
                    sample
                  ].toLocaleString("fr-FR")}
                </strong>
                {" "}
                molécule(s) · {sample}
              </span>
            ))}
          </div>

          <div className="sample-jaccard-chart">
            <Suspense
              fallback={
                <div className="scientific-results-empty">
                  Chargement de la heatmap…
                </div>
              }
            >
              <Plot
                data={trace}
                layout={layout}
                config={config}
                useResizeHandler
                style={{
                  width: "100%",
                  height: `${layout.height}px`,
                }}
              />
            </Suspense>
          </div>
        </>
      )}
    </section>
  );
}
