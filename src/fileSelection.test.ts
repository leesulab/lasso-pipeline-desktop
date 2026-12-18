import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyWorkingDirectoryFiles,
} from "./fileSelection";

test("classe les fichiers de la pipeline", () => {
  const result = classifyWorkingDirectoryFiles([
    "/projet/data/input/samples/sample1.parquet",
    "/projet/data/input/samples/sample2.parquet",
    "/projet/data/input/blanks/blank1.parquet",
    "/projet/data/input/calibration/ccs.csv",
    "/projet/data/input/databases/molecules.h5",
  ]);

  assert.equal(result.samples.length, 2);
  assert.equal(result.blanks.length, 1);
  assert.equal(
    result.calibration,
    "/projet/data/input/calibration/ccs.csv",
  );
  assert.equal(
    result.database,
    "/projet/data/input/databases/molecules.h5",
  );
  assert.deepEqual(result.unclassified, []);
});

test("ne choisit pas arbitrairement une calibration", () => {
  const result = classifyWorkingDirectoryFiles([
    "/input/calibration/ccs1.csv",
    "/input/calibration/ccs2.csv",
  ]);

  assert.equal(result.calibration, null);
  assert.equal(result.calibrationCandidates.length, 2);
});

test("ne choisit pas arbitrairement une base HDF5", () => {
  const result = classifyWorkingDirectoryFiles([
    "/input/databases/base1.h5",
    "/input/databases/base2.hdf5",
  ]);

  assert.equal(result.database, null);
  assert.equal(result.databaseCandidates.length, 2);
});

test("conserve les fichiers non classés", () => {
  const result = classifyWorkingDirectoryFiles([
    "/input/inconnu.parquet",
    "/input/autre.csv",
  ]);

  assert.equal(result.unclassified.length, 2);
  assert.equal(result.samples.length, 0);
  assert.equal(result.blanks.length, 0);
});

test("reconnaît les chemins Windows", () => {
  const result = classifyWorkingDirectoryFiles([
    "C:\\projet\\input\\samples\\sample.parquet",
    "C:\\projet\\input\\blanks\\blank.parquet",
    "C:\\projet\\input\\calibration\\ccs.csv",
    "C:\\projet\\input\\databases\\base.hdf5",
  ]);

  assert.equal(result.samples.length, 1);
  assert.equal(result.blanks.length, 1);
  assert.ok(result.calibration);
  assert.ok(result.database);
});

test("ignore la casse des extensions", () => {
  const result = classifyWorkingDirectoryFiles([
    "/input/samples/SAMPLE.PARQUET",
    "/input/calibration/CCS.CSV",
    "/input/databases/BASE.HDF5",
  ]);

  assert.equal(result.samples.length, 1);
  assert.ok(result.calibration);
  assert.ok(result.database);
});
