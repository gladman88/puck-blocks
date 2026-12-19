import { useState, type FormEvent } from 'react';
import { Section } from '../components/Section';
import { safeImageUrl } from '../sanitize';

export interface LeadFormProps {
  heading?: string;
  text?: string;
  /** Label above the messenger select. */
  contactLabel?: string;
  buttonLabel?: string;
  successMessage?: string;
  /** Backend endpoint that receives { name, phone, contact_method }. */
  endpoint?: string;
  /** Photo shown beside the form (right column). */
  image?: string;
}

/** Own words of the form, not editable: by the page locale. */
const STRINGS = {
  ru: { name: 'Ваше имя', phone: 'Телефон', method: 'Способ связи', error: 'Ошибка отправки. Попробуйте ещё раз.' },
  en: { name: 'Your name', phone: 'Phone', method: 'Contact method', error: 'Could not send. Please try again.' },
} as const;

type Status = 'idle' | 'sending' | 'ok' | 'err';

/**
 * Lead/booking card: title + form on the left, a photo on the right (matches
 * the site's «подача за 2 часа» block). Client-interactive — posts JSON to
 * `endpoint`; with no endpoint it just shows the success message (editor
 * preview). Renders inside a client boundary, so no framework directive needed.
 */
export function LeadForm({
  heading,
  text,
  contactLabel = 'Как с вами связаться?',
  buttonLabel = 'Забронировать',
  successMessage = 'Спасибо! Мы скоро свяжемся с вами.',
  endpoint,
  image,
  puck,
}: LeadFormProps & { puck?: { metadata?: { locale?: string } } }) {
  const t = STRINGS[puck?.metadata?.locale === 'en' ? 'en' : 'ru'];
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // Telegram first and preselected (owner decision 2026-11-10).
  const [method, setMethod] = useState('telegram');
  const [status, setStatus] = useState<Status>('idle');
  const img = safeImageUrl(image);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!phone.trim()) return;
    if (!endpoint) {
      setStatus('ok');
      return;
    }
    setStatus('sending');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, phone, contact_method: method }),
      });
      setStatus(res.ok ? 'ok' : 'err');
    } catch {
      setStatus('err');
    }
  };

  return (
    <Section className="sb-leadform">
      <div className={`sb-leadform__card ${img ? '' : 'sb-leadform__card--solo'}`} id="leadform">
        <div className="sb-leadform__form">
          {heading ? <h2 className="sb-h2">{heading}</h2> : null}
          {text ? <p className="sb-lead">{text}</p> : null}

          {status === 'ok' ? (
            <p className="sb-form__status sb-form__status--ok">{successMessage}</p>
          ) : (
            <form className="sb-form" onSubmit={onSubmit}>
              <input
                className="sb-input"
                type="text"
                placeholder={t.name}
                aria-label={t.name}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <input
                className="sb-input"
                type="tel"
                placeholder={t.phone}
                aria-label={t.phone}
                required
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
              {contactLabel ? <label className="sb-leadform__label">{contactLabel}</label> : null}
              <select
                className="sb-select"
                aria-label={contactLabel || t.method}
                value={method}
                onChange={(event) => setMethod(event.target.value)}
              >
                <option value="telegram">Telegram</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="phone">{t.phone}</option>
              </select>
              <button className="sb-btn" type="submit" disabled={status === 'sending'}>
                {buttonLabel}
              </button>
              {status === 'err' ? (
                <p className="sb-form__status sb-form__status--err">
                  {t.error}
                </p>
              ) : null}
            </form>
          )}
        </div>

        {img ? (
          <div className="sb-leadform__media">
            <img src={img} alt={heading ?? ''} loading="lazy" />
          </div>
        ) : null}
      </div>
    </Section>
  );
}
