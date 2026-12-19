import type { BackendStatus } from "./backend";

export type PipelineJobStatus =
  | "created"
  | "running"
  | "success"
  | "error"
  | "interrupted";

export type PipelineJob = {
  jobId: string;
  status: PipelineJobStatus;
  steps: string[];
  parameters: Record<string, unknown>;
  progress: number;
  currentStep: string | null;
  message: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  error: {
    type: string;
    message: string;
  } | null;
  result: Record<string, unknown> | null;
  workingDir: string;
};

export type JobLogMode = "console" | "diagnostic";

type ApiJobResponse = {
  job_id: string;
  status: PipelineJobStatus;
  steps: string[];
  parameters: Record<string, unknown>;
  progress: number;
  current_step: string | null;
  message: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  error: {
    type: string;
    message: string;
  } | null;
  result: Record<string, unknown> | null;
  working_dir: string;
};

function requireConnection(
  backend: BackendStatus,
): {
  baseUrl: string;
  token: string;
} {
  if (
    !backend.running ||
    !backend.baseUrl ||
    !backend.token
  ) {
    throw new Error(
      "Le moteur local n'est pas disponible.",
    );
  }

  return {
    baseUrl: backend.baseUrl,
    token: backend.token,
  };
}

async function apiRequest<T>(
  backend: BackendStatus,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const { baseUrl, token } = requireConnection(backend);

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    let detail = `Erreur HTTP ${response.status}`;

    try {
      const payload = (await response.json()) as {
        detail?: string;
      };

      if (payload.detail) {
        detail = payload.detail;
      }
    } catch {
      // La réponse n'était pas au format JSON.
    }

    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

function mapJob(job: ApiJobResponse): PipelineJob {
  return {
    jobId: job.job_id,
    status: job.status,
    steps: job.steps,
    parameters: job.parameters,
    progress: job.progress,
    currentStep: job.current_step,
    message: job.message,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    error: job.error,
    result: job.result,
    workingDir: job.working_dir,
  };
}

export async function fetchPipelineSteps(
  backend: BackendStatus,
): Promise<string[]> {
  return apiRequest<string[]>(
    backend,
    "/api/v1/steps",
  );
}

export async function fetchPipelineJobs(
  backend: BackendStatus,
): Promise<PipelineJob[]> {
  const jobs = await apiRequest<ApiJobResponse[]>(
    backend,
    "/api/v1/jobs",
  );

  return jobs.map(mapJob);
}

export type PipelineJobLogs = {
  content: string;
  nextOffset: number;
  hasMore: boolean;
};

type ApiJobLogsResponse = {
  content: string;
  next_offset: number;
  has_more: boolean;
};

export async function fetchJobLogs(
  backend: BackendStatus,
  jobId: string,
  offset = 0,
  mode: JobLogMode = "console",
): Promise<PipelineJobLogs> {
  const response = await apiRequest<ApiJobLogsResponse>(
    backend,
    `/api/v1/jobs/${encodeURIComponent(jobId)}/logs` +
      `?offset=${offset}&mode=${mode}`,
  );

  return {
    content: response.content,
    nextOffset: response.next_offset,
    hasMore: response.has_more,
  };
}

export async function createPipelineJob(
  backend: BackendStatus,
  steps: string[],
  projectName: string,
  pipelineConfiguration:
    NormalizedPipelineConfiguration,
): Promise<PipelineJob> {
  const job = await apiRequest<ApiJobResponse>(
    backend,
    "/api/v1/jobs",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        steps,
        parameters: {
          project: projectName,
          pipeline_configuration:
            pipelineConfiguration,
        },
      }),
    },
  );

  return mapJob(job);
}

export async function runPipelineJob(
  backend: BackendStatus,
  jobId: string,
): Promise<PipelineJob> {
  const job = await apiRequest<ApiJobResponse>(
    backend,
    `/api/v1/jobs/${encodeURIComponent(jobId)}/run`,
    {
      method: "POST",
    },
  );

  return mapJob(job);
}

export type PipelineJobDeletionResult = {
  jobId: string;
  deleted: boolean;
  deletedSizeBytes: number;
};

type ApiJobDeletionResult = {
  job_id: string;
  deleted: boolean;
  deleted_size_bytes: number;
};

export async function deletePipelineJob(
  backend: BackendStatus,
  jobId: string,
): Promise<PipelineJobDeletionResult> {
  const result =
    await apiRequest<ApiJobDeletionResult>(
      backend,
      `/api/v1/jobs/${encodeURIComponent(
        jobId,
      )}`,
      {
        method: "DELETE",
      },
    );

  return {
    jobId: result.job_id,
    deleted: result.deleted,
    deletedSizeBytes:
      result.deleted_size_bytes,
  };
}


export async function fetchPipelineJob(
  backend: BackendStatus,
  jobId: string,
): Promise<PipelineJob> {
  const job = await apiRequest<ApiJobResponse>(
    backend,
    `/api/v1/jobs/${encodeURIComponent(jobId)}`,
  );

  return mapJob(job);
}

export type PipelineFileCategory =
  | "input"
  | "intermediate"
  | "output"
  | "log"
  | "state"
  | "metadata";

export type PipelineFile = {
  relativePath: string;
  sizeBytes: number;
  category: PipelineFileCategory;
};

type ApiFileResponse = {
  relative_path: string;
  size_bytes: number;
  category: PipelineFileCategory;
};

export async function fetchPipelineFiles(
  backend: BackendStatus,
  jobId: string,
): Promise<PipelineFile[]> {
  const files = await apiRequest<ApiFileResponse[]>(
    backend,
    `/api/v1/jobs/${encodeURIComponent(jobId)}/files`,
  );

  return files.map((file) => ({
    relativePath: file.relative_path,
    sizeBytes: file.size_bytes,
    category: file.category,
  }));
}

export type PipelineParameterType =
  | "boolean"
  | "integer"
  | "number"
  | "string";

export type PipelineParameterSchema = {
  path: string;
  label: string;
  type: PipelineParameterType;
  default: boolean | number | string;
  required: boolean;
  description: string | null;
  unit: string | null;
  minimum: number | null;
  maximum: number | null;
  step: number | null;
  choices: string[] | null;
  group: string | null;
};

export type PipelineSectionSchema = {
  id: string;
  label: string;
  className: string;
  parameters: PipelineParameterSchema[];
};

export type PipelineSchema = {
  version: number;
  sections: PipelineSectionSchema[];
};

/**
 * Configuration éditable envoyée par l'interface.
 *
 * Les paramètres imbriqués utilisent des chemins pointés :
 * "weights.mz", "tolerances.ccs_percent", etc.
 */
export type PipelineConfiguration = Record<
  string,
  Record<string, unknown>
>;

/**
 * Configuration normalisée renvoyée par l'API.
 *
 * Les chemins pointés y sont reconstruits en objets imbriqués.
 */
export type NormalizedPipelineConfiguration = Record<
  string,
  Record<string, unknown>
>;

export type ConfigurationValidationResult = {
  valid: boolean;
  configuration: NormalizedPipelineConfiguration;
  errors: string[];
};

type ApiPipelineSectionSchema = {
  id: string;
  label: string;
  class_name: string;
  parameters: PipelineParameterSchema[];
};

type ApiPipelineSchema = {
  version: number;
  sections: ApiPipelineSectionSchema[];
};

type ApiConfigurationValidationResult = {
  valid: boolean;
  configuration: NormalizedPipelineConfiguration;
  errors: string[];
};

function mapPipelineSchema(
  schema: ApiPipelineSchema,
): PipelineSchema {
  return {
    version: schema.version,
    sections: schema.sections.map((section) => ({
      id: section.id,
      label: section.label,
      className: section.class_name,
      parameters: section.parameters,
    })),
  };
}

export async function fetchPipelineSchema(
  backend: BackendStatus,
): Promise<PipelineSchema> {
  const schema = await apiRequest<ApiPipelineSchema>(
    backend,
    "/api/v1/pipeline/schema",
  );

  return mapPipelineSchema(schema);
}

export async function validatePipelineConfiguration(
  backend: BackendStatus,
  configuration: PipelineConfiguration,
): Promise<ConfigurationValidationResult> {
  return apiRequest<ApiConfigurationValidationResult>(
    backend,
    "/api/v1/pipeline/configuration/validate",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        configuration,
      }),
    },
  );
}

export type PipelinePreset = {
  formatVersion: number;
  schemaVersion: number;
  id: string | null;
  name: string;
  description: string;
  builtIn: boolean;
  createdAt: string | null;
  configuration: NormalizedPipelineConfiguration;
};

export type PipelinePresetValidationResult = {
  valid: boolean;
  preset: PipelinePreset | null;
  errors: string[];
};

type ApiPipelinePreset = {
  format_version: number;
  schema_version: number;
  id: string | null;
  name: string;
  description: string;
  built_in: boolean;
  created_at: string | null;
  configuration: NormalizedPipelineConfiguration;
};

type ApiPipelinePresetValidationResult = {
  valid: boolean;
  preset: ApiPipelinePreset | null;
  errors: string[];
};

function mapPipelinePreset(
  preset: ApiPipelinePreset,
): PipelinePreset {
  return {
    formatVersion: preset.format_version,
    schemaVersion: preset.schema_version,
    id: preset.id,
    name: preset.name,
    description: preset.description,
    builtIn: preset.built_in,
    createdAt: preset.created_at,
    configuration: preset.configuration,
  };
}

export async function fetchPipelinePresets(
  backend: BackendStatus,
): Promise<PipelinePreset[]> {
  const presets = await apiRequest<ApiPipelinePreset[]>(
    backend,
    "/api/v1/pipeline/presets",
  );

  return presets.map(mapPipelinePreset);
}

export async function validatePipelinePreset(
  backend: BackendStatus,
  preset: Record<string, unknown>,
): Promise<PipelinePresetValidationResult> {
  const result =
    await apiRequest<ApiPipelinePresetValidationResult>(
      backend,
      "/api/v1/pipeline/presets/validate",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          preset,
        }),
      },
    );

  return {
    valid: result.valid,
    preset: result.preset
      ? mapPipelinePreset(result.preset)
      : null,
    errors: result.errors,
  };
}

export type PipelineResultKind =
  | "image"
  | "html"
  | "table"
  | "text"
  | "file";

export type PipelineResultEntry = {
  id: string;
  title: string;
  group: string;
  kind: PipelineResultKind;
  format: string;
  relativePath: string;
  sizeBytes: number;
  order: number;
};

export type PipelineResultManifest = {
  version: number;
  jobId: string;
  results: PipelineResultEntry[];
};

type ApiPipelineResultEntry = {
  id: string;
  title: string;
  group: string;
  kind: PipelineResultKind;
  format: string;
  relative_path: string;
  size_bytes: number;
  order: number;
};

type ApiPipelineResultManifest = {
  version: number;
  job_id: string;
  results: ApiPipelineResultEntry[];
};

export async function fetchPipelineResultManifest(
  backend: BackendStatus,
  jobId: string,
): Promise<PipelineResultManifest> {
  const manifest =
    await apiRequest<ApiPipelineResultManifest>(
      backend,
      `/api/v1/jobs/${encodeURIComponent(jobId)}/results`,
    );

  return {
    version: manifest.version,
    jobId: manifest.job_id,
    results: manifest.results.map((result) => ({
      id: result.id,
      title: result.title,
      group: result.group,
      kind: result.kind,
      format: result.format,
      relativePath: result.relative_path,
      sizeBytes: result.size_bytes,
      order: result.order,
    })),
  };
}

function encodeRelativePath(
  relativePath: string,
): string {
  return relativePath
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

export async function fetchPipelineResultBlob(
  backend: BackendStatus,
  jobId: string,
  relativePath: string,
): Promise<Blob> {
  const { baseUrl, token } = requireConnection(backend);

  const encodedJobId = encodeURIComponent(jobId);
  const encodedPath = encodeRelativePath(relativePath);

  const response = await fetch(
    `${baseUrl}/api/v1/jobs/${encodedJobId}/files/${encodedPath}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "image/png,image/jpeg,image/svg+xml,text/plain,text/html",
      },
    },
  );

  if (!response.ok) {
    let detail = `Erreur HTTP ${response.status}`;

    try {
      const payload = (await response.json()) as {
        detail?: string;
      };

      if (payload.detail) {
        detail = payload.detail;
      }
    } catch {
      // La réponse d'erreur n'était pas au format JSON.
    }

    throw new Error(detail);
  }

  return response.blob();
}

export type PipelineTableColumn = {
  name: string;
  type: string;
};

export type PipelineTableCell =
  | boolean
  | number
  | string
  | null
  | number[]
  | string[];

export type PipelineTableFilterOperator =
  | "eq"
  | "ne"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "contains"
  | "starts_with"
  | "is_null"
  | "not_null"
  | "is_empty"
  | "not_empty"
  | "not_true";

export type PipelineTableFilter = {
  column: string;
  operator: PipelineTableFilterOperator;
  value?: boolean | number | string | null;
};

export type PipelineTablePreview = {
  resultId: string;
  format: string;
  columns: PipelineTableColumn[];
  rows: Array<Record<string, PipelineTableCell>>;
  offset: number;
  limit: number;
  returned: number;
  total: number;
  hasMore: boolean;
  sortBy: string | null;
  sortDirection: "asc" | "desc" | null;
  filters: PipelineTableFilter[];
};

type ApiPipelineTablePreview = {
  result_id: string;
  format: string;
  columns: PipelineTableColumn[];
  rows: Array<Record<string, PipelineTableCell>>;
  offset: number;
  limit: number;
  returned: number;
  total: number;
  has_more: boolean;
  sort_by: string | null;
  sort_direction: "asc" | "desc" | null;
  filters: PipelineTableFilter[];
};

export type PipelineTablePreviewOptions = {
  offset?: number;
  limit?: number;
  columns?: string[];
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  filters?: PipelineTableFilter[];
};

export async function fetchPipelineTablePreview(
  backend: BackendStatus,
  jobId: string,
  resultId: string,
  options: PipelineTablePreviewOptions = {},
): Promise<PipelineTablePreview> {
  const offset = options.offset ?? 0;
  const limit = options.limit ?? 50;

  const query = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),

    // Les Parquet d’un job peuvent être régénérés avec un
    // schéma enrichi. Éviter qu’un aperçu antérieur reste
    // en cache dans le WebView Tauri.
    _ts: String(Date.now()),
  });

  if (options.columns?.length) {
    query.set(
      "columns",
      options.columns.join(","),
    );
  }

  if (options.sortBy) {
    query.set("sort_by", options.sortBy);
    query.set(
      "sort_direction",
      options.sortDirection ?? "asc",
    );
  }

  if (options.filters?.length) {
    query.set(
      "filters",
      JSON.stringify(options.filters),
    );
  }

  const previewUrl =
    `/api/v1/jobs/${encodeURIComponent(
      jobId,
    )}/tables/${encodeURIComponent(
      resultId,
    )}/preview?${query.toString()}`;

  const preview =
    await apiRequest<ApiPipelineTablePreview>(
      backend,
      previewUrl,
    );

  return {
    resultId: preview.result_id,
    format: preview.format,
    columns: preview.columns,
    rows: preview.rows,
    offset: preview.offset,
    limit: preview.limit,
    returned: preview.returned,
    total: preview.total,
    hasMore: preview.has_more,
    sortBy: preview.sort_by,
    sortDirection: preview.sort_direction,
    filters: preview.filters,
  };
}

export type ConfidenceSublevelEntry = {
  confidenceSublevel: string;
  rowCount: number;
  featureCount: number;
};

export type ConfidenceDistributionEntry = {
  confidenceLevel: number;
  rowCount: number;
  featureCount: number;
  sublevels: ConfidenceSublevelEntry[];
};

export type EvidenceDistributionEntry = {
  source: string;
  rowCount: number;
  featureCount: number;
};

export type MS2ConfidenceDistributionEntry = {
  status: string;
  rowCount: number;
  featureCount: number;
};

export type MS2StatusDistributionEntry = {
  status: string;
  rowCount: number;
  featureCount: number;
};

export type SampleIdentificationStatistics = {
  sampleName: string;
  uniqueFeatureCount: number;
  identifiedFeatureCount: number;
  featureIdentificationRate: number;
  identifiedRowCount: number;
  medianGlobalScore: number | null;
};

export type IdentificationResultSummary = {
  rowCount: number;
  uniqueFeatureCount: number;
  identifiedRowCount: number;
  identificationRate: number;
  identifiedFeatureCount: number;
  featureIdentificationRate: number;
  distinctMoleculeCount: number;
  medianGlobalScore: number | null;
  sampleCount: number;
  sampleStatistics:
    SampleIdentificationStatistics[];
  confidenceDistribution:
    ConfidenceDistributionEntry[];
  rtSourceDistribution: EvidenceDistributionEntry[];
  ccsSourceDistribution: EvidenceDistributionEntry[];
  ms2ConfidenceDistribution:
    MS2ConfidenceDistributionEntry[];
  ms2SummaryAvailable: boolean;
  ms2DatabaseReferenceCount: number;
  ms2ExperimentalSpectrumCount: number;
  ms2ComparisonCount: number;
  ms2PositiveCount: number;
  ms2BelowThresholdCount: number;
  ms2NoMatchedPeaksCount: number;
  ms2NotComparedCount: number;
  ms2PositiveRate: number | null;
  ms2MedianSimilarityScore: number | null;
  ms2MaxSimilarityScore: number | null;
  ms2MedianMatchedPeakCount: number | null;
  ms2StatusDistribution:
    MS2StatusDistributionEntry[];
};

type ApiConfidenceDistributionEntry = {
  confidence_level: number;
  row_count: number;
  feature_count: number;
  sublevels?: Array<{
    confidence_sublevel: string;
    row_count: number;
    feature_count: number;
  }>;
};

type ApiSampleIdentificationStatistics = {
  sample_name: string;
  unique_feature_count: number;
  identified_feature_count: number;
  feature_identification_rate: number;
  identified_row_count: number;
  median_global_score: number | null;
};

type ApiIdentificationResultSummary = {
  row_count: number;
  unique_feature_count: number;
  identified_row_count: number;
  identification_rate: number;
  identified_feature_count: number;
  feature_identification_rate: number;
  distinct_molecule_count: number;
  median_global_score: number | null;
  sample_count: number;
  sample_statistics:
    ApiSampleIdentificationStatistics[];
  confidence_distribution:
    ApiConfidenceDistributionEntry[];
  rt_source_distribution?: Array<{
    source: string;
    row_count: number;
    feature_count: number;
  }>;
  ccs_source_distribution?: Array<{
    source: string;
    row_count: number;
    feature_count: number;
  }>;
  ms2_confidence_distribution?: Array<{
    status: string;
    row_count: number;
    feature_count: number;
  }>;
  ms2_summary_available: boolean;
  ms2_database_reference_count: number;
  ms2_experimental_spectrum_count: number;
  ms2_comparison_count: number;
  ms2_positive_count: number;
  ms2_below_threshold_count: number;
  ms2_no_matched_peaks_count: number;
  ms2_not_compared_count: number;
  ms2_positive_rate: number | null;
  ms2_median_similarity_score: number | null;
  ms2_max_similarity_score: number | null;
  ms2_median_matched_peak_count: number | null;
  ms2_status_distribution: Array<{
    status: string;
    row_count: number;
    feature_count: number;
  }>;
};

export async function fetchIdentificationResultSummary(
  backend: BackendStatus,
  jobId: string,
): Promise<IdentificationResultSummary> {
  const summary =
    await apiRequest<ApiIdentificationResultSummary>(
      backend,
      `/api/v1/jobs/${encodeURIComponent(
        jobId,
      )}/results/summary`,
    );

  return {
    rowCount: summary.row_count,
    uniqueFeatureCount:
      summary.unique_feature_count,
    identifiedRowCount:
      summary.identified_row_count,
    identificationRate:
      summary.identification_rate,
    identifiedFeatureCount:
      summary.identified_feature_count,
    featureIdentificationRate:
      summary.feature_identification_rate,
    distinctMoleculeCount:
      summary.distinct_molecule_count,
    medianGlobalScore:
      summary.median_global_score,
    sampleCount: summary.sample_count,
    sampleStatistics:
      summary.sample_statistics.map(
        (sample) => ({
          sampleName: sample.sample_name,
          uniqueFeatureCount:
            sample.unique_feature_count,
          identifiedFeatureCount:
            sample.identified_feature_count,
          featureIdentificationRate:
            sample.feature_identification_rate,
          identifiedRowCount:
            sample.identified_row_count,
          medianGlobalScore:
            sample.median_global_score,
        }),
      ),
    confidenceDistribution:
      summary.confidence_distribution.map(
        (entry) => ({
          confidenceLevel:
            entry.confidence_level,
          rowCount: entry.row_count,
          featureCount:
            entry.feature_count,
          sublevels: (
            entry.sublevels ?? []
          ).map((sublevel) => ({
            confidenceSublevel:
              sublevel.confidence_sublevel,
            rowCount:
              sublevel.row_count,
            featureCount:
              sublevel.feature_count,
          })),
        }),
      ),
    rtSourceDistribution: (
    summary.rt_source_distribution ?? []
  ).map((entry) => ({
    source: entry.source,
    rowCount: entry.row_count,
    featureCount: entry.feature_count,
  })),
  ccsSourceDistribution: (
    summary.ccs_source_distribution ?? []
  ).map((entry) => ({
    source: entry.source,
    rowCount: entry.row_count,
    featureCount: entry.feature_count,
  })),
  ms2ConfidenceDistribution: (
    summary.ms2_confidence_distribution ?? []
  ).map((entry) => ({
    status: entry.status,
    rowCount: entry.row_count,
    featureCount: entry.feature_count,
  })),
  ms2SummaryAvailable:
      summary.ms2_summary_available ?? false,
    ms2DatabaseReferenceCount:
      summary.ms2_database_reference_count ?? 0,
    ms2ExperimentalSpectrumCount:
      summary.ms2_experimental_spectrum_count ?? 0,
    ms2ComparisonCount:
      summary.ms2_comparison_count ?? 0,
    ms2PositiveCount:
      summary.ms2_positive_count ?? 0,
    ms2BelowThresholdCount:
      summary.ms2_below_threshold_count ?? 0,
    ms2NoMatchedPeaksCount:
      summary.ms2_no_matched_peaks_count ?? 0,
    ms2NotComparedCount:
      summary.ms2_not_compared_count ?? 0,
    ms2PositiveRate:
      summary.ms2_positive_rate ?? null,
    ms2MedianSimilarityScore:
      summary.ms2_median_similarity_score ?? null,
    ms2MaxSimilarityScore:
      summary.ms2_max_similarity_score ?? null,
    ms2MedianMatchedPeakCount:
      summary.ms2_median_matched_peak_count ?? null,
    ms2StatusDistribution:
      (
        summary.ms2_status_distribution ?? []
      ).map((entry) => ({
        status: entry.status,
        rowCount: entry.row_count,
        featureCount: entry.feature_count,
      })),
  };
}

export type SampleScatterPoint = {
  featureIdx: number;
  mz: number;
  retentionTime: number;
  intensity: number;
  confidenceLevel: number | null;
  matchName: string | null;
  globalScore: number | null;
};

export type SampleScatterResult = {
  sampleName: string;
  sourceCount: number;
  returnedCount: number;
  truncated: boolean;
  points: SampleScatterPoint[];
};

type ApiSampleScatterPoint = {
  feature_idx: number;
  mz: number;
  retention_time: number;
  intensity: number;
  confidence_level: number | null;
  match_name: string | null;
  global_score: number | null;
};

type ApiSampleScatterResult = {
  sample_name: string;
  source_count: number;
  returned_count: number;
  truncated: boolean;
  points: ApiSampleScatterPoint[];
};

export async function fetchSampleScatter(
  backend: BackendStatus,
  jobId: string,
  sampleName: string,
  maxPoints = 5000,
): Promise<SampleScatterResult> {
  const parameters = new URLSearchParams({
    sample_name: sampleName,
    max_points: String(maxPoints),
  });

  const result =
    await apiRequest<ApiSampleScatterResult>(
      backend,
      (
        `/api/v1/jobs/${encodeURIComponent(jobId)}` +
        `/results/sample-scatter?${parameters.toString()}`
      ),
    );

  return {
    sampleName: result.sample_name,
    sourceCount: result.source_count,
    returnedCount: result.returned_count,
    truncated: result.truncated,
    points: result.points.map((point) => ({
      featureIdx: point.feature_idx,
      mz: point.mz,
      retentionTime: point.retention_time,
      intensity: point.intensity,
      confidenceLevel: point.confidence_level,
      matchName: point.match_name,
      globalScore: point.global_score,
    })),
  };
}

export type SampleJaccardResult = {
  confidenceLevels: number[];
  samples: string[];
  moleculeCounts: Record<string, number>;
  matrix: number[][];
  intersectionCounts: number[][];
  unionCounts: number[][];
};

type ApiSampleJaccardResult = {
  confidence_levels: number[];
  samples: string[];
  molecule_counts: Record<string, number>;
  matrix: number[][];
  intersection_counts: number[][];
  union_counts: number[][];
};

export async function fetchSampleJaccard(
  backend: BackendStatus,
  jobId: string,
  confidenceLevels: number[] = [1, 2, 3],
  samples?: string[],
): Promise<SampleJaccardResult> {
  const parameters = new URLSearchParams();

  parameters.set(
    "confidence_levels",
    confidenceLevels.join(","),
  );

  if (samples?.length) {
    parameters.set(
      "samples",
      samples.join(","),
    );
  }

  const result =
    await apiRequest<ApiSampleJaccardResult>(
      backend,
      (
        `/api/v1/jobs/${encodeURIComponent(jobId)}` +
        `/results/sample-jaccard?${parameters.toString()}`
      ),
    );

  return {
    confidenceLevels:
      result.confidence_levels,
    samples: result.samples,
    moleculeCounts:
      result.molecule_counts,
    matrix: result.matrix,
    intersectionCounts:
      result.intersection_counts,
    unionCounts:
      result.union_counts,
  };
}
