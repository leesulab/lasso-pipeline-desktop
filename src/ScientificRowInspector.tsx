import {
  Check,
  Clipboard,
  ExternalLink,
  X,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  PipelineTableCell,
  PipelineTableColumn,
} from "./api";
import {
  MS2MirrorSpectrum,
} from "./MS2MirrorSpectrum";

type ScientificRowInspectorProps = {
  columns: PipelineTableColumn[];
  row: Record<string, PipelineTableCell>;
  rowNumber: number;
  onClose: () => void;
};

type ScientificFieldProps = {
  label: string;
  value: PipelineTableCell;
  unit?: string;
  digits?: number;
};

function formatValue(
  value: PipelineTableCell | undefined,
): string {
  if (!hasValue(value)) {
    return "Non disponible";
  }

  return String(value);
}

function formatScientificValue(
  value: PipelineTableCell,
  unit?: string,
  digits = 3,
): string {
  if (
    value === null ||
    value === "" ||
    value === "None" ||
    value === "nan"
  ) {
    return "Non disponible";
  }

  const numericValue =
    typeof value === "number"
      ? value
      : Number(value);

  if (!Number.isFinite(numericValue)) {
    return String(value);
  }

  const formatted =
    Math.abs(numericValue) >= 1_000_000 ||
    (
      Math.abs(numericValue) > 0 &&
      Math.abs(numericValue) < 0.001
    )
      ? numericValue.toExponential(digits)
      : new Intl.NumberFormat("fr-FR", {
          maximumFractionDigits: digits,
        }).format(numericValue);

  return unit
    ? `${formatted} ${unit}`
    : formatted;
}

function hasValue(
  value: PipelineTableCell | undefined,
): boolean {
  if (
    value === null ||
    value === undefined
  ) {
    return false;
  }

  const text = String(value).trim();
  const normalized = text.toLowerCase();

  return (
    text !== "" &&
    normalized !== "none" &&
    normalized !== "nan" &&
    normalized !== "undefined" &&
    normalized !== "null" &&
    text !== "[]"
  );
}

function isTruthy(
  value: PipelineTableCell,
): boolean {
  if (value === true || value === 1) {
    return true;
  }

  if (typeof value !== "string") {
    return false;
  }

  return ["true", "1", "yes", "oui"].includes(
    value.trim().toLowerCase(),
  );
}

function numericValue(
  value: PipelineTableCell | undefined,
): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numeric =
    typeof value === "number"
      ? value
      : Number(value);

  return Number.isFinite(numeric)
    ? numeric
    : null;
}

function hasNonEmptyArrayValue(
  value: PipelineTableCell | undefined,
): boolean {
  if (
    value === null ||
    value === undefined
  ) {
    return false;
  }

  const text = String(value).trim();

  return ![
    "",
    "[]",
    "array([], dtype=object)",
    "none",
    "null",
    "nan",
    "undefined",
  ].includes(text.toLowerCase());
}

function confidenceLabel(
  value: PipelineTableCell,
): string {
  const level = Number(value);

  const labels: Record<number, string> = {
    1: "Niveau 1 · Confirmé",
    2: "Niveau 2 · Très probable",
    3: "Niveau 3 · Probable",
    4: "Niveau 4 · Exploratoire",
    5: "Niveau 5 · Incertain",
  };

  return (
    labels[level] ??
    (
      hasValue(value)
        ? `Niveau ${String(value)}`
        : "Non renseigné"
    )
  );
}

function confidenceClass(
  value: PipelineTableCell,
): string {
  const level = Number(value);

  return Number.isInteger(level)
    ? `confidence-level-${level}`
    : "confidence-level-unknown";
}

function rowAsJson(
  columns: PipelineTableColumn[],
  row: Record<string, PipelineTableCell>,
): string {
  const orderedRow = Object.fromEntries(
    columns.map((column) => [
      column.name,
      row[column.name] ?? null,
    ]),
  );

  return JSON.stringify(
    orderedRow,
    null,
    2,
  );
}

function ScientificField({
  label,
  value,
  unit,
  digits,
}: ScientificFieldProps) {
  return (
    <div className="molecule-scientific-field">
      <span>{label}</span>
      <strong>
        {digits !== undefined || unit
          ? formatScientificValue(
              value,
              unit,
              digits,
            )
          : formatValue(value)}
      </strong>
    </div>
  );
}

export function ScientificRowInspector({
  columns,
  row,
  rowNumber,
  onClose,
}: ScientificRowInspectorProps) {
  const [copied, setCopied] =
    useState(false);

  const json = useMemo(
    () => rowAsJson(columns, row),
    [columns, row],
  );

  const moleculeName =
    hasValue(row.match_name)
      ? String(row.match_name)
      : "Feature non identifiée";

  const featureIdentifier =
    row.feature_id ??
    row.feature_idx ??
    rowNumber;

  const confidenceLevel =
  row.confidence_level ?? null;

  const confidenceSublevel =
    hasValue(row.confidence_sublevel)
      ? String(row.confidence_sublevel)
      : null;

  const mzErrorPpm =
    numericValue(row.mz_error_ppm);

  const rtErrorMin =
    numericValue(row.rt_error_min);

  const ccsErrorPercent =
    numericValue(row.ccs_error_percent);

  const hasObservedRt =
    numericValue(row.match_rt_obs) !== null;

  const hasPredictedRt =
    numericValue(row.match_rt_pred) !== null;

  const hasExperimentalCcs =
    numericValue(row.match_ccs_exp) !== null;

  const hasPredictedCcs =
    numericValue(row.match_ccs_pred) !== null;
    
  const pubChemUrl = hasValue(row.match_name)
    ? (
        "https://pubchem.ncbi.nlm.nih.gov/#query=" +
        encodeURIComponent(String(row.match_name))
      )
    : null;

  const hasMs2DatabaseReference =
    isTruthy(row.has_ms2_db);

  const ms2SimilarityScore =
    numericValue(row.ms2_similarity_score);

  const ms2ReferenceMz =
    row.ms2_reference_peaks_mz;

  const ms2ReferenceIntensities =
    row.ms2_reference_peaks_intensities;

  const ms2MatchedExperimentalIndices =
    row.ms2_matched_experimental_indices;

  const ms2MatchedReferenceIndices =
    row.ms2_matched_reference_indices;

  const ms2MatchedMassErrorsDa =
    row.ms2_matched_mass_errors_da;

  const ms2MatchedMassErrorsPpm =
    row.ms2_matched_mass_errors_ppm;

  const ms2ReferenceCollisionEnergy =
    row.ms2_reference_collision_energy;

  const ms2SimilarityToleranceMode =
    row.ms2_similarity_tolerance_mode;

  const ms2SimilarityToleranceDa =
    numericValue(
      row.ms2_similarity_tolerance_da,
    );

  const ms2SimilarityTolerancePpm =
    numericValue(
      row.ms2_similarity_tolerance_ppm,
    );

  const ms2SimilarityToleranceDaMin =
    numericValue(
      row.ms2_similarity_tolerance_da_min,
    );

  const hasMs2ReferenceSpectrum =
    hasNonEmptyArrayValue(ms2ReferenceMz) &&
    hasNonEmptyArrayValue(
      ms2ReferenceIntensities,
    );

  /*
   * Les nouvelles sorties utilisent les noms canoniques sans
   * suffixe. Les variantes _x/_y restent prises en charge pour
   * permettre l’ouverture d’anciens jobs.
   */
  const experimentalMs2Mz =
    row.peaks_mz_ms2 ??
    row.peaks_mz_ms2_x ??
    row.peaks_mz_ms2_y;

  const experimentalMs2Intensities =
    row.peaks_intensities_ms2 ??
    row.peaks_intensities_ms2_x ??
    row.peaks_intensities_ms2_y;

  const hasObservedMs2Spectrum =
    hasNonEmptyArrayValue(experimentalMs2Mz) &&
    hasNonEmptyArrayValue(
      experimentalMs2Intensities,
    );

  const ms2MatchedPeakCount =
    numericValue(row.ms2_matched_peak_count);

  const ms2ScoreThreshold =
    numericValue(
      row.ms2_score_threshold_used,
    ) ?? 0.2;

  const ms2ScoreMargin =
    numericValue(row.ms2_score_margin);

  const ms2ComparisonPerformed =
    isTruthy(row.ms2_comparison_performed);

  const ms2ScoreAppliedToConfidence =
    isTruthy(
      row.ms2_score_applied_to_confidence,
    );

  const explicitMs2ComparisonStatus =
    hasValue(row.ms2_comparison_status)
      ? String(row.ms2_comparison_status)
      : null;

  /*
   * Les nouveaux jobs fournissent le statut canonique.
   * Le calcul de secours maintient un affichage utile pour
   * les anciens résultats ne possédant pas cette colonne.
   */
  const ms2ComparisonStatus =
    explicitMs2ComparisonStatus ??
    (
      !hasMs2DatabaseReference
        ? "not_available"
        : !hasObservedMs2Spectrum
          ? "not_compared"
          : (
              ms2SimilarityScore !== null &&
              ms2SimilarityScore >= ms2ScoreThreshold
            )
            ? "above_threshold"
            : (
                ms2SimilarityScore !== null &&
                ms2SimilarityScore > 0
              )
              ? "below_threshold"
              : "not_compared"
    );

  const ms2StatusPresentation: Record<
    string,
    {
      label: string;
      className: string;
      interpretation: string;
    }
  > = {
    not_available: {
      label: "Aucune référence MS2",
      className: "molecule-status-neutral",
      interpretation: (
        "Aucun spectre MS2 de référence compatible "
        + "n’est disponible dans la base."
      ),
    },
    not_compared: {
      label: "Comparaison non exécutée",
      className: "molecule-status-neutral",
      interpretation: (
        "La comparaison n’a pas pu être exécutée, "
        + "faute de spectre expérimental ou de référence "
        + "exploitable."
      ),
    },
    no_matched_peaks: {
      label: "Aucun fragment apparié",
      className: "molecule-status-warning",
      interpretation: (
        "Le spectre expérimental et la référence sont "
        + "disponibles, mais aucun fragment ne respecte "
        + "la tolérance sélectionnée."
      ),
    },
    below_threshold: {
      label: "Comparaison sous le seuil",
      className: "molecule-status-warning",
      interpretation: (
        "Des fragments sont appariés, mais le score de "
        + "similarité reste inférieur au seuil demandé."
      ),
    },
    above_threshold: {
      label: "Comparaison positive",
      className: "molecule-status-positive",
      interpretation: (
        "Le score de similarité atteint ou dépasse le "
        + "seuil MS2 configuré."
      ),
    },
  };

  const ms2Status =
    ms2StatusPresentation[
      ms2ComparisonStatus
    ] ?? ms2StatusPresentation.not_compared;

  const ms2ScanCount =
    numericValue(row.ms2_scan_count);

  const ms2SliceCount =
    numericValue(row.ms2_slice_count);

  const ms2RawFragmentCount =
    numericValue(
      row.ms2_fragment_count_raw,
    );

  const ms2GroupedFragmentCount =
    numericValue(
      row.ms2_fragment_count_grouped,
    );

  const ms2RtMin =
    numericValue(row.ms2_rt_min);

  const ms2RtMax =
    numericValue(row.ms2_rt_max);

  const ms2DtMin =
    numericValue(row.ms2_dt_min);

  const ms2DtMax =
    numericValue(row.ms2_dt_max);

  const ms2RtTolerance =
    numericValue(
      row.ms2_rt_tolerance_used,
    );

  const ms2DtTolerance =
    numericValue(
      row.ms2_dt_tolerance_used,
    );

  const ms2MzRoundDecimals =
    numericValue(
      row.ms2_mz_round_decimals_used,
    );

  const ms2MaxPeaks =
    numericValue(row.ms2_max_peaks_used);

  const ms2IntensityScale =
    numericValue(
      row.ms2_intensity_scale_used,
    );

  const isMs2Consensus =
    isTruthy(row.ms2_consensus);


  const ecotoxicologyValues = {
    daphnia: numericValue(
      row["daphnia_LC50_48_hr_ug/L"],
    ),
    algae: numericValue(
      row["algae_EC50_72_hr_ug/L"],
    ),
    pimephales: numericValue(
      row["pimephales_LC50_96_hr_ug/L"],
    ),
  };

  const hasEcotoxicology =
    Object.values(ecotoxicologyValues).some(
      (value) => value !== null,
    );

  useEffect(() => {
    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    function closeOnEscape(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener(
      "keydown",
      closeOnEscape,
    );

    return () => {
      window.removeEventListener(
        "keydown",
        closeOnEscape,
      );

      document.body.style.overflow =
        previousOverflow;
    };
  }, [onClose]);

  async function copyRow() {
    try {
      await navigator.clipboard.writeText(json);

      setCopied(true);

      window.setTimeout(
        () => setCopied(false),
        1_500,
      );
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className="scientific-row-inspector-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        className="scientific-row-inspector molecule-inspector"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scientific-row-title"
      >
        <header>
          <div>
            <strong id="scientific-row-title">
              {moleculeName}
            </strong>

            <span>
              Feature {String(featureIdentifier)} ·
              Ligne {rowNumber.toLocaleString("fr-FR")}
            </span>
          </div>

          <button
            type="button"
            title="Fermer"
            aria-label="Fermer l’inspecteur de ligne"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>

        <div className="molecule-inspector-content">
          <section className="molecule-summary-banner">
            <div>
              <span
                className={
                  "molecule-confidence-badge " +
                  confidenceClass(confidenceLevel)
                }
              >
              {confidenceSublevel === "2a"
                ? "Niveau 2a · Structure probable"
                : confidenceSublevel === "2b"
                  ? "Niveau 2b · Structure probable"
                  : confidenceLabel(confidenceLevel)}
              </span>

              <strong>
                Score global :{" "}
                {formatScientificValue(
                  row.global_score,
                  undefined,
                  3,
                )}
              </strong>
            </div>

            {pubChemUrl && (
              <a
                href={pubChemUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={14} />
                Rechercher dans PubChem
              </a>
            )}
          </section>

          <div className="molecule-section-grid">
            <section className="molecule-detail-section">
              <header>
                <h4>Identité chimique</h4>
              </header>

              <div className="molecule-scientific-fields">
                <ScientificField
                  label="Nom"
                  value={row.match_name ?? null}
                />
                <ScientificField
                  label="Adduit"
                  value={row.match_adduct ?? null}
                />
                <ScientificField
                  label="Identifiant molécule"
                  value={row.molecule_id ?? null}
                />
                <ScientificField
                  label="SMILES"
                  value={row.match_smiles ?? null}
                />
              </div>
            </section>

            <section className="molecule-detail-section">
              <header>
                <h4>Mesures HRMS</h4>
              </header>

              <div className="molecule-scientific-fields">
                <ScientificField
                  label="m/z observé"
                  value={row.mz ?? null}
                  digits={5}
                />
                <ScientificField
                  label="m/z de référence"
                  value={row.match_mz ?? null}
                  digits={5}
                />
                <ScientificField
                  label="Erreur m/z"
                  value={row.mz_error_ppm ?? null}
                  unit="ppm"
                  digits={2}
                />
                <ScientificField
                  label="Temps de rétention"
                  value={
                    row.retention_time ?? null
                  }
                  unit="min"
                  digits={3}
                />
                <ScientificField
                  label="Erreur RT"
                  value={row.rt_error_min ?? null}
                  unit="min"
                  digits={3}
                />
                <ScientificField
                  label="CCS"
                  value={row.CCS ?? null}
                  digits={3}
                />
                <ScientificField
                  label="Erreur CCS"
                  value={
                    row.ccs_error_percent ?? null
                  }
                  unit="%"
                  digits={2}
                />
                <ScientificField
                  label="Intensité"
                  value={row.intensity ?? null}
                  digits={3}
                />
              </div>
            </section>
          </div>

          <section className="molecule-detail-section">
            <header>
              <h4>Niveau de confiance</h4>
            </header>

            <div className="molecule-confidence-reason">
              {hasValue(row.confidence_reason)
                ? String(row.confidence_reason)
                : (
                    "Aucune justification détaillée "
                    + "n’est disponible."
                  )}
            </div>

            <div className="molecule-scientific-fields molecule-score-fields">
              <ScientificField
                label="Niveau de confiance"
                value={
                  confidenceSublevel ??
                  (
                    hasValue(confidenceLevel)
                      ? String(confidenceLevel)
                      : "Non renseigné"
                  )
                }
              />
              <ScientificField
                label="Score global"
                value={row.global_score ?? null}
                digits={3}
              />
              <ScientificField
                label="Source CCS"
                value={row.ccs_source ?? null}
              />
              <ScientificField
                label="Source RT"
                value={row.rt_source ?? null}
              />
            </div>
          </section>
          <section className="molecule-detail-section">
            <header>
              <h4>
                Pourquoi ce niveau de confiance ?
              </h4>
            </header>

            <div className="molecule-confidence-explanation">

              <div className="confidence-criterion">
                <strong>
                  {mzErrorPpm !== null &&
                  Math.abs(mzErrorPpm) <= 5
                    ? "✅"
                    : Math.abs(mzErrorPpm ?? 999) <= 10
                      ? "⚠"
                      : "❌"} m/z
                </strong>

                <span>
                  Erreur&nbsp;:
                  {" "}
                  {mzErrorPpm !== null
                    ? `${mzErrorPpm.toFixed(2)} ppm`
                    : "Non disponible"}
                </span>
              </div>

              <div className="confidence-criterion">
                <strong>
                  {hasObservedRt
                    ? "✅ RT observé"
                    : hasPredictedRt
                      ? "⚠ RT prédit"
                      : "❌ RT indisponible"}
                </strong>

                <span>
                  Erreur&nbsp;:
                  {" "}
                  {rtErrorMin !== null
                    ? `${rtErrorMin.toFixed(3)} min`
                    : "Non disponible"}
                </span>
              </div>

              <div className="confidence-criterion">
                <strong>
                  {hasExperimentalCcs
                    ? "✅ CCS expérimental"
                    : hasPredictedCcs
                      ? "⚠ CCS prédit"
                      : "❌ CCS indisponible"}
                </strong>

                <span>
                  Erreur&nbsp;:
                  {" "}
                  {ccsErrorPercent !== null
                    ? `${ccsErrorPercent.toFixed(2)} %`
                    : "Non disponible"}
                </span>
              </div>

              <div className="confidence-criterion">
                <strong>
                  {ms2ComparisonStatus ===
                  "above_threshold"
                    ? "✅ MS2 positif"
                    : ms2ComparisonStatus ===
                      "below_threshold"
                      ? "⚠ MS2 sous le seuil"
                      : ms2ComparisonStatus ===
                        "no_matched_peaks"
                        ? "❌ Aucun fragment apparié"
                        : "ℹ MS2 non contributif"}
                </strong>

                <span>
                  Score&nbsp;:
                  {" "}
                  {ms2SimilarityScore !== null
                    ? ms2SimilarityScore.toFixed(3)
                    : "Non calculé"}
                </span>
              </div>
            </div>

            <div className="molecule-confidence-reason">
              <strong>Conclusion</strong>

              <br />

              {hasValue(row.confidence_reason)
                ? String(row.confidence_reason)
                : (
                    "Aucune justification détaillée "
                    + "n’est disponible."
                  )}
            </div>
          </section>
          <section className="molecule-detail-section">
            <header>
              <h4>Informations MS2</h4>

              <span className={ms2Status.className}>
                {ms2Status.label}
              </span>
            </header>

            <div className="molecule-scientific-fields">
              <ScientificField
                label="Référence MS2 en base"
                value={
                  hasMs2DatabaseReference
                    ? "Oui"
                    : "Non"
                }
              />

              <ScientificField
                label="Spectre MS2 expérimental"
                value={
                  hasObservedMs2Spectrum
                    ? (
                        isMs2Consensus
                          ? "Consensus disponible"
                          : "Spectre unique disponible"
                      )
                    : "Absent"
                }
              />

              <ScientificField
                label="Comparaison exécutée"
                value={
                  ms2ComparisonPerformed
                    ? "Oui"
                    : "Non"
                }
              />

              <ScientificField
                label="Fragments appariés"
                value={
                  ms2ComparisonPerformed
                    ? ms2MatchedPeakCount
                    : "Non calculé"
                }
                digits={
                  ms2ComparisonPerformed
                    ? 0
                    : undefined
                }
              />

              <ScientificField
                label="Score de similarité MS2"
                value={
                  ms2ComparisonPerformed &&
                  ms2SimilarityScore !== null
                    ? ms2SimilarityScore
                    : "Non calculé"
                }
                digits={
                  ms2ComparisonPerformed
                    ? 3
                    : undefined
                }
              />

              <ScientificField
                label="Seuil MS2 utilisé"
                value={
                  ms2ComparisonPerformed
                    ? ms2ScoreThreshold
                    : "Non applicable"
                }
                digits={
                  ms2ComparisonPerformed
                    ? 3
                    : undefined
                }
              />

              <ScientificField
                label="Marge par rapport au seuil"
                value={
                  ms2ComparisonPerformed &&
                  ms2ScoreMargin !== null
                    ? (
                        ms2ScoreMargin >= 0
                          ? `+${ms2ScoreMargin.toFixed(3)}`
                          : ms2ScoreMargin.toFixed(3)
                      )
                    : "Non applicable"
                }
              />

              <ScientificField
                label="Effet sur la confiance"
                value={
                  ms2ComparisonPerformed
                    ? (
                        ms2ScoreAppliedToConfidence
                          ? (
                              "Score utilisé pour le "
                              + "niveau de confiance"
                            )
                          : "Score informatif uniquement"
                      )
                    : "Aucun"
                }
              />

              <ScientificField
                label="Interprétation"
                value={ms2Status.interpretation}
              />
            </div>
          </section>

          {hasObservedMs2Spectrum &&
          hasMs2ReferenceSpectrum && (
            <MS2MirrorSpectrum
              moleculeName={moleculeName}
              experimentalMz={
                experimentalMs2Mz
              }
              experimentalIntensities={
                experimentalMs2Intensities
              }
              referenceMz={ms2ReferenceMz}
              referenceIntensities={
                ms2ReferenceIntensities
              }
              matchedExperimentalIndices={
                ms2MatchedExperimentalIndices
              }
              matchedReferenceIndices={
                ms2MatchedReferenceIndices
              }
              massErrorsDa={
                ms2MatchedMassErrorsDa
              }
              massErrorsPpm={
                ms2MatchedMassErrorsPpm
              }
              similarityScore={
                ms2SimilarityScore
              }
              collisionEnergy={
                ms2ReferenceCollisionEnergy
              }
              toleranceMode={
                ms2SimilarityToleranceMode
              }
              toleranceDa={
                ms2SimilarityToleranceDa
              }
              tolerancePpm={
                ms2SimilarityTolerancePpm
              }
              toleranceDaMin={
                ms2SimilarityToleranceDaMin
              }
            />
          )}

          {hasObservedMs2Spectrum && (
            <section className="molecule-detail-section">
              <header>
                <h4>
                  Provenance du consensus MS2
                </h4>

                <span
                  className={
                    isMs2Consensus
                      ? "molecule-status-positive"
                      : "molecule-status-neutral"
                  }
                >
                  {isMs2Consensus
                    ? "Spectre consensus"
                    : "Spectre unique"}
                </span>
              </header>

              <div className="molecule-scientific-fields">
                <ScientificField
                  label="Scans fusionnés"
                  value={ms2ScanCount}
                  digits={0}
                />

                <ScientificField
                  label="Tranches de mobilité"
                  value={ms2SliceCount}
                  digits={0}
                />

                <ScientificField
                  label="Fragments bruts"
                  value={ms2RawFragmentCount}
                  digits={0}
                />

                <ScientificField
                  label="Fragments regroupés par m/z"
                  value={ms2GroupedFragmentCount}
                  digits={0}
                />

                <ScientificField
                  label="Fragments conservés"
                  value={ms2MaxPeaks}
                  digits={0}
                />

                <ScientificField
                  label="Décimales d’arrondi m/z"
                  value={ms2MzRoundDecimals}
                  digits={0}
                />

                <ScientificField
                  label="RT observée minimale"
                  value={ms2RtMin}
                  unit="min"
                  digits={5}
                />

                <ScientificField
                  label="RT observée maximale"
                  value={ms2RtMax}
                  unit="min"
                  digits={5}
                />

                <ScientificField
                  label="DT observé minimal"
                  value={ms2DtMin}
                  unit="ms"
                  digits={3}
                />

                <ScientificField
                  label="DT observé maximal"
                  value={ms2DtMax}
                  unit="ms"
                  digits={3}
                />

                <ScientificField
                  label="Tolérance RT utilisée"
                  value={ms2RtTolerance}
                  unit="min"
                  digits={5}
                />

                <ScientificField
                  label="Tolérance DT utilisée"
                  value={ms2DtTolerance}
                  unit="ms"
                  digits={3}
                />

                <ScientificField
                  label="Échelle de normalisation"
                  value={ms2IntensityScale}
                  digits={0}
                />
              </div>
            </section>
          )}

          <section className="molecule-detail-section">
            <header>
              <h4>Données écotoxicologiques</h4>

              <span
                className={
                  hasEcotoxicology
                    ? "molecule-status-positive"
                    : "molecule-status-neutral"
                }
              >
                {hasEcotoxicology
                  ? "Valeurs disponibles"
                  : "Non renseignées"}
              </span>
            </header>

            <div className="molecule-ecotoxicology-grid">
              <ScientificField
                label="Daphnia · LC50 48 h"
                value={ecotoxicologyValues.daphnia}
                unit="µg/L"
                digits={3}
              />
              <ScientificField
                label="Algues · EC50 72 h"
                value={ecotoxicologyValues.algae}
                unit="µg/L"
                digits={3}
              />
              <ScientificField
                label="Pimephales · LC50 96 h"
                value={ecotoxicologyValues.pimephales}
                unit="µg/L"
                digits={3}
              />
            </div>
          </section>

          <details className="molecule-raw-details">
            <summary>
              Toutes les colonnes brutes
              <span>
                {columns.length} colonne(s)
              </span>
            </summary>

            <div className="scientific-row-fields">
              {columns.map((column) => {
                const value =
                  row[column.name] ?? null;

                return (
                  <article key={column.name}>
                    <header>
                      <strong>{column.name}</strong>
                      <span>{column.type}</span>
                    </header>

                    <pre
                      className={
                        value === null
                          ? "is-null"
                          : ""
                      }
                    >
                      {value === null
                        ? "NULL"
                        : String(value)}
                    </pre>
                  </article>
                );
              })}
            </div>
          </details>
        </div>

        <footer>
          <button
            type="button"
            onClick={() => void copyRow()}
          >
            {copied ? (
              <Check size={14} />
            ) : (
              <Clipboard size={14} />
            )}

            {copied
              ? "Ligne copiée"
              : "Copier en JSON"}
          </button>

          <button
            type="button"
            onClick={onClose}
          >
            Fermer
          </button>
        </footer>
      </section>
    </div>
  );
}
