import * as bg from '@/i18n/local/bg/common';
import * as en from '@/i18n/local/en/common';
import { buildProductSchema } from './seoSchemas';

export function serviceSeoItems(isEn: boolean) {
  const copy = isEn ? en : bg;
  return [
    { name: copy.serviceClassical, description: copy.serviceClassicalDesc, price: '25', duration: 'PT60M', slug: 'klasicheski-masazh', vtPath: '/klassicheski-masazh-veliko-tarnovo', bookingId: 'classical' },
    { name: copy.serviceSport, description: copy.serviceSportDesc, price: '25', duration: 'PT60M', slug: 'sporten-masazh', vtPath: '/sporten-masazh-veliko-tarnovo', bookingId: 'sport' },
    { name: copy.serviceAnticellulite, description: copy.serviceAnticelluliteDesc, price: '20', duration: 'PT40M', slug: 'anticeluliten-masazh', vtPath: '/anticeluliten-masazh-veliko-tarnovo', bookingId: 'anticellulite' },
    { name: copy.serviceAromatherapy, description: copy.serviceAromatherapyDesc, price: '30', duration: 'PT60M', slug: 'aromaterapiya', vtPath: '/aromaterapiya-veliko-tarnovo', bookingId: 'aromatherapy' },
    { name: copy.serviceBack, description: copy.serviceBackDesc, price: '15', duration: 'PT40M', slug: 'masazh-na-grab', vtPath: '/masazh-grab-veliko-tarnovo', bookingId: 'back' },
  ];
}

export function serviceProductSchemas(isEn: boolean) {
  return serviceSeoItems(isEn).map((item) => buildProductSchema(item.name, item.description, item.price, 'EUR', undefined, item.slug, isEn));
}
