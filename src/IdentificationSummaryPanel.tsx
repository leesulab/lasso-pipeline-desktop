import {
  Atom,
  Database,
  FlaskConical,
  Gauge,
  Layers3,
  Microscope,
  Search,
  Target,
} from "lucide-react";
import type {
  IdentificationResultSummary,
  PipelineTableFilter,
} from "./api";
import "./IdentificationSummaryPanel.css";

type IdentificationSummaryPanelProps = {
  summary: IdentificationResultSummary;
  onShowFilteredFeatures: (
    filters: PipelineTableFilter[],
  ) => void;
};

function formatInteger(
  value: number,
): string {
  return value.toLocaleString("fr-FR");
}

function formatPercent(
  value: number,
): string {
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

export function IdentificationSummaryPanel({
  summary,
  onShowFilteredFeatures,
}: IdentificationSummaryPanelProps) {
  const metrics: Array<{
    label: string;
    value: string;
    detail: string;
    icon: typeof Layers3;
    filters: PipelineTableFilter[];
  }> = [
    {
      label: "Features uniques",
      value: formatInteger(
        summary.uniqueFeatureCount,
      ),
      detail: (
        `${formatInteger(summary.rowCount)} ` +
        "lignes candidates"
      ),
      icon: Layers3,
      filters: [],
    },
    {
      label: "Features identifiées",
      value: formatInteger(
        summary.identifiedFeatureCount,
      ),
      detail: formatPercent(
        summary.featureIdentificationRate,
      ),
      icon: Target,
      filters: [
        {
          column: "match_name",
          operator: "not_empty" as const,
        },
      ],
    },
    {
      label: "Candidats identifiés",
      value: formatInteger(
        summary.identifiedRowCount,
      ),
      detail: formatPercent(
        summary.identificationRate,
      ),
      icon: Microscope,
      filters: [
        {
          column: "match_name",
          operator: "not_empty" as const,
        },
      ],
    },
    {
      label: "Molécules distinctes",
      value: formatInteger(
        summary.distinctMoleculeCount,
      ),
      detail: "Noms de correspondance uniques",
      icon: FlaskConical,
      filters: [
        {
          column: "match_name",
          operator: "not_empty" as const,
        },
      ],
    },
    {
      label: "Score global médian",
      value: formatScore(
        summary.medianGlobalScore,
      ),
      detail: "Sur les scores renseignés",
      icon: Gauge,
      filters: [
        {
          column: "global_score",
          operator: "not_null" as const,
        },
      ],
    },
    {
      label: "Échantillons",
      value: formatInteger(
        summary.sampleCount,
      ),
      detail: "Déduits de la colonne samples",
      icon: Database,
      filters: [],
    },
  ];

  const maximumConfidenceFeatures =
    Math.max(
      1,
      ...summary.confidenceDistribution.map(
        (entry) => entry.featureCount,
      ),
    );

  const ms2StatusLabels: Record<string, string> = {
    above_threshold: "Comparaisons positives",
    below_threshold: "Sous le seuil",
    no_matched_peaks: "Aucun fragment apparié",
    not_compared: "Non comparées",
    not_available: "Aucune référence",
  };

  const maximumMs2StatusRows = Math.max(
    1,
    ...summary.ms2StatusDistribution.map(
      (entry) => entry.rowCount,
    ),
  );

  return (
    <div className="identification-summary">
      <div className="identification-summary-grid">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <button
              type="button"
              className={
                metric.filters.length > 0
                  ? (
                      "identification-metric " +
                      "is-clickable"
                    )
                  : "identification-metric"
              }
              key={metric.label}
              disabled={metric.filters.length === 0}
              title={
                metric.filters.length > 0
                  ? (
                      "Afficher les lignes correspondantes " +
                      "dans la table complète"
                    )
                  : undefined
              }
              onClick={() => {
                if (metric.filters.length > 0) {
                  onShowFilteredFeatures(
                    metric.filters,
                  );
                }
              }}
            >
              <div className="identification-metric-icon">
                <Icon size={19} />
              </div>

              <span>{metric.label}</span>
              <strong>{metric.value}</strong>
              <small>{metric.detail}</small>
            </button>
          );
        })}
      </div>
      {summary.ms2SummaryAvailable && (
        <article className="ms2-summary-panel">
          <header>
            <div>
              <h4>Synthèse des comparaisons MS2</h4>
              <p>
                Couverture, résultats et qualité des
                comparaisons spectrales.
              </p>
            </div>

            <span>
              {formatPercent(
                summary.ms2PositiveRate ?? 0,
              )}
              {" positives"}
            </span>
          </header>

          <div className="ms2-summary-metrics">
            <button
              type="button"
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column: "has_ms2_db",
                    operator: "eq",
                    value: 1,
                  },
                ])
              }
            >
              <Atom size={17} />
              <span>Références disponibles</span>
              <strong>
                {formatInteger(
                  summary.ms2DatabaseReferenceCount,
                )}
              </strong>
            </button>

            <button
              type="button"
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column:
                      "ms2_comparison_performed",
                    operator: "eq",
                    value: true,
                  },
                ])
              }
            >
              <Microscope size={17} />
              <span>Comparaisons exécutées</span>
              <strong>
                {formatInteger(
                  summary.ms2ComparisonCount,
                )}
              </strong>
            </button>

            <button
              type="button"
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column:
                      "ms2_comparison_status",
                    operator: "eq",
                    value: "above_threshold",
                  },
                ])
              }
            >
              <Target size={17} />
              <span>Comparaisons positives</span>
              <strong>
                {formatInteger(
                  summary.ms2PositiveCount,
                )}
              </strong>
            </button>

            <div>
              <Gauge size={17} />
              <span>Score médian</span>
              <strong>
                {formatScore(
                  summary.ms2MedianSimilarityScore,
                )}
              </strong>
            </div>

            <div>
              <Gauge size={17} />
              <span>Score maximal</span>
              <strong>
                {formatScore(
                  summary.ms2MaxSimilarityScore,
                )}
              </strong>
            </div>

            <div>
              <Layers3 size={17} />
              <span>Pics appariés médians</span>
              <strong>
                {summary.ms2MedianMatchedPeakCount ===
                null
                  ? "Non disponible"
                  : new Intl.NumberFormat("fr-FR", {
                      maximumFractionDigits: 1,
                    }).format(
                      summary
                        .ms2MedianMatchedPeakCount,
                    )}
              </strong>
            </div>
          </div>

          <div className="ms2-status-bars">
            {summary.ms2StatusDistribution.map(
              (entry) => (
                <button
                  type="button"
                  key={entry.status}
                  onClick={() =>
                    onShowFilteredFeatures([
                      {
                        column:
                          "ms2_comparison_status",
                        operator: "eq",
                        value: entry.status,
                      },
                    ])
                  }
                >
                  <span>
                    {ms2StatusLabels[entry.status] ??
                      entry.status}
                  </span>

                  <div>
                    <i
                      style={{
                        width: `${
                          (
                            entry.rowCount /
                            maximumMs2StatusRows
                          ) * 100
                        }%`,
                      }}
                    />
                  </div>

                  <strong>
                    {formatInteger(entry.rowCount)}
                  </strong>
                </button>
              ),
            )}
          </div>
        </article>
      )}
      <article className="confidence-summary">
        <header>
          <div>
            <h4>
              Répartition des niveaux de confiance
            </h4>
            <p>
              Nombre de features uniques par niveau.
            </p>
          </div>
        </header>

        {summary.confidenceDistribution.length === 0 ? (
          <div className="scientific-results-empty">
            Aucun niveau de confiance renseigné.
          </div>
        ) : (
          <div className="confidence-bars">
            {summary.confidenceDistribution.map(
              (entry) => (
                <div
                  className="confidence-level-group"
                  key={entry.confidenceLevel}
                >
                  <button
                    type="button"
                    className="confidence-row"
                    title={
                      "Afficher uniquement les résultats " +
                      `de niveau ${entry.confidenceLevel}`
                    }
                    onClick={() =>
                      onShowFilteredFeatures([
                        {
                          column: "confidence_level",
                          operator: "eq",
                          value:
                            entry.confidenceLevel,
                        },
                      ])
                    }
                  >
                    <span>
                      Niveau {entry.confidenceLevel}
                    </span>

                    <div className="confidence-track">
                      <div
                        className="confidence-value"
                        style={{
                          width: `${
                            (
                              entry.featureCount /
                              maximumConfidenceFeatures
                            ) * 100
                          }%`,
                        }}
                      />
                    </div>

                    <strong>
                      {formatInteger(
                        entry.featureCount,
                      )}{" "}
                      features
                    </strong>

                    <small>
                      {formatInteger(
                        entry.rowCount,
                      )}{" "}
                      candidat(s)
                    </small>
                  </button>

                  {entry.confidenceLevel === 2 &&
                    entry.sublevels.length > 0 && (
                    <div className="confidence-sublevels">
                      {entry.sublevels.map(
                        (sublevel) => (
                          <button
                            type="button"
                            className="confidence-sublevel-row"
                            key={
                              sublevel.confidenceSublevel
                            }
                            title={
                              "Afficher uniquement les résultats " +
                              `de niveau ${
                                sublevel.confidenceSublevel
                              }`
                            }
                            onClick={() =>
                              onShowFilteredFeatures([
                                {
                                  column:
                                    "confidence_sublevel",
                                  operator: "eq",
                                  value:
                                    sublevel.confidenceSublevel,
                                },
                              ])
                            }
                          >
                            <span>
                              Niveau {
                                sublevel.confidenceSublevel
                              }
                            </span>

                            <strong>
                              {formatInteger(
                                sublevel.featureCount,
                              )}{" "}
                              features
                            </strong>

                            <small>
                              {formatInteger(
                                sublevel.rowCount,
                              )}{" "}
                              candidat(s)
                            </small>
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        )}
      </article>

<div className="evidence-summary-grid">

  <article className="evidence-summary-panel">
    <header>
      <h4>Provenance des preuves RT</h4>
      <p>
        Origine des références de temps de rétention
        utilisées pour les candidats identifiés.
      </p>
    </header>

    {summary.rtSourceDistribution.length === 0 ? (
      <div className="scientific-results-empty">
        Provenance RT non disponible.
      </div>
    ) : (
      <div className="evidence-distribution-list">
        {summary.rtSourceDistribution.map((entry) => {
          const labels: Record<string, string> = {
            obs: "RT observé",
            pred: "RT prédit",
            none: "RT indisponible",
          };

          return (
            <button
              type="button"
              className="evidence-distribution-row"
              key={entry.source}
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column: "rt_source",
                    operator: "eq",
                    value: entry.source,
                  },
                  {
                    column: "match_name",
                    operator: "not_empty",
                  },
                ])
              }
            >
              <span>
                {labels[entry.source] ?? entry.source}
              </span>

              <strong>
                {formatInteger(entry.featureCount)}
                {" features"}
              </strong>

              <small>
                {formatInteger(entry.rowCount)}
                {" candidats"}
              </small>
            </button>
          );
        })}
      </div>
    )}
  </article>

  <article className="evidence-summary-panel">
    <header>
      <h4>Provenance des preuves CCS</h4>
      <p>
        Répartition des références expérimentales
        et prédites.
      </p>
    </header>

    {summary.ccsSourceDistribution.length === 0 ? (
      <div className="scientific-results-empty">
        Provenance CCS non disponible.
      </div>
    ) : (
      <div className="evidence-distribution-list">
        {summary.ccsSourceDistribution.map((entry) => {
          const labels: Record<string, string> = {
            exp: "CCS expérimental",
            pred: "CCS prédit",
            none: "CCS indisponible",
          };

          return (
            <button
              type="button"
              className="evidence-distribution-row"
              key={entry.source}
              onClick={() =>
                onShowFilteredFeatures([
                  {
                    column: "ccs_source",
                    operator: "eq",
                    value: entry.source,
                  },
                  {
                    column: "match_name",
                    operator: "not_empty",
                  },
                ])
              }
            >
              <span>
                {labels[entry.source] ?? entry.source}
              </span>

              <strong>
                {formatInteger(entry.featureCount)}
                {" features"}
              </strong>

              <small>
                {formatInteger(entry.rowCount)}
                {" candidats"}
              </small>
            </button>
          );
        })}
      </div>
    )}
  </article>

  <article className="evidence-summary-panel">
    <header>
      <h4>Contribution du MS2</h4>
      <p>
        Utilisation du score spectral pour
        l'attribution des niveaux de confiance.
      </p>
    </header>

    {summary.ms2ConfidenceDistribution.length === 0 ? (
      <div className="scientific-results-empty">
        Contribution MS2 non disponible.
      </div>
    ) : (
      <div className="evidence-distribution-list">
        {summary.ms2ConfidenceDistribution.map((entry) => {
          const labels: Record<string, string> = {
            contributive: "MS2 contributif",
            informative: "MS2 informatif",
            not_compared: "MS2 non comparé",
          };

          const filters: PipelineTableFilter[] =
            entry.status === "contributive"
              ? [
                  {
                    column: "ms2_comparison_performed",
                    operator: "eq",
                    value: true,
                  },
                  {
                    column:
                      "ms2_score_applied_to_confidence",
                    operator: "eq",
                    value: true,
                  },
                ]
              : entry.status === "informative"
                ? [
                    {
                      column: "ms2_comparison_performed",
                      operator: "eq",
                      value: true,
                    },
                    {
                      column:
                        "ms2_score_applied_to_confidence",
                      operator: "eq",
                      value: false,
                    },
                  ]
                : [
		    {
		      column: "ms2_comparison_performed",
		      operator: "not_true",
		    },
		];

          const content = (
            <>
              <span>
                {labels[entry.status] ?? entry.status}
              </span>

              <strong>
                {formatInteger(entry.featureCount)}
                {" features"}
              </strong>

              <small>
                {formatInteger(entry.rowCount)}
                {" candidats"}
              </small>
            </>
          );

          return filters.length > 0 ? (
            <button
              type="button"
              className="evidence-distribution-row"
              key={entry.status}
              onClick={() =>
                onShowFilteredFeatures([
                  ...filters,
                  {
                    column: "match_name",
                    operator: "not_empty",
                  },
                ])
              }
            >
              {content}
            </button>
          ) : (
            <div
              className="evidence-distribution-row is-static"
              key={entry.status}
            >
              {content}
            </div>
          );
        })}
      </div>
    )}
  </article>

</div>

<article className="sample-summary">
        <header>
          <div>
            <h4>Indicateurs par échantillon</h4>
            <p>
              Features uniques, identifications et score
              médian pour chaque échantillon.
            </p>
          </div>
        </header>

        {summary.sampleStatistics.length === 0 ? (
          <div className="scientific-results-empty">
            Aucune statistique par échantillon.
          </div>
        ) : (
          <div className="sample-summary-scroll">
            <table>
              <thead>
                <tr>
                  <th>Échantillon</th>
                  <th>Features</th>
                  <th>Identifiées</th>
                  <th>Taux</th>
                  <th>Candidats</th>
                  <th>Score médian</th>
                  <th aria-label="Actions">
                    Exploration
                  </th>
                </tr>
              </thead>

              <tbody>
                {summary.sampleStatistics.map(
                  (sample) => (
                    <tr key={sample.sampleName}>
                      <td>{sample.sampleName}</td>
                      <td>
                        {formatInteger(
                          sample.uniqueFeatureCount,
                        )}
                      </td>
                      <td>
                        {formatInteger(
                          sample.identifiedFeatureCount,
                        )}
                      </td>
                      <td>
                        {formatPercent(
                          sample.featureIdentificationRate,
                        )}
                      </td>
                      <td>
                        {formatInteger(
                          sample.identifiedRowCount,
                        )}
                      </td>
                      <td>
                        {formatScore(
                          sample.medianGlobalScore,
                        )}
                      </td>

                      <td>
                        <button
                          type="button"
                          className="sample-summary-explore"
                          title={
                            "Explorer les molécules " +
                            `identifiées de ${sample.sampleName}`
                          }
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
                          <Search size={14} />
                          Explorer
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
}
