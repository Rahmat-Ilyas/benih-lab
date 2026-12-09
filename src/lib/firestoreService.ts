import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BudgetCategory,
  BudgetItem,
  LandUnit,
  Project,
  ProjectStatus,
  ProjectType,
  Transaction,
  TransactionCategory,
  TransactionKind,
} from '../types';
import { calculateAgronomyPlan, getTodayISO } from './calculations';
import { getCommodityPreset } from './presets';

function clampString(val: string, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function clampNumber(val: number, min: number, max: number): number {
  const num = Number.isFinite(val) ? val : min;
  return Math.max(min, Math.min(max, num));
}

function sanitizeDate(val: string, fallback = ''): string {
  const trimmed = (val ?? '').trim();
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed)) return trimmed;
  return fallback;
}

export async function fetchUserProjects(uid: string): Promise<Project[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Project, 'id'>),
    }));
    items.sort((a, b) => {
      const ta = a.updatedAt?.toMillis?.() ?? 0;
      const tb = b.updatedAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProjectSubcollections(
  uid: string,
  projectId: string
): Promise<{ budgetItems: BudgetItem[]; transactions: Transaction[] }> {
  const budgetPath = `projects/${projectId}/budgetItems`;
  const txPath = `projects/${projectId}/transactions`;

  let budgetItems: BudgetItem[] = [];
  let transactions: Transaction[] = [];

  try {
    const bq = query(collection(db, budgetPath), where('ownerId', '==', uid), limit(120));
    const bSnap = await getDocs(bq);
    budgetItems = bSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BudgetItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, budgetPath);
  }

  try {
    const tq = query(collection(db, txPath), where('ownerId', '==', uid), limit(250));
    const tSnap = await getDocs(tq);
    transactions = tSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Transaction, 'id'>),
    }));
    transactions.sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txPath);
  }

  return { budgetItems, transactions };
}

export interface CreateProjectInput {
  name: string;
  type: ProjectType;
  status?: ProjectStatus;
  commodityId: string;
  commodityName: string;
  landAreaSqm: number;
  landUnitDisplay: LandUnit;
  plantingDate: string;
  estimatedHarvestDays: number;
  plannedBudgetTotal: number;
  estimatedYieldKg: number;
  estimatedPricePerKg: number;
  yieldUnit: string;
  notes: string;
}

export async function createProject(
  uid: string,
  input: CreateProjectInput,
  initialBudgetLines?: {
    category: BudgetCategory;
    itemName: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    plannedAmount: number;
    notes: string;
  }[]
): Promise<string> {
  const ref = doc(collection(db, 'projects'));
  const path = `projects/${ref.id}`;

  const payload = {
    ownerId: uid,
    name: clampString(input.name, 120) || 'Proyek Baru',
    type: input.type,
    status: input.status ?? 'perencanaan',
    commodityId: clampString(input.commodityId, 60),
    commodityName: clampString(input.commodityName, 80),
    landAreaSqm: clampNumber(input.landAreaSqm, 0, 100000000),
    landUnitDisplay: input.landUnitDisplay,
    plantingDate: sanitizeDate(input.plantingDate, ''),
    estimatedHarvestDays: clampNumber(input.estimatedHarvestDays, 0, 3650),
    plannedBudgetTotal: clampNumber(Math.round(input.plannedBudgetTotal), 0, 1000000000000),
    estimatedYieldKg: clampNumber(input.estimatedYieldKg, 0, 100000000),
    estimatedPricePerKg: clampNumber(Math.round(input.estimatedPricePerKg), 0, 1000000000),
    yieldUnit: clampString(input.yieldUnit, 24) || 'kg',
    notes: clampString(input.notes, 1000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  if (initialBudgetLines && initialBudgetLines.length > 0) {
    const batch = writeBatch(db);
    for (const line of initialBudgetLines.slice(0, 25)) {
      const bRef = doc(collection(db, `projects/${ref.id}/budgetItems`));
      batch.set(bRef, {
        ownerId: uid,
        projectId: ref.id,
        category: line.category,
        itemName: clampString(line.itemName, 120) || 'Pos Anggaran',
        quantity: clampNumber(line.quantity, 0, 100000000),
        unit: clampString(line.unit, 30) || 'unit',
        unitPrice: clampNumber(Math.round(line.unitPrice), 0, 1000000000),
        plannedAmount: clampNumber(Math.round(line.plannedAmount), 0, 1000000000000),
        notes: clampString(line.notes, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `projects/${ref.id}/budgetItems`);
    }
  }

  return ref.id;
}

export async function updateProjectDetails(
  projectId: string,
  updates: Partial<Omit<CreateProjectInput, 'status'>>
): Promise<void> {
  const path = `projects/${projectId}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.name !== undefined) clean.name = clampString(updates.name, 120) || 'Proyek';
  if (updates.type !== undefined) clean.type = updates.type;
  if (updates.commodityId !== undefined) clean.commodityId = clampString(updates.commodityId, 60);
  if (updates.commodityName !== undefined) clean.commodityName = clampString(updates.commodityName, 80);
  if (updates.landAreaSqm !== undefined) clean.landAreaSqm = clampNumber(updates.landAreaSqm, 0, 100000000);
  if (updates.landUnitDisplay !== undefined) clean.landUnitDisplay = updates.landUnitDisplay;
  if (updates.plantingDate !== undefined) clean.plantingDate = sanitizeDate(updates.plantingDate, '');
  if (updates.estimatedHarvestDays !== undefined)
    clean.estimatedHarvestDays = clampNumber(updates.estimatedHarvestDays, 0, 3650);
  if (updates.plannedBudgetTotal !== undefined)
    clean.plannedBudgetTotal = clampNumber(Math.round(updates.plannedBudgetTotal), 0, 1000000000000);
  if (updates.estimatedYieldKg !== undefined)
    clean.estimatedYieldKg = clampNumber(updates.estimatedYieldKg, 0, 100000000);
  if (updates.estimatedPricePerKg !== undefined)
    clean.estimatedPricePerKg = clampNumber(Math.round(updates.estimatedPricePerKg), 0, 1000000000);
  if (updates.yieldUnit !== undefined) clean.yieldUnit = clampString(updates.yieldUnit, 24) || 'kg';
  if (updates.notes !== undefined) clean.notes = clampString(updates.notes, 1000);

  try {
    await updateDoc(doc(db, 'projects', projectId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProjectStatus(
  projectId: string,
  status: ProjectStatus
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectCascade(
  uid: string,
  projectId: string
): Promise<void> {
  // Delete subcollection documents first while parent exists (respects Master Gate)
  const { budgetItems, transactions } = await fetchProjectSubcollections(uid, projectId);
  const allRefs = [
    ...budgetItems.map((b) => doc(db, `projects/${projectId}/budgetItems/${b.id}`)),
    ...transactions.map((t) => doc(db, `projects/${projectId}/transactions/${t.id}`)),
  ];

  // Commit in chunks of 400
  for (let i = 0; i < allRefs.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of allRefs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
    }
  }

  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

export interface SaveBudgetItemInput {
  id?: string;
  category: BudgetCategory;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  plannedAmount: number;
  notes: string;
}

export async function saveBudgetItem(
  uid: string,
  projectId: string,
  input: SaveBudgetItemInput
): Promise<string> {
  const colPath = `projects/${projectId}/budgetItems`;
  const cleanFields = {
    category: input.category,
    itemName: clampString(input.itemName, 120) || 'Pos Anggaran',
    quantity: clampNumber(input.quantity, 0, 100000000),
    unit: clampString(input.unit, 30) || 'unit',
    unitPrice: clampNumber(Math.round(input.unitPrice), 0, 1000000000),
    plannedAmount: clampNumber(Math.round(input.plannedAmount), 0, 1000000000000),
    notes: clampString(input.notes, 500),
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    const path = `${colPath}/${input.id}`;
    try {
      await updateDoc(doc(db, colPath, input.id), cleanFields);
      return input.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const ref = doc(collection(db, colPath));
  try {
    await setDoc(ref, {
      ownerId: uid,
      projectId,
      ...cleanFields,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${colPath}/${ref.id}`);
  }
}

export async function deleteBudgetItem(
  projectId: string,
  budgetItemId: string
): Promise<void> {
  const path = `projects/${projectId}/budgetItems/${budgetItemId}`;
  try {
    await deleteDoc(doc(db, `projects/${projectId}/budgetItems`, budgetItemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function applyAgronomyPlanToProject(
  uid: string,
  projectId: string,
  existingBudgetItems: BudgetItem[],
  replaceExisting: boolean,
  plan: {
    commodityId: string;
    commodityName: string;
    landAreaSqm: number;
    landUnitDisplay: LandUnit;
    estimatedHarvestDays: number;
    estimatedYieldKg: number;
    estimatedPricePerKg: number;
    yieldUnit: string;
    totalCost: number;
    lines: {
      category: BudgetCategory;
      itemName: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      plannedAmount: number;
      notes: string;
    }[];
  }
): Promise<void> {
  const batch = writeBatch(db);
  const colPath = `projects/${projectId}/budgetItems`;

  let retainedBudget = 0;
  if (replaceExisting) {
    for (const old of existingBudgetItems) {
      batch.delete(doc(db, colPath, old.id));
    }
  } else {
    retainedBudget = existingBudgetItems.reduce((sum, b) => sum + b.plannedAmount, 0);
  }

  for (const line of plan.lines.slice(0, 30)) {
    const ref = doc(collection(db, colPath));
    batch.set(ref, {
      ownerId: uid,
      projectId,
      category: line.category,
      itemName: clampString(line.itemName, 120) || 'Pos Agronomi',
      quantity: clampNumber(line.quantity, 0, 100000000),
      unit: clampString(line.unit, 30) || 'unit',
      unitPrice: clampNumber(Math.round(line.unitPrice), 0, 1000000000),
      plannedAmount: clampNumber(Math.round(line.plannedAmount), 0, 1000000000000),
      notes: clampString(line.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'projects', projectId), {
    commodityId: clampString(plan.commodityId, 60),
    commodityName: clampString(plan.commodityName, 80),
    landAreaSqm: clampNumber(plan.landAreaSqm, 0, 100000000),
    landUnitDisplay: plan.landUnitDisplay,
    estimatedHarvestDays: clampNumber(plan.estimatedHarvestDays, 0, 3650),
    estimatedYieldKg: clampNumber(plan.estimatedYieldKg, 0, 100000000),
    estimatedPricePerKg: clampNumber(Math.round(plan.estimatedPricePerKg), 0, 1000000000),
    yieldUnit: clampString(plan.yieldUnit, 24) || 'kg',
    plannedBudgetTotal: clampNumber(
      Math.round(plan.totalCost + retainedBudget),
      0,
      1000000000000
    ),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }
}

export interface SaveTransactionInput {
  id?: string;
  kind: TransactionKind;
  category: TransactionCategory;
  title: string;
  date: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  notes: string;
}

export async function saveTransaction(
  uid: string,
  projectId: string,
  input: SaveTransactionInput
): Promise<string> {
  const colPath = `projects/${projectId}/transactions`;
  const amount = clampNumber(Math.round(input.amount), 1, 1000000000000);
  const cleanFields = {
    kind: input.kind,
    category: input.category,
    title: clampString(input.title, 140) || 'Transaksi',
    date: sanitizeDate(input.date, getTodayISO()),
    quantity: clampNumber(input.quantity, 0, 100000000),
    unit: clampString(input.unit, 30),
    unitPrice: clampNumber(Math.round(input.unitPrice), 0, 1000000000),
    amount,
    notes: clampString(input.notes, 500),
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    const path = `${colPath}/${input.id}`;
    try {
      await updateDoc(doc(db, colPath, input.id), cleanFields);
      return input.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const ref = doc(collection(db, colPath));
  try {
    await setDoc(ref, {
      ownerId: uid,
      projectId,
      ...cleanFields,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${colPath}/${ref.id}`);
  }
}

export async function deleteTransaction(
  projectId: string,
  transactionId: string
): Promise<void> {
  const path = `projects/${projectId}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, `projects/${projectId}/transactions`, transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered sample project builder (<= 10 subcollection docs total).
 */
export async function createSampleChiliProject(uid: string): Promise<string> {
  const preset = getCommodityPreset('cabai_merah')!;
  const areaSqm = 1000; // 1.000 m²
  const calc = calculateAgronomyPlan(
    areaSqm,
    preset.items.slice(0, 6),
    preset.yieldPerHaKg,
    preset.defaultPricePerKg
  );

  const today = new Date();
  const daysAgo = (d: number) => {
    const dt = new Date(today);
    dt.setDate(dt.getDate() - d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const projectId = await createProject(uid, {
    name: 'Cabai Merah Lahan A — Musim 1',
    type: 'pertanian',
    status: 'berjalan',
    commodityId: preset.id,
    commodityName: preset.name,
    landAreaSqm: areaSqm,
    landUnitDisplay: 'm2',
    plantingDate: daysAgo(35),
    estimatedHarvestDays: preset.harvestDays,
    plannedBudgetTotal: calc.totalCost,
    estimatedYieldKg: calc.estimatedYieldKg,
    estimatedPricePerKg: preset.defaultPricePerKg,
    yieldUnit: 'kg',
    notes: 'Proyek percontohan budidaya cabai merah keriting sistem mulsa PHP seluas 1.000 m².',
  });

  // Add 6 budget items + 4 initial transactions = 10 docs total
  const batch = writeBatch(db);
  for (const line of calc.lines) {
    const bRef = doc(collection(db, `projects/${projectId}/budgetItems`));
    batch.set(bRef, {
      ownerId: uid,
      projectId,
      category: line.category,
      itemName: line.itemName,
      quantity: line.scaledQuantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      plannedAmount: line.subtotal,
      notes: line.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleTxs: SaveTransactionInput[] = [
    {
      kind: 'pengeluaran',
      category: 'bibit',
      title: 'Pembelian Bibit Cabai Keriting Tray Semai',
      date: daysAgo(34),
      quantity: 1850,
      unit: 'batang',
      unitPrice: 450,
      amount: 832500,
      notes: 'Penangkar lokal, kondisi sehat 25 HSS',
    },
    {
      kind: 'pengeluaran',
      category: 'pupuk',
      title: 'Pupuk Kandang Fermentasi & NPK 16-16-16',
      date: daysAgo(30),
      quantity: 1,
      unit: 'paket',
      unitPrice: 1850000,
      amount: 1850000,
      notes: 'Pupuk dasar bedengan + stok kocor tahap 1',
    },
    {
      kind: 'pengeluaran',
      category: 'peralatan',
      title: 'Mulsa Plastik PHP 120cm & Ajir Bambu',
      date: daysAgo(28),
      quantity: 2,
      unit: 'paket',
      unitPrice: 420000,
      amount: 840000,
      notes: 'Termasuk tali gawar dan paku pasak',
    },
    {
      kind: 'pengeluaran',
      category: 'pestisida',
      title: 'Fungisida Preventif & Insektisida Thrips',
      date: daysAgo(12),
      quantity: 2,
      unit: 'paket',
      unitPrice: 310000,
      amount: 620000,
      notes: 'Penyemprotan rutin fase vegetatif',
    },
  ];

  for (const tx of sampleTxs) {
    const tRef = doc(collection(db, `projects/${projectId}/transactions`));
    batch.set(tRef, {
      ownerId: uid,
      projectId,
      kind: tx.kind,
      category: tx.category,
      title: tx.title,
      date: tx.date,
      quantity: tx.quantity,
      unit: tx.unit,
      unitPrice: tx.unitPrice,
      amount: tx.amount,
      notes: tx.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `projects/${projectId}`);
  }

  return projectId;
}
