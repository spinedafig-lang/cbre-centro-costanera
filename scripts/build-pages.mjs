import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const rootDir = process.cwd();
const apiDir = path.join(rootDir, "src", "app", "api");
const hiddenApiDir = path.join(rootDir, "src", "_api_local_only");
const nextCacheDir = path.join(rootDir, ".next");
const outDir = path.join(rootDir, "out");

let movedApi = false;

try {
  if (fs.existsSync(apiDir)) {
    if (fs.existsSync(hiddenApiDir)) {
      fs.rmSync(hiddenApiDir, { recursive: true, force: true });
    }
    fs.renameSync(apiDir, hiddenApiDir);
    movedApi = true;
  }

  // Clean .next to avoid stale server type/route references during static export
  if (fs.existsSync(nextCacheDir)) {
    fs.rmSync(nextCacheDir, { recursive: true, force: true });
  }

  const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const result = spawnSync(process.execPath, [nextBin, "build"], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_STATIC_EXPORT: "1",
    },
  });

  if (result.status !== 0) {
    process.exitCode = result.status || 1;
  } else {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, ".nojekyll"), "", "utf8");
    console.log("Static GitHub Pages export ready in out/ (.nojekyll created).");
  }
} finally {
  if (movedApi && fs.existsSync(hiddenApiDir)) {
    if (fs.existsSync(apiDir)) {
      fs.rmSync(apiDir, { recursive: true, force: true });
    }
    fs.renameSync(hiddenApiDir, apiDir);
  }
}
