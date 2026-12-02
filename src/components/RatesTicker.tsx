import React, { memo, useEffect, useState } from 'react';
import type { ExchangeRate } from '../types';
import { apiFetch } from '../utils/api';

export const RatesTicker: React.FC = memo(() => {
  const [rates, setRates] = useState<ExchangeRate[]>([]);

  useEffect(() => {
    let mounted = true;
    apiFetch<ExchangeRate[] | { rates?: ExchangeRate[] }>('/public/rates', { cacheTtlMs: 60_000 })
      .then((data) => {
        if (!mounted) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.rates)
            ? data.rates
            : [];
        setRates(list);
      })
      .catch(() => {
        // Non-blocking: ticker remains hidden if rates fail to load
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (rates.length === 0) return null;

  const renderTrack = (keyPrefix: string, ariaHidden?: boolean) => (
    <div
      className="flex items-center gap-6 pr-6 shrink-0"
      aria-hidden={ariaHidden || undefined}
    >
      <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
        Tasas de referencia (CUP):
      </span>
      {rates.map((r) => (
        <span
          key={`${keyPrefix}-${r.currency}`}
          className="inline-flex items-baseline gap-1.5 text-xs whitespace-nowrap"
        >
          <span className="font-semibold text-slate-200">{r.currency}</span>
          <span className="font-mono tabular-nums text-sky-300 font-medium">
            {Number(r.rate_cup).toLocaleString('es-ES', {
              maximumFractionDigits: 2,
            })}
          </span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      aria-label="Tasas de cambio informales en Cuba"
      className="rates-ticker w-full bg-slate-950 text-white border-b border-slate-800 overflow-hidden h-8 flex items-center"
    >
      <div className="rates-ticker-track">
        {renderTrack('a')}
        {renderTrack('b', true)}
      </div>
    </div>
  );
});

RatesTicker.displayName = 'RatesTicker';
