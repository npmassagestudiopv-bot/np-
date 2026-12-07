export const VOUCHERS = {
  relaxing: { name: 'Релаксиращ масаж', detail: '60 минути', cents: 2500 },
  sport: { name: 'Спортен масаж', detail: '60 минути', cents: 2500 },
  anticellulite: { name: 'Антицелулитен масаж', detail: '40 минути', cents: 2000 },
  aroma: { name: 'Ароматерапия', detail: '60 минути', cents: 3000 },
  back: { name: 'Масаж на гръб', detail: '40 минути', cents: 1500 },
  pack: { name: 'Антицелулитен пакет', detail: '10 процедури', cents: 17500 },
} as const;

export const LOCATIONS = {
  any: 'Велико Търново или Павликени',
  vt: 'Велико Търново',
  pavlikeni: 'Павликени',
} as const;

export type VoucherProduct = keyof typeof VOUCHERS;
type Location = keyof typeof LOCATIONS;

export interface VoucherFields {
  product: VoucherProduct;
  quantity: number;
  sender: string;
  recipient: string;
  occasion: string;
  message: string;
  email: string;
  phone: string;
  location: Location;
}

export type VoucherOrder = VoucherFields & {
  id: string;
  code: string;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  sent_at: string | null;
  attempt_at: string | null;
  send_error: string | null;
  notice_sent_at: string | null;
  total_cents: number;
};

export const NEW_VOUCHER: VoucherFields = {
  product: 'relaxing', quantity: 1, sender: '', recipient: '', occasion: '', message: '',
  email: '', phone: '', location: 'any',
};

export function euros(cents: number) {
  return new Intl.NumberFormat('bg-BG', {
    style: 'currency', currency: 'EUR', minimumFractionDigits: 0,
  }).format(cents / 100);
}

export const VOUCHER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isDisallowedControlCharacter(character: string) {
  const code = character.charCodeAt(0);
  return (code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127;
}

export function parseVoucher(value: unknown): VoucherFields {
  if (!value || typeof value !== 'object') throw new Error('Въведете данните за ваучера.');
  const input = value as Record<string, unknown>;
  function field(key: string, limit: number) {
    const value = typeof input[key] === 'string' ? input[key].normalize('NFC').trim() : '';
    if (value.length > limit || Array.from(value).some(isDisallowedControlCharacter)) {
      throw new Error('Проверете дължината и символите във формата.');
    }
    return value;
  }
  const product = field('product', 25);
  const location = field('location', 15);
  const quantity = input.quantity;
  const sender = field('sender', 65);
  const recipient = field('recipient', 65);
  const occasion = field('occasion', 60);
  const message = field('message', 300);
  const email = field('email', 254).toLowerCase();
  const phone = field('phone', 30);
  if (!Object.hasOwn(VOUCHERS, product) || !Object.hasOwn(LOCATIONS, location)
    || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 9) {
    throw new Error('Изберете услуга, локация и количество от 1 до 9.');
  }
  if (!sender || !recipient) throw new Error('Попълнете имената на подаряващия и получателя.');
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u.test(email) || !/^[+\d ().-]{7,30}$/.test(phone) || phone.replace(/\D/g,'').length < 7) {
    throw new Error('Въведете валиден телефон и имейл.');
  }
  return { product: product as VoucherProduct, location: location as Location, quantity, sender, recipient, occasion, message, email, phone };
}
