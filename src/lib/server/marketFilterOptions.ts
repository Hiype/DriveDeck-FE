import type { MarketFilterOptions } from '@/src/types';

export interface MarketFilterOptionRows {
  sources: Array<{ slug: string; displayName: string; total?: number | string | null }>;
  makes: Array<string | null>;
  models: Array<{ make: string | null; model: string | null }>;
  bodyStyles: Array<string | null>;
  drivetrains: Array<string | null>;
  colors: Array<string | null>;
  cities: Array<string | null>;
}

function uniqueSorted(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => (value || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

export function buildMarketFilterOptions(rows: MarketFilterOptionRows): MarketFilterOptions {
  const modelMap = new Map<string, { make: string; model: string }>();
  for (const row of rows.models) {
    const make = (row.make || '').trim();
    const model = (row.model || '').trim();
    if (!make || !model) continue;
    modelMap.set(`${make}\u0000${model}`, { make, model });
  }

  return {
    sources: rows.sources.map((row) => ({
      slug: row.slug,
      displayName: row.displayName,
      count: Number(row.total ?? 0),
    })),
    makes: uniqueSorted(rows.makes),
    models: [...modelMap.values()].sort(
      (a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model),
    ),
    bodyStyles: uniqueSorted(rows.bodyStyles),
    drivetrains: uniqueSorted(rows.drivetrains),
    colors: uniqueSorted(rows.colors.filter((color) => color && color !== 'Unspecified')),
    cities: uniqueSorted(rows.cities),
  };
}
