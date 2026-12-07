import { useRef, useState, type FormEvent } from 'react';
import Navbar from '@/components/feature/Navbar';
import Footer from '@/components/feature/Footer';
import { useSeo } from '@/hooks/useSeo';
import { trackVoucherLead } from '@/lib/metaPixel';
import { voucherAction } from '@/lib/voucherOrders';
import { euros, NEW_VOUCHER, parseVoucher, VOUCHERS } from '../../../supabase/functions/voucher-orders/catalog';
import { VoucherForm, VoucherPreview } from './VoucherForm';

const title = 'Подари масаж | Персонализиран ваучер от NP Massage Studio';
const description = 'Създай подаръчен ваучер за масаж с име и лично послание. Виж как ще изглежда и го получи като PDF след потвърдено плащане. Велико Търново и Павликени.';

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
    hreflangs: [{ lang: 'bg', url: '/podari-masazh' }, { lang: 'x-default', url: '/podari-masazh' }],
    og: { title, description, image: 'https://npmassagestudio.com/voucher-assets/voucher-template.jpg' },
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
          <h1>Подари момент<br />на спокойствие.</h1>
          <p>Избери масаж и добави думи, които ще прочете само човекът, за когото е подаръкът.</p>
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
