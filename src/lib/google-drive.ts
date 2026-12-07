import { AppState } from "@/types/domain";
import { todayIso } from "./format";
import {
  detectChangedSlices,
  FinanceSlice,
  mergeAppState,
  OperationsSlice,
  splitAppState,
} from "./state-split";

export interface DriveConfig {
  clientId: string;
  folderId: string;
  folderName: string;
}

export interface DriveUserInfo {
  name: string;
  email: string;
  picture?: string;
}

export interface DriveSyncMeta {
  financeFileId?: string;
  financeModifiedTime?: string;
  financeUpdatedBy?: string;
  operationsFileId?: string;
  operationsModifiedTime?: string;
  operationsUpdatedBy?: string;
}

export interface DriveVerifiedFile {
  id: string;
  name: string;
  modifiedTime: string;
  sizeBytes: number;
  webViewLink?: string;
}

export class DriveConflictError extends Error {
  slice: "finanzas" | "operaciones";
  constructor(slice: "finanzas" | "operaciones", message: string) {
    super(message);
    this.name = "DriveConflictError";
    this.slice = slice;
  }
}

export class DriveAuthExpiredError extends Error {
  constructor(message = "Tu sesión de Google Drive expiró. Vuelve a conectar para subir tus cambios pendientes.") {
    super(message);
    this.name = "DriveAuthExpiredError";
  }
}

const CONFIG_STORAGE_KEY = "cbre_drive_config";
const SESSION_STORAGE_KEY = "cbre_drive_session";
const DEFAULT_FOLDER_NAME = "CBRE Centro Costanera - Datos";
const DRIVE_SCOPES = "https://www.googleapis.com/auth/drive email profile";

let accessToken: string | null = null;
let tokenExpiresAt = 0;
let currentUser: DriveUserInfo | null = null;
let syncMeta: DriveSyncMeta = {};
const blobUrlCache = new Map<string, string>();
let lastDailyBackupDay = "";
let lastDailyBackupAt = 0;
let dailyBackupFileId = "";

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

function persistSessionToStorage(): void {
  if (typeof window === "undefined") return;
  try {
    if (!accessToken) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        accessToken,
        tokenExpiresAt,
        currentUser,
        syncMeta,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function restoreDriveSession(): {
  connected: boolean;
  user: DriveUserInfo | null;
  meta: DriveSyncMeta;
} {
  if (typeof window === "undefined") {
    return { connected: false, user: null, meta: {} };
  }
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return { connected: false, user: null, meta: {} };
    const parsed = JSON.parse(raw) as {
      accessToken?: string;
      tokenExpiresAt?: number;
      currentUser?: DriveUserInfo | null;
      syncMeta?: DriveSyncMeta;
    };
    if (!parsed.accessToken || !parsed.tokenExpiresAt || Date.now() >= parsed.tokenExpiresAt - 60000) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return { connected: false, user: null, meta: {} };
    }
    accessToken = parsed.accessToken;
    tokenExpiresAt = parsed.tokenExpiresAt;
    currentUser = parsed.currentUser || null;
    syncMeta = parsed.syncMeta || {};
    return { connected: true, user: currentUser, meta: syncMeta };
  } catch {
    return { connected: false, user: null, meta: {} };
  }
}

export function loadDriveConfig(): DriveConfig {
  const envClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  const envFolderId = process.env.NEXT_PUBLIC_DRIVE_FOLDER_ID || "";

  if (typeof window === "undefined") {
    return { clientId: envClientId, folderId: envFolderId, folderName: DEFAULT_FOLDER_NAME };
  }

  let stored: Partial<DriveConfig> = {};
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<DriveConfig>;
  } catch {
    stored = {};
  }

  const params = new URLSearchParams(window.location.search);
  const qClientId = params.get("driveClientId")?.trim() || "";
  const qFolderId = params.get("driveFolderId")?.trim() || "";

  const merged: DriveConfig = {
    clientId: qClientId || stored.clientId || envClientId,
    folderId: qFolderId || stored.folderId || envFolderId,
    folderName: stored.folderName || DEFAULT_FOLDER_NAME,
  };

  if (qClientId || qFolderId) {
    saveDriveConfig(merged);
  }
  return merged;
}

export function saveDriveConfig(config: DriveConfig): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export function isDriveConnected(): boolean {
  return Boolean(accessToken && Date.now() < tokenExpiresAt - 15000);
}

export function getDriveUser(): DriveUserInfo | null {
  return currentUser;
}

export function getDriveSyncMeta(): DriveSyncMeta {
  return syncMeta;
}

export function disconnectDrive(): void {
  if (accessToken && typeof window !== "undefined" && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    } catch {
      // ignore
    }
  }
  accessToken = null;
  tokenExpiresAt = 0;
  currentUser = null;
  syncMeta = {};
  dailyBackupFileId = "";
  lastDailyBackupDay = "";
  lastDailyBackupAt = 0;
  persistSessionToStorage();
}

async function ensureGsiLoaded(): Promise<void> {
  if (typeof window === "undefined") throw new Error("Solo disponible en navegador");
  if (window.google?.accounts?.oauth2) return;

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("No se pudo cargar Google Identity")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("No se pudo cargar script de Google OAuth"));
    document.head.appendChild(script);
  });
}

async function requestTokenInternal(clientId: string, promptMode: "consent" | ""): Promise<void> {
  await ensureGsiLoaded();
  const tokenResp = await new Promise<{ access_token: string; expires_in: number }>(
    (resolve, reject) => {
      const oauth2 = window.google?.accounts?.oauth2;
      if (!oauth2) {
        reject(new Error("Google OAuth2 no disponible"));
        return;
      }
      const timer =
        promptMode === ""
          ? window.setTimeout(() => reject(new DriveAuthExpiredError()), 8000)
          : null;

      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPES,
        callback: (resp) => {
          if (timer) window.clearTimeout(timer);
          if (resp.error || !resp.access_token) {
            reject(
              promptMode === ""
                ? new DriveAuthExpiredError()
                : new Error(resp.error_description || resp.error || "Autorización cancelada")
            );
            return;
          }
          resolve({
            access_token: resp.access_token,
            expires_in: Number(resp.expires_in) || 3500,
          });
        },
      });
      client.requestAccessToken({ prompt: promptMode });
    }
  );

  accessToken = tokenResp.access_token;
  tokenExpiresAt = Date.now() + tokenResp.expires_in * 1000;
  persistSessionToStorage();
}

export async function ensureValidAccessToken(clientId: string): Promise<void> {
  if (accessToken && Date.now() < tokenExpiresAt - 60000) {
    return;
  }
  const cleanId = clientId.trim();
  if (!cleanId) {
    accessToken = null;
    tokenExpiresAt = 0;
    persistSessionToStorage();
    throw new DriveAuthExpiredError();
  }
  try {
    await requestTokenInternal(cleanId, "");
  } catch {
    accessToken = null;
    tokenExpiresAt = 0;
    persistSessionToStorage();
    throw new DriveAuthExpiredError();
  }
}

export async function connectDriveWithOAuth(clientId: string): Promise<DriveUserInfo> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error("Ingresa el Google OAuth Client ID");
  await requestTokenInternal(cleanId, "consent");

  const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (userRes.ok) {
    const info = (await userRes.json()) as { name?: string; email?: string; picture?: string };
    currentUser = {
      name: info.name || info.email || "Usuario Google",
      email: info.email || "",
      picture: info.picture,
    };
  } else {
    currentUser = { name: "Cuenta Google", email: "" };
  }
  persistSessionToStorage();
  return currentUser;
}

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!accessToken) throw new DriveAuthExpiredError();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    accessToken = null;
    tokenExpiresAt = 0;
    persistSessionToStorage();
    throw new DriveAuthExpiredError();
  }
  return res;
}

export async function ensureRootFolder(
  preferredFolderId?: string,
  folderName = DEFAULT_FOLDER_NAME
): Promise<{
  id: string;
  name: string;
}> {
  if (preferredFolderId?.trim()) {
    const check = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        preferredFolderId.trim()
      )}?fields=id,name,mimeType,trashed&supportsAllDrives=true`
    );
    if (check.ok) {
      const data = (await check.json()) as { id: string; name: string; trashed?: boolean };
      if (!data.trashed) return { id: data.id, name: data.name };
    }
  }

  const q = encodeURIComponent(
    `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const search = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,shared)&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  if (search.ok) {
    const json = (await search.json()) as { files?: { id: string; name: string }[] };
    if (json.files && json.files.length > 0) {
      return json.files[0];
    }
  }

  const createRes = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) {
    throw new Error("No se pudo crear la carpeta en Google Drive");
  }
  return (await createRes.json()) as { id: string; name: string };
}

async function ensureSubfolder(parentId: string, name: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const search = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  if (search.ok) {
    const json = (await search.json()) as { files?: { id: string }[] };
    if (json.files?.[0]?.id) return json.files[0].id;
  }

  const createRes = await driveFetch("https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      parents: [parentId],
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  if (!createRes.ok) throw new Error(`No se pudo crear subcarpeta ${name} en Drive`);
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function findFileInFolder(
  folderId: string,
  name: string
): Promise<{ id: string; modifiedTime: string } | null> {
  const q = encodeURIComponent(
    `name = '${name.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed = false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,modifiedTime)&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { files?: { id: string; modifiedTime: string }[] };
  return json.files?.[0] || null;
}

async function readJsonFile<T>(fileId: string): Promise<{ data: T; modifiedTime: string }> {
  const metaRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=modifiedTime&supportsAllDrives=true`
  );
  const meta = metaRes.ok ? ((await metaRes.json()) as { modifiedTime?: string }) : {};
  const contentRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`
  );
  if (!contentRes.ok) throw new Error("Error descargando archivo JSON desde Google Drive");
  const data = (await contentRes.json()) as T;
  return { data, modifiedTime: meta.modifiedTime || "" };
}

async function upsertJsonFile(
  folderId: string,
  name: string,
  payload: unknown,
  existingId?: string,
  expectedModifiedTime?: string,
  sliceLabel?: "finanzas" | "operaciones",
  force = false
): Promise<{ id: string; modifiedTime: string }> {
  let targetId = existingId;
  if (!targetId) {
    const found = await findFileInFolder(folderId, name);
    targetId = found?.id;
  }

  if (targetId && expectedModifiedTime && !force && sliceLabel) {
    const checkRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(targetId)}?fields=modifiedTime&supportsAllDrives=true`
    );
    if (checkRes.ok) {
      const meta = (await checkRes.json()) as { modifiedTime?: string };
      if (meta.modifiedTime && meta.modifiedTime !== expectedModifiedTime) {
        throw new DriveConflictError(
          sliceLabel,
          `Otro usuario modificó ${name} en Drive mientras editabas. Recarga o decide sobrescribir.`
        );
      }
    }
  }

  const boundary = `cbre_${Date.now()}`;
  const metadata = targetId ? { name } : { name, parents: [folderId] };
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload, null, 2)}\r\n` +
    `--${boundary}--`;

  const url = targetId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        targetId
      )}?uploadType=multipart&fields=id,modifiedTime&supportsAllDrives=true`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime&supportsAllDrives=true`;

  const res = await driveFetch(url, {
    method: targetId ? "PATCH" : "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error guardando ${name} en Drive: ${errText.slice(0, 140)}`);
  }

  return (await res.json()) as { id: string; modifiedTime: string };
}

export async function loadStateFromDrive(folderId: string): Promise<{
  state: AppState;
  hasRemoteFiles: boolean;
  meta: DriveSyncMeta;
}> {
  const [finEntry, opsEntry] = await Promise.all([
    findFileInFolder(folderId, "finanzas.json"),
    findFileInFolder(folderId, "operaciones.json"),
  ]);

  let financeData: Partial<FinanceSlice> | null = null;
  let operationsData: Partial<OperationsSlice> | null = null;
  const nextMeta: DriveSyncMeta = {};

  if (finEntry) {
    const res = await readJsonFile<FinanceSlice>(finEntry.id);
    financeData = res.data;
    nextMeta.financeFileId = finEntry.id;
    nextMeta.financeModifiedTime = res.modifiedTime;
    nextMeta.financeUpdatedBy = res.data.updatedBy;
  }

  if (opsEntry) {
    const res = await readJsonFile<OperationsSlice>(opsEntry.id);
    operationsData = res.data;
    nextMeta.operationsFileId = opsEntry.id;
    nextMeta.operationsModifiedTime = res.modifiedTime;
    nextMeta.operationsUpdatedBy = res.data.updatedBy;
  }

  syncMeta = nextMeta;
  persistSessionToStorage();
  return {
    state: mergeAppState(financeData, operationsData),
    hasRemoteFiles: Boolean(finEntry || opsEntry),
    meta: nextMeta,
  };
}

export async function saveSlicesToDrive(
  folderId: string,
  prev: AppState | null,
  next: AppState,
  force = false,
  clientId?: string
): Promise<DriveSyncMeta> {
  if (clientId) {
    await ensureValidAccessToken(clientId);
  }
  const userLabel = currentUser?.name || currentUser?.email || "CBRE";
  const { finance, operations } = splitAppState(next, userLabel);
  const changes = prev
    ? detectChangedSlices(prev, next)
    : { financeChanged: true, operationsChanged: true };

  const saveFin = changes.financeChanged || !syncMeta.financeFileId;
  const saveOps = changes.operationsChanged || !syncMeta.operationsFileId;

  if (saveFin) {
    const res = await upsertJsonFile(
      folderId,
      "finanzas.json",
      finance,
      syncMeta.financeFileId,
      syncMeta.financeModifiedTime,
      "finanzas",
      force
    );
    syncMeta.financeFileId = res.id;
    syncMeta.financeModifiedTime = res.modifiedTime;
    syncMeta.financeUpdatedBy = userLabel;
  }

  if (saveOps) {
    const res = await upsertJsonFile(
      folderId,
      "operaciones.json",
      operations,
      syncMeta.operationsFileId,
      syncMeta.operationsModifiedTime,
      "operaciones",
      force
    );
    syncMeta.operationsFileId = res.id;
    syncMeta.operationsModifiedTime = res.modifiedTime;
    syncMeta.operationsUpdatedBy = userLabel;
  }

  persistSessionToStorage();

  // Keep today's rotating backup fresh (update at least every 2 minutes or when forced)
  const today = todayIso();
  const now = Date.now();
  if (force || lastDailyBackupDay !== today || now - lastDailyBackupAt >= 120000) {
    try {
      const backupsId = await ensureSubfolder(folderId, "backups");
      const existingId = lastDailyBackupDay === today ? dailyBackupFileId || undefined : undefined;
      const bRes = await upsertJsonFile(
        backupsId,
        `${today}-completo.json`,
        next,
        existingId,
        undefined,
        undefined,
        true
      );
      dailyBackupFileId = bRes.id;
      lastDailyBackupDay = today;
      lastDailyBackupAt = now;
    } catch {
      // Non-blocking daily backup error
    }
  }

  return { ...syncMeta };
}

export async function verifyDriveBackup(
  folderId: string,
  clientId?: string
): Promise<{
  rootFiles: DriveVerifiedFile[];
  backupFiles: DriveVerifiedFile[];
}> {
  if (clientId) {
    await ensureValidAccessToken(clientId);
  }
  const qRoot = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const resRoot = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${qRoot}&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  const rootJson = resRoot.ok
    ? ((await resRoot.json()) as {
        files?: {
          id: string;
          name: string;
          mimeType?: string;
          modifiedTime?: string;
          size?: string;
          webViewLink?: string;
        }[];
      })
    : { files: [] };

  const rawRoot = rootJson.files || [];
  const rootFiles: DriveVerifiedFile[] = rawRoot
    .filter((f) => f.mimeType !== "application/vnd.google-apps.folder")
    .map((f) => ({
      id: f.id,
      name: f.name,
      modifiedTime: f.modifiedTime || "",
      sizeBytes: Number(f.size) || 0,
      webViewLink: f.webViewLink,
    }));

  const backupsFolder = rawRoot.find(
    (f) => f.name === "backups" && f.mimeType === "application/vnd.google-apps.folder"
  );
  let backupFiles: DriveVerifiedFile[] = [];
  if (backupsFolder) {
    const qBak = encodeURIComponent(`'${backupsFolder.id}' in parents and trashed = false`);
    const resBak = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${qBak}&orderBy=modifiedTime%20desc&pageSize=10&fields=files(id,name,modifiedTime,size,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`
    );
    if (resBak.ok) {
      const bakJson = (await resBak.json()) as {
        files?: { id: string; name: string; modifiedTime?: string; size?: string; webViewLink?: string }[];
      };
      backupFiles = (bakJson.files || []).map((f) => ({
        id: f.id,
        name: f.name,
        modifiedTime: f.modifiedTime || "",
        sizeBytes: Number(f.size) || 0,
        webViewLink: f.webViewLink,
      }));
    }
  }

  return { rootFiles, backupFiles };
}

export async function uploadFileToDrive(
  folderId: string,
  file: File,
  folder: string,
  date?: string
): Promise<{ url: string; fileName: string }> {
  const uploadsId = await ensureSubfolder(folderId, "uploads");
  let targetParent = await ensureSubfolder(uploadsId, folder);
  if (folder === "rondas") {
    targetParent = await ensureSubfolder(targetParent, date || todayIso());
  }

  const boundary = `cbre_bin_${Date.now()}`;
  const metadata = {
    name: `${Date.now()}_${file.name}`,
    parents: [targetParent],
  };

  const metaPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${file.type || "application/octet-stream"}\r\n\r\n`;
  const endPart = `\r\n--${boundary}--`;

  const fileBuf = await file.arrayBuffer();
  const payload = new Blob([metaPart, fileBuf, endPart]);

  const res = await driveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name&supportsAllDrives=true",
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: payload,
    }
  );

  if (!res.ok) {
    throw new Error("No se pudo subir el archivo privado a Google Drive");
  }
  const uploaded = (await res.json()) as { id: string; name: string };
  return {
    url: `gdrive://${uploaded.id}`,
    fileName: file.name,
  };
}

export async function fetchDriveBlobUrl(driveUrl: string): Promise<string> {
  if (!driveUrl.startsWith("gdrive://")) return driveUrl;
  const cached = blobUrlCache.get(driveUrl);
  if (cached) return cached;

  const fileId = driveUrl.replace("gdrive://", "");
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`
  );
  if (!res.ok) throw new Error("No se pudo leer el archivo desde Google Drive");
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  blobUrlCache.set(driveUrl, objectUrl);
  return objectUrl;
}
