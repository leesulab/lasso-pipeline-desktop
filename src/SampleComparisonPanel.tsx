import {
  BarChart3,
  FlaskConical,
} from "lucide-react";
import type {
  IdentificationResultSummary,
  PipelineTableFilter,
} from "./api";
import type { BackendStatus } from "./backend";
import {
  SampleJaccardHeatmap,
} from "./SampleJaccardHeatmap";

type SampleComparisonPanelProps = {
  backendStatus: BackendStatus;
  jobId: string;
  summary: IdentificationResultSummary | null;
  loading: boolean;
  unavailable: boolean;
  error: string | null;
  onShowFilteredFeatures: (
    filters: PipelineTableFilter[],
  ) => void;
};

function formatInteger(value: number): string {
  return value.toLocaleString("fr-FR");
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatScore(
  value: number | null,
): string {
  if (value === null) {
    return "Non disponible";
  }

  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(value);
}

export function SampleComparisonPanel({
  backendStatus,
  jobId,
  summary,
  loading,
  unavailable,
  error,
  onShowFilteredFeatures,
}: SampleComparisonPanelProps) {
  if (loading) {
    return (
      <div className="scientific-results-empty">
        Préparation de la comparaison…
      </div>
    );
  }

  if (error) {
    return (
      <div className="scientific-summary-error">
        <div>
          <strong>
            Impossible de préparer la comparaison
          </strong>
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (unavailable || !summary) {
    return (
      <div className="scientific-results-empty">
        La comparaison sera disponible après la
        production de features_complete.parquet.
      </div>
    );
  }

  if (summary.sampleStatistics.length < 2) {
    const sampleName =
      summary.sampleStatistics[0]?.sampleName;

    return (
      <div className="sample-comparison-unavailable">
        <div className="sample-comparison-unavailable-icon">
          <BarChart3 size={25} />
        </div>

        <div>
          <h4>Comparaison indisponible</h4>
          <p>
            Au moins deux échantillons sont nécessaires
            pour comparer les identifications, les niveaux
            de confiance et les similarités moléculaires.
          </p>

          {sampleName && (
            <small>
              Échantillon actuellement disponible :{" "}
              <strong>{sampleName}</strong>
            </small>
          )}
        </div>
      </div>
    );
  }

  const maximumFeatures = Math.max(
    1,
    ...summary.sampleStatistics.map(
      (sample) => sample.uniqueFeatureCount,
    ),
  );

  return (
    <div className="sample-comparison-panel">
      <header className="sample-comparison-header">
        <div>
          <h4>Comparaison multi-échantillons</h4>
          <p>
            Comparaison fondée sur les features uniques et
            les candidats d’identification de chaque
            échantillon.
          </p>
        </div>

        <span>
          {formatInteger(summary.sampleCount)} échantillons
        </span>
      </header>

      <div className="sample-comparison-cards">
        {summary.sampleStatistics.map((sample) => (
          <article key={sample.sampleName}>
            <header>
              <FlaskConical size={17} />
              <strong>{sample.sampleName}</strong>
            </header>

            <div className="sample-comparison-metrics">
              <div>
                <span>Features</span>
                <strong>
                  {formatInteger(
                    sample.uniqueFeatureCount,
                  )}
                </strong>
              </div>

              <div>
                <span>Identifiées</span>
                <strong>
                  {formatInteger(
                    sample.identifiedFeatureCount,
                  )}
                </strong>
              </div>

              <div>
                <span>Taux d’identification</span>
                <strong>
                  {formatPercent(
                    sample.featureIdentificationRate,
                  )}
                </strong>
              </div>

              <div>
                <span>Candidats</span>
                <strong>
                  {formatInteger(
                    sample.identifiedRowCount,
                  )}
                </strong>
              </div>

              <div>
                <span>Score médian</span>
                <strong>
                  {formatScore(
                    sample.medianGlobalScore,
                  )}
                </strong>
              </div>
            </div>

            <div className="sample-comparison-feature-bar">
              <div
                style={{
                  width: `${
                    (
                      sample.uniqueFeatureCount /
                      maximumFeatures
                    ) * 100
                  }%`,
                }}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column: "samples",
                    operator: "contains",
                    value: sample.sampleName,
                  },
                  {
                    column: "match_name",
                    operator: "not_empty",
                  },
                ])
              }
            >
              Explorer les identifications
            </button>
          </article>
        ))}
      </div>

      <SampleJaccardHeatmap
        backendStatus={backendStatus}
        jobId={jobId}
        sampleNames={summary.sampleStatistics.map(
          (sample) => sample.sampleName,
        )}
      />
    </div>
  );
}
