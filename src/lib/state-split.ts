import { AppState } from "@/types/domain";
import { createInitialState } from "./demo-data";

export interface FinanceSlice {
  version: number;
  activePeriod: string;
  isDemoData: boolean;
  lastUpdatedAt: string;
  updatedBy: string;
  buildingProfile: AppState["buildingProfile"];
  units: AppState["units"];
  payments: AppState["payments"];
  bankMovements: AppState["bankMovements"];
  resolvedSignatures: AppState["resolvedSignatures"];
  payerDictionary: AppState["payerDictionary"];
  receiptDrafts: AppState["receiptDrafts"];
  expenses: AppState["expenses"];
  monthlyClosures: AppState["monthlyClosures"];
}

export interface OperationsSlice {
  version: number;
  lastUpdatedAt: string;
  updatedBy: string;
  equipment: AppState["equipment"];
  maintenances: AppState["maintenances"];
  rounds: AppState["rounds"];
  tickets: AppState["tickets"];
  workOrders: AppState["workOrders"];
  quotes: AppState["quotes"];
  inventory: AppState["inventory"];
  documents: AppState["documents"];
  minvu: AppState["minvu"];
  agreements: AppState["agreements"];
  notices: AppState["notices"];
  notes: AppState["notes"];
  auditLog: AppState["auditLog"];
}

export function splitAppState(
  state: AppState,
  updatedBy = "CBRE"
): { finance: FinanceSlice; operations: OperationsSlice } {
  const now = new Date().toISOString();
  return {
    finance: {
      version: state.version,
      activePeriod: state.activePeriod,
      isDemoData: state.isDemoData,
      lastUpdatedAt: now,
      updatedBy,
      buildingProfile: state.buildingProfile,
      units: state.units,
      payments: state.payments,
      bankMovements: state.bankMovements,
      resolvedSignatures: state.resolvedSignatures,
      payerDictionary: state.payerDictionary,
      receiptDrafts: state.receiptDrafts,
      expenses: state.expenses,
      monthlyClosures: state.monthlyClosures,
    },
    operations: {
      version: state.version,
      lastUpdatedAt: now,
      updatedBy,
      equipment: state.equipment,
      maintenances: state.maintenances,
      rounds: state.rounds,
      tickets: state.tickets,
      workOrders: state.workOrders,
      quotes: state.quotes,
      inventory: state.inventory,
      documents: state.documents,
      minvu: state.minvu,
      agreements: state.agreements,
      notices: state.notices,
      notes: state.notes,
      auditLog: state.auditLog,
    },
  };
}

export function mergeAppState(
  finance?: Partial<FinanceSlice> | null,
  operations?: Partial<OperationsSlice> | null
): AppState {
  const base = createInitialState();
  const fLast = finance?.lastUpdatedAt || "";
  const oLast = operations?.lastUpdatedAt || "";
  const latest = fLast > oLast ? fLast : oLast || base.lastUpdatedAt;

  return {
    version: finance?.version ?? operations?.version ?? base.version,
    activePeriod: finance?.activePeriod ?? base.activePeriod,
    isDemoData: finance?.isDemoData ?? base.isDemoData,
    lastUpdatedAt: latest,
    buildingProfile: finance?.buildingProfile
      ? { ...base.buildingProfile, ...finance.buildingProfile }
      : base.buildingProfile,
    units: finance?.units ?? base.units,
    payments: finance?.payments ?? base.payments,
    bankMovements: finance?.bankMovements ?? base.bankMovements,
    resolvedSignatures: finance?.resolvedSignatures ?? base.resolvedSignatures,
    payerDictionary: finance?.payerDictionary ?? base.payerDictionary,
    receiptDrafts: finance?.receiptDrafts ?? base.receiptDrafts,
    expenses: finance?.expenses ?? base.expenses,
    monthlyClosures: finance?.monthlyClosures ?? base.monthlyClosures,
    equipment: operations?.equipment ?? base.equipment,
    maintenances: operations?.maintenances ?? base.maintenances,
    rounds: operations?.rounds ?? base.rounds,
    tickets: operations?.tickets ?? base.tickets,
    workOrders: operations?.workOrders ?? base.workOrders,
    quotes: operations?.quotes ?? base.quotes,
    inventory: operations?.inventory ?? base.inventory,
    documents: operations?.documents ?? base.documents,
    minvu: operations?.minvu ? { ...base.minvu, ...operations.minvu } : base.minvu,
    agreements: operations?.agreements ?? base.agreements,
    notices: operations?.notices ?? base.notices,
    notes: operations?.notes ?? base.notes,
    auditLog: operations?.auditLog ?? base.auditLog,
  };
}

export function detectChangedSlices(
  prev: AppState,
  next: AppState
): { financeChanged: boolean; operationsChanged: boolean } {
  const financeChanged =
    prev.activePeriod !== next.activePeriod ||
    prev.isDemoData !== next.isDemoData ||
    prev.buildingProfile !== next.buildingProfile ||
    prev.units !== next.units ||
    prev.payments !== next.payments ||
    prev.bankMovements !== next.bankMovements ||
    prev.resolvedSignatures !== next.resolvedSignatures ||
    prev.payerDictionary !== next.payerDictionary ||
    prev.receiptDrafts !== next.receiptDrafts ||
    prev.expenses !== next.expenses ||
    prev.monthlyClosures !== next.monthlyClosures;

  const operationsChanged =
    prev.equipment !== next.equipment ||
    prev.maintenances !== next.maintenances ||
    prev.rounds !== next.rounds ||
    prev.tickets !== next.tickets ||
    prev.workOrders !== next.workOrders ||
    prev.quotes !== next.quotes ||
    prev.inventory !== next.inventory ||
    prev.documents !== next.documents ||
    prev.minvu !== next.minvu ||
    prev.agreements !== next.agreements ||
    prev.notices !== next.notices ||
    prev.notes !== next.notes ||
    prev.auditLog !== next.auditLog;

  return { financeChanged, operationsChanged };
}
