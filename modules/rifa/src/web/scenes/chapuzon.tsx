'use client';

import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { splashLayout } from './splash-name';
import { vars } from './stage';

/** The splash: 12 drops thrown up and out from where the name hits the water. */
const DROPS = Array.from({ length: 12 }, (_, i) => {
  const a = (-160 + (140 / 11) * i) * (Math.PI / 180);
  const r = 16 + (i % 3) * 7;
  return { dx: `${(Math.cos(a) * r).toFixed(1)}cqw`, dy: `${(Math.sin(a) * r * 0.9).toFixed(1)}cqw` };
});

/**
 * The chapuzón: once an "al agua" scene ends, the name falls into the water, splashes, gets the
 * «¡AL AGUA!» stamp and floats, half sunk, until the presenter goes on. Its timing runs from
 * `--rifa-t0`, so a screen that arrives later finds it already afloat.
 */
export function ChapuzonScene({ name, n, total }: { name: string; n: number; total: number }) {
  const t = useTranslations('rifa.scenes');
  const { lines, fontCqw } = splashLayout(name);
  return (
    <div className="rifa-ch" role="img" aria-label={t('labels.chapuzon', { name })} style={vars({ '--fs': `${fontCqw.toFixed(2)}cqw`, '--lines': String(lines.length) })}>
      <div className="rifa-ch-water">
        <div className="rifa-ch-wave" />
      </div>
      <div className="rifa-ch-name">
        <span className="rifa-ch-sq">
          <span className="rifa-ch-bob">
            <span className="rifa-ch-txt">
              {lines.map((line, i) => (
                <Fragment key={i}>
                  {i > 0 && <br />}
                  {line}
                </Fragment>
              ))}
            </span>
          </span>
        </span>
      </div>
      <div className="rifa-ch-water rifa-ch-front">
        <div className="rifa-ch-wave" />
      </div>
      <div className="rifa-ch-ripple" />
      <div className="rifa-ch-ripple rifa-ch-r2" />
      <div className="rifa-ch-splash">
        {DROPS.map(({ dx, dy }) => (
          <i key={`${dx} ${dy}`} className="rifa-ch-dot" style={vars({ '--dx': dx, '--dy': dy })} />
        ))}
      </div>
      <div className="rifa-ch-stamp">{t('chapuzon.stamp')}</div>
      <div className="rifa-ch-count">{t('chapuzon.count', { n, total })}</div>
    </div>
  );
}
