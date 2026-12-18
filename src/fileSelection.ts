import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

export type SelectedPipelineFiles = {
  calibration: string | null;
  database: string | null;
  blanks: string[];
  samples: string[];
};

export const emptySelectedFiles: SelectedPipelineFiles = {
  calibration: null,
  database: null,
  blanks: [],
  samples: [],
};

function normalizeSingleSelection(
  selection: string | string[] | null,
): string | null {
  if (typeof selection === "string") {
    return selection;
  }

  if (Array.isArray(selection)) {
    return selection[0] ?? null;
  }

  return null;
}

function normalizeMultipleSelection(
  selection: string | string[] | null,
): string[] {
  if (Array.isArray(selection)) {
    return selection;
  }

  if (typeof selection === "string") {
    return [selection];
  }

  return [];
}

export async function selectCalibrationFile(): Promise<
  string | null
> {
  const selection = await open({
    title: "Sélectionner le fichier de calibration CCS",
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Calibration CCS",
        extensions: ["csv"],
      },
    ],
  });

  return normalizeSingleSelection(selection);
}

export async function selectDatabaseFile(): Promise<
  string | null
> {
  const selection = await open({
    title: "Sélectionner la base d’identification",
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Base d’identification HDF5",
        extensions: ["h5", "hdf5"],
      },
    ],
  });

  return normalizeSingleSelection(selection);
}

export async function selectBlankFiles(): Promise<string[]> {
  const selection = await open({
    title: "Sélectionner les fichiers blanks",
    multiple: true,
    directory: false,
    filters: [
      {
        name: "Fichiers blanks Parquet",
        extensions: ["parquet"],
      },
    ],
  });

  return normalizeMultipleSelection(selection);
}

export async function selectSampleFiles(): Promise<string[]> {
  const selection = await open({
    title: "Sélectionner les fichiers d’échantillons",
    multiple: true,
    directory: false,
    filters: [
      {
        name: "Échantillons Parquet",
        extensions: ["parquet"],
      },
    ],
  });

  return normalizeMultipleSelection(selection);
}

export function getFileName(filePath: string): string {
  const normalizedPath = filePath.split("\\").join("/");
  return normalizedPath.split("/").pop() ?? filePath;
}

export async function selectWorkingDirectory(): Promise<
  string | null
> {
  const selection = await open({
    title: "Sélectionner le dossier de travail",
    directory: true,
    multiple: false,
  });

  return normalizeSingleSelection(selection);
}

export async function scanWorkingDirectory(
  directory: string,
): Promise<string[]> {
  return invoke<string[]>("scan_working_directory", {
    directory,
  });
}
export type ClassifiedWorkingDirectoryFiles = {
  calibration: string | null;
  database: string | null;
  blanks: string[];
  samples: string[];
  calibrationCandidates: string[];
  databaseCandidates: string[];
  unclassified: string[];
};

export function classifyWorkingDirectoryFiles(
  files: string[],
): ClassifiedWorkingDirectoryFiles {
  const result: ClassifiedWorkingDirectoryFiles = {
    calibration: null,
    database: null,
    blanks: [],
    samples: [],
    calibrationCandidates: [],
    databaseCandidates: [],
    unclassified: [],
  };

  for (const file of files) {
    const lower = file.replace(/\\/g, "/").toLowerCase();

    if (/\/samples\/[^/]+\.parquet$/.test(lower)) {
      result.samples.push(file);
    } else if (/\/blanks\/[^/]+\.parquet$/.test(lower)) {
      result.blanks.push(file);
    } else if (/\/calibration\/[^/]+\.csv$/.test(lower)) {
      result.calibrationCandidates.push(file);
    } else if (/\/databases\/[^/]+\.(h5|hdf5)$/.test(lower)) {
      result.databaseCandidates.push(file);
    } else {
      result.unclassified.push(file);
    }
  }

  if (result.calibrationCandidates.length === 1) {
    result.calibration = result.calibrationCandidates[0];
  }

  if (result.databaseCandidates.length === 1) {
    result.database = result.databaseCandidates[0];
  }

  return result;
}
