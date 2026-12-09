import type {
  AgronomyLineInput,
  BudgetCategory,
  BudgetItem,
  LandUnit,
  Project,
  Transaction,
} from '../types';
import { LAND_UNIT_TO_SQM, getCategoryLabel } from './presets';

export function formatIDR(value: number, compact = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (compact) {
    const abs = Math.abs(safe);
    const sign = safe < 0 ? '-' : '';
    if (abs >= 1_000_000_000) {
      return `${sign}Rp${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
    }
    if (abs >= 1_000_000) {
      return `${sign}Rp${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
    }
    if (abs >= 1_000) {
      return `${sign}Rp${Math.round(abs / 1_000)} rb`;
    }
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function formatNumber(value: number, maxDecimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

export function convertToSqm(area: number, unit: LandUnit): number {
  const safeArea = Math.max(0, Number.isFinite(area) ? area : 0);
  return safeArea * LAND_UNIT_TO_SQM[unit];
}

export function formatLandArea(sqm: number, preferredUnit: LandUnit): string {
  if (!sqm || sqm <= 0) return 'Non-lahan';
  if (preferredUnit === 'ha') {
    return `${formatNumber(sqm / 10000, 2)} Ha (${formatNumber(sqm, 0)} m²)`;
  }
  if (preferredUnit === 'rante') {
    return `${formatNumber(sqm / 400, 2)} Rante (${formatNumber(sqm, 0)} m²)`;
  }
  return `${formatNumber(sqm, 0)} m²`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parseInt(parts[2], 10)} ${months[monthIdx]} ${parts[0]}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function estimateHarvestDate(plantingDate: string, days: number): string {
  if (!plantingDate || !days || days <= 0) return '-';
  const base = new Date(`${plantingDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return '-';
  base.setDate(base.getDate() + Math.round(days));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return formatDateID(`${y}-${m}-${d}`);
}

export interface ProjectFinancialSummary {
  totalExpense: number;
  totalIncome: number;
  netProfit: number;
  roiPercent: number;
  bepProgressPercent: number;
  remainingToBep: number;
  plannedBudget: number;
  budgetUtilizationPercent: number;
  actualYieldSold: number;
  avgSellingPrice: number;
  estimatedRevenue: number;
  projectedNetProfit: number;
  projectedRoiPercent: number;
}

export function computeProjectSummary(
  project: Project,
  transactions: Transaction[],
  budgetItems: BudgetItem[]
): ProjectFinancialSummary {
  let totalExpense = 0;
  let totalIncome = 0;
  let actualYieldSold = 0;

  for (const tx of transactions) {
    if (tx.kind === 'pengeluaran') {
      totalExpense += tx.amount;
    } else {
      totalIncome += tx.amount;
      if (tx.category === 'penjualan_panen' || tx.category === 'penjualan_produk') {
        actualYieldSold += tx.quantity || 0;
      }
    }
  }

  const budgetFromItems = budgetItems.reduce((acc, item) => acc + item.plannedAmount, 0);
  const plannedBudget = budgetFromItems > 0 ? budgetFromItems : project.plannedBudgetTotal;
  const netProfit = totalIncome - totalExpense;
  const roiPercent = totalExpense > 0 ? (netProfit / totalExpense) * 100 : 0;

  const capitalBasis = totalExpense > 0 ? totalExpense : plannedBudget;
  const bepProgressPercent =
    capitalBasis > 0 ? Math.min(999, (totalIncome / capitalBasis) * 100) : 0;
  const remainingToBep = Math.max(0, capitalBasis - totalIncome);

  const budgetUtilizationPercent =
    plannedBudget > 0 ? (totalExpense / plannedBudget) * 100 : 0;

  const avgSellingPrice =
    actualYieldSold > 0 ? totalIncome / actualYieldSold : project.estimatedPricePerKg;

  const estimatedRevenue = project.estimatedYieldKg * project.estimatedPricePerKg;
  const projectedCost = Math.max(plannedBudget, totalExpense);
  const projectedNetProfit = estimatedRevenue - projectedCost;
  const projectedRoiPercent =
    projectedCost > 0 ? (projectedNetProfit / projectedCost) * 100 : 0;

  return {
    totalExpense,
    totalIncome,
    netProfit,
    roiPercent,
    bepProgressPercent,
    remainingToBep,
    plannedBudget,
    budgetUtilizationPercent,
    actualYieldSold,
    avgSellingPrice,
    estimatedRevenue,
    projectedNetProfit,
    projectedRoiPercent,
  };
}

export interface CategoryVarianceRow {
  category: BudgetCategory;
  label: string;
  planned: number;
  actual: number;
  variance: number; // planned - actual (positive means remaining)
  utilizationPct: number;
  status: 'aman' | 'waspada' | 'melebihi' | 'tanpa_rab';
  statusLabel: string;
}

export function computeBudgetVariance(
  budgetItems: BudgetItem[],
  transactions: Transaction[]
): CategoryVarianceRow[] {
  const map = new Map<BudgetCategory, { planned: number; actual: number }>();

  for (const item of budgetItems) {
    const prev = map.get(item.category) ?? { planned: 0, actual: 0 };
    prev.planned += item.plannedAmount;
    map.set(item.category, prev);
  }

  for (const tx of transactions) {
    if (tx.kind !== 'pengeluaran') continue;
    const cat = (
      tx.category === 'penjualan_panen' || tx.category === 'penjualan_produk'
        ? 'lainnya'
        : tx.category
    ) as BudgetCategory;
    const prev = map.get(cat) ?? { planned: 0, actual: 0 };
    prev.actual += tx.amount;
    map.set(cat, prev);
  }

  const rows: CategoryVarianceRow[] = [];
  for (const [category, val] of map.entries()) {
    const variance = val.planned - val.actual;
    let status: CategoryVarianceRow['status'] = 'aman';
    let statusLabel = 'Aman';
    let utilizationPct = 0;

    if (val.planned <= 0 && val.actual > 0) {
      status = 'tanpa_rab';
      statusLabel = 'Di Luar RAB';
      utilizationPct = 100;
    } else if (val.planned > 0) {
      utilizationPct = (val.actual / val.planned) * 100;
      if (utilizationPct > 100) {
        status = 'melebihi';
        statusLabel = 'Melebihi Anggaran';
      } else if (utilizationPct >= 80) {
        status = 'waspada';
        statusLabel = 'Mendekati Batas';
      } else {
        status = 'aman';
        statusLabel = 'Sesuai Rencana';
      }
    }

    rows.push({
      category,
      label: getCategoryLabel(category),
      planned: val.planned,
      actual: val.actual,
      variance,
      utilizationPct,
      status,
      statusLabel,
    });
  }

  return rows.sort((a, b) => Math.max(b.planned, b.actual) - Math.max(a.planned, a.actual));
}

export interface CalculatedAgronomyLine extends AgronomyLineInput {
  scaledQuantity: number;
  subtotal: number;
}

export interface AgronomyCalculationResult {
  areaSqm: number;
  haFactor: number;
  lines: CalculatedAgronomyLine[];
  totalCost: number;
  seedCost: number;
  fertilizerCost: number;
  otherCost: number;
  estimatedYieldKg: number;
  estimatedRevenue: number;
  estimatedProfit: number;
  bepPricePerKg: number;
  bepYieldKg: number;
  roiPercent: number;
}

export function calculateAgronomyPlan(
  areaSqm: number,
  lines: AgronomyLineInput[],
  yieldPerHaKg: number,
  pricePerKg: number
): AgronomyCalculationResult {
  const safeSqm = Math.max(0, Number.isFinite(areaSqm) ? areaSqm : 0);
  const haFactor = safeSqm / 10000;

  let totalCost = 0;
  let seedCost = 0;
  let fertilizerCost = 0;
  let otherCost = 0;

  const calculatedLines: CalculatedAgronomyLine[] = lines.map((line) => {
    const rawQty = line.dosagePerHa * haFactor;
    const scaledQuantity =
      rawQty >= 100 ? Math.round(rawQty) : Math.round(rawQty * 10) / 10;
    const subtotal = Math.round(scaledQuantity * line.unitPrice);
    totalCost += subtotal;

    if (line.category === 'bibit') seedCost += subtotal;
    else if (line.category === 'pupuk') fertilizerCost += subtotal;
    else otherCost += subtotal;

    return {
      ...line,
      scaledQuantity,
      subtotal,
    };
  });

  const estimatedYieldKg = Math.round(Math.max(0, yieldPerHaKg) * haFactor * 10) / 10;
  const safePrice = Math.max(0, Number.isFinite(pricePerKg) ? pricePerKg : 0);
  const estimatedRevenue = Math.round(estimatedYieldKg * safePrice);
  const estimatedProfit = estimatedRevenue - totalCost;
  const bepPricePerKg = estimatedYieldKg > 0 ? totalCost / estimatedYieldKg : 0;
  const bepYieldKg = safePrice > 0 ? totalCost / safePrice : 0;
  const roiPercent = totalCost > 0 ? (estimatedProfit / totalCost) * 100 : 0;

  return {
    areaSqm: safeSqm,
    haFactor,
    lines: calculatedLines,
    totalCost,
    seedCost,
    fertilizerCost,
    otherCost,
    estimatedYieldKg,
    estimatedRevenue,
    estimatedProfit,
    bepPricePerKg,
    bepYieldKg,
    roiPercent,
  };
}

export interface BepScenarioRow {
  id: 'pesimis' | 'realistis' | 'optimis' | 'simulasi';
  label: string;
  description: string;
  yieldKg: number;
  pricePerKg: number;
  revenue: number;
  totalCost: number;
  netProfit: number;
  roiPercent: number;
  marginPercent: number;
  bepYieldKg: number;
  bepPricePerKg: number;
  status: 'untung' | 'impas' | 'rugi';
}

export function calculateBepScenarios(params: {
  totalCost: number;
  baseYieldKg: number;
  basePricePerKg: number;
  priceDeltaPct: number;
  yieldDeltaPct: number;
  costDeltaPct: number;
}): {
  scenarios: BepScenarioRow[];
  simulated: BepScenarioRow;
  curvePoints: {
    volumePct: number;
    volumeKg: number;
    revenue: number;
    totalCost: number;
  }[];
} {
  const safeCost = Math.max(0, params.totalCost);
  const safeYield = Math.max(0, params.baseYieldKg);
  const safePrice = Math.max(0, params.basePricePerKg);

  const buildRow = (
    id: BepScenarioRow['id'],
    label: string,
    description: string,
    costMult: number,
    yieldMult: number,
    priceMult: number
  ): BepScenarioRow => {
    const totalCost = Math.round(safeCost * costMult);
    const yieldKg = Math.round(safeYield * yieldMult * 10) / 10;
    const pricePerKg = Math.round(safePrice * priceMult);
    const revenue = Math.round(yieldKg * pricePerKg);
    const netProfit = revenue - totalCost;
    const roiPercent = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;
    const marginPercent = revenue > 0 ? (netProfit / revenue) * 100 : 0;
    const bepYieldKg = pricePerKg > 0 ? totalCost / pricePerKg : 0;
    const bepPricePerKg = yieldKg > 0 ? totalCost / yieldKg : 0;
    const status: BepScenarioRow['status'] =
      netProfit > 0 ? 'untung' : netProfit === 0 ? 'impas' : 'rugi';

    return {
      id,
      label,
      description,
      yieldKg,
      pricePerKg,
      revenue,
      totalCost,
      netProfit,
      roiPercent,
      marginPercent,
      bepYieldKg,
      bepPricePerKg,
      status,
    };
  };

  const pesimis = buildRow(
    'pesimis',
    'Pesimis (Harga Turun)',
    'Harga turun 25%, hasil susut 15% akibat cuaca/hama',
    1.05,
    0.85,
    0.75
  );
  const realistis = buildRow(
    'realistis',
    'Realistis (Normal)',
    'Sesuai rata-rata pasar dan target panen standar',
    1.0,
    1.0,
    1.0
  );
  const optimis = buildRow(
    'optimis',
    'Optimis (Harga Bagus)',
    'Harga naik 25%, panen meningkat 10%',
    1.0,
    1.1,
    1.25
  );
  const simulated = buildRow(
    'simulasi',
    'Simulasi Kustom Anda',
    `Biaya ${params.costDeltaPct >= 0 ? '+' : ''}${params.costDeltaPct}%, hasil ${params.yieldDeltaPct >= 0 ? '+' : ''}${params.yieldDeltaPct}%, harga ${params.priceDeltaPct >= 0 ? '+' : ''}${params.priceDeltaPct}%`,
    1 + params.costDeltaPct / 100,
    1 + params.yieldDeltaPct / 100,
    1 + params.priceDeltaPct / 100
  );

  // Build break-even chart points from 0% to 120% of simulated yield
  const curvePoints = [0, 20, 40, 60, 80, 100, 120].map((pct) => {
    const vol = Math.round((simulated.yieldKg * pct) / 100);
    return {
      volumePct: pct,
      volumeKg: vol,
      revenue: Math.round(vol * simulated.pricePerKg),
      totalCost: simulated.totalCost,
    };
  });

  return {
    scenarios: [pesimis, realistis, optimis],
    simulated,
    curvePoints,
  };
}
