import { useEffect, useMemo, useRef, useState } from 'react';
import { Section } from '../components/Section';
import { VehicleBookingModal, type TelegramCatalogUser } from './catalog/VehicleBookingModal';
import { VehicleCard } from './catalog/VehicleCard';
import { pluralDays } from './catalog/dates';
import { cardPriceView } from './catalog/price';
import type { SiteNav } from './Footer';
import { FilterBar, defaultFilterState, type CatalogFilterState } from './catalog/FilterBar';

export type { TelegramCatalogUser } from './catalog/VehicleBookingModal';
export type { CatalogFilterState, CatalogSortOption } from './catalog/FilterBar';

/**
 * Reflect the open card in the page URL (`?vehicle=<id>`) without a navigation, so
 * the address bar is shareable and a refresh reopens the card. replaceState (not
 * push) keeps Back from walking through card opens; other params/locale are kept.
 */
function setVehicleParam(id: string | null) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('vehicle', id);
  else url.searchParams.delete('vehicle');
  window.history.replaceState(null, '', url.toString());
}

// Mirrors the public catalog API shape (apps/fleet/catalog_serializers.py),
// reused from frontend_catalog so we don't reinvent the data layer.
export interface CatalogCategory {
  id: string;
  name: string;
  /** Optional English translation (public catalog/site only) — '' when the
   *  category hasn't been translated in FMS. Use `categoryLabel()` below
   *  rather than reading `name`/`name_en` directly, so every display site
   *  falls back to `name` consistently. */
  name_en?: string;
  color: string;
  /** Present on the /categories/ endpoint only — the nested `category` of a
   *  vehicle omits it. Optional so one interface can truthfully describe both
   *  shapes (no consumer reads it; frontend_site imports this type as the
   *  single source for its SSR preload). */
  vehicle_count?: number;
}

/** Locale-aware category display name — falls back to `name` (ru) when
 *  `name_en` is unset/blank, so an untranslated category never renders empty
 *  on the English catalog. */
export function categoryLabel(category: Pick<CatalogCategory, 'name' | 'name_en'>, locale: 'ru' | 'en'): string {
  return locale === 'en' && category.name_en ? category.name_en : category.name;
}

export interface CatalogVehicle {
  id: string;
  display_name: string;
  brand: string;
  model: string;
  color: string;
  photo_url: string | null;
  vehicle_type: 'car' | 'motorcycle';
  year: number | null;
  category: CatalogCategory | null;
  min_price_per_day: number | null;
  is_available: boolean;
  free_from: string | null;
  free_from_time: string | null;
  /** Server-computed card prices (same calculation as the booking quote).
   *  null/absent (incomplete price list or an older backend) → «по запросу»
   *  instead of the 1-day price and the terms. */
  card_prices?: CardPrices | null;
  /** Directory model of the vehicle (`slug` — its page `/<locale>/<cars|bikes>/<slug>`);
   *  null/absent (no published page, older backend) → the card is not a link. */
  vehicle_model?: { id: string | number; slug: string } | null;
  /** Trim of the model («Premium»); '' / null / absent — none. */
  trim?: string | null;
}

/** Model page of a vehicle — `/ru/cars/zeekr-7x`, `/en/bikes/honda-adv-160`;
 *  undefined when the vehicle has no model slug. */
export function vehicleModelHref(
  v: Pick<CatalogVehicle, 'vehicle_type' | 'vehicle_model'>,
  locale: 'ru' | 'en',
): string | undefined {
  const slug = v.vehicle_model?.slug;
  if (!slug) return undefined;
  return `/${locale}/${v.vehicle_type === 'motorcycle' ? 'bikes' : 'cars'}/${slug}`;
}

const UNIT_WORDS = {
  car: { ru: ['машина', 'машины', 'машин'], en: ['car', 'cars'] },
  motorcycle: { ru: ['байк', 'байка', 'байков'], en: ['bike', 'bikes'] },
} as const;

/** Group size: «1 машина / 3 машины / 5 машин», «1 байк / 3 байка / 5 байков»;
 *  en «1 car / 3 cars», «1 bike / 3 bikes». */
function pluralUnits(n: number, kind: CatalogVehicle['vehicle_type'], lang: 'ru' | 'en'): string {
  const words = UNIT_WORDS[kind === 'motorcycle' ? 'motorcycle' : 'car'];
  if (lang === 'en') return `${n} ${n === 1 ? words.en[0] : words.en[1]}`;
  const a = Math.abs(n) % 10;
  const b = Math.abs(n) % 100;
  const word = a === 1 && b !== 11 ? words.ru[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? words.ru[1] : words.ru[2];
  return `${n} ${word}`;
}

/** `card_prices` of the public catalog list (decimal strings, as the API sends them). */
export interface CardPrices {
  per_day_min: string;
  per_day_max: string;
  /** 1-day price — the one the card shows; absent on an older backend
   *  (then `per_day_max`), null — no tariff for one day. */
  day_price?: string | null;
  /** Terms by ascending `days`; `discount_pct` — whole percent off the 1-day
   *  price (absent on an older backend: only the last term has one). */
  quotes: { days: number; total: string; discount_pct?: number }[];
  /** 30-day discount vs the 1-day rate, 0 without a 30-day term. Read only for
   *  an older backend without `discount_pct`. */
  month_discount_pct: number;
}

/**
 * Server-prefetched catalog data the HOST app may pass via Puck render
 * metadata (`metadata.catalogPreload`) so the vehicle grid is present in the
 * initial HTML (SEO: without it search engines index "Загрузка…" instead of
 * the cars). Shape mirrors the two public catalog endpoints; `vehicles` is
 * keyed by vehicle type because the page renders one block per type.
 * The block still refetches on mount — the preload may be minutes old (ISR),
 * availability must end up live.
 */
export interface CatalogPreload {
  categories: CatalogCategory[];
  vehicles: Partial<Record<'car' | 'motorcycle', CatalogVehicle[]>>;
}

export interface VehicleCatalogProps {
  heading?: string;
  /** Section anchor id so the header nav can scroll here (e.g. "car"). */
  anchorId?: string;
  vehicleType?: 'car' | 'motorcycle';
  /** API origin; '' = relative path (proxied by the host app). */
  apiBase?: string;
  /** Telegram bot username for the quick-booking deep link in the card popup. */
  telegramBot?: string;
  /**
   * Google Maps JS API key for the delivery-address picker in the booking
   * popup (Stage 6, workspace/docs/accessories.md). Infra config, not
   * page content — deliberately NOT a Puck-editable field; defaults to
   * `process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (see config.tsx), same
   * pattern as frontend_fms's existing staff-only key. Undefined/empty →
   * the picker degrades to an "unavailable" message, never a broken widget.
   */
  googleMapsApiKey?: string;
  /**
   * Category name preselected on load and shown first in the tab row (e.g.
   * «Премиум» for cars, «Мотоциклы» for bikes). The «Все» tab is always last.
   * Empty / not found → «Все» is preselected. Ignored when `showFilters` is on
   * (the filter bar's own category picker takes over).
   */
  defaultCategory?: string;
  /**
   * Explicit locale override — takes priority over Puck's injected page
   * metadata locale (`puck.metadata.locale`). Needed by non-Puck hosts (e.g.
   * the standalone catalog's Vite shell), which never pass a `puck` prop at
   * all and so have no metadata locale to fall back on.
   */
  locale?: 'ru' | 'en';
  /**
   * Renders a full filter bar (type/category/search/availability date-range/
   * sort) above the grid, REPLACING the plain category-tab row. Off by
   * default — the site uses two fixed-type blocks (cars/bikes) with simple
   * tabs; the standalone catalog app (one block, all vehicle types, user
   * picks the type via the filter bar) turns this on. See
   * workspace/docs/puck-blocks.md.
   */
  showFilters?: boolean;
  /**
   * Agent/referral attribution code (`?ref=`) — captured and persisted by the
   * HOST app (see frontend_catalog's useReferralCode). This component never
   * reads the URL/localStorage itself; the code is threaded into the booking
   * payload, the Telegram deep link, and the share link (VehicleBookingModal).
   */
  referralCode?: string | null;
  /**
   * Telegram Mini App user (from the host's `window.Telegram.WebApp.initData`)
   * — this component never reads `window.Telegram` itself. Used to prefill
   * the booking form (VehicleBookingModal).
   */
  telegramUser?: TelegramCatalogUser | null;
  /**
   * Host handoff for the "1-click via Telegram" deep link, forwarded to
   * VehicleBookingModal. Inside a Telegram Mini App the host passes
   * `window.Telegram.WebApp.openTelegramLink`; omitted elsewhere (the modal
   * then opens the link in a new tab). Keeps this component framework-neutral.
   */
  onTelegramLink?: (url: string) => void;
}

export const STRINGS = {
  ru: {
    all: 'Все',
    perDay: 'в сутки',
    days: (n: number) => pluralDays(n, 'ru'),
    book: 'Забронировать',
    share: 'Поделиться',
    linkCopied: 'Ссылка скопирована',
    busy: 'занято',
    freeFrom: 'свободно с',
    onRequest: 'по запросу',
    available: 'свободно',
    units: (n: number, kind: CatalogVehicle['vehicle_type'] = 'car') => pluralUnits(n, kind, 'ru'),
    viewAll: 'Смотреть весь каталог',
    empty: 'Нет доступных вариантов',
    allInCategory: (label: string) => `Вся категория «${label}» →`,
    loading: 'Загрузка…',
    error: 'Не удалось загрузить каталог',
    // Filter bar (showFilters=true only) — parity with frontend_catalog i18n.
    cars: 'Авто',
    motorcycles: 'Мото',
    category: 'Категория',
    search: 'Поиск...',
    sortDefault: 'Сортировка',
    sortPriceAsc: 'Дешевле',
    sortPriceDesc: 'Дороже',
    dateFrom: 'Начало',
    dateTo: 'Окончание',
    availabilityTitle: 'Даты аренды',
    availabilityPrompt: 'Без дат показываем доступность на сегодня',
    availabilityReady: 'Доступность рассчитана на выбранный период',
    availabilityAction: 'Показать свободные',
    availabilityActionPending: 'Выберите даты',
    editDates: 'Изменить',
    doneDates: 'Готово',
    closeDatePicker: 'Закрыть календарь',
    availableOnly: 'Только свободные',
    availableToday: 'Свободно сегодня',
    availableSelected: 'Свободно',
    clearFilters: 'Сбросить фильтры',
  },
  en: {
    all: 'All',
    perDay: 'per day',
    days: (n: number) => pluralDays(n, 'en'),
    book: 'Book',
    share: 'Share',
    linkCopied: 'Link copied',
    busy: 'busy',
    freeFrom: 'free from',
    onRequest: 'on request',
    available: 'available',
    units: (n: number, kind: CatalogVehicle['vehicle_type'] = 'car') => pluralUnits(n, kind, 'en'),
    viewAll: 'View full catalog',
    empty: 'No vehicles available',
    allInCategory: (label: string) => `All in ${label} →`,
    loading: 'Loading…',
    error: 'Failed to load catalog',
    cars: 'Cars',
    motorcycles: 'Motorcycles',
    category: 'Category',
    search: 'Search...',
    sortDefault: 'Sort',
    sortPriceAsc: 'Cheapest',
    sortPriceDesc: 'Priciest',
    dateFrom: 'Start date',
    dateTo: 'End date',
    availabilityTitle: 'Rental dates',
    availabilityPrompt: 'Without dates, availability is shown for today',
    availabilityReady: 'Availability is calculated for your dates',
    availabilityAction: 'Show available',
    availabilityActionPending: 'Choose dates',
    editDates: 'Change',
    doneDates: 'Done',
    closeDatePicker: 'Close calendar',
    availableOnly: 'Available only',
    availableToday: 'Available today',
    availableSelected: 'Available',
    clearFilters: 'Clear filters',
  },
} as const;

/** Query string for the filtered (showFilters) fetch. `sort` is deliberately
 *  NOT sent — the backend catalog endpoint ignores a `sort` param entirely
 *  (fixed ordering by category/price/brand/model); sorting is applied
 *  client-side below, same as the standalone catalog's VehicleGrid. */
function buildFilteredVehiclesUrl(apiBase: string, f: CatalogFilterState): string {
  const qs = new URLSearchParams();
  if (f.vehicleType) qs.set('vehicle_type', f.vehicleType);
  if (f.category) qs.set('category', f.category);
  if (f.search) qs.set('search', f.search);
  // The backend treats the rental window as one atomic filter. Do not send a
  // transient half-range while the user is still choosing the second date.
  if (f.availableFrom && f.availableTo) {
    qs.set('available_from', f.availableFrom);
    qs.set('available_to', f.availableTo);
  }
  const s = qs.toString();
  return `${apiBase}/api/v1/catalog/vehicles/${s ? `?${s}` : ''}`;
}

export interface VehicleGroup {
  /** Representative unit (`pickRepresentative`), availability of the group. */
  vehicle: CatalogVehicle;
  /** Every unit of the group, incoming order. */
  units: CatalogVehicle[];
  total: number;
  availableCount: number;
}

/** One card = one model: identical units share brand/model/year/colour. The
 *  SAME key decides which units' availability the booking calendar merges. */
export function vehicleGroupKey(v: Pick<CatalogVehicle, 'brand' | 'model' | 'year' | 'color'>): string {
  return `${v.brand}:${v.model}:${v.year ?? ''}:${v.color ?? ''}`;
}

type RepresentativeLike = Pick<CatalogVehicle, 'is_available' | 'free_from' | 'min_price_per_day'> &
  Partial<Pick<CatalogVehicle, 'card_prices'>>;

/**
 * The unit that stands for a group (catalog card, model-page card, trim):
 * units whose card shows a price (`card_prices`) first, else any with a price — then free today → the cheapest of the free ones;
 * none free → the one freed earliest (units with a date first), then the
 * cheaper. Ties keep the incoming order. The ONE rule for the home catalog and
 * the model / category pages, and the backend's (`ModelPages._unit_order`).
 *
 * A unit without a price (no full price matrix) stands for the group only when
 * no unit has one: otherwise one free unpriced car blanks the card's price
 * although its siblings are bookable (prod 2026-11-11, Zeekr X).
 */
export function pickRepresentative<T extends RepresentativeLike>(group: readonly T[]): T {
  const shown = group.filter((v) => v.card_prices);
  const priced = shown.length > 0 ? shown : group.filter((v) => v.min_price_per_day !== null);
  const pool = priced.length > 0 ? priced : group;
  const available = pool.filter((v) => v.is_available);
  if (available.length === 0) {
    const withDate = pool.filter((v) => v.free_from);
    const candidates = withDate.length > 0 ? withDate : pool;
    return candidates.reduce((a, b) => {
      if (a.free_from !== b.free_from) return (a.free_from ?? '9999') <= (b.free_from ?? '9999') ? a : b;
      return (a.min_price_per_day ?? Infinity) <= (b.min_price_per_day ?? Infinity) ? a : b;
    });
  }
  return available.reduce((a, b) => ((a.min_price_per_day ?? Infinity) <= (b.min_price_per_day ?? Infinity) ? a : b));
}

/**
 * Units grouped into cards (a representative + a count, not one card per
 * physical unit), mirroring frontend_catalog. `keyFn` decides the group: the
 * home catalog — `vehicleGroupKey` (brand/model/year/colour), the site pages —
 * the model of the directory.
 */
export function groupVehicles(
  vehicles: readonly CatalogVehicle[],
  keyFn: (v: CatalogVehicle) => string = vehicleGroupKey,
): VehicleGroup[] {
  const groups = new Map<string, CatalogVehicle[]>();
  for (const v of vehicles) {
    const key = keyFn(v);
    const existing = groups.get(key);
    if (existing) existing.push(v);
    else groups.set(key, [v]);
  }

  return Array.from(groups.values()).map((group) => {
    const availableCount = group.filter((v) => v.is_available).length;
    const representative = pickRepresentative(group);
    return {
      vehicle: {
        ...representative,
        is_available: availableCount > 0,
        free_from: availableCount > 0 ? null : representative.free_from,
      },
      units: group,
      total: group.length,
      availableCount,
    };
  });
}

/**
 * The price a card shows — per 1 day: `card_prices.day_price`, else its
 * `per_day_max` (older backend). `card_prices: null` — the card says «по
 * запросу», so Infinity (last): its hidden cheapest tariff must not put it
 * before the priced cars. Only a backend without the field at all falls back
 * to `min_price_per_day`.
 */
export function dayPriceOf(
  vehicle: Pick<CatalogVehicle, 'min_price_per_day' | 'card_prices'>,
): number {
  if (vehicle.card_prices) {
    const n = parseFloat(cardPriceView(vehicle.card_prices).dayPrice);
    if (Number.isFinite(n)) return n;
  }
  if (vehicle.card_prices === null) return Infinity;
  return vehicle.min_price_per_day ?? Infinity;
}

/**
 * Card order of the tab grids (the site's cars/bikes sections, category and
 * type pages): models with a unit free today first, then the cheaper
 * 1-day price (`dayPriceOf`; no price — last), then the incoming order (stable).
 * The filter-bar mode (`showFilters`) keeps its own sort and does not use it.
 */
export function orderCatalogCards<
  T extends { vehicle: Pick<CatalogVehicle, 'min_price_per_day' | 'card_prices'>; availableCount: number },
>(cards: readonly T[]): T[] {
  const price = (c: T) => dayPriceOf(c.vehicle);
  return cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const free = Number(b.c.availableCount > 0) - Number(a.c.availableCount > 0);
      if (free !== 0) return free;
      const pa = price(a.c);
      const pb = price(b.c);
      if (pa !== pb) return pa < pb ? -1 : 1;
      return a.i - b.i;
    })
    .map(({ c }) => c);
}

type PuckInjected = {
  puck?: { metadata?: { locale?: string; catalogPreload?: CatalogPreload; siteNav?: SiteNav } };
};

/** Preselected category tab for a fresh vehicle list (must be present AND
 *  actually used by a vehicle); null = «Все». Shared by the preload seed and
 *  the fetch handler so SSR and client agree on the initial tab. */
function defaultActiveCat(
  catList: CatalogCategory[],
  vehList: CatalogVehicle[],
  defaultCategory: string | undefined,
): string | null {
  const want = (defaultCategory ?? '').trim().toLowerCase();
  if (!want) return null;
  const usedIds = new Set(vehList.map((v) => v.category?.id).filter(Boolean));
  const def = catList.find((c) => usedIds.has(c.id) && c.name.trim().toLowerCase() === want);
  return def ? def.id : null;
}

/**
 * Live vehicle catalog section. Fetches vehicles + categories from the public
 * FMS catalog API (single source of truth), groups identical units into one
 * card (like frontend_catalog), with a per-section category filter. Used twice
 * (cars / bikes). Locale comes from Puck metadata (page locale).
 */
export function VehicleCatalog({
  heading,
  anchorId,
  vehicleType = 'car',
  apiBase = '',
  telegramBot = 'shiba_cars_test_bot',
  // Not a Puck field (see the prop's own docstring): the default reads the
  // HOST's own env at build time. It is deliberately NOT baked into Puck's
  // static `defaultProps` (config.tsx) — that would freeze the literal key
  // VALUE into every page's stored JSON forever, defeating key rotation.
  googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
  defaultCategory,
  locale: localeProp,
  showFilters = false,
  referralCode,
  telegramUser,
  onTelegramLink,
  puck,
}: VehicleCatalogProps & PuckInjected) {
  const locale: 'ru' | 'en' = localeProp ?? (puck?.metadata?.locale === 'en' ? 'en' : 'ru');
  const t = STRINGS[locale];
  const siteNav = puck?.metadata?.siteNav;
  const section = vehicleType === 'motorcycle' ? 'bikes' : 'cars';

  // Host-provided SSR preload (see CatalogPreload). Filter mode ignores it —
  // the filtered fetch is driven by client-side state by construction. Seeding
  // is deterministic from props+metadata, so server and hydration renders agree.
  const preload = !showFilters ? puck?.metadata?.catalogPreload : undefined;
  const preloadedVehicles = preload?.vehicles?.[vehicleType];
  const hasPreload = Array.isArray(preloadedVehicles);

  const [categories, setCategories] = useState<CatalogCategory[]>(preload?.categories ?? []);
  const [vehicles, setVehicles] = useState<CatalogVehicle[]>(preloadedVehicles ?? []);
  const [activeCat, setActiveCat] = useState<string | null>(() =>
    hasPreload
      ? defaultActiveCat(preload?.categories ?? [], preloadedVehicles ?? [], defaultCategory)
      : null,
  );
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(hasPreload ? 'ready' : 'loading');
  const [selected, setSelected] = useState<CatalogVehicle | null>(null);

  // A fetch is a silent background refresh while we're showing the preload seed
  // and no fresh API data has arrived yet: no loading flash, no tab reset, and
  // a failure keeps the preloaded grid instead of flipping to the error state.
  // Two refs instead of a consumed-on-first-run flag on purpose: StrictMode
  // double-invokes effects in dev, and a one-shot flag would send the second
  // invocation into the loading/tab-reset branch — exactly the flash the
  // preload exists to avoid (same bug class as the 2026-07-15 double-fetch).
  const preloadedRef = useRef(hasPreload);
  const freshDataRef = useRef(false);

  // Filter-bar state (showFilters=true only — see FilterBar.tsx). `search` is
  // debounced 300ms before triggering a fetch; every other field is immediate
  // (mirrors frontend_catalog/App.tsx's apiFilters/handleFiltersChange).
  const [filters, setFilters] = useState<CatalogFilterState>(defaultFilterState);
  const [debouncedFilters, setDebouncedFilters] = useState<CatalogFilterState>(filters);
  const hasCompleteDateRange = Boolean(filters.availableFrom && filters.availableTo);

  const handleFiltersChange = (patch: Partial<CatalogFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  // Drives `debouncedFilters` off `filters` as an effect (not inside the
  // setFilters updater above) — a setState updater must stay pure, and
  // scheduling a timer / calling another setState from inside one breaks
  // under React StrictMode's dev-mode double-invoke (double-fetch bug,
  // code review 2026-07-15). Only a lone `search` change debounces; any
  // other field (or a multi-field change, e.g. the filter-bar's "clear all")
  // applies immediately.
  const prevFiltersRef = useRef(filters);
  useEffect(() => {
    const prev = prevFiltersRef.current;
    prevFiltersRef.current = filters;
    const changedKeys = (Object.keys(filters) as (keyof CatalogFilterState)[]).filter(
      (key) => filters[key] !== prev[key],
    );
    const searchOnly = changedKeys.length === 1 && changedKeys[0] === 'search';
    if (searchOnly) {
      const timer = setTimeout(() => setDebouncedFilters(filters), 300);
      return () => clearTimeout(timer);
    }
    setDebouncedFilters(filters);
  }, [filters]);

  // Depend on the effective request URL, not the whole filter-state object.
  // A half-selected date range, client-side sort, or available-only toggle does
  // not change this URL and therefore must not clear/refetch the catalog.
  const vehiclesUrl = showFilters
    ? buildFilteredVehiclesUrl(apiBase, debouncedFilters)
    : `${apiBase}/api/v1/catalog/vehicles/?vehicle_type=${vehicleType}`;

  useEffect(() => {
    let cancelled = false;
    const refreshingPreload = preloadedRef.current && !freshDataRef.current;
    if (!refreshingPreload) {
      setState('loading');
      setActiveCat(null);
    }
    const headers = { 'ngrok-skip-browser-warning': 'true' };
    Promise.all([
      fetch(`${apiBase}/api/v1/catalog/categories/`, { headers }).then((r) =>
        r.ok ? (r.json() as Promise<CatalogCategory[]>) : [],
      ),
      fetch(vehiclesUrl, { headers }).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<CatalogVehicle[]>;
      }),
    ])
      .then(([cats, list]) => {
        if (cancelled) return;
        freshDataRef.current = true;
        const catList = Array.isArray(cats) ? cats : [];
        const vehList = Array.isArray(list) ? list : [];
        setCategories(catList);
        setVehicles(vehList);
        if (!showFilters) {
          if (refreshingPreload) {
            // Silent refresh over a preload seed: keep whatever tab the visitor
            // is on — only bail to «Все» if the fresh data no longer contains it.
            const usedIds = new Set(vehList.map((v) => v.category?.id).filter(Boolean));
            setActiveCat((cur) => (cur && !usedIds.has(cur) ? null : cur));
            // An open card (deep link) may hold a preload-snapshot row with
            // stale availability — swap in the fresh one for the same vehicle.
            setSelected((cur) => (cur ? vehList.find((v) => v.id === cur.id) ?? cur : cur));
          } else {
            // Preselect the configured default category; «Все» (null) fallback.
            // Filter-bar mode drives category via `filters.category` instead.
            setActiveCat(defaultActiveCat(catList, vehList, defaultCategory));
          }
        }
        setState('ready');
      })
      .catch(() => {
        if (cancelled) return;
        if (refreshingPreload) {
          // Keep the good preloaded grid — but don't fail silently either.
          console.warn('VehicleCatalog: background catalog refresh failed; showing preloaded data');
          return;
        }
        setState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [apiBase, defaultCategory, showFilters, vehiclesUrl]);

  // Deep link: `?vehicle=<id>` opens the matching card once, after vehicles load.
  // Two catalog blocks (cars/bikes) each check their own list — only the block
  // that owns the vehicle opens it.
  const didDeepLink = useRef(false);
  useEffect(() => {
    if (didDeepLink.current || state !== 'ready') return;
    if (typeof window === 'undefined') return;
    const id = new URLSearchParams(window.location.search).get('vehicle');
    if (!id) {
      didDeepLink.current = true;
      return;
    }
    const match = vehicles.find((v) => v.id === id);
    if (!match) {
      // A preload seed can lag a just-added vehicle (ISR snapshot). Don't burn
      // the latch until fresh API data has been seen: the background refresh
      // replaces `vehicles` (new identity), re-running this effect for a second
      // chance to match. Without this, a share link to a new car never opened.
      if (!freshDataRef.current) return;
      didDeepLink.current = true;
      return;
    }
    didDeepLink.current = true;
    setSelected(match);
    // Scroll this block's section into view (cars vs bikes) so closing the modal
    // leaves the visitor in the right section. Runs behind the modal overlay.
    if (anchorId) {
      document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [state, vehicles, anchorId]);

  // Keep the URL in sync with the open card. Guard on lastSyncedId so the sibling
  // block (which never opened anything) can't clear a deep-link param it didn't set.
  const lastSyncedId = useRef<string | null>(null);
  useEffect(() => {
    const id = selected?.id ?? null;
    if (id) {
      setVehicleParam(id);
      lastSyncedId.current = id;
    } else if (lastSyncedId.current) {
      setVehicleParam(null);
      lastSyncedId.current = null;
    }
  }, [selected]);

  const usedCats = new Set(
    vehicles.map((v) => v.category?.id).filter((id): id is string => Boolean(id)),
  );
  // Category tabs, default category moved to the front («Все» is rendered last,
  // separately).
  const tabs = useMemo(() => {
    const used = categories.filter((c) => usedCats.has(c.id));
    const want = (defaultCategory ?? '').trim().toLowerCase();
    if (!want) return used;
    const idx = used.findIndex((c) => c.name.trim().toLowerCase() === want);
    if (idx <= 0) return used;
    const copy = [...used];
    const [d] = copy.splice(idx, 1);
    return [d, ...copy];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, vehicles, defaultCategory]);

  const groups = useMemo(() => {
    // Filter mode: `vehicles` already came back server-filtered by type/
    // category/search/dates (see buildFilteredVehiclesUrl) — regroup as-is.
    if (showFilters) return groupVehicles(vehicles);
    const list = activeCat ? vehicles.filter((v) => v.category?.id === activeCat) : vehicles;
    return groupVehicles(list);
  }, [vehicles, activeCat, showFilters]);

  // Tab mode: `orderCatalogCards` (free today → cheaper → backend order).
  // It used to return the backend order untouched (category/price/brand/model),
  // so a busy model could stand before one free today (prod 2026-11-10,
  // «Премиум»: «свободно с 15 дек.» ahead of «Свободно сегодня»).
  // Filter mode keeps available transport ahead of unavailable transport for
  // every availability context: today without dates, or the selected range —
  // a stable partition after the chosen sort.
  const displayGroups = useMemo(() => {
    if (!showFilters) return orderCatalogCards(groups);
    const availableOnly = filters.availableOnly && filters.availableFrom && filters.availableTo;
    const filtered = availableOnly ? groups.filter((group) => group.availableCount > 0) : groups;

    const regularOrder = filters.sort === 'default'
      ? filtered
      : [...filtered].sort((a, b) => {
        const pa = dayPriceOf(a.vehicle);
        const pb = dayPriceOf(b.vehicle);
        // «По запросу» — last in BOTH directions.
        if (!Number.isFinite(pa) || !Number.isFinite(pb)) return Number(!Number.isFinite(pa)) - Number(!Number.isFinite(pb));
        return filters.sort === 'price_asc' ? pa - pb : pb - pa;
      });

    if (availableOnly) return regularOrder;
    return [...regularOrder].sort((a, b) => Number(b.availableCount > 0) - Number(a.availableCount > 0));
  }, [groups, showFilters, filters.availableOnly, filters.availableFrom, filters.availableTo, filters.sort]);

  // Every physical unit of the opened model, from the list already loaded (no
  // extra request) — the booking calendar strikes a day out only when ALL of
  // them are busy.
  const selectedUnitIds = useMemo(() => {
    if (!selected) return undefined;
    const key = vehicleGroupKey(selected);
    // Открытая машина первой, остальные — от дешёвой к дорогой (null — в конец), при равенстве — как в списке.
    const rest = vehicles
      .filter((v) => vehicleGroupKey(v) === key && v.id !== selected.id)
      .map((v, i) => ({ v, i }))
      .sort((a, b) => {
        const pa = dayPriceOf(a.v);
        const pb = dayPriceOf(b.v);
        return pa === pb ? a.i - b.i : pa < pb ? -1 : 1;
      })
      .map(({ v }) => v.id);
    return [selected.id, ...rest];
  }, [selected, vehicles]);

  // «Все <категория> →» — link to the category page (site only, tab mode,
  // a chosen category that has a page).
  const siteCat =
    siteNav && !showFilters && activeCat
      ? (siteNav.categories ?? []).find((c) => c.id === activeCat && c.section === section)
      : undefined;
  const allLink =
    siteNav && siteCat
      ? {
          href: `/${siteNav.locale}/${section}/${siteCat.slug}`,
          label: categoryLabel({ name: siteCat.name, name_en: siteCat.name_en ?? undefined }, locale),
        }
      : null;

  return (
    <Section className="sb-vcatalog" id={anchorId || undefined}>
      {heading ? (
        <h2 className="sb-h2">
          {siteNav ? (
            <a className="sb-h2__link" href={`/${siteNav.locale}/${section}`}>
              {heading}
            </a>
          ) : (
            heading
          )}
        </h2>
      ) : null}

      {showFilters ? (
        <FilterBar
          filters={filters}
          categories={categories}
          onChange={handleFiltersChange}
          strings={t}
          locale={locale}
        />
      ) : state === 'ready' && tabs.length > 0 ? (
        <div className="sb-vcatalog__tabs">
          {tabs.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`sb-vcatalog__tab ${activeCat === c.id ? 'sb-vcatalog__tab--active' : ''}`}
              onClick={() => setActiveCat(c.id)}
            >
              {categoryLabel(c, locale)}
            </button>
          ))}
          <button
            type="button"
            className={`sb-vcatalog__tab ${activeCat === null ? 'sb-vcatalog__tab--active' : ''}`}
            onClick={() => setActiveCat(null)}
          >
            {t.all}
          </button>
        </div>
      ) : null}

      {state === 'loading' ? <p className="sb-vcatalog__state">{t.loading}</p> : null}
      {state === 'error' ? <p className="sb-vcatalog__state">{t.error}</p> : null}

      {state === 'ready' &&
        (displayGroups.length === 0 ? (
          <p className="sb-vcatalog__state">{t.empty}</p>
        ) : (
          <div className="sb-vcatalog__grid">
            {displayGroups.map((g) => (
              <VehicleCard
                key={g.vehicle.id}
                vehicle={g.vehicle}
                total={g.total}
                availableCount={g.availableCount}
                // Tab mode: category only makes sense on «Все» — on a specific
                // category tab every card is that category, so it's just noise.
                // Filter mode has no such tab (parity with the standalone catalog).
                categoryName={
                  g.vehicle.category && (showFilters || activeCat === null)
                    ? categoryLabel(g.vehicle.category, locale)
                    : null
                }
                hasCompleteDateRange={hasCompleteDateRange}
                locale={locale}
                strings={t}
                referralCode={referralCode}
                onOpen={() => setSelected(g.vehicle)}
                // Model page link (SEO) on the site's tab grids only: the
                // filter mode is the standalone catalog on its own domain,
                // where a site-relative model path does not exist.
                href={showFilters ? undefined : vehicleModelHref(g.vehicle, locale)}
              />
            ))}
          </div>
        ))}

      {allLink ? (
        <a className="sb-catalog__all" href={allLink.href}>
          {t.allInCategory(allLink.label)}
        </a>
      ) : null}

      {selected ? (
        <VehicleBookingModal
          vehicle={selected}
          apiBase={apiBase}
          locale={locale}
          botUsername={telegramBot.trim() || 'shiba_cars_test_bot'}
          googleMapsApiKey={googleMapsApiKey}
          referralCode={referralCode}
          telegramUser={telegramUser}
          onTelegramLink={onTelegramLink}
          initialFrom={filters.availableFrom}
          initialTo={filters.availableTo}
          unitIds={selectedUnitIds}
          modelHref={showFilters ? undefined : vehicleModelHref(selected, locale)}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </Section>
  );
}
