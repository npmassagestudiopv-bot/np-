create table public.voucher_orders (
  id uuid primary key,
  code text not null unique default ('NP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  product text not null check (product in ('relaxing', 'sport', 'anticellulite', 'aroma', 'back', 'pack')),
  quantity smallint not null check (quantity between 1 and 9),
  total_cents integer not null check (total_cents > 0),
  sender text not null check (length(sender) between 1 and 65),
  recipient text not null check (length(recipient) between 1 and 65),
  occasion text not null check (length(occasion) <= 60),
  message text not null check (length(message) <= 300),
  email text not null check (length(email) between 3 and 254),
  phone text not null check (length(phone) between 7 and 30),
  location text not null check (location in ('any', 'vt', 'pavlikeni')),
  source_hash text not null,
  paid_at timestamptz,
  sent_at timestamptz,
  attempt_at timestamptz,
  send_error text,
  provider_id text,
  notice_sent_at timestamptz,
  notice_attempt_at timestamptz,
  check (sent_at is null or (paid_at is not null and provider_id is not null))
);

alter table public.voucher_orders enable row level security;
revoke all on public.voucher_orders from public, anon, authenticated;
grant select, insert, update on public.voucher_orders to service_role;
create index voucher_orders_created_at_idx on public.voucher_orders (created_at desc);

create function public.submit_gift_voucher(p_id uuid, p_fields jsonb, p_source_hash text)
returns public.voucher_orders
language plpgsql
security invoker
set search_path = ''
as $$
declare
  incoming public.voucher_orders;
  existing public.voucher_orders;
begin
  incoming := jsonb_populate_record(null::public.voucher_orders, p_fields);
  perform pg_advisory_xact_lock(hashtext('submit-gift-voucher'));
  select * into existing from public.voucher_orders where id = p_id;
  if found then
    if existing.email <> incoming.email or existing.phone <> incoming.phone then
      raise exception using errcode = '22023', message = 'Order reference in use';
    end if;
    return existing;
  end if;
  if (select count(*) from public.voucher_orders where created_at > now() - interval '1 hour') >= 80
    or (select count(*) from public.voucher_orders where created_at > now() - interval '1 hour'
        and (source_hash = p_source_hash or email = incoming.email)) >= 5 then
    raise exception using errcode = 'P0001', message = 'Voucher request rate limit';
  end if;
  insert into public.voucher_orders (id, product, quantity, total_cents, sender, recipient, occasion, message, email, phone, location, source_hash)
  values (p_id, incoming.product, incoming.quantity, incoming.total_cents, incoming.sender, incoming.recipient,
    incoming.occasion, incoming.message, incoming.email, incoming.phone, incoming.location, p_source_hash)
  returning * into existing;
  return existing;
end;
$$;

revoke all on function public.submit_gift_voucher(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_gift_voucher(uuid, jsonb, text) to service_role;
