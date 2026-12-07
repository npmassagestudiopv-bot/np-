import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { euros, LOCATIONS, parseVoucher, VOUCHER_ID, VOUCHERS, type VoucherOrder } from './catalog.ts';
import { makeVoucherPdf, voucherExpiry } from './document.ts';

const businessEmail = 'npmassagestudiopv@gmail.com';
const from = 'NP Massage Studio <reservations@npmassagestudio.com>';
const allowedOrigins = new Set([
  'https://npmassagestudio.com', 'https://www.npmassagestudio.com', 'https://readdy.ai',
  'http://localhost:3000', 'http://localhost:4173', 'http://localhost:5173',
]);
const fields = 'id,code,created_at,updated_at,product,quantity,total_cents,sender,recipient,occasion,message,email,phone,location,paid_at,sent_at,attempt_at,send_error,notice_sent_at';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
const orders = () => db.from('voucher_orders');

class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function checked<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw new Error('Voucher database operation failed');
  return result.data;
}

async function sendMail(details: { to: string; subject: string; text: string; attachments?: { filename: string; content: string }[] }, key: string) {
  const credential = Deno.env.get('RESEND_API');
  if (!credential) throw new Error('Mail service unavailable');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + credential,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify({ ...details, from, to: [details.to], reply_to: businessEmail }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.id !== 'string') throw new Error('Mail provider returned ' + response.status);
  return result.id as string;
}

async function notifyStudio(order: VoucherOrder) {
  if (order.notice_sent_at) return true;
  const now = new Date();
  const leaseEnd = new Date(now.getTime() - 120000).toISOString();
  const windowStart = new Date(now.getTime() - 23 * 3600000).toISOString();
  const active = await orders().update({ notice_attempt_at: now.toISOString() })
    .eq('id', order.id).is('notice_sent_at', null)
    .or('notice_attempt_at.is.null,and(notice_attempt_at.lt.' + leaseEnd + ',notice_attempt_at.gt.' + windowStart + ')')
    .select('id').maybeSingle();
  if (active.error || !active.data) return false;
  try {
    await sendMail({
      to: businessEmail,
      subject: 'Нова заявка за подаръчен ваучер ' + order.code,
      text: [
        'Нова заявка за подаръчен ваучер.',
        VOUCHERS[order.product].name + ' × ' + order.quantity + ' · ' + euros(order.total_cents),
        'От: ' + order.sender, 'За: ' + order.recipient,
        'Телефон: ' + order.phone, 'Имейл: ' + order.email,
        'Локация: ' + LOCATIONS[order.location],
        'Прегледайте заявката в https://npmassagestudio.com/admin/vouchers',
      ].join('\n'),
    }, 'gift-voucher/notice/' + order.id);
    return !((await orders().update({ notice_sent_at: new Date().toISOString() }).eq('id', order.id)).error);
  } catch {
    return false;
  }
}

function voucherData(value: unknown) {
  try {
    const data = parseVoucher(value);
    return { ...data, total_cents: VOUCHERS[data.product].cents * data.quantity };
  } catch (error) {
    throw new RequestError(422, error instanceof Error ? error.message : 'Данните за ваучера са невалидни.');
  }
}

async function submit(input: Record<string, unknown>, request: Request) {
  if (typeof input.id !== 'string' || !VOUCHER_ID.test(input.id) || input.website) {
    throw new RequestError(422, 'Проверете формата и опитайте отново.');
  }
  const data = voucherData(input.data);
  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0] ?? data.email;
  const source = new TextEncoder().encode(serviceRole + ':' + ip);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', source)), (n) => n.toString(16).padStart(2, '0')).join('');
  const response = await db.rpc('submit_gift_voucher', { p_id: input.id, p_fields: data, p_source_hash: hash });
  if (response.error?.message === 'Voucher request rate limit') throw new RequestError(429, 'Опитайте по-късно или се обадете на студиото.');
  if (response.error?.code === '22023') throw new RequestError(409, 'Обновете страницата, за да започнете нова заявка.');
  const result = checked(response);
  const order = (Array.isArray(result) ? result[0] : result) as VoucherOrder;
  await notifyStudio(order);
  return { code: order.code };
}

async function adminOrder(id: unknown) {
  if (typeof id !== 'string' || !VOUCHER_ID.test(id)) throw new RequestError(404, 'Заявката не е намерена.');
  const order = checked(await orders().select(fields).eq('id', id).maybeSingle());
  if (!order) throw new RequestError(404, 'Заявката не е намерена.');
  return order as VoucherOrder;
}

async function deliver(order: VoucherOrder, input: Record<string, unknown>) {
  if (order.sent_at) return { order };
  if (input.confirmPaid !== true || input.revision !== order.updated_at) {
    throw new RequestError(409, 'Обновете поръчката и потвърдете полученото плащане.');
  }
  const now = new Date();
  if (order.paid_at && now.getTime() - Date.parse(order.paid_at) >= 23 * 3600000) {
    throw new RequestError(409, 'Проверете доставката в Resend преди повторно изпращане. Защитният срок е изтекъл.');
  }
  if (order.attempt_at && !order.send_error && now.getTime() - Date.parse(order.attempt_at) < 120000) {
    throw new RequestError(409, 'Изпращането се обработва. Обновете след малко.');
  }

  const timestamp = now.toISOString();
  const paidAt = order.paid_at ?? timestamp;
  const data = checked(await orders().update({
    paid_at: paidAt, attempt_at: timestamp, send_error: null, updated_at: timestamp,
  }).eq('id', order.id).eq('updated_at', order.updated_at).is('sent_at', null).select(fields).maybeSingle());
  if (!data) throw new RequestError(409, 'Поръчката вече е обновена в друг прозорец.');

  const claimed = data as VoucherOrder;
  let providerId: string;
  try {
    const content = await makeVoucherPdf(claimed);
    providerId = await sendMail({
      to: claimed.email,
      subject: 'Вашият подаръчен ваучер от NP Massage Studio',
      text: 'Здравейте, ' + claimed.sender + ',\n\nВашият подаръчен ваучер ' + claimed.code
        + ' за ' + VOUCHERS[claimed.product].name.toLocaleLowerCase('bg') + ' е приложен като PDF. '
        + 'Валиден е до ' + voucherExpiry(paidAt) + '.\n\nЗа записване: +359 988 926 120\nNP Massage Studio',
      attachments: [{ filename: 'NP-voucher-' + claimed.code + '.pdf', content }],
    }, 'gift-voucher/delivery/' + claimed.id);
  } catch {
    await orders().update({ send_error: 'Изпращането не е потвърдено.', updated_at: new Date().toISOString() })
      .eq('id', claimed.id).eq('attempt_at', timestamp).is('sent_at', null);
    throw new RequestError(502, 'Плащането е отбелязано. Имейлът не е потвърден. Можете да опитате отново от поръчката.');
  }

  const sentAt = new Date().toISOString();
  const sent = checked(await orders().update({ sent_at: sentAt, provider_id: providerId, updated_at: sentAt })
    .eq('id', claimed.id).eq('attempt_at', timestamp).is('sent_at', null).select(fields).maybeSingle());
  if (!sent) throw new Error('Voucher delivery could not be recorded');
  return { order: sent };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': allowedOrigins.has(origin) ? origin : 'https://npmassagestudio.com',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  };
  const respond = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status, headers });

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
  try {
    if (Number(request.headers.get('content-length')) > 16000) throw new RequestError(413, 'Заявката е твърде голяма.');
    const body = await request.text();
    if (body.length > 16000) throw new RequestError(413, 'Заявката е твърде голяма.');
    let input: Record<string, unknown>;
    try {
      input = JSON.parse(body);
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error();
    } catch { throw new RequestError(400, 'Невалидна заявка.'); }
    if (input.action === 'submit') return respond(await submit(input, request), 201);

    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw new RequestError(401, 'Влезте отново в админ панела.');
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user?.email_confirmed_at || user.email?.toLowerCase() !== businessEmail) {
      throw new RequestError(403, 'Достъпът е само за администратора.');
    }

    if (input.action === 'list') {
      const page = typeof input.page === 'number' && Number.isSafeInteger(input.page) ? Math.min(10000, Math.max(0, input.page)) : 0;
      const data = checked(await orders().select(fields).order('created_at', { ascending: false }).range(page * 25, page * 25 + 25));
      return respond({ orders: data.slice(0, 25), hasMore: data.length === 26 });
    }
    const order = await adminOrder(input.id);
    if (input.action === 'preview') return respond({ pdf: await makeVoucherPdf(order), code: order.code });
    if (input.action === 'notice') return respond({ noticeSent: await notifyStudio(order) });
    if (input.action === 'send') return respond(await deliver(order, input));
    if (input.action === 'edit') {
      const data = voucherData(input.data);
      const updated = checked(await orders().update({ ...data, updated_at: new Date().toISOString() })
        .eq('id', order.id).eq('updated_at', input.revision).is('paid_at', null).select(fields).maybeSingle());
      if (!updated) throw new RequestError(409, 'Поръчката е обновена или плащането вече е потвърдено.');
      return respond({ order: updated });
    }
    throw new RequestError(400, 'Непознато действие.');
  } catch (error) {
    if (error instanceof RequestError) return respond({ error: error.message }, error.status);
    return respond({ error: 'Възникна грешка. Опитайте отново.' }, 500);
  }
});
