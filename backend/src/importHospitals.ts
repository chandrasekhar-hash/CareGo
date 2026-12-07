import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadNhpDatasetFromFile } from "./hospitalSources/nhpAdapter.ts";
import { loadWibDatasetFromFile, WIB_SOURCE_URL } from "./hospitalSources/wibAdapter.ts";
import { HospitalStore } from "./hospitalStore.ts";

export interface RunImportOptions {
  refreshRemote?: boolean;
  nhpPath?: string;
  wibPath?: string;
  dbPath?: string;
}

export async function runHospitalImport(options: RunImportOptions = {}) {
  const rawDir = path.resolve(import.meta.dirname, "../data/raw");
  fs.mkdirSync(rawDir, { recursive: true });

  const nhpPath = options.nhpPath || path.join(rawDir, "nhp_hospital_directory.csv");
  const wibPath = options.wibPath || path.join(rawDir, "wib_hospitals.json");

  if (options.refreshRemote) {
    // Refresh WIB supplementary JSON cleanly over HTTP
    try {
      const res = await fetch(WIB_SOURCE_URL);
      if (res.ok) {
        fs.writeFileSync(wibPath, await res.text(), "utf8");
      }
    } catch {
      // Fall back to existing local file if offline
    }
  }

  const datasets = [];
  if (fs.existsSync(nhpPath) && fs.statSync(nhpPath).size > 0) {
    datasets.push(loadNhpDatasetFromFile(nhpPath));
  }
  if (fs.existsSync(wibPath) && fs.statSync(wibPath).size > 0) {
    datasets.push(loadWibDatasetFromFile(wibPath));
  }

  if (datasets.length === 0) {
    throw new Error("No hospital dataset files found to import.");
  }

  const store = new HospitalStore(options.dbPath);
  const summary = store.importDatasets(datasets);
  const meta = store.getDirectoryMeta();
  return { summary, meta };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const refreshRemote = process.argv.includes("--refresh");
  runHospitalImport({ refreshRemote })
    .then((res) => {
      console.log(JSON.stringify(res.summary, null, 2));
      console.log("Directory Totals:", JSON.stringify(res.meta.totals, null, 2));
    })
    .catch((err) => {
      console.error("Hospital import failed:", err);
      process.exit(1);
    });
}
