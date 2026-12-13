/**
 * Évaluation descriptive des preuves scientifiques.
 *
 * Les seuils proviennent de la configuration enregistrée
 * avec le job, jamais du preset actuellement sélectionné.
 *
 * Ce module ne calcule pas les niveaux de confiance.
 */

export type EvidenceStatus =
  | "satisfied"
  | "failed"
  | "not_required"
  | "unavailable"
  | "configuration_missing"
  | "informative";

export type EvidenceEvaluation = {
  status: EvidenceStatus;
  value: number | null;
  threshold: number | null;
  comparison: "<=" | ">=";
};

export type ConfidenceThresholds = Record<
  string,
  number
>;

export type EvidenceConfiguration = Record<
  string,
  unknown
> | null;

export function finiteNumber(
  value: unknown,
): number | null {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return null;
  }

  return value;
}

export function getLevelThresholds(
  configuration: EvidenceConfiguration,
  level: number | null,
  sublevel: string | null,
): ConfidenceThresholds | null {
  if (!configuration) {
    return null;
  }

  const identification =
    configuration.IDENTIFICATION;

  if (
    !identification ||
    typeof identification !== "object" ||
    Array.isArray(identification)
  ) {
    return null;
  }

  const model = (
    identification as Record<string, unknown>
  ).confidence_model;

  if (
    !model ||
    typeof model !== "object" ||
    Array.isArray(model)
  ) {
    return null;
  }

  const key =
    sublevel === "2a"
      ? "level_2a"
      : sublevel === "2b"
        ? "level_2b"
        : level !== null &&
            Number.isInteger(level)
          ? `level_${level}`
          : null;

  if (!key) {
    return null;
  }

  const thresholds = (
    model as Record<string, unknown>
  )[key];

  if (
    !thresholds ||
    typeof thresholds !== "object" ||
    Array.isArray(thresholds)
  ) {
    return null;
  }

  const valid: ConfidenceThresholds = {};

  for (
    const [name, value]
    of Object.entries(thresholds)
  ) {
    const numeric = finiteNumber(value);

    if (numeric !== null && numeric >= 0) {
      valid[name] = numeric;
    }
  }

  return valid;
}

export function evaluateEvidence(
  value: number | null,
  thresholds: ConfidenceThresholds | null,
  thresholdName: string,
  minimum = false,
): EvidenceEvaluation {
  const comparison = minimum ? ">=" : "<=";

  if (thresholds === null) {
    return {
      status: "configuration_missing",
      value,
      threshold: null,
      comparison,
    };
  }

  const threshold = finiteNumber(
    thresholds[thresholdName],
  );

  if (threshold === null) {
    return {
      status: "not_required",
      value,
      threshold: null,
      comparison,
    };
  }

  if (value === null) {
    return {
      status: "unavailable",
      value: null,
      threshold,
      comparison,
    };
  }

  const satisfied = minimum
    ? value >= threshold
    : Math.abs(value) <= threshold;

  return {
    status: satisfied
      ? "satisfied"
      : "failed",
    value,
    threshold,
    comparison,
  };
}

export function evaluateMs2Evidence(
  score: number | null,
  thresholds: ConfidenceThresholds | null,
  compared: boolean,
  appliedToConfidence: boolean,
): EvidenceEvaluation {
  if (thresholds === null) {
    return evaluateEvidence(
      score,
      null,
      "ms2_score",
      true,
    );
  }

  if (!Object.prototype.hasOwnProperty.call(thresholds, "ms2_score")) {
    return evaluateEvidence(
      score,
      thresholds,
      "ms2_score",
      true,
    );
  }

  if (!compared || score === null) {
    return evaluateEvidence(
      null,
      thresholds,
      "ms2_score",
      true,
    );
  }

  if (!appliedToConfidence) {
    return {
      status: "informative",
      value: score,
      threshold: thresholds.ms2_score,
      comparison: ">=",
    };
  }

  return evaluateEvidence(
    score,
    thresholds,
    "ms2_score",
    true,
  );
}

export function evidenceLabel(
  status: EvidenceStatus,
): string {
  const labels: Record<EvidenceStatus, string> = {
    satisfied: "Critère satisfait",
    failed: "Critère non satisfait",
    not_required: "Critère non requis",
    unavailable: "Preuve indisponible",
    configuration_missing:
      "Configuration du job indisponible",
    informative: "Preuve informative",
  };

  return labels[status];
}

export function evidenceSymbol(
  status: EvidenceStatus,
): string {
  if (status === "satisfied") {
    return "✅";
  }

  if (status === "failed") {
    return "❌";
  }

  return "ℹ";
}

export type SelectedEvidence = {
  source: string;
  error: number | null;
  threshold: number | null;
  provenanceKnown: boolean;
};

export function selectRtEvidence(
  source: unknown,
  observedError: number | null,
  predictedError: number | null,
  thresholds: ConfidenceThresholds | null,
): SelectedEvidence {
  if (source === "obs") {
    return {
      source: "obs",
      error: observedError,
      threshold: thresholds?.rt_obs_min ?? null,
      provenanceKnown: true,
    };
  }

  if (source === "pred") {
    return {
      source: "pred",
      error: predictedError,
      threshold: thresholds?.rt_pred_min ?? null,
      provenanceKnown: true,
    };
  }

  return {
    source: "none",
    error: null,
    threshold: null,
    provenanceKnown: source === "none",
  };
}

export function selectCcsEvidence(
  source: unknown,
  experimentalError: number | null,
  predictedError: number | null,
  thresholds: ConfidenceThresholds | null,
): SelectedEvidence {
  if (source === "exp") {
    return {
      source: "exp",
      error: experimentalError,
      threshold:
        thresholds?.ccs_exp_percent ?? null,
      provenanceKnown: true,
    };
  }

  if (source === "pred") {
    return {
      source: "pred",
      error: predictedError,
      threshold:
        thresholds?.ccs_pred_percent ?? null,
      provenanceKnown: true,
    };
  }

  return {
    source: "none",
    error: null,
    threshold: null,
    provenanceKnown: source === "none",
  };
}
