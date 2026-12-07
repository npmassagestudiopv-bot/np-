import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { euros, parseVoucher, VOUCHERS, type VoucherFields, type VoucherOrder } from '@/lib/voucherCatalog';
import { downloadVoucher, voucherAction } from '@/lib/voucherOrders';
import { VoucherForm } from '@/pages/gift-voucher/VoucherForm';
import AdminLayout from '../components/AdminLayout';

function status(order: VoucherOrder) {
  if (order.sent_at) return 'Изпратен';
  if (!order.paid_at) return 'Чака плащане';
  return order.send_error ? 'Платен · грешка при изпращане' : 'Платен · чака потвърждение от имейла';
}

export default function AdminVouchersPage() {
  const [list, setList] = useState<VoucherOrder[]>([]);
  const [selected, setSelected] = useState<VoucherOrder | null>(null);
  const [edit, setEdit] = useState<VoucherFields | null>(null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const latestLoad = useRef(0);

  const refresh = useCallback(async () => {
    const loadId = ++latestLoad.current;
    setLoading(true);
    try {
      const result = await voucherAction<{ orders: VoucherOrder[]; hasMore: boolean }>('list', { page });
      if (loadId !== latestLoad.current) return;
      setList(result.orders);
      setHasMore(result.hasMore);
      setSelected((current) => current && result.orders.find((order) => order.id === current.id) || null);
    } catch (issue) {
      if (loadId === latestLoad.current) setError(issue instanceof Error ? issue.message : 'Заявките не се заредиха.');
    } finally {
      if (loadId === latestLoad.current) setLoading(false);
    }
  }, [page]);
  useEffect(() => { void refresh(); }, [refresh]);

  function choose(order: VoucherOrder) {
    setSelected(order);
    setEdit(null);
    setMessage('');
    setError('');
  }

  function replace(order: VoucherOrder) {
    setList((current) => current.map((item) => item.id === order.id ? order : item));
    setSelected(order);
  }

  async function act(action: 'preview' | 'send' | 'edit' | 'notice', fields: Record<string, unknown> = {}) {
    if (!selected || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await voucherAction<{ order?: VoucherOrder; pdf?: string; code?: string; noticeSent?: boolean }>(
        action, { id: selected.id, revision: selected.updated_at, ...fields },
      );
      if (result.order) replace(result.order);
      if (action === 'preview' && result.pdf) downloadVoucher(result.pdf, result.code ?? selected.code);
      if (action === 'edit') { setEdit(null); setMessage('Промените са запазени.'); }
      if (action === 'send') setMessage('Ваучерът е изпратен.');
      if (action === 'notice') {
        setMessage(result.noticeSent ? 'Известието е изпратено.' : 'Известието все още не е потвърдено.');
        await refresh();
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Операцията не успя.');
      if (action === 'send') await refresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;
    try { void act('edit', { data: parseVoucher(edit) }); }
    catch (issue) { setError(issue instanceof Error ? issue.message : 'Проверете данните.'); }
  }

  return (
    <AdminLayout>
      <section aria-label="Поръчки за ваучери" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-foreground-950">Заявки за ваучери</h2>
          <button type="button" onClick={() => void refresh()} disabled={loading || busy} className="rounded-lg border border-background-300 px-3 py-2 text-sm">Обнови</button>
        </div>
        {error && <p className="gift-error" role="alert">{error}</p>}
        {message && <p role="status" className="text-primary-700">{message}</p>}
        {loading && <p role="status">Зареждане…</p>}
        {!loading && list.length === 0 && !error && <p>Няма заявки на тази страница.</p>}
        {list.map((order) => (
          <button key={order.id} type="button" disabled={busy} onClick={() => choose(order)}
            aria-pressed={selected?.id === order.id} className="block w-full rounded-lg border border-background-300 bg-white p-3 text-left">
            <span className="block font-semibold">{order.code} · {euros(order.total_cents)}</span>
            <span className="block text-sm">{order.recipient || order.sender} · {VOUCHERS[order.product].name}</span>
            <span className="block text-sm">{status(order)}</span>
          </button>
        ))}
        {(hasMore || page > 0) && (
          <div className="flex justify-between">
            <button type="button" disabled={page === 0 || busy || loading} onClick={() => { setEdit(null); setPage(page - 1); }} className="p-2">Предишни</button>
            <button type="button" disabled={!hasMore || busy || loading} onClick={() => { setEdit(null); setPage(page + 1); }} className="p-2">Следващи</button>
          </div>
        )}
      </section>
      {selected && (
        <section className="gift-panel mt-5" aria-label="Детайли за ваучера">
          <h2>{selected.code}</h2>
          <div className="mt-4 mb-4 space-y-1 text-sm">
            <p><strong>{status(selected)}</strong> · {euros(selected.total_cents)}</p>
            <p>{VOUCHERS[selected.product].name} · {selected.quantity} бр.</p>
            <p>Подаряващ: {selected.sender}</p>
            {selected.recipient && <p>Получател: {selected.recipient}</p>}
            {selected.occasion && <p>{selected.occasion}</p>}
            {selected.message && <p className="whitespace-pre-wrap">{selected.message}</p>}
            <p>{selected.email} · {selected.phone}</p>
            {selected.sent_at && <p>Изпратен на {new Date(selected.sent_at).toLocaleString('bg-BG', { timeZone: 'Europe/Sofia' })}</p>}
            {!selected.notice_sent_at && <p>Известието до студиото чака потвърждение.</p>}
          </div>
          {edit ? (
            <form onSubmit={save}>
              <VoucherForm value={edit} onChange={setEdit} disabled={busy} />
              <div className="gift-submit">
                <button type="submit" className="gift-button" disabled={busy}>Запази</button>
                <button type="button" onClick={() => setEdit(null)} disabled={busy}>Отказ</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-3">
              {!selected.paid_at && <button type="button" disabled={busy} onClick={() => setEdit(selected)} className="rounded-lg border border-background-300 px-3 py-2">Редактирай</button>}
              <button type="button" disabled={busy} onClick={() => void act('preview')} className="rounded-lg border border-background-300 px-3 py-2">Изтегли PDF за преглед</button>
              {!selected.sent_at && <button type="button" disabled={busy} onClick={() => void act('send', { confirmPaid: true })} className="gift-button">
                {busy ? 'Обработка…' : selected.paid_at ? 'Повтори изпращането' : 'Платено — изпрати ваучера'}
              </button>}
              {!selected.notice_sent_at && <button type="button" disabled={busy} onClick={() => void act('notice')} className="rounded-lg border border-background-300 px-3 py-2">Повтори известието до студиото</button>}
            </div>
          )}
        </section>
      )}
    </AdminLayout>
  );
}
