import React from 'react';

export function BarChart({
  data,
  valueKey,
  labelKey,
  color = '#6366f1',
  formatValue = (v: number) => String(v),
}: {
  data: any[];
  valueKey: string;
  labelKey: string;
  color?: string;
  formatValue?: (v: number) => string;
}) {
  if (!data || data.length === 0) {
    return <div className="h-48 flex items-center justify-center text-xs text-slate-400">No chart data yet</div>;
  }
  const max = Math.max(...data.map((d) => Number(d[valueKey] || 0)), 1);

  return (
    <div className="w-full overflow-x-auto">
    <div className="h-52 min-w-[300px] flex items-end gap-2 sm:gap-3 pt-6 pb-2 px-1 sm:px-2">
      {data.map((d, i) => {
        const val = Number(d[valueKey] || 0);
        const pct = Math.max(6, Math.round((val / max) * 100));
        return (
          <div key={i} className="flex-1 flex flex-col items-center gap-1.5 group min-w-0">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 opacity-80 group-hover:opacity-100 truncate">
              {formatValue(val)}
            </div>
            <div className="w-full max-w-[44px] h-32 flex items-end bg-slate-100 dark:bg-slate-800 rounded-lg overflow-hidden">
              <div
                className="w-full rounded-t-lg transition-all duration-500"
                style={{ height: `${pct}%`, backgroundColor: color }}
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full">
              {d[labelKey]}
            </div>
          </div>
        );
      })}
    </div>
    </div>
  );
}

const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#f43f5e', '#64748b'];

export function DonutChart({ data }: { data: { label: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + Number(d.value || 0), 0);
  if (total === 0) {
    return <div className="h-48 flex items-center justify-center text-xs text-slate-400">No distribution data</div>;
  }

  let cumulative = 0;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
          {data.map((item, idx) => {
            const val = Number(item.value || 0);
            const frac = val / total;
            const dash = frac * circumference;
            const offset = -cumulative * circumference;
            cumulative += frac;
            return (
              <circle
                key={idx}
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke={PALETTE[idx % PALETTE.length]}
                strokeWidth="14"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold text-slate-900 dark:text-white">{total}</span>
          <span className="text-[10px] text-slate-500 uppercase tracking-wider">Total</span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 gap-1.5 w-full">
        {data.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
              />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-white ml-2">
              {item.value} ({Math.round((item.value / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineChart({
  data,
  valueKey,
  labelKey,
  color = '#6366f1',
  formatValue = (v: number) => String(v),
}: {
  data: any[];
  valueKey: string;
  labelKey: string;
  color?: string;
  formatValue?: (v: number) => string;
}) {
  if (!data || data.length === 0) {
    return <div className="h-48 flex items-center justify-center text-xs text-slate-400">No chart data yet</div>;
  }

  const max = Math.max(...data.map((d) => Number(d[valueKey] || 0)), 1);
  const w = 520;
  const h = 160;
  const padX = 28;
  const padY = 20;
  const stepX = data.length > 1 ? (w - padX * 2) / (data.length - 1) : 0;

  const pts = data.map((d, i) => {
    const val = Number(d[valueKey] || 0);
    const x = data.length === 1 ? w / 2 : padX + i * stepX;
    const y = h - padY - (val / max) * (h - padY * 2);
    return { x, y, val, label: String(d[labelKey] || '') };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible">
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
        {pts.length > 1 && <path d={pathD} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4.5" fill={color} />
            <text x={p.x} y={p.y - 8} textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-medium">
              {formatValue(p.val)}
            </text>
            <text x={p.x} y={h - 4} textAnchor="middle" className="fill-slate-400 text-[9px]">
              {p.label.slice(0, 12)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
