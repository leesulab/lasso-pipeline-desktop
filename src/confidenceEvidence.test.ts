import {
  evaluateEvidence,
  evaluateMs2Evidence,
  getLevelThresholds,
  evidenceLabel,
} from "./confidenceEvidence";

function assert(
  condition: boolean,
  message: string,
): void {
  if (!condition) {
    throw new Error(message);
  }
}

const configuration = {
  IDENTIFICATION: {
    confidence_model: {
      level_1: {
        mz_ppm: 3,
        ccs_exp_percent: 1.5,
        rt_obs_min: 0.15,
        ms2_score: 0.85,
      },
      level_2a: {
        mz_ppm: 5,
        ccs_exp_percent: 2,
        rt_pred_min: 0.83,
        ms2_score: 0.5,
      },
      level_2b: {
        mz_ppm: 5,
        ccs_pred_percent: 8,
        rt_pred_min: 0.83,
        ms2_score: 0.5,
      },
    },
  },
};

const level1 = getLevelThresholds(
  configuration,
  1,
  "1",
);

assert(
  level1?.mz_ppm === 3,
  "Le seuil m/z personnalisé doit être conservé.",
);

assert(
  evaluateEvidence(
    2,
    level1,
    "mz_ppm",
  ).status === "satisfied",
  "Une erreur de 2 ppm doit respecter le seuil de 3 ppm.",
);

assert(
  evaluateEvidence(
    4,
    level1,
    "mz_ppm",
  ).status === "failed",
  "Une erreur de 4 ppm doit dépasser le seuil de 3 ppm.",
);

assert(
  evaluateEvidence(
    0.12,
    level1,
    "rt_obs_min",
  ).status === "satisfied",
  "Le RT observé doit utiliser son seuil personnalisé.",
);

assert(
  evaluateEvidence(
    1.2,
    level1,
    "ccs_exp_percent",
  ).status === "satisfied",
  "Le CCS expérimental doit utiliser son seuil.",
);

const level2a = getLevelThresholds(
  configuration,
  2,
  "2a",
);

assert(
  level2a?.rt_pred_min === 0.83,
  "Le niveau 2a doit utiliser le seuil RT prédit.",
);

assert(
  evaluateEvidence(
    0.5,
    level2a,
    "rt_pred_min",
  ).status === "satisfied",
  "Le RT prédit doit respecter le seuil 2a.",
);

const level2b = getLevelThresholds(
  configuration,
  2,
  "2b",
);

assert(
  level2b?.ccs_pred_percent === 8,
  "Le niveau 2b doit utiliser le CCS prédit.",
);

assert(
  evaluateEvidence(
    7,
    level2b,
    "ccs_pred_percent",
  ).status === "satisfied",
  "Le CCS prédit doit respecter son seuil.",
);

assert(
  evaluateEvidence(
    1,
    level2b,
    "ccs_exp_percent",
  ).status === "not_required",
  "Un critère absent ne doit pas être déclaré échoué.",
);

assert(
  evaluateEvidence(
    null,
    level1,
    "mz_ppm",
  ).status === "unavailable",
  "Une preuve absente doit être signalée.",
);

assert(
  getLevelThresholds(
    null,
    1,
    "1",
  ) === null,
  "Une configuration absente ne doit pas créer de seuils.",
);

assert(
  evaluateEvidence(
    2,
    null,
    "mz_ppm",
  ).status === "configuration_missing",
  "Une configuration absente doit rester identifiable.",
);

assert(
  evaluateMs2Evidence(
    0.9,
    level1,
    true,
    false,
  ).status === "informative",
  "Un MS2 non contributif doit rester informatif.",
);

assert(
  evaluateMs2Evidence(
    0.9,
    level1,
    true,
    true,
  ).status === "satisfied",
  "Un MS2 contributif doit respecter le seuil.",
);

assert(
  evaluateMs2Evidence(
    0.7,
    level1,
    true,
    true,
  ).status === "failed",
  "Un MS2 contributif sous le seuil doit échouer.",
);

assert(
  evaluateMs2Evidence(
    null,
    level1,
    false,
    false,
  ).status === "unavailable",
  "Un MS2 non comparé doit être indisponible.",
);

assert(
  evidenceLabel("not_required") ===
    "Critère non requis",
  "Le libellé scientifique doit être explicite.",
);

console.log(
  "TESTS_CONFIDENCE_EVIDENCE_VALIDES",
);

// ============================================================
// TESTS COMPLEMENTAIRES : LIMITES ET PROVENANCES
// ============================================================

// Une erreur exactement égale au seuil est acceptée.
assert(
  evaluateEvidence(
    3,
    level1,
    "mz_ppm",
  ).status === "satisfied",
  "Une erreur égale au seuil m/z doit être acceptée.",
);

// Les erreurs signées sont évaluées en valeur absolue.
assert(
  evaluateEvidence(
    -3,
    level1,
    "mz_ppm",
  ).status === "satisfied",
  "Une erreur m/z négative au seuil doit être acceptée.",
);

assert(
  evaluateEvidence(
    -3.01,
    level1,
    "mz_ppm",
  ).status === "failed",
  "Une erreur négative dépassant le seuil doit échouer.",
);

// Limites RT observé.
assert(
  evaluateEvidence(
    0.15,
    level1,
    "rt_obs_min",
  ).status === "satisfied",
  "Le seuil RT observé doit être inclusif.",
);

assert(
  evaluateEvidence(
    0.151,
    level1,
    "rt_obs_min",
  ).status === "failed",
  "Une erreur RT supérieure au seuil doit échouer.",
);

// Limites CCS expérimental.
assert(
  evaluateEvidence(
    1.5,
    level1,
    "ccs_exp_percent",
  ).status === "satisfied",
  "Le seuil CCS expérimental doit être inclusif.",
);

assert(
  evaluateEvidence(
    1.51,
    level1,
    "ccs_exp_percent",
  ).status === "failed",
  "Une erreur CCS supérieure au seuil doit échouer.",
);

// Limites CCS prédit du niveau 2b.
assert(
  evaluateEvidence(
    8,
    level2b,
    "ccs_pred_percent",
  ).status === "satisfied",
  "Le seuil CCS prédit doit être inclusif.",
);

assert(
  evaluateEvidence(
    8.01,
    level2b,
    "ccs_pred_percent",
  ).status === "failed",
  "Le CCS prédit hors seuil doit échouer.",
);

// MS2 : seuil minimal inclusif.
assert(
  evaluateMs2Evidence(
    0.85,
    level1,
    true,
    true,
  ).status === "satisfied",
  "Un score MS2 égal au seuil doit être accepté.",
);

assert(
  evaluateMs2Evidence(
    0.849,
    level1,
    true,
    true,
  ).status === "failed",
  "Un score MS2 inférieur au seuil doit échouer.",
);

// Un score informatif ne doit jamais être déclaré
// contributif, même lorsqu'il dépasse le seuil.
assert(
  evaluateMs2Evidence(
    0.99,
    level1,
    true,
    false,
  ).status === "informative",
  "Un MS2 non contributif doit rester informatif.",
);

// Configuration absente : aucun seuil inventé.
assert(
  evaluateEvidence(
    0.01,
    null,
    "rt_obs_min",
  ).status === "configuration_missing",
  "Une configuration absente ne doit pas être évaluée.",
);

console.log(
  "TESTS_LIMITES_CONFIDENCE_VALIDES",
);

// ============================================================
// TESTS DE PROVENANCE RT / CCS
// ============================================================

const {
  selectRtEvidence,
  selectCcsEvidence,
} = await import("./confidenceEvidence");

const observedRt = selectRtEvidence(
  "obs",
  0.20,
  0.05,
  level1,
);

assert(
  observedRt.source === "obs" &&
  observedRt.error === 0.20 &&
  observedRt.threshold === 0.15,
  "Le RT observé doit rester prioritaire.",
);

assert(
  evaluateEvidence(
    observedRt.error,
    level1,
    "rt_obs_min",
  ).status === "failed",
  "Une prédiction RT plus favorable ne doit pas "
  + "remplacer le RT observé hors seuil.",
);

const predictedRt = selectRtEvidence(
  "pred",
  0.20,
  0.05,
  level2a,
);

assert(
  predictedRt.source === "pred" &&
  predictedRt.error === 0.05 &&
  predictedRt.threshold === 0.83,
  "La source RT prédite doit utiliser son propre seuil.",
);

const experimentalCcs = selectCcsEvidence(
  "exp",
  3.0,
  0.5,
  level1,
);

assert(
  experimentalCcs.source === "exp" &&
  experimentalCcs.error === 3.0 &&
  experimentalCcs.threshold === 1.5,
  "Le CCS expérimental doit rester prioritaire.",
);

assert(
  evaluateEvidence(
    experimentalCcs.error,
    level1,
    "ccs_exp_percent",
  ).status === "failed",
  "Une prédiction CCS favorable ne doit pas "
  + "remplacer une mesure expérimentale hors seuil.",
);

const predictedCcs = selectCcsEvidence(
  "pred",
  3.0,
  4.0,
  level2b,
);

assert(
  predictedCcs.source === "pred" &&
  predictedCcs.error === 4.0 &&
  predictedCcs.threshold === 8,
  "Le CCS prédit doit utiliser son propre seuil.",
);

const missingRt = selectRtEvidence(
  undefined,
  0.01,
  0.02,
  level1,
);

assert(
  missingRt.error === null &&
  missingRt.provenanceKnown === false,
  "Une provenance absente ne doit pas être inventée.",
);

const missingCcs = selectCcsEvidence(
  "none",
  0.1,
  0.2,
  level1,
);

assert(
  missingCcs.error === null &&
  missingCcs.provenanceKnown === true,
  "Une absence explicite de CCS doit être conservée.",
);

console.log("TESTS_PROVENANCE_RT_CCS_VALIDES");
