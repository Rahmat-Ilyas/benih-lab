import type { Timestamp } from 'firebase/firestore';

export type ProjectType = 'pertanian' | 'bisnis';
export type ProjectStatus = 'perencanaan' | 'berjalan' | 'panen' | 'selesai';
export type LandUnit = 'm2' | 'ha' | 'rante';

export type BudgetCategory =
  | 'bibit'
  | 'pupuk'
  | 'pestisida'
  | 'tenaga_kerja'
  | 'lahan'
  | 'peralatan'
  | 'operasional'
  | 'bahan_baku'
  | 'pemasaran'
  | 'lainnya';

export type TransactionKind = 'pengeluaran' | 'pemasukan';

export type TransactionCategory =
  | BudgetCategory
  | 'penjualan_panen'
  | 'penjualan_produk';

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  type: ProjectType;
  status: ProjectStatus;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BudgetItem {
  id: string;
  ownerId: string;
  projectId: string;
  category: BudgetCategory;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  plannedAmount: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Transaction {
  id: string;
  ownerId: string;
  projectId: string;
  kind: TransactionKind;
  category: TransactionCategory;
  title: string;
  date: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AgronomyLineInput {
  id: string;
  category: BudgetCategory;
  itemName: string;
  dosagePerHa: number; // quantity needed per 10,000 m²
  unit: string;
  unitPrice: number;
  notes: string;
}

export interface CommodityPreset {
  id: string;
  name: string;
  categoryLabel: string;
  spacingNote: string;
  harvestDays: number;
  yieldUnit: string;
  yieldPerHaKg: number;
  defaultPricePerKg: number;
  priceRangeLow: number;
  priceRangeHigh: number;
  items: AgronomyLineInput[];
}

export type WorkspaceTab =
  | 'ringkasan'
  | 'bukukas'
  | 'kalkulator'
  | 'anggaran'
  | 'strategi';

export interface CategoryMeta {
  id: TransactionCategory;
  label: string;
  forExpense: boolean;
  forIncome: boolean;
  forAgriculture: boolean;
  forBusiness: boolean;
}
