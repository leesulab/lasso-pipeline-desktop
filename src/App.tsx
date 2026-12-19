import { useEffect, useMemo, useState } from "react";
import {
  getBackendStatus,
  startBackend,
  stopBackend,
  stoppedBackendStatus,
  type BackendStatus,
} from "./backend";
import { motion } from "framer-motion";
import {
  Activity,
  CheckCircle2,
  Clock3,
  Database,
  FolderOpen,
  Play,
  RefreshCw,
  Server,
  Settings2,
  Trash2,
  UploadCloud,
  ScrollText,
} from "lucide-react";
import {
  createPipelineJob,
  deletePipelineJob,
  runPipelineJob,
  type NormalizedPipelineConfiguration,
} from "./api";
import {
  monitorPipelineJob,
} from "./monitorPipelineJob";
import { usePipelineData } from "./usePipelineData";
import {
  usePipelineConfiguration,
} from "./usePipelineConfiguration";
import {
  PipelineConfigurationPanel,
} from "./PipelineConfigurationPanel";
import {
  formatFileSize,
  getPipelineFileName,
  usePipelineFiles,
} from "./usePipelineFiles";
import {
  usePipelineResults,
} from "./usePipelineResults";
import {
  useIdentificationResultSummary,
} from "./useIdentificationResultSummary";
import {
  ScientificResultsPanel,
} from "./ScientificResultsPanel";
import {
  exportResultFile,
  openResultFile,
} from "./resultFileActions";
import {
  uploadSelectedPipelineFiles,
  type UploadProgress,
} from "./uploadSelectedFiles";
import {
  validatePipelineSelection,
} from "./validatePipelineSelection";
import {
  emptySelectedFiles,
  getFileName,
  selectBlankFiles,
  selectCalibrationFile,
  selectDatabaseFile,
  selectSampleFiles,
  selectWorkingDirectory,
  scanWorkingDirectory,
  type SelectedPipelineFiles,
  classifyWorkingDirectoryFiles,
} from "./fileSelection";
import { JobLogsPanel } from "./JobLogsPanel";
import "./App.css";

type JobStatus =
  | "created"
  | "success"
  | "running"
  | "error"
  | "interrupted";
type View =
  | "overview"
  | "new"
  | "jobs"
  | "results"
  | "logs";

const navigation = [
  {
    id: "overview" as const,
    label: "Vue d’ensemble",
    icon: Activity,
  },
  {
    id: "new" as const,
    label: "Nouvelle analyse",
    icon: UploadCloud,
  },
  {
    id: "jobs" as const,
    label: "Analyses récentes",
    icon: Clock3,
  },
  {
    id: "results" as const,
    label: "Résultats",
    icon: Database,
  },
  {
    id: "logs" as const,
    label: "Journal d'exécution",
    icon: ScrollText,
  },
];

function StatusBadge({ status }: { status: JobStatus }) {
  const labels: Record<JobStatus, string> = {
    created: "Créé",
    success: "Terminé",
    running: "En cours",
    error: "Erreur",
    interrupted: "Interrompu",
  };

  return (
    <span className={`status-badge status-${status}`}>
      {labels[status]}
    </span>
  );
}

function isNormalizedPipelineConfiguration(
  value: unknown,
): value is NormalizedPipelineConfiguration {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  return Object.values(value).every(
    (section) =>
      section !== null &&
      typeof section === "object" &&
      !Array.isArray(section),
  );
}

function ProgressBar({
  value,
  error = false,
}: {
  value: number;
  error?: boolean;
}) {
  return (
    <div className="progress-track">
      <div
        className={`progress-value ${error ? "progress-error" : ""}`}
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
        }}
      />
    </div>
  );
}

function isParquetResult(
  relativePath: string,
): boolean {
  return relativePath
    .toLowerCase()
    .endsWith(".parquet");
}

function App() {
  const [backendStatus, setBackendStatus] =
    useState<BackendStatus>(stoppedBackendStatus);
  const [backendLoading, setBackendLoading] = useState(true);
  const [backendActionPending, setBackendActionPending] =
    useState(false);
  const {
    steps: pipelineSteps,
    jobs,
    loading: pipelineDataLoading,
    error: pipelineDataError,
    refresh: refreshPipelineData,
  } = usePipelineData(backendStatus);

  const {
    schema: pipelineConfigurationSchema,
    configuration: pipelineConfiguration,
    presets: pipelinePresets,
    activePresetId: activePipelinePresetId,
    presetValidation: pipelinePresetValidation,
    validation: pipelineConfigurationValidation,
    loading: pipelineConfigurationLoading,
    validating: pipelineConfigurationValidating,
    error: pipelineConfigurationError,
    setParameter: setPipelineConfigurationParameter,
    resetParameter: resetPipelineConfigurationParameter,
    resetSection: resetPipelineConfigurationSection,
    resetAll: resetPipelineConfiguration,
    loadConfiguration:
      loadHistoricalPipelineConfiguration,
    applyPreset: applyPipelinePreset,
    importPreset: importPipelinePreset,
    validate: validateCurrentPipelineConfiguration,
  } = usePipelineConfiguration(backendStatus);

  const [selectedSteps, setSelectedSteps] =
    useState<string[]>([]);
  const [projectName, setProjectName] = useState(
    "Nouvelle analyse locale",
  );
  const [selectedFiles, setSelectedFiles] =
    useState<SelectedPipelineFiles>(
      emptySelectedFiles,
    );
  const [fileSelectionError, setFileSelectionError] =
    useState<string | null>(null);
  const [workingDirectory, setWorkingDirectory] =
    useState<string | null>(null);
  const [detectedFiles, setDetectedFiles] =
    useState<string[]>([]);
  const [selectedCalibrationCandidate, setSelectedCalibrationCandidate] =
    useState<string>("");
  const [selectedDatabaseCandidate, setSelectedDatabaseCandidate] =
    useState<string>("");
  const classifiedFiles =
    classifyWorkingDirectoryFiles(detectedFiles);
	const resolvedFiles: SelectedPipelineFiles = {
	  calibration: selectedCalibrationCandidate || null,
	  database: selectedDatabaseCandidate || null,
	  blanks: classifiedFiles.blanks,
	  samples: classifiedFiles.samples,
	};
  const hasAmbiguousFiles =
    (classifiedFiles.calibrationCandidates.length > 1 &&
      !selectedCalibrationCandidate) ||
    (classifiedFiles.databaseCandidates.length > 1 &&
      !selectedDatabaseCandidate);
  const [directoryScanning, setDirectoryScanning] =
    useState(false);
  const [jobActionPending, setJobActionPending] =
    useState(false);
  const [restartingJobId, setRestartingJobId] =
    useState<string | null>(null);

  const [deletingJobId, setDeletingJobId] =
    useState<string | null>(null);

  const [
    jobPendingDeletionId,
    setJobPendingDeletionId,
  ] = useState<string | null>(null);

  const [
    jobDeletionMessage,
    setJobDeletionMessage,
  ] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgress | null>(null);
  const [jobActionError, setJobActionError] =
    useState<string | null>(null);
  const [view, setView] = useState<View>("overview");
  const [selectedResultJobId, setSelectedResultJobId] =
    useState<string | null>(null);
  const [resultActionPending, setResultActionPending] =
    useState<string | null>(null);
  const [resultActionMessage, setResultActionMessage] =
    useState<string | null>(null);
  const [resultActionError, setResultActionError] =
    useState<string | null>(null);

  const selectedResultJob =
    jobs.find(
      (job) =>
        job.source.jobId === selectedResultJobId,
    ) ?? null;

  const {
    files: selectedJobFiles,
    filesByCategory,
    loading: resultFilesLoading,
    error: resultFilesError,
    refresh: refreshResultFiles,
  } = usePipelineFiles(
    backendStatus,
    selectedResultJobId,
  );

  const {
    manifest: selectedResultManifest,
    results: selectedScientificResults,
    visualizations: scientificVisualizations,
    tables: scientificTables,
    reports: scientificReports,
    loading: scientificResultsLoading,
    error: scientificResultsError,
    refresh: refreshScientificResults,
  } = usePipelineResults(
    backendStatus,
    selectedResultJobId,
  );

  const {
    summary: identificationSummary,
    loading: identificationSummaryLoading,
    unavailable: identificationSummaryUnavailable,
    error: identificationSummaryError,
    refresh: refreshIdentificationSummary,
  } = useIdentificationResultSummary(
    backendStatus,
    selectedResultJobId,
  );

  const runningJobs = useMemo(
    () => jobs.filter((job) => job.status === "running").length,
    [jobs],
  );

  const engineStarted = backendStatus.running;

  useEffect(() => {
    if (
      pipelineSteps.length > 0 &&
      selectedSteps.length === 0
    ) {
      setSelectedSteps(
        pipelineSteps.map((step) => step.id),
      );
    }
  }, [pipelineSteps, selectedSteps.length]);

  useEffect(() => {
    let cancelled = false;

    async function loadBackendStatus() {
      try {
        const status = await getBackendStatus();

        if (!cancelled) {
          setBackendStatus(status);
        }
      } catch (error) {
        if (!cancelled) {
          setBackendStatus({
            ...stoppedBackendStatus,
            error: String(error),
          });
        }
      } finally {
        if (!cancelled) {
          setBackendLoading(false);
        }
      }
    }

    void loadBackendStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleBackend() {
    if (backendActionPending) {
      return;
    }

    setBackendActionPending(true);

    try {
      const status = backendStatus.running
        ? await stopBackend()
        : await startBackend();

      setBackendStatus(status);
    } catch (error) {
      setBackendStatus((current) => ({
        ...current,
        error: String(error),
      }));
    } finally {
      setBackendActionPending(false);
      setBackendLoading(false);
    }
  }
async function chooseWorkingDirectory() {
  setFileSelectionError(null);

  try {
    const directory = await selectWorkingDirectory();

    if (!directory) {
      return;
    }

    setDirectoryScanning(true);
    setWorkingDirectory(directory);
    setDetectedFiles([]);

    const files = await scanWorkingDirectory(directory);

    setDetectedFiles(files);
	const classified = classifyWorkingDirectoryFiles(files);

	setSelectedCalibrationCandidate(
	  classified.calibration ?? "",
	);
	setSelectedDatabaseCandidate(
	  classified.database ?? "",
	);
  } catch (error) {
    setFileSelectionError(String(error));
  } finally {
    setDirectoryScanning(false);
  }
}
  async function chooseCalibrationFile() {
    setFileSelectionError(null);

    try {
      const calibration =
        await selectCalibrationFile();

      if (calibration) {
        setSelectedFiles((current) => ({
          ...current,
          calibration,
        }));
      }
    } catch (error) {
      setFileSelectionError(String(error));
    }
  }

  async function chooseDatabaseFile() {
    setFileSelectionError(null);

    try {
      const database = await selectDatabaseFile();

      if (database) {
        setSelectedFiles((current) => ({
          ...current,
          database,
        }));
      }
    } catch (error) {
      setFileSelectionError(String(error));
    }
  }

  async function chooseBlankFiles() {
    setFileSelectionError(null);

    try {
      const blanks = await selectBlankFiles();

      if (blanks.length > 0) {
        setSelectedFiles((current) => ({
          ...current,
          blanks,
        }));
      }
    } catch (error) {
      setFileSelectionError(String(error));
    }
  }

  async function chooseSampleFiles() {
    setFileSelectionError(null);

    try {
      const samples = await selectSampleFiles();

      if (samples.length > 0) {
        setSelectedFiles((current) => ({
          ...current,
          samples,
        }));
      }
    } catch (error) {
      setFileSelectionError(String(error));
    }
  }

  function showIntegratedTablePreview() {
    window.dispatchEvent(
      new Event("lasso:show-result-tables"),
    );

    window.requestAnimationFrame(() => {
      document
        .querySelector(
          ".scientific-results-panel",
        )
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
    });
  }

  async function handleOpenResultFile(
    relativePath: string,
  ) {
    if (!selectedResultJobId || resultActionPending) {
      return;
    }

    const actionKey = `open:${relativePath}`;

    setResultActionPending(actionKey);
    setResultActionMessage(null);
    setResultActionError(null);

    try {
      await openResultFile(
        selectedResultJobId,
        relativePath,
      );

      setResultActionMessage(
        `Fichier ouvert : ${getPipelineFileName(
          relativePath,
        )}`,
      );
    } catch (error) {
      setResultActionError(String(error));
    } finally {
      setResultActionPending(null);
    }
  }

  async function handleExportResultFile(
    relativePath: string,
  ) {
    if (!selectedResultJobId || resultActionPending) {
      return;
    }

    const filename = getPipelineFileName(relativePath);
    const actionKey = `export:${relativePath}`;

    setResultActionPending(actionKey);
    setResultActionMessage(null);
    setResultActionError(null);

    try {
      const exportedBytes = await exportResultFile(
        selectedResultJobId,
        relativePath,
        filename,
      );

      if (exportedBytes !== null) {
        setResultActionMessage(
          `${filename} exporté avec succès ` +
            `(${formatFileSize(exportedBytes)}).`,
        );
      }
    } catch (error) {
      setResultActionError(String(error));
    } finally {
      setResultActionPending(null);
    }
  }

  function showJobResults(jobId: string) {
    setSelectedResultJobId(jobId);
    setView("results");
  }

  async function removeJob(
    jobId: string,
  ) {
    if (
      !backendStatus.running ||
      deletingJobId !== null
    ) {
      return;
    }

    const job = jobs.find(
      (candidate) =>
        candidate.source.jobId === jobId,
    );

    if (!job) {
      setJobActionError(
        "L’analyse sélectionnée est introuvable.",
      );
      return;
    }

    if (job.status === "running") {
      setJobActionError(
        "Une analyse en cours ne peut pas " +
        "être supprimée.",
      );
      return;
    }

    setDeletingJobId(jobId);
    setJobActionError(null);
    setJobDeletionMessage(
      `Suppression de « ${job.name} » en cours…`,
    );

    try {
      const result = await deletePipelineJob(
        backendStatus,
        jobId,
      );

      if (!result.deleted) {
        throw new Error(
          "Le moteur n’a pas confirmé la suppression.",
        );
      }

      if (selectedResultJobId === jobId) {
        setSelectedResultJobId(null);

        if (view === "results") {
          setView("jobs");
        }
      }

      setJobPendingDeletionId(null);

      await refreshPipelineData();

      setJobDeletionMessage(
        `Analyse « ${job.name} » supprimée. ` +
        `${formatFileSize(
          result.deletedSizeBytes,
        )} libérés.`,
      );
    } catch (error) {
      setJobActionError(String(error));
      await refreshPipelineData();
    } finally {
      setDeletingJobId(null);
    }
  }


  async function restartJob(jobId: string) {
    if (
      !backendStatus.running ||
      restartingJobId !== null
    ) {
      return;
    }

    setRestartingJobId(jobId);
    setJobActionError(null);

    try {
      await runPipelineJob(
        backendStatus,
        jobId,
      );

      await refreshPipelineData();

      await monitorPipelineJob(
        backendStatus,
        jobId,
        {
          pollingIntervalMs: 1_000,
          onUpdate: async () => {
            await refreshPipelineData();
          },
        },
      );

      await refreshPipelineData();
    } catch (error) {
      setJobActionError(String(error));
      await refreshPipelineData();
    } finally {
      setRestartingJobId(null);
    }
  }

  function reuseJobConfiguration(
    jobId: string,
  ) {
    const job = jobs.find(
      (candidate) =>
        candidate.source.jobId === jobId,
    );

    if (!job) {
      setJobActionError(
        "L'analyse sélectionnée est introuvable.",
      );
      return;
    }

    const rawConfiguration =
      job.source.parameters[
        "pipeline_configuration"
      ];

    if (
      !isNormalizedPipelineConfiguration(
        rawConfiguration,
      )
    ) {
      setJobActionError(
        "Cette analyse ne contient pas de " +
          "configuration réutilisable.",
      );
      return;
    }

    try {
      loadHistoricalPipelineConfiguration(
        rawConfiguration,
      );

      setSelectedSteps([...job.source.steps]);
      setProjectName(`Copie de ${job.name}`);
      setSelectedFiles(emptySelectedFiles);
      setFileSelectionError(null);
      setJobActionError(null);
      setUploadProgress(null);
      setView("new");
    } catch (error) {
      setJobActionError(String(error));
    }
  }

  async function createAndRunJob() {
    if (
      !backendStatus.running ||
      selectedSteps.length === 0 ||
      jobActionPending
    ) {
      return;
    }

    const validationErrors =
      validatePipelineSelection(
        selectedSteps,
        selectedFiles,
      );

    if (validationErrors.length > 0) {
      setJobActionError(
        validationErrors.join(" "),
      );
      return;
    }

    setJobActionPending(true);
    setJobActionError(null);

    try {
      const configurationValidation =
        await validateCurrentPipelineConfiguration();

      if (!configurationValidation.valid) {
        setJobActionError(
          "La configuration de la pipeline contient " +
            "des erreurs. Corrigez les paramètres " +
            "signalés avant de lancer l’analyse.",
        );
        setView("new");
        return;
      }

      const createdJob = await createPipelineJob(
        backendStatus,
        selectedSteps,
        projectName.trim() || "Analyse locale",
        configurationValidation.configuration,
      );

      await refreshPipelineData();
      setView("jobs");

      await uploadSelectedPipelineFiles(
        createdJob.jobId,
        selectedFiles,
        setUploadProgress,
      );

      await runPipelineJob(
        backendStatus,
        createdJob.jobId,
      );

      await monitorPipelineJob(
        backendStatus,
        createdJob.jobId,
        {
          pollingIntervalMs: 1_000,
          onUpdate: async () => {
            await refreshPipelineData();
          },
        },
      );

      await refreshPipelineData();
    } catch (error) {
      setJobActionError(String(error));
      await refreshPipelineData();
    } finally {
      setUploadProgress(null);
      setJobActionPending(false);
    }
  }

  function toggleStep(stepId: string) {
    setSelectedSteps((current) =>
      current.includes(stepId)
        ? current.filter((id) => id !== stepId)
        : [...current, stepId],
    );
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="header-content">
          <div className="brand">
            <div className="brand-icon">
              <Activity size={26} />
            </div>

            <div>
              <h1>LASSO Pipeline Desktop</h1>
              <p>
                Analyse HRMS locale, persistante et sécurisée
              </p>
            </div>
          </div>

          <div className="engine-actions">
            <div
              className={`engine-status ${
                engineStarted
                  ? "engine-online"
                  : "engine-offline"
              }`}
            >
              <span className="engine-dot" />
              {backendLoading
                ? "Vérification du moteur…"
                : engineStarted
                  ? "Moteur local actif"
                  : "Moteur arrêté"}
            </div>

            <button
              className="button button-secondary"
              onClick={() => void toggleBackend()}
              disabled={
                backendLoading || backendActionPending
              }
            >
              <Server size={17} />
              {backendActionPending
                ? "Veuillez patienter…"
                : engineStarted
                  ? "Arrêter"
                  : "Démarrer"}
            </button>
          </div>
        </div>
      </header>

      {backendStatus.error && (
        <div className="backend-error-panel">
          <strong>Échec du démarrage du moteur</strong>
          <span>{backendStatus.error}</span>
        </div>
      )}

      {engineStarted && (
        <div className="pipeline-data-toolbar">
          <span>
            {pipelineDataLoading
              ? "Chargement des données du moteur…"
              : `${pipelineSteps.length} étapes · ${jobs.length} analyses`}
          </span>

          <button
            className="refresh-data-button"
            onClick={() => void refreshPipelineData()}
            disabled={pipelineDataLoading}
          >
            <RefreshCw
              size={14}
              className={
                pipelineDataLoading ? "icon-spinning" : ""
              }
            />
            Actualiser
          </button>
        </div>
      )}

      {pipelineDataError && (
        <div className="backend-error-panel">
          <strong>Impossible de charger les données</strong>
          <span>{pipelineDataError}</span>
        </div>
      )}

      {jobActionError && (
        <div className="backend-error-panel">
          <strong>Action impossible sur l’analyse</strong>
          <span>{jobActionError}</span>
        </div>
      )}

      {jobDeletionMessage && (
        <div className="job-deletion-success">
          <CheckCircle2 size={18} />
          <span>{jobDeletionMessage}</span>
        </div>
      )}

      <div className="application-layout">
        <aside className="sidebar">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                className={`navigation-item ${
                  view === item.id
                    ? "navigation-active"
                    : ""
                }`}
                onClick={() => setView(item.id)}
              >
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </aside>

        <section className="main-content">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
          >
{view === "logs" && (
  <>
    <div className="page-heading">
      <div>
        <h2>Journal d'exécution</h2>
        <p>
          Suivi des opérations et diagnostic des erreurs
          du moteur scientifique.
        </p>
      </div>
    </div>

    <div className="panel">
      <label htmlFor="logs-job-selector">
        Analyse à consulter
      </label>

      <select
        id="logs-job-selector"
        value={selectedResultJobId ?? ""}
        onChange={(event) =>
          setSelectedResultJobId(
            event.target.value || null,
          )
        }
      >
        <option value="">
          Sélectionner une analyse
        </option>

        {jobs.map((job) => (
          <option key={job.id} value={job.id}>
            {job.name} ({job.status})
          </option>
        ))}
      </select>
    </div>

    {selectedResultJobId ? (
      <JobLogsPanel
        backendStatus={backendStatus}
        jobId={selectedResultJobId}
      />
    ) : (
      <div className="scientific-results-empty">
        Sélectionnez une analyse pour consulter
        son journal d'exécution.
      </div>
    )}
  </>
)}
            {view === "overview" && (
              <>
                <div className="page-heading">
                  <div>
                    <h2>Vue d’ensemble</h2>
                    <p>
                      Suivez le moteur local et reprenez vos
                      analyses.
                    </p>
                  </div>

                  <button
                    className="button button-primary"
                    onClick={() => setView("new")}
                  >
                    <Play size={17} />
                    Nouvelle analyse
                  </button>
                </div>

                <div className="statistics-grid">
                  <article className="card statistic-card">
                    <div>
                      <span>Moteur</span>
                      <strong>
                        {engineStarted
                          ? "Disponible"
                          : "Arrêté"}
                      </strong>
                    </div>
                    <Server />
                  </article>

                  <article className="card statistic-card">
                    <div>
                      <span>Jobs en cours</span>
                      <strong>{runningJobs}</strong>
                    </div>
                    <RefreshCw />
                  </article>

                  <article className="card statistic-card">
                    <div>
                      <span>Analyses conservées</span>
                      <strong>{jobs.length}</strong>
                    </div>
                    <FolderOpen />
                  </article>
                </div>

                <article className="card recent-activity">
                  <div className="card-title">
                    <h3>Activité récente</h3>
                  </div>

                  {jobs.length === 0 && (
                    <div className="empty-state">
                      Aucune analyse persistante.
                    </div>
                  )}

                  {jobs.slice(0, 3).map((job) => (
                    <div
                      className="activity-row"
                      key={job.id}
                    >
                      <div className="job-description">
                        <strong>{job.name}</strong>
                        <span>
                          {job.step} · {job.updated}
                        </span>
                      </div>

                      <div className="job-progress">
                        <div className="progress-label">
                          <span>Progression</span>
                          <span>{job.progress}%</span>
                        </div>

                        <ProgressBar
                          value={job.progress}
                          error={job.status === "error"}
                        />
                      </div>

                      <StatusBadge status={job.status} />
                    </div>
                  ))}
                </article>
              </>
            )}

            {view === "new" && (
              <>
                <div className="page-heading">
                  <div>
                    <h2>Nouvelle analyse</h2>
                    <p>
                      Choisissez les étapes. Le moteur vérifiera
                      leurs prérequis.
                    </p>
                  </div>
                </div>

                <PipelineConfigurationPanel
                  schema={pipelineConfigurationSchema}
                  configuration={pipelineConfiguration}
                  presets={pipelinePresets}
                  activePresetId={activePipelinePresetId}
                  presetValidation={pipelinePresetValidation}
                  validation={pipelineConfigurationValidation}
                  loading={pipelineConfigurationLoading}
                  validating={pipelineConfigurationValidating}
                  error={pipelineConfigurationError}
                  onParameterChange={
                    setPipelineConfigurationParameter
                  }
                  onResetParameter={
                    resetPipelineConfigurationParameter
                  }
                  onResetSection={
                    resetPipelineConfigurationSection
                  }
                  onResetAll={
                    resetPipelineConfiguration
                  }
                  onApplyPreset={
                    applyPipelinePreset
                  }
                  onImportPreset={
                    importPipelinePreset
                  }
                  onValidate={
                    validateCurrentPipelineConfiguration
                  }
                />

                <article className="card pipeline-card">
                  <label className="project-field">
                    <span>Nom de l’analyse</span>
                    <input
                      type="text"
                      value={projectName}
                      onChange={(event) =>
                        setProjectName(event.target.value)
                      }
                      placeholder="Ex. Campagne Seine · Lot 04"
                    />
                  </label>

                  <h3>Étapes de la pipeline</h3>

                  <div className="steps-grid">
                    {pipelineSteps.map((step, index) => (
                      <label
                        className="step-option"
                        key={step.id}
                      >
                        <input
                          type="checkbox"
                          checked={selectedSteps.includes(
                            step.id,
                          )}
                          onChange={() =>
                            toggleStep(step.id)
                          }
                        />

                        <span className="step-number">
                          {index + 1}
                        </span>

                        <span>{step.label}</span>
                      </label>
                    ))}
                  </div>
		<div className="working-directory-selection">
  <button
    type="button"
    className="file-selection-button"
    onClick={() => void chooseWorkingDirectory()}
    disabled={directoryScanning}
  >
    <FolderOpen size={17} />
    <span>
      <strong>Choisir un dossier de travail</strong>
      <small>
        {directoryScanning
          ? "Analyse du dossier en cours..."
          : workingDirectory
            ? getFileName(workingDirectory)
            : "Détecter les fichiers d'entrée"}
      </small>
    </span>
  </button>

  {workingDirectory && !directoryScanning && (
    <div className="working-directory-inventory">
      <p>
        <strong>{detectedFiles.length}</strong>
        {" fichier(s) compatible(s) détecté(s)"}
      </p>

      {detectedFiles.length === 0 ? (
        <p>Aucun fichier compatible trouvé.</p>
      ) : (
        <ul>
          {detectedFiles.map((file) => (
            <li key={file} title={file}>
              {getFileName(file)}
            </li>
          ))}
        </ul>
      )}
<div className="working-directory-summary">
  <p>
    Échantillons : {classifiedFiles.samples.length}
  </p>
  <p>
    Blanks : {classifiedFiles.blanks.length}
  </p>
 <p>
  Calibration CCS :{" "}
  {resolvedFiles.calibration
    ? getFileName(resolvedFiles.calibration)
    : "Non sélectionnée"}
</p>
<p>
  Base d'identification :{" "}
  {resolvedFiles.database
    ? getFileName(resolvedFiles.database)
    : "Non sélectionnée"}
</p>
</div>
{classifiedFiles.calibrationCandidates.length > 1 && (
  <label className="working-directory-choice">
    <span>Choisir la calibration CCS</span>
    <select
      value={selectedCalibrationCandidate}
      onChange={(event) =>
        setSelectedCalibrationCandidate(event.target.value)
      }
    >
      <option value="">Sélectionner un fichier CSV</option>
      {classifiedFiles.calibrationCandidates.map((file) => (
        <option key={file} value={file}>
          {getFileName(file)}
        </option>
      ))}
    </select>
  </label>
)}

{classifiedFiles.databaseCandidates.length > 1 && (
  <label className="working-directory-choice">
    <span>Choisir la base d'identification</span>
    <select
      value={selectedDatabaseCandidate}
      onChange={(event) =>
        setSelectedDatabaseCandidate(event.target.value)
      }
    >
      <option value="">Sélectionner un fichier HDF5</option>
      {classifiedFiles.databaseCandidates.map((file) => (
        <option key={file} value={file}>
          {getFileName(file)}
        </option>
      ))}
    </select>
  </label>
)}
{hasAmbiguousFiles && (
  <div className="selection-error" role="alert">
    Plusieurs fichiers de calibration ou bases
    d'identification ont été détectés.
    Sélectionne les fichiers appropriés avant
    de poursuivre.
  </div>
)}
<button
  type="button"
  className="file-selection-button"
  disabled={
    directoryScanning ||
    detectedFiles.length === 0 ||
    hasAmbiguousFiles
  }
  onClick={() => {
    setSelectedFiles(resolvedFiles);
    setFileSelectionError(null);
  }}
>
  <span>
    <strong>
      Utiliser ces fichiers pour l'analyse
    </strong>
    <small>
      Appliquer les fichiers détectés aux quatre catégories
    </small>
  </span>
</button>
    </div>
  )}
</div>
                  <div className="file-selection-grid">
                    <button
                      type="button"
                      className="file-selection-button"
                      onClick={() =>
                        void chooseCalibrationFile()
                      }
                    >
                      <FolderOpen size={17} />

                      <span>
                        <strong>Calibration CCS</strong>
                        <small>
                          {selectedFiles.calibration
                            ? getFileName(
                                selectedFiles.calibration,
                              )
                            : "Aucun fichier CSV"}
                        </small>
                      </span>
                    </button>

                    <button
                      type="button"
                      className="file-selection-button"
                      onClick={() =>
                        void chooseDatabaseFile()
                      }
                    >
                      <Database size={17} />

                      <span>
                        <strong>
                          Base d’identification
                        </strong>
                        <small>
                          {selectedFiles.database
                            ? getFileName(
                                selectedFiles.database,
                              )
                            : "Aucun fichier H5/HDF5"}
                        </small>
                      </span>
                    </button>

                    <button
                      type="button"
                      className="file-selection-button"
                      onClick={() =>
                        void chooseBlankFiles()
                      }
                    >
                      <FolderOpen size={17} />

                      <span>
                        <strong>Blanks</strong>
                        <small>
                          {selectedFiles.blanks.length > 0
                            ? `${selectedFiles.blanks.length} fichier(s)`
                            : "Aucun fichier Parquet"}
                        </small>
                      </span>
                    </button>

                    <button
                      type="button"
                      className="file-selection-button"
                      onClick={() =>
                        void chooseSampleFiles()
                      }
                    >
                      <UploadCloud size={17} />

                      <span>
                        <strong>Échantillons</strong>
                        <small>
                          {selectedFiles.samples.length > 0
                            ? `${selectedFiles.samples.length} fichier(s)`
                            : "Aucun fichier Parquet"}
                        </small>
                      </span>
                    </button>
                  </div>

                  {fileSelectionError && (
                    <div className="selection-error">
                      {fileSelectionError}
                    </div>
                  )}

                  {uploadProgress &&
                    uploadProgress.total > 0 && (
                      <div className="upload-progress">
                        <div className="progress-label">
                          <span>
                            Transfert des fichiers
                          </span>
                          <span>
                            {uploadProgress.completed}/
                            {uploadProgress.total}
                          </span>
                        </div>

                        <ProgressBar
                          value={
                            uploadProgress.total > 0
                              ? (
                                  uploadProgress.completed /
                                  uploadProgress.total
                                ) * 100
                              : 0
                          }
                        />

                        {uploadProgress.currentFile && (
                          <small>
                            {getFileName(
                              uploadProgress.currentFile,
                            )}
                          </small>
                        )}
                      </div>
                    )}

                  <div className="pipeline-actions">
                    <button
                      className="button button-primary"
                      disabled={
                        !engineStarted ||
                        selectedSteps.length === 0 ||
                        pipelineConfigurationLoading ||
                        pipelineConfigurationValidating ||
                        !pipelineConfigurationSchema ||
                        jobActionPending
                      }
                      onClick={() =>
                        void createAndRunJob()
                      }
                    >
                      <Play size={17} />
                      {jobActionPending
                        ? "Analyse en cours…"
                        : "Créer et lancer"}
                    </button>
                  </div>
                </article>
              </>
            )}

            {view === "jobs" && (
              <>
                <div className="page-heading">
                  <div>
                    <h2>Analyses récentes</h2>
                    <p>
                      Les jobs seront restaurés depuis leur état
                      persistant.
                    </p>
                  </div>
                </div>

                <div className="jobs-list">
                  {jobs.length === 0 && (
                    <article className="card empty-state">
                      Aucun job n'a encore été créé.
                    </article>
                  )}

                  {jobs.map((job) => (
                    <article
                      className="card job-card"
                      key={job.id}
                    >
                      <div className="job-description">
                        <strong>{job.name}</strong>
                        <span>
                          ID {job.id} · {job.step}
                        </span>
                      </div>

                      <div className="job-progress">
                        <div className="progress-label">
                          <span>{job.updated}</span>
                          <span>{job.progress}%</span>
                        </div>

                        <ProgressBar
                          value={job.progress}
                          error={job.status === "error"}
                        />
                      </div>

                      <div className="job-card-actions">
                        <StatusBadge status={job.status} />

                        <button
                          type="button"
                          className="reuse-config-button"
                          disabled={
                            !engineStarted ||
                            !pipelineConfigurationSchema
                          }
                          onClick={() =>
                            reuseJobConfiguration(
                              job.source.jobId,
                            )
                          }
                        >
                          <Settings2 size={14} />
                          Réutiliser la configuration
                        </button>

                        <button
                          type="button"
                          className="view-results-button"
                          disabled={!engineStarted}
                          onClick={() =>
                            showJobResults(
                              job.source.jobId,
                            )
                          }
                        >
                          <Database size={14} />
                          Voir les fichiers
                        </button>

                        <button
                type="button"
                className="delete-job-button"
                disabled={
                  !engineStarted ||
                  job.status === "running" ||
                  deletingJobId !== null
                }
                title={
                  job.status === "running"
                    ? (
                        "Une analyse en cours ne peut " +
                        "pas être supprimée"
                      )
                    : (
                        "Supprimer définitivement " +
                        "cette analyse et ses fichiers"
                      )
                }
                onClick={() => {
                  setJobActionError(null);
                  setJobDeletionMessage(null);
                  setJobPendingDeletionId(
                    job.source.jobId,
                  );
                }}
              >
                <Trash2 size={14} />

                {deletingJobId ===
                job.source.jobId
                  ? "Suppression…"
                  : "Supprimer"}
              </button>

              {(job.status === "error" ||
                          job.status === "interrupted") && (
                          <button
                            type="button"
                            className="restart-job-button"
                            disabled={
                              !engineStarted ||
                              restartingJobId !== null
                            }
                            onClick={() =>
                              void restartJob(
                                job.source.jobId,
                              )
                            }
                          >
                            <RefreshCw
                              size={14}
                              className={
                                restartingJobId ===
                                job.source.jobId
                                  ? "icon-spinning"
                                  : ""
                              }
                            />

                            {restartingJobId ===
                            job.source.jobId
                              ? "Relance…"
                              : "Relancer"}
                          </button>
                        )}
                      </div>

                      {jobPendingDeletionId ===
                        job.source.jobId && (
                        <div
                          className="job-delete-confirmation"
                          role="alertdialog"
                          aria-modal="false"
                          aria-labelledby={
                            `delete-job-title-${job.id}`
                          }
                        >
                          <div>
                            <strong
                              id={`delete-job-title-${job.id}`}
                            >
                              Supprimer définitivement cette analyse ?
                            </strong>

                            <span>
                              Les fichiers d’entrée copiés, les
                              résultats, les journaux et les données
                              intermédiaires seront supprimés. Cette
                              action est irréversible.
                            </span>
                          </div>

                          <div className="job-delete-confirmation-actions">
                            <button
                              type="button"
                              className="button button-secondary"
                              disabled={
                                deletingJobId !== null
                              }
                              onClick={() =>
                                setJobPendingDeletionId(null)
                              }
                            >
                              Annuler
                            </button>

                            <button
                              type="button"
                              className="delete-job-confirm-button"
                              disabled={
                  deletingJobId !== null
                }
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();

                                void removeJob(
                                  job.source.jobId,
                                );
                              }}
                            >
                              <Trash2 size={14} />

                              {deletingJobId ===
                              job.source.jobId
                                ? "Suppression…"
                                : "Confirmer la suppression"}
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </>
            )}

            {view === "results" && (
              <>
                <div className="page-heading">
                  <div>
                    <h2>Résultats</h2>
                    <p>
                      {selectedResultJob
                        ? `Fichiers du job ${selectedResultJob.name}`
                        : "Sélectionnez une analyse pour consulter ses fichiers."}
                    </p>
                  </div>

                  {selectedResultJobId && (
                    <button
                      className="button button-secondary"
                      disabled={resultFilesLoading}
                      onClick={() =>
                        void refreshResultFiles()
                      }
                    >
                      <RefreshCw
                        size={17}
                        className={
                          resultFilesLoading
                            ? "icon-spinning"
                            : ""
                        }
                      />
                      Actualiser
                    </button>
                  )}
                </div>

                {selectedResultJobId &&
                  scientificResultsLoading && (
                    <article className="card empty-state">
                      Chargement du manifeste scientifique…
                    </article>
                  )}

                {scientificResultsError && (
                  <div className="backend-error-panel">
                    <strong>
                      Impossible de charger le manifeste des résultats
                    </strong>
                    <span>{scientificResultsError}</span>
                  </div>
                )}

                {selectedResultManifest &&
                  !scientificResultsLoading && (
                    <article className="card result-manifest-summary">
                      <div>
                        <strong>
                          {selectedScientificResults.length}
                        </strong>
                        <span>résultat(s) scientifique(s)</span>
                      </div>

                      <div>
                        <strong>
                          {scientificVisualizations.length}
                        </strong>
                        <span>visualisation(s)</span>
                      </div>

                      <div>
                        <strong>{scientificTables.length}</strong>
                        <span>table(s)</span>
                      </div>

                      <div>
                        <strong>{scientificReports.length}</strong>
                        <span>rapport(s)</span>
                      </div>

                      <button
                        type="button"
                        className="refresh-data-button"
                        disabled={scientificResultsLoading}
                        onClick={() =>
                          void refreshScientificResults()
                        }
                      >
                        <RefreshCw size={14} />
                        Actualiser le manifeste
                      </button>
                    </article>
                  )}

                {selectedResultJobId &&
                  selectedResultManifest &&
                  !scientificResultsLoading && (
                    <ScientificResultsPanel
  historicalConfiguration={
    isNormalizedPipelineConfiguration(
      selectedResultJob?.source.parameters[
        "pipeline_configuration"
      ],
    )
      ? selectedResultJob!.source.parameters[
          "pipeline_configuration"
        ] as NormalizedPipelineConfiguration
      : null
  }
                      backendStatus={backendStatus}
                      jobId={selectedResultJobId}
                      identificationSummary={
                        identificationSummary
                      }
                      identificationSummaryLoading={
                        identificationSummaryLoading
                      }
                      identificationSummaryUnavailable={
                        identificationSummaryUnavailable
                      }
                      identificationSummaryError={
                        identificationSummaryError
                      }
                      onRefreshIdentificationSummary={
                        refreshIdentificationSummary
                      }
                      results={selectedScientificResults}
                      visualizations={
                        scientificVisualizations
                      }
                      tables={scientificTables}
                      reports={scientificReports}
                      pendingAction={
                        resultActionPending
                      }
                      onOpen={
                        handleOpenResultFile
                      }
                      onExport={
                        handleExportResultFile
                      }
                    />
                  )}

                {!selectedResultJobId && (
                  <article className="card empty-state">
                    Ouvrez « Analyses récentes », puis cliquez
                    sur « Voir les fichiers ».
                  </article>
                )}

                {resultFilesError && (
                  <div className="backend-error-panel">
                    <strong>
                      Impossible de charger les fichiers
                    </strong>
                    <span>{resultFilesError}</span>
                  </div>
                )}

                {resultActionError && (
                  <div className="backend-error-panel">
                    <strong>
                      Action impossible sur le fichier
                    </strong>
                    <span>{resultActionError}</span>
                  </div>
                )}

                {resultActionMessage && (
                  <div className="result-action-success">
                    {resultActionMessage}
                  </div>
                )}

                {selectedResultJobId &&
                  !resultFilesLoading &&
                  !resultFilesError &&
                  selectedJobFiles.length === 0 && (
                    <article className="card empty-state">
                      Ce job ne contient encore aucun fichier.
                    </article>
                  )}

                {selectedResultJobId &&
                  selectedJobFiles.length > 0 && (
                    <div className="result-groups">
                      {[
                        {
                          key: "output" as const,
                          title: "Fichiers de sortie",
                        },
                        {
                          key: "log" as const,
                          title: "Journaux",
                        },
                        {
                          key: "intermediate" as const,
                          title: "Résultats intermédiaires",
                        },
                        {
                          key: "input" as const,
                          title: "Fichiers d’entrée",
                        },
                      ].map((group) => {
                        const groupFiles =
                          filesByCategory[group.key];

                        if (groupFiles.length === 0) {
                          return null;
                        }

                        return (
                          <article
                            className="card result-group"
                            key={group.key}
                          >
                            <div className="card-title">
                              <h3>{group.title}</h3>
                              <span>
                                {groupFiles.length} fichier(s)
                              </span>
                            </div>

                            {groupFiles.map((file) => (
                              <div
                                className="result-file-row"
                                key={file.relativePath}
                              >
                                <Database size={18} />

                                <div>
                                  <strong>
                                    {getPipelineFileName(
                                      file.relativePath,
                                    )}
                                  </strong>
                                  <span>
                                    {file.relativePath}
                                  </span>
                                </div>

                                <small>
                                  {formatFileSize(
                                    file.sizeBytes,
                                  )}
                                </small>

                                <div className="result-file-actions">
                                  <button
                                    type="button"
                                    disabled={
                                      resultActionPending !== null
                                    }
                                    title={
                                      isParquetResult(
                                        file.relativePath,
                                      )
                                        ? (
                                            "Afficher ce fichier dans " +
                                            "la prévisualisation tabulaire"
                                          )
                                        : (
                                            "Ouvrir avec l’application " +
                                            "système"
                                          )
                                    }
                                    onClick={() => {
                                      if (
                                        isParquetResult(
                                          file.relativePath,
                                        )
                                      ) {
                                        showIntegratedTablePreview();
                                        return;
                                      }

                                      void handleOpenResultFile(
                                        file.relativePath,
                                      );
                                    }}
                                  >
                                    {isParquetResult(
                                      file.relativePath,
                                    )
                                      ? "Voir dans Tables"
                                      : resultActionPending ===
                                          `open:${file.relativePath}`
                                        ? "Ouverture…"
                                        : "Ouvrir"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={
                                      resultActionPending !== null
                                    }
                                    onClick={() =>
                                      void handleExportResultFile(
                                        file.relativePath,
                                      )
                                    }
                                  >
                                    {resultActionPending ===
                                    `export:${file.relativePath}`
                                      ? "Export…"
                                      : "Exporter sous…"}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </article>
                        );
                      })}
                    </div>
                  )}
              </>
            )}

          </motion.div>
        </section>
      </div>
    </main>
  );
}

export default App;
