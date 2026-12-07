alter table public.voucher_orders
  drop constraint voucher_orders_recipient_check,
  add constraint voucher_orders_recipient_check check (length(recipient) <= 65),
  drop constraint voucher_orders_message_check,
  add constraint voucher_orders_message_check check (length(message) <= 500);
