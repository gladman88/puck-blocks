import type { CSSProperties, ReactNode } from 'react';
import type { CardPrices } from '../VehicleCatalog';
import { cardPriceView, formatBahtCeil } from './price';

/**
 * Parts shared by the catalog card (`VehicleCard`), the cover of the vehicle
 * window (`VehicleBookingModal`, «детали») and the model page hero
 * (`ModelHero`): the name block and the price block `PriceBlock` — «status —
 * 1-day price» + the terms with their discounts. Classes are the card's
 * (`sb-vcard__*`); every size is `N * --sb-vcard-u`, which the card scales with
 * its width and the window pins to 1px. Prices come from the server
 * (`card_prices`) — no arithmetic here beyond rounding up to whole baht.
 */

export type CardStatusTone = 'available' | 'free' | 'busy';

/** A subset of `STRINGS` in VehicleCatalog.tsx (ru + en there). */
export interface CardPriceOverlayStrings {
  /** «в сутки» — caption of the 1-day price. */
  perDay: string;
  onRequest: string;
  days: (n: number) => string;
}

export interface PriceBlockProps {
  statusText: string;
  statusTone: CardStatusTone;
  prices: CardPrices | null;
  strings: CardPriceOverlayStrings;
  /** Status and price fade out (the card's «copied» plate takes their row). */
  dimmed?: boolean;
  /** Rendered inside the status row (the card's «Ссылка скопирована» plate). */
  statusSlot?: ReactNode;
}

export type CardPriceOverlayProps = PriceBlockProps;

const STATUS_MOD: Record<CardStatusTone, string> = {
  available: ' sb-vcard__status--available',
  free: ' sb-vcard__status--free',
  busy: '',
};

/**
 * One type size for the whole row, picked by its longest sum: the reference
 * 21-unit type fits «7 700 ฿» (7 chars), five-digit «14 267 ฿» needs the
 * smaller step, six-digit «126 000 ฿» the smallest — otherwise the sum runs
 * past the tile border (catalog, 2026-11-09).
 */
function tilesSizeClass(sums: string[]): string {
  const longest = Math.max(0, ...sums.map((s) => s.length));
  if (longest >= 9) return ' sb-vcard__tiles--xl';
  if (longest >= 8) return ' sb-vcard__tiles--l';
  return '';
}

/**
 * The price block: status + «в сутки 12 000 ฿» + a tile per term with its sum;
 * a term with a discount carries a «−N%» badge (the last one — filled, the
 * others — outlined). Without `card_prices` — «по запросу», no tiles. Drawn by
 * the card / window (inside `.sb-vcard__over`) and by the model page hero.
 */
export function PriceBlock({
  statusText,
  statusTone,
  prices,
  strings: t,
  dimmed = false,
  statusSlot,
}: PriceBlockProps) {
  const view = prices ? cardPriceView(prices) : null;

  return (
    <>
      <div className={`sb-vcard__st${dimmed ? ' is-copied' : ''}`}>
        <span className={`sb-vcard__status${STATUS_MOD[statusTone]}`}>
          <span className="sb-vcard__status-dot" aria-hidden />
          {statusText}
        </span>
        <span className="sb-vcard__range">
          {view ? (
            <>
              <small>{t.perDay}</small>
              <b>{`${formatBahtCeil(view.dayPrice)}\u00a0฿`}</b>
            </>
          ) : (
            <b className="sb-vcard__from">
              <small>{t.onRequest}</small>
            </b>
          )}
        </span>
        {statusSlot}
      </div>
      {view && view.quotes.length > 0 ? (
        <div
          className={`sb-vcard__tiles${tilesSizeClass(view.quotes.map((q) => `${formatBahtCeil(q.total)}\u00a0฿`))}`}
          style={{ '--sb-vcard-n': view.quotes.length } as CSSProperties}
        >
          {view.quotes.map((q) => (
            <div key={q.days} className={`sb-vcard__tile${q === view.best ? ' sb-vcard__tile--best' : ''}`}>
              {q.discountPct > 0 ? <span className="sb-vcard__flag">{`−${q.discountPct}%`}</span> : null}
              <span className="sb-vcard__tile-days">{t.days(q.days)}</span>
              <span className="sb-vcard__tile-sum">{`${formatBahtCeil(q.total)}\u00a0฿`}</span>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** Bottom overlay of the card photo / the window cover: `PriceBlock` over the photo. */
export function CardPriceOverlay(props: CardPriceOverlayProps) {
  return (
    <div className="sb-vcard__over">
      <PriceBlock {...props} />
    </div>
  );
}

/** Name + «год · категория» — top of the card photo and of the window cover. */
export function CardTitle({
  name,
  year,
  categoryName,
  stepTitle = false,
  href,
}: {
  name: string;
  year: number | null | undefined;
  categoryName: string | null;
  /** The window's «детали» step: the name is the step title that takes focus
   *  on a step change (VehicleBookingModal). */
  stepTitle?: boolean;
  /** Link of the name to the model page (the window on the marketing site). */
  href?: string;
}) {
  return (
    <div className="sb-vcard__title">
      <h3
        className="sb-vcard__name"
        tabIndex={stepTitle ? -1 : undefined}
        data-step-title={stepTitle ? '' : undefined}
      >
        {href ? (
          <a className="sb-vcard__name-link" href={href}>
            {name}
          </a>
        ) : (
          name
        )}
      </h3>
      {year || categoryName ? (
        <p className="sb-vcard__sub">
          {year ? <span>{year}</span> : null}
          {year && categoryName ? <i aria-hidden /> : null}
          {categoryName ? <span className="sb-vcard__cat">{categoryName}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

export function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
      <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}
