export function tarnovoBookingPath(service?: string) {
  const search = new URLSearchParams({ location: 'vt' });
  if (service) search.set('service', service);
  return '/rezervaciya?' + search.toString();
}
