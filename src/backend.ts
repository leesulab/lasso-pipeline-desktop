import { invoke } from "@tauri-apps/api/core";

export type BackendStatus = {
  running: boolean;
  pid: number | null;
  baseUrl: string | null;
  token: string | null;
  healthUrl: string | null;
  connectionFile: string | null;
  jobsDir: string | null;
  error: string | null;
};

export const stoppedBackendStatus: BackendStatus = {
  running: false,
  pid: null,
  baseUrl: null,
  token: null,
  healthUrl: null,
  connectionFile: null,
  jobsDir: null,
  error: null,
};

export async function getBackendStatus(): Promise<BackendStatus> {
  return invoke<BackendStatus>(
    "get_pipeline_backend_status",
  );
}

export async function startBackend(): Promise<BackendStatus> {
  return invoke<BackendStatus>(
    "start_pipeline_backend",
  );
}

export async function stopBackend(): Promise<BackendStatus> {
  return invoke<BackendStatus>(
    "stop_pipeline_backend",
  );
}

export type UploadDestination =
  | "calibration"
  | "databases"
  | "blanks"
  | "samples";

export type UploadedPipelineFile = {
  destination: UploadDestination;
  filename: string;
  sizeBytes: number;
  relativePath: string;
};

export async function uploadPipelineFile(
  jobId: string,
  destination: UploadDestination,
  filePath: string,
): Promise<UploadedPipelineFile> {
  return invoke<UploadedPipelineFile>(
    "upload_pipeline_file",
    {
      jobId,
      destination,
      filePath,
    },
  );
}

export async function openPipelineFile(
  jobId: string,
  relativePath: string,
): Promise<void> {
  await invoke(
    "open_pipeline_file",
    {
      jobId,
      relativePath,
    },
  );
}

export async function exportPipelineFile(
  jobId: string,
  relativePath: string,
  destinationPath: string,
): Promise<number> {
  return invoke<number>(
    "export_pipeline_file",
    {
      jobId,
      relativePath,
      destinationPath,
    },
  );
}

export async function readPipelinePreset(
  filePath: string,
): Promise<string> {
  return invoke<string>(
    "read_pipeline_preset",
    {
      filePath,
    },
  );
}

export async function writePipelinePreset(
  destinationPath: string,
  content: string,
): Promise<number> {
  return invoke<number>(
    "write_pipeline_preset",
    {
      destinationPath,
      content,
    },
  );
}

export type ExportPipelineTableViewOptions = {
  jobId: string;
  resultId: string;
  columns: string[];
  filters: Array<Record<string, unknown>>;
  sortBy: string | null;
  sortDirection: "asc" | "desc" | null;
  filename: string;
  destinationPath: string;
};

export async function exportPipelineTableViewCsv(
  options: ExportPipelineTableViewOptions,
): Promise<number> {
  return invoke<number>(
    "export_pipeline_table_view_csv",
    {
      jobId: options.jobId,
      resultId: options.resultId,
      columns: options.columns,
      filters: options.filters,
      sortBy: options.sortBy,
      sortDirection: options.sortDirection,
      filename: options.filename,
      destinationPath: options.destinationPath,
    },
  );
}

export async function writeGeneratedPng(
  destinationPath: string,
  pngBytes: number[],
): Promise<number> {
  return invoke<number>(
    "write_generated_png",
    {
      destinationPath,
      pngBytes,
    },
  );
}
