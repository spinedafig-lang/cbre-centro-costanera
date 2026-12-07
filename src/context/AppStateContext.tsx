"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "@/types/domain";
import { createDemoState, createInitialState } from "@/lib/demo-data";
import { loadCachedState, saveCachedState } from "@/lib/browser-cache";
import {
  connectDriveWithOAuth,
  disconnectDrive as disconnectDriveSdk,
  DriveAuthExpiredError,
  DriveConfig,
  DriveConflictError,
  DriveSyncMeta,
  DriveUserInfo,
  DriveVerifiedFile,
  ensureRootFolder,
  isDriveConnected,
  loadDriveConfig,
  loadStateFromDrive,
  restoreDriveSession,
  saveDriveConfig,
  saveSlicesToDrive,
  verifyDriveBackup,
} from "@/lib/google-drive";

export type StorageMode = "LOCAL_SQLITE" | "GOOGLE_DRIVE" | "BROWSER_OFFLINE";
export type RoleProfile = "DIRECCION" | "ADMINISTRACION" | "OPERACIONES";

interface DriveConflictState {
  slice: "finanzas" | "operaciones";
  message: string;
  pendingState: AppState;
}

interface AppStateContextValue {
  state: AppState;
  loading: boolean;
  saving: boolean;
  error: string | null;
  storageMode: StorageMode;
  roleProfile: RoleProfile;
  setRoleProfile: (role: RoleProfile) => void;
  driveConfig: DriveConfig;
  setDriveConfig: (cfg: DriveConfig) => void;
  driveUser: DriveUserInfo | null;
  driveConnected: boolean;
  driveSyncMeta: DriveSyncMeta;
  driveConflict: DriveConflictState | null;
  hasUnsyncedDriveChanges: boolean;
  lastDriveSavedAt: string | null;
  connectDrive: (customConfig?: DriveConfig) => Promise<void>;
  disconnectDrive: () => void;
  syncNowFromDrive: () => Promise<void>;
  pushCurrentStateToDrive: () => Promise<void>;
  verifyDriveFiles: () => Promise<{
    rootFiles: DriveVerifiedFile[];
    backupFiles: DriveVerifiedFile[];
  }>;
  resolveConflictOverwrite: () => Promise<void>;
  resolveConflictReload: () => Promise<void>;
  updateState: (updater: (prev: AppState) => AppState) => Promise<void>;
  replaceState: (next: AppState) => Promise<void>;
  loadDemo: () => Promise<void>;
  clearDemo: () => Promise<void>;
  reloadFromDisk: () => Promise<void>;
}

const ROLE_STORAGE_KEY = "cbre_role_profile";
const UNSYNCED_STORAGE_KEY = "cbre_unsynced_drive";
const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createInitialState());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [storageMode, setStorageMode] = useState<StorageMode>(
    IS_STATIC_EXPORT ? "BROWSER_OFFLINE" : "LOCAL_SQLITE"
  );
  const [roleProfile, setRoleProfileState] = useState<RoleProfile>("DIRECCION");
  const [driveConfig, setDriveConfigState] = useState<DriveConfig>(() => loadDriveConfig());
  const [driveUser, setDriveUser] = useState<DriveUserInfo | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveSyncMeta, setDriveSyncMeta] = useState<DriveSyncMeta>({});
  const [driveConflict, setDriveConflict] = useState<DriveConflictState | null>(null);
  const [hasUnsyncedDriveChanges, setHasUnsyncedDriveChangesState] = useState(false);
  const [lastDriveSavedAt, setLastDriveSavedAt] = useState<string | null>(null);

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const driveConnectedRef = useRef(driveConnected);
  driveConnectedRef.current = driveConnected;
  const unsyncedRef = useRef(hasUnsyncedDriveChanges);
  unsyncedRef.current = hasUnsyncedDriveChanges;

  const setUnsynced = useCallback((flag: boolean) => {
    setHasUnsyncedDriveChangesState(flag);
    unsyncedRef.current = flag;
    try {
      if (flag) localStorage.setItem(UNSYNCED_STORAGE_KEY, "1");
      else localStorage.removeItem(UNSYNCED_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    setDriveConfigState(loadDriveConfig());
    const restored = restoreDriveSession();
    if (restored.connected) {
      setDriveConnected(true);
      driveConnectedRef.current = true;
      setDriveUser(restored.user);
      setDriveSyncMeta(restored.meta);
      setStorageMode("GOOGLE_DRIVE");
    }
    try {
      const savedRole = localStorage.getItem(ROLE_STORAGE_KEY) as RoleProfile | null;
      if (
        savedRole === "DIRECCION" ||
        savedRole === "ADMINISTRACION" ||
        savedRole === "OPERACIONES"
      ) {
        setRoleProfileState(savedRole);
      }
      if (localStorage.getItem(UNSYNCED_STORAGE_KEY) === "1") {
        setHasUnsyncedDriveChangesState(true);
        unsyncedRef.current = true;
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!IS_STATIC_EXPORT || !hasUnsyncedDriveChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsyncedDriveChanges]);

  const setRoleProfile = useCallback((role: RoleProfile) => {
    setRoleProfileState(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // ignore
    }
  }, []);

  const setDriveConfig = useCallback((cfg: DriveConfig) => {
    setDriveConfigState(cfg);
    saveDriveConfig(cfg);
  }, []);

  const reloadFromDisk = useCallback(async () => {
    setLoading(true);
    try {
      if (!IS_STATIC_EXPORT) {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as AppState;
          setState(data);
          void saveCachedState(data);
          setStorageMode(isDriveConnected() ? "GOOGLE_DRIVE" : "LOCAL_SQLITE");
          setError(null);
          return;
        }
      }
      const cached = await loadCachedState();
      if (cached) {
        setState(cached);
      }
      setStorageMode(isDriveConnected() ? "GOOGLE_DRIVE" : "BROWSER_OFFLINE");
      setError(null);
    } catch (e) {
      const cached = await loadCachedState();
      if (cached) setState(cached);
      setError(e instanceof Error ? e.message : "Error de carga");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadFromDisk();
  }, [reloadFromDisk]);

  const persistState = useCallback(
    async (prev: AppState | null, next: AppState, forceDrive = false) => {
      setSaving(true);
      try {
        await saveCachedState(next);

        if (!IS_STATIC_EXPORT) {
          const res = await fetch("/api/state", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(next),
          });
          if (res.ok) {
            const saved = (await res.json()) as AppState;
            setState(saved);
          }
        }

        const shouldSyncDrive = driveConnectedRef.current || isDriveConnected();
        if (shouldSyncDrive && driveConfig.folderId) {
          try {
            const meta = await saveSlicesToDrive(
              driveConfig.folderId,
              prev,
              next,
              forceDrive,
              driveConfig.clientId
            );
            setDriveSyncMeta(meta);
            setDriveConflict(null);
            setUnsynced(false);
            setLastDriveSavedAt(new Date().toISOString());
            setError(null);
          } catch (err) {
            setUnsynced(true);
            if (err instanceof DriveConflictError) {
              setDriveConflict({
                slice: err.slice,
                message: err.message,
                pendingState: next,
              });
              setError(err.message);
              return;
            }
            if (err instanceof DriveAuthExpiredError) {
              setDriveConnected(false);
              driveConnectedRef.current = false;
              setStorageMode(IS_STATIC_EXPORT ? "BROWSER_OFFLINE" : "LOCAL_SQLITE");
              setError(err.message);
              return;
            }
            throw err;
          }
        } else if (IS_STATIC_EXPORT) {
          setUnsynced(true);
        }

        setError(null);
      } catch (e) {
        if (IS_STATIC_EXPORT || driveConnectedRef.current) {
          setUnsynced(true);
        }
        setError(e instanceof Error ? e.message : "Error de guardado");
      } finally {
        setSaving(false);
      }
    },
    [driveConfig.clientId, driveConfig.folderId, setUnsynced]
  );

  const updateState = useCallback(
    async (updater: (prev: AppState) => AppState) => {
      const prev = stateRef.current;
      const next = updater(prev);
      setState(next);
      await persistState(prev, next);
    },
    [persistState]
  );

  const replaceState = useCallback(
    async (next: AppState) => {
      const prev = stateRef.current;
      setState(next);
      await persistState(prev, next);
    },
    [persistState]
  );

  const loadDemo = useCallback(async () => {
    const demo = createDemoState(stateRef.current.buildingProfile);
    await replaceState(demo);
  }, [replaceState]);

  const clearDemo = useCallback(async () => {
    const clean = createInitialState();
    clean.buildingProfile = {
      ...stateRef.current.buildingProfile,
      fondoReservaSaldo: 0,
    };
    await replaceState(clean);
  }, [replaceState]);

  const connectDrive = useCallback(
    async (customConfig?: DriveConfig) => {
      const cfg = customConfig || driveConfig;
      saveDriveConfig(cfg);
      setDriveConfigState(cfg);
      setSaving(true);
      try {
        const user = await connectDriveWithOAuth(cfg.clientId);
        const folder = await ensureRootFolder(cfg.folderId, cfg.folderName);
        const updatedCfg: DriveConfig = {
          ...cfg,
          folderId: folder.id,
          folderName: folder.name,
        };
        saveDriveConfig(updatedCfg);
        setDriveConfigState(updatedCfg);
        setDriveUser(user);
        setDriveConnected(true);
        driveConnectedRef.current = true;
        setStorageMode("GOOGLE_DRIVE");

        const loaded = await loadStateFromDrive(folder.id);
        setDriveSyncMeta(loaded.meta);

        if (loaded.hasRemoteFiles && unsyncedRef.current) {
          setDriveConflict({
            slice: "finanzas",
            message:
              "Tienes cambios guardados en este navegador que aún no se subieron a Google Drive. Elige si deseas subir tus cambios locales a Drive o recargar los datos de Drive.",
            pendingState: stateRef.current,
          });
          setError(null);
          return;
        }

        if (loaded.hasRemoteFiles) {
          setState(loaded.state);
          await saveCachedState(loaded.state);
          if (!IS_STATIC_EXPORT) {
            await fetch("/api/state", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(loaded.state),
            }).catch(() => {});
          }
          setUnsynced(false);
          setLastDriveSavedAt(new Date().toISOString());
        } else {
          const meta = await saveSlicesToDrive(folder.id, null, stateRef.current, true, cfg.clientId);
          setDriveSyncMeta(meta);
          setUnsynced(false);
          setLastDriveSavedAt(new Date().toISOString());
        }
        setDriveConflict(null);
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error conectando con Google Drive");
      } finally {
        setSaving(false);
      }
    },
    [driveConfig, setUnsynced]
  );

  const disconnectDrive = useCallback(() => {
    disconnectDriveSdk();
    setDriveConnected(false);
    driveConnectedRef.current = false;
    setDriveUser(null);
    setDriveSyncMeta({});
    setDriveConflict(null);
    setStorageMode(IS_STATIC_EXPORT ? "BROWSER_OFFLINE" : "LOCAL_SQLITE");
  }, []);

  const syncNowFromDrive = useCallback(async () => {
    if (!driveConfig.folderId) return;
    setSaving(true);
    try {
      const loaded = await loadStateFromDrive(driveConfig.folderId);
      setDriveSyncMeta(loaded.meta);
      if (loaded.hasRemoteFiles) {
        setState(loaded.state);
        await saveCachedState(loaded.state);
      }
      setUnsynced(false);
      setDriveConflict(null);
      setLastDriveSavedAt(new Date().toISOString());
      setError(null);
    } catch (e) {
      if (e instanceof DriveAuthExpiredError) {
        setDriveConnected(false);
        driveConnectedRef.current = false;
        setStorageMode(IS_STATIC_EXPORT ? "BROWSER_OFFLINE" : "LOCAL_SQLITE");
      }
      setError(e instanceof Error ? e.message : "Error sincronizando desde Drive");
    } finally {
      setSaving(false);
    }
  }, [driveConfig.folderId, setUnsynced]);

  const pushCurrentStateToDrive = useCallback(async () => {
    if (!driveConfig.folderId) return;
    setSaving(true);
    try {
      const meta = await saveSlicesToDrive(
        driveConfig.folderId,
        null,
        stateRef.current,
        true,
        driveConfig.clientId
      );
      setDriveSyncMeta(meta);
      setDriveConflict(null);
      setUnsynced(false);
      setLastDriveSavedAt(new Date().toISOString());
      setError(null);
    } catch (e) {
      if (e instanceof DriveAuthExpiredError) {
        setDriveConnected(false);
        driveConnectedRef.current = false;
        setStorageMode(IS_STATIC_EXPORT ? "BROWSER_OFFLINE" : "LOCAL_SQLITE");
      }
      setError(e instanceof Error ? e.message : "Error subiendo estado a Drive");
    } finally {
      setSaving(false);
    }
  }, [driveConfig.clientId, driveConfig.folderId, setUnsynced]);

  const verifyDriveFiles = useCallback(async () => {
    if (!driveConfig.folderId) {
      throw new Error("Carpeta de Google Drive no configurada");
    }
    return verifyDriveBackup(driveConfig.folderId, driveConfig.clientId);
  }, [driveConfig.clientId, driveConfig.folderId]);

  const resolveConflictOverwrite = useCallback(async () => {
    if (!driveConflict) return;
    await persistState(null, driveConflict.pendingState, true);
  }, [driveConflict, persistState]);

  const resolveConflictReload = useCallback(async () => {
    await syncNowFromDrive();
  }, [syncNowFromDrive]);

  return (
    <AppStateContext.Provider
      value={{
        state,
        loading,
        saving,
        error,
        storageMode,
        roleProfile,
        setRoleProfile,
        driveConfig,
        setDriveConfig,
        driveUser,
        driveConnected,
        driveSyncMeta,
        driveConflict,
        hasUnsyncedDriveChanges,
        lastDriveSavedAt,
        connectDrive,
        disconnectDrive,
        syncNowFromDrive,
        pushCurrentStateToDrive,
        verifyDriveFiles,
        resolveConflictOverwrite,
        resolveConflictReload,
        updateState,
        replaceState,
        loadDemo,
        clearDemo,
        reloadFromDisk,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }
  return ctx;
}
