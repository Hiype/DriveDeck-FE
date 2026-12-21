import { formatPrice } from '../lib/deckUtils';

interface PriceHistoryPoint {
  priceEur: number;
  recordedAt: string;
}

interface PriceChangeGraphProps {
  points: PriceHistoryPoint[];
  emptySince?: string | null;
  currency?: string;
}

export function PriceChangeGraph({
  points,
  emptySince,
  currency = 'EUR',
}: PriceChangeGraphProps) {
  const hasData = points.length >= 2;

  if (!hasData) {
    return (
      <div className="rounded-xl bg-[#0B0D11] border border-white/[0.08] p-4">
        <h3 className="text-sm font-semibold text-[#F4F5F7] mb-2">
          Price change graph
        </h3>
        <p className="text-xs text-[#707887] leading-relaxed">
          No price changes detected since {emptySince ?? 'listing was first added'}
        </p>
      </div>
    );
  }

  const prices = points.map((p) => p.priceEur);
  const dates = points.map((p) => new Date(p.recordedAt).getTime());
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minDate = Math.min(...dates);
  const maxDate = Math.max(...dates);
  const priceRange = maxPrice - minPrice || 1;
  const timeRange = maxDate - minDate || 1;

  const width = 340;
  const height = 120;
  const padding = { top: 24, right: 14, bottom: 22, left: 46 };

  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const x = (t: number) => padding.left + ((t - minDate) / timeRange) * plotWidth;
  const y = (p: number) => padding.top + plotHeight - ((p - minPrice) / priceRange) * plotHeight;

  const linePath = points
    .map((p, i) => {
      const px = x(dates[i]);
      const py = y(p.priceEur);
      return `${i === 0 ? 'M' : 'L'} ${px} ${py}`;
    })
    .join(' ');

  const dots = points
    .map((p, i) => `<circle cx="${x(dates[i])}" cy="${y(p.priceEur)}" r="3" fill="#F59E0B" />`)
    .join('');

  const minLabel = formatPrice(minPrice, currency, '—');
  const maxLabel = formatPrice(maxPrice, currency, '—');
  const firstDateLabel = new Date(minDate).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
  const lastDateLabel = new Date(maxDate).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });

  return (
    <div className="rounded-xl bg-[#0B0D11] border border-white/[0.08] p-4">
      <h3 className="text-sm font-semibold text-[#F4F5F7] mb-3">Price change graph</h3>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Price change over time"
      >
        <defs>
          <linearGradient id="priceGrad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`M ${padding.left} ${padding.top + plotHeight} ${linePath} L ${x(maxDate)} ${padding.top + plotHeight} Z`}
          fill="url(#priceGrad)"
        />
        <path d={linePath} fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {dots}
        {/* Axis labels */}
        <text
          x={padding.left}
          y={padding.top + plotHeight + 16}
          fontSize="10"
          fill="#707887"
          textAnchor="start"
        >
          {firstDateLabel}
        </text>
        <text
          x={x(maxDate)}
          y={padding.top + plotHeight + 16}
          fontSize="10"
          fill="#707887"
          textAnchor="end"
        >
          {lastDateLabel}
        </text>
        <text
          x={padding.left - 6}
          y={padding.top}
          fontSize="10"
          fill="#707887"
          textAnchor="end"
          dominantBaseline="hanging"
        >
          {maxLabel}
        </text>
        <text
          x={padding.left - 6}
          y={padding.top + plotHeight}
          fontSize="10"
          fill="#707887"
          textAnchor="end"
          dominantBaseline="alphabetic"
        >
          {minLabel}
        </text>
      </svg>
      <div className="mt-3 flex justify-between text-xs text-[#707887]">
        <span>
          Min {minLabel} · Max {maxLabel}
        </span>
        <span>{points.length} recorded price point{points.length !== 1 ? 's' : ''}</span>
      </div>
    </div>
  );
}
