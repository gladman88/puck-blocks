import { ContactIcon } from '../components/ContactIcon';
import { safeHref } from '../sanitize';
import { PageIcon } from './icons';
import { useModelPage } from './ModelPageContext';
import { PAGE_STRINGS } from './strings';

/**
 * Bottom bar of a model page on phones (≤640px, styles.css): a round Telegram
 * button, a round WhatsApp button (each only with a safe link) and
 * «Забронировать» over the rest of the width. No price — it is on the page.
 * Fixed to the bottom with the safe-area inset; a spacer of the same height
 * (also phone-only) keeps the end of the page from hiding under it — nothing
 * moves when it shows. Needs `ModelPageProvider`.
 */
export function MobileBookingBar({
  telegramUrl: tgRaw,
  whatsappUrl: waRaw,
}: {
  telegramUrl?: string;
  whatsappUrl?: string;
}) {
  const page = useModelPage();
  const telegramUrl = safeHref(tgRaw);
  const whatsappUrl = safeHref(waRaw);
  if (!page || !page.selected) return null;
  const { locale, openBooking } = page;
  const t = PAGE_STRINGS[locale];

  return (
    <>
      <div className="sb-mp-mbar-spacer" aria-hidden="true" />
      <div className="sb-mp-mbar">
        {telegramUrl ? (
          <a
            className="sb-mp-mbar__ic sb-mp-mbar__tg"
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Telegram"
          >
            <ContactIcon kind="telegram" className="sb-mp-ic" />
          </a>
        ) : null}
        {whatsappUrl ? (
          <a
            className="sb-mp-mbar__ic sb-mp-mbar__wa"
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="WhatsApp"
          >
            <ContactIcon kind="whatsapp" className="sb-mp-ic" />
          </a>
        ) : null}
        <button type="button" className="sb-btn" onClick={openBooking}>
          <PageIcon name="calendar" />
          {t.book}
        </button>
      </div>
    </>
  );
}
