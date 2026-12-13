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
 NormalizedPipelineConfiguration,
  PipelineTableCell,
  PipelineTableColumn,
} from "./api";
import {
  MS2MirrorSpectrum,
} from "./MS2MirrorSpectrum";

import {
  selectRtEvidence,
  selectCcsEvidence,
  evaluateEvidence,
  evaluateMs2Evidence,
  getLevelThresholds,
  evidenceLabel,
  evidenceSymbol,
} from "./confidenceEvidence";


type ScientificRowInspectorProps = {
 historicalConfiguration:
 NormalizedPipelineConfiguration | null;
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
 historicalConfiguration,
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

  const levelThresholds = getLevelThresholds(
  historicalConfiguration,
  typeof confidenceLevel === "number"
    ? confidenceLevel
    : null,
  confidenceSublevel,
 );

 const mzThreshold =
  levelThresholds?.mz_ppm ?? null;





 const ms2Threshold =
  levelThresholds?.ms2_score ?? null;

 const rtEvidence = selectRtEvidence(
  row.rt_source,
  numericValue(row.rt_error_obs_min),
  numericValue(row.rt_error_pred_min),
  levelThresholds,
 );

 const ccsEvidence = selectCcsEvidence(
  row.ccs_source,
  numericValue(row.ccs_error_exp_percent),
  numericValue(row.ccs_error_pred_percent),
  levelThresholds,
 );

 const rtSource = rtEvidence.source;
 const ccsSource = ccsEvidence.source;

 const selectedRtError = rtEvidence.error;
 const selectedRtThreshold = rtEvidence.threshold;

 const selectedCcsError = ccsEvidence.error;
 const selectedCcsThreshold = ccsEvidence.threshold;

 function criterionSymbol(
  value: number | null,
  threshold: number | null,
  minimum = false,
 ): string {
  const thresholds: Record<string, number> | null =
  levelThresholds === null
    ? null
    : threshold === null
      ? {}
      : { selected: threshold };

  const evaluation = evaluateEvidence(
    value,
    thresholds,
    "selected",
    minimum,
  );

  return evidenceSymbol(evaluation.status);
 }

 function criterionDetails(
  value: number | null,
  threshold: number | null,
  unit: string,
  digits: number,
  minimum = false,
 ): string {
  const thresholds: Record<string, number> | null =
  levelThresholds === null
    ? null
    : threshold === null
      ? {}
      : { selected: threshold };

  const evaluation = evaluateEvidence(
    value,
    thresholds,
    "selected",
    minimum,
  );

  const label = evidenceLabel(
    evaluation.status,
  );

  if (value === null) {
    return label;
  }

  const measured =
    `${value.toFixed(digits)} ${unit}`.trim();

  if (threshold === null) {
    return `${measured} · ${label}`;
  }

  const comparison = minimum ? "≥" : "≤";

  return (
    `${measured} · Seuil ${comparison} ` +
    `${threshold.toFixed(digits)} ${unit}` +
    ` · ${label}`
  ).trim();
 }

 const mzErrorPpm =
    numericValue(row.mz_error_ppm);






    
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
    numericValue(row.ms2_score_threshold_used);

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
      : ms2SimilarityScore === null
        ? "not_compared"
        : ms2ScoreThreshold === null
          ? "indeterminate"
          : ms2SimilarityScore >= ms2ScoreThreshold
            ? "above_threshold"
            : ms2MatchedPeakCount === 0
  ? "no_matched_peaks"
  : ms2MatchedPeakCount === null &&
    ms2SimilarityScore === 0
    ? "indeterminate"
    : "below_threshold"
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
    indeterminate: {
  label: "Statut MS2 indéterminé",
  className: "molecule-status-neutral",
  interpretation: (
   "Un score MS2 est disponible, mais le seuil "
   + "historique de comparaison n'est pas connu. "
   + "Le résultat ne peut pas être classé comme "
   + "positif ou sous le seuil."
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

{hasValue(row.match_rt_obs) && (
  <ScientificField
    label="RT de référence observé"
    value={row.match_rt_obs}
    unit="min"
    digits={3}
  />
)}
{hasValue(row.rt_error_obs_min) && (
  <ScientificField
    label="Erreur RT observé"
    value={row.rt_error_obs_min}
    unit="min"
    digits={3}
  />
)}
{hasValue(row.match_rt_pred) && (
  <ScientificField
    label="RT de référence prédit"
    value={row.match_rt_pred}
    unit="min"
    digits={3}
  />
)}
{hasValue(row.rt_error_pred_min) && (
  <ScientificField
    label="Erreur RT prédit"
    value={row.rt_error_pred_min}
    unit="min"
    digits={3}
  />
)}
{!hasValue(row.rt_error_obs_min) &&
 !hasValue(row.rt_error_pred_min) && (
  <ScientificField
    label="Erreur RT (historique)"
    value={row.rt_error_min ?? null}
    unit="min"
    digits={3}
  />
)}

                <ScientificField
                  label="CCS"
                  value={row.CCS ?? null}
                  digits={3}
                />

{hasValue(row.match_ccs_exp) && (
  <ScientificField
    label="CCS de référence expérimental"
    value={row.match_ccs_exp}
    digits={3}
  />
)}
{hasValue(row.ccs_error_exp_percent) && (
  <ScientificField
    label="Erreur CCS expérimental"
    value={row.ccs_error_exp_percent}
    unit="%"
    digits={2}
  />
)}
{hasValue(row.match_ccs_pred) && (
  <ScientificField
    label="CCS de référence prédit"
    value={row.match_ccs_pred}
    digits={3}
  />
)}
{hasValue(row.ccs_error_pred_percent) && (
  <ScientificField
    label="Erreur CCS prédit"
    value={row.ccs_error_pred_percent}
    unit="%"
    digits={2}
  />
)}
{!hasValue(row.ccs_error_exp_percent) &&
 !hasValue(row.ccs_error_pred_percent) && (
  <ScientificField
    label="Erreur CCS (historique)"
    value={row.ccs_error_percent ?? null}
    unit="%"
    digits={2}
  />
)}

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
                label="Source CCS retenue"
 value={
   row.ccs_source === "exp"
     ? "Expérimental"
     : row.ccs_source === "pred"
       ? "Prédit"
       : row.ccs_source === "none"
         ? "Non disponible"
         : row.ccs_source ?? null
 }
              />
              <ScientificField
                label="Source RT retenue"
 value={
   row.rt_source === "obs"
     ? "Observé"
     : row.rt_source === "pred"
       ? "Prédit"
       : row.rt_source === "none"
         ? "Non disponible"
         : row.rt_source ?? null
 }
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
      {criterionSymbol(
        mzErrorPpm,
        mzThreshold,
      )} m/z
    </strong>

    <span>
      {criterionDetails(
        mzErrorPpm,
        mzThreshold,
        "ppm",
        2,
      )}
    </span>
  </div>

  <div className="confidence-criterion">
    <strong>
      {criterionSymbol(
        selectedRtError,
        selectedRtThreshold,
      )} RT {
        rtSource === "obs"
          ? "observé"
          : rtSource === "pred"
            ? "prédit"
            : "non renseigné"
      }
    </strong>

    <span>
      {criterionDetails(
        selectedRtError,
        selectedRtThreshold,
        "min",
        3,
      )}
    </span>
  </div>

  <div className="confidence-criterion">
    <strong>
      {criterionSymbol(
        selectedCcsError,
        selectedCcsThreshold,
      )} CCS {
        ccsSource === "exp"
          ? "expérimental"
          : ccsSource === "pred"
            ? "prédit"
            : "non renseigné"
      }
    </strong>

    <span>
      {criterionDetails(
        selectedCcsError,
        selectedCcsThreshold,
        "%",
        2,
      )}
    </span>
  </div>

  <div className="confidence-criterion">
  <strong>
    {evidenceSymbol(
      evaluateMs2Evidence(
        ms2SimilarityScore,
        levelThresholds,
        ms2ComparisonPerformed,
        ms2ScoreAppliedToConfidence,
      ).status,
    )} MS2
  </strong>

  <span>
    {evidenceLabel(
      evaluateMs2Evidence(
        ms2SimilarityScore,
        levelThresholds,
        ms2ComparisonPerformed,
        ms2ScoreAppliedToConfidence,
      ).status,
    )}

    {ms2SimilarityScore !== null && (
      <>
        {" · Score : "}
        {ms2SimilarityScore.toFixed(3)}
      </>
    )}

    {ms2Threshold !== null && (
      <>
        {" · Seuil ≥ "}
        {ms2Threshold.toFixed(3)}
      </>
    )}
  </span>
</div>

</div>


{(
  (!rtEvidence.provenanceKnown &&
   hasValue(row.rt_error_min)) ||
  (!ccsEvidence.provenanceKnown &&
   hasValue(row.ccs_error_percent))
) && (
  <div className="molecule-legacy-evidence-note">
    <strong>ℹ Données historiques</strong>
    <p>
      Certaines erreurs RT ou CCS proviennent d'un
      ancien résultat ne précisant pas leur source.
      Elles sont affichées à titre informatif et
      ne sont pas comparées aux seuils spécifiques
      des preuves observées, expérimentales ou prédites.
    </p>
  </div>
)}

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
