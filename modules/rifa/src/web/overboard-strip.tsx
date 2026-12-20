'use client';

import { useTranslations } from 'next-intl';
import type { OutStep } from '../model';

/** Under the stage: who went overboard this round so far, in order, each once their scene ended. */
export function OverboardStrip({ steps }: { steps: OutStep[] }) {
  const t = useTranslations('rifa.host');
  if (steps.length === 0) return null;
  return (
    <section className="flex w-full flex-wrap items-center justify-center gap-2">
      <h2 className="font-display text-lg font-bold text-[#7dd3fc]">{t('overboardStrip')}</h2>
      <ol className="flex flex-wrap justify-center gap-2">
        {steps.map((o) => (
          <li key={o.entryId} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#0c4a6e] px-3.5 py-1 text-lg font-semibold text-blanco">
            <span aria-hidden="true">💧</span>
            <span className="truncate">{o.name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
