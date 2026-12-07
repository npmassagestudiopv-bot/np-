import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '@/components/feature/Navbar';
import Footer from '@/components/feature/Footer';
import { useSeo } from '@/hooks/useSeo';
import { buildWebPageSchema } from '@/lib/seoSchemas';
import { trackVoucherLead } from '@/lib/metaPixel';
import { trackVoucherRequest } from '@/lib/siteAnalytics';
import { voucherAction } from '@/lib/voucherOrders';
import { euros, NEW_VOUCHER, parseVoucher, VOUCHERS } from '../../../supabase/functions/voucher-orders/catalog';
import { VoucherForm, VoucherPreview } from './VoucherForm';

const title = 'Персонализиран ваучер за масаж във Велико Търново | NP Massage Studio';
const description = 'Ваучер за масаж с име и лично послание от 15 €. Получаваш PDF след потвърдено плащане. Валиден 6 месеца във Велико Търново или Павликени.';

export default function GiftVoucherPage() {
  const [values, setValues] = useState(NEW_VOUCHER);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const total = VOUCHERS[values.product].cents * values.quantity;

  useSeo({
    title,
    description,
    canonical: '/podari-masazh',
    lastModified: '2026-12-07',
    hreflangs: [{ lang: 'bg', url: '/podari-masazh' }, { lang: 'x-default', url: '/podari-masazh' }],
    og: { title, description, image: 'https://npmassagestudio.com/voucher-assets/voucher-template.jpg' },
    schemas: [buildWebPageSchema(title, description, '/podari-masazh')],
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || reference) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const data = parseVoucher(values);
      requestId.current ??= crypto.randomUUID();
      const result = await voucherAction<{ code: string }>('submit', {
        id: requestId.current, data, website: new FormData(event.currentTarget).get('website'),
      });
      setReference(result.code);
      trackVoucherRequest('personalized');
      trackVoucherLead(result.code, VOUCHERS[data.product].cents * data.quantity / 100);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Опитайте отново.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Navbar />
      <main id="main-content" className="gift-page">
        <div className="gift-intro">
          <h1>Подари масаж с лично послание</h1>
          <p>Персонализиран ваучер от 15 € за Велико Търново или Павликени. Избери масаж, напиши посвещение и получи ваучера като PDF по имейл след потвърдено плащане. <Link to="/masazhi-veliko-tarnovo" className="text-link">Виж услугите и цените</Link>.</p>
        </div>
        <div className="gift-layout">
          <div className="gift-visual">
            <VoucherPreview value={values} />
            <p className="gift-caption">Ваучер като PDF · Валиден 6 месеца от издаване</p>
          </div>
          <section className="gift-panel" aria-label="Заявка за подаръчен ваучер">
            {reference ? (
              <div role="status" className="gift-result">
                <h2>Заявката е приета</h2>
                <p>Номер <strong>{reference}</strong></p>
                <p>Ще се свържем с теб за потвърждение и плащане. След това ваучерът ще пристигне на <strong>{values.email}</strong>.</p>
              </div>
            ) : (
              <form onSubmit={submit}>
                <h2>Направи подаръка личен</h2>
                <VoucherForm value={values} onChange={setValues} disabled={busy} />
                <div className="gift-honeypot" aria-hidden="true">
                  <label>Уебсайт<input name="website" tabIndex={-1} autoComplete="off" /></label>
                </div>
                {error && <p className="gift-error" role="alert">{error}</p>}
                <div className="gift-submit">
                  <span className="gift-total">Общо <strong>{euros(total)}</strong></span>
                  <button type="submit" className="gift-button" disabled={busy}>{busy ? 'Изпращане…' : 'Заяви ваучера'}</button>
                </div>
                <p className="gift-caption">Свързваме се с теб за плащането. <a href="/politika-poveritelnost">Политика за поверителност</a></p>
              </form>
            )}
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
