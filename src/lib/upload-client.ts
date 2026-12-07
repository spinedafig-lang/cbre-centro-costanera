import {
  isDriveConnected,
  loadDriveConfig,
  uploadFileToDrive,
} from "./google-drive";

export async function compressImageFile(
  file: File,
  maxDim = 1280,
  quality = 0.78
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
          resolve(new File([blob], name, { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function uploadLocalFile(
  file: File,
  folder: "mantenciones" | "tickets" | "rondas" | "cotizaciones" | "documentos" | "actas",
  date?: string
): Promise<{ url: string; fileName: string }> {
  const prepared = file.type.startsWith("image/") ? await compressImageFile(file) : file;

  if (isDriveConnected()) {
    const cfg = loadDriveConfig();
    if (!cfg.folderId) {
      throw new Error("Carpeta de Google Drive no configurada. Conecta en Google Drive & Equipo.");
    }
    return uploadFileToDrive(cfg.folderId, prepared, folder, date);
  }

  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "1") {
    throw new Error(
      "Para guardar fotos o PDFs en la web compartida, primero conecta tu Google Drive en 'Google Drive & Equipo'."
    );
  }

  const form = new FormData();
  form.append("file", prepared);
  form.append("folder", folder);
  if (date) form.append("date", date);

  const res = await fetch("/api/uploads", { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Error subiendo archivo local");
  }
  return res.json();
}
