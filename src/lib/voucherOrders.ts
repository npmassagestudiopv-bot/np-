import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export async function voucherAction<T>(action: string, fields: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke<T>('voucher-orders', { body: { action, ...fields } });
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    throw new Error(typeof body?.error === 'string' ? body.error : 'Заявката не беше обработена.');
  }
  if (error || !data) throw new Error('Връзката се прекъсна. Опитайте отново.');
  return data;
}

export function downloadVoucher(pdf: string, code: string) {
  const data = Uint8Array.from(atob(pdf), (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Vaucher-' + code + '.pdf';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
