import type { CardPrices } from '../VehicleCatalog';

/** Group separator of every price in the card and the vehicle window
 *  (approved mockups: «40 845 ฿») — a non-breaking space, so a sum never wraps. */
export const NBSP = '\u00a0';

function groupNbsp(formatted: string): string {
  return formatted.replace(/,/g, NBSP);
}

/**
 * Цена дня для клиента: до сотых, без хвостовых нулей у ровной цены.
 * 1833.333333 → "1 833.33", 2000 → "2 000", 1833.5 → "1 833.50" (группы —
 * неразрывным пробелом).
 *
 * Копейки показываем честно: цена дня последнего тарифа часто получена
 * делением суммы за 30 дней (55 000 / 30), и округление до целого давало бы
 * на экране «30 × 1,833 = 55,000», что не сходится.
 */
export function formatDayPrice(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const digits = Number.isInteger(rounded) ? 0 : 2;
  return groupNbsp(
    rounded.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  );
}

/**
 * An exact money amount of the window («Стоимость», «Итого» of the success
 * screen, deposits): up to satang, no trailing zeros, groups split by a
 * non-breaking space. 41245 → «41 245», "300.50" → «300.5». Empty for
 * nothing / not a number.
 */
export function formatMoney(value: string | number | null | undefined): string {
  if (value == null || value === '') return '';
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? groupNbsp(n.toLocaleString('en-US', { maximumFractionDigits: 2 })) : '';
}

/**
 * Whole baht, ALWAYS rounded up (owner 2026-11-04): 1666.01 → «1 667»,
 * 2000 → «2 000». Groups are split by a non-breaking space so a price never
 * wraps. The epsilon keeps a float that is whole in fact (2000.0000000001
 * after a division on the server side) from being bumped to the next baht.
 * Used by the card and the vehicle window (1-day price, term sums,
 * the season price grid); the booking «Стоимость» block keeps exact sums.
 */
export function formatBahtCeil(value: number | string): string {
  const n = typeof value === 'number' ? value : parseFloat(value);
  if (!Number.isFinite(n)) return '';
  return Math.ceil(n - 1e-9)
    .toLocaleString('en-US')
    .replace(/,/g, ' ');
}

/** One term of the card: days, the server's sum and the whole-percent discount. */
export interface CardQuoteView {
  days: number;
  total: string;
  /** Whole percent off the 1-day price; 0 = no badge. */
  discountPct: number;
}

export interface CardPriceView {
  /** The 1-day price as the server sent it («12000.00»); format with `formatBahtCeil`. */
  dayPrice: string;
  /** Terms by ascending `days`, each with its discount. */
  quotes: CardQuoteView[];
  /** The longest term — the highlighted one; null without terms. */
  best: CardQuoteView | null;
}

/**
 * The only place that reads `card_prices` apart from rounding: the 1-day price
 * (`day_price`, else the highest rate `per_day_max`: an older backend or no 1-day tariff) and the terms with their
 * discounts. An older backend has no `discount_pct`: only its last term gets a
 * discount, `month_discount_pct`.
 */
export function cardPriceView(prices: CardPrices): CardPriceView {
  const sorted = [...prices.quotes].sort((a, b) => a.days - b.days);
  const last = sorted.length - 1;
  const quotes = sorted.map((q, i) => ({
    days: q.days,
    total: q.total,
    discountPct: Math.max(
      0,
      Math.round(q.discount_pct ?? (i === last ? (prices.month_discount_pct ?? 0) : 0)),
    ),
  }));
  return {
    dayPrice: prices.day_price ?? prices.per_day_max,
    quotes,
    best: quotes.length > 0 ? quotes[quotes.length - 1] : null,
  };
}

/**
 * Whole percent a per-day price is below the 1-day price (`Math.round`, never
 * below 0). 0 — no discount, or no usable 1-day price.
 */
export function discountPct(dayPrice: string | number | null | undefined, price: string | number | null | undefined): number {
  if (dayPrice == null || dayPrice === '' || price == null || price === '') return 0;
  const d = typeof dayPrice === 'number' ? dayPrice : parseFloat(dayPrice);
  const p = typeof price === 'number' ? price : parseFloat(price);
  if (!Number.isFinite(d) || !Number.isFinite(p) || d <= 0) return 0;
  return Math.max(0, Math.round((1 - p / d) * 100));
}
