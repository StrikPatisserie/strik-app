-- Original request, amount, link and mail receipts remain immutable.
alter table public.management_payment_requests
 add column second_mail_id uuid not null default gen_random_uuid(),
 add column second_mail_state text not null default 'pending' check (second_mail_state in ('pending','sending','sent','failed')),
 add column second_mail_attempt_at timestamptz,
 add column second_requested_by uuid references auth.users(id),
 add column second_sent_at timestamptz,
 add constraint second_reminder_audit check (
   (second_mail_state='sent') = (second_sent_at is not null)
   and (second_mail_state='pending' or (second_requested_by is not null and second_mail_attempt_at is not null))
 ),
 add column third_mail_id uuid not null default gen_random_uuid(),
 add column third_mail_state text not null default 'pending' check (third_mail_state in ('pending','sending','sent','failed')),
 add column third_mail_attempt_at timestamptz,
 add column third_requested_by uuid references auth.users(id),
 add column third_sent_at timestamptz,
 add constraint third_reminder_audit check (
   (third_mail_state='sent') = (third_sent_at is not null)
   and (third_mail_state='pending' or (third_requested_by is not null and third_mail_attempt_at is not null))
 ),
 add column fourth_mail_id uuid not null default gen_random_uuid(),
 add column fourth_mail_state text not null default 'pending' check (fourth_mail_state in ('pending','sending','sent','failed')),
 add column fourth_mail_attempt_at timestamptz,
 add column fourth_requested_by uuid references auth.users(id),
 add column fourth_sent_at timestamptz,
 add constraint fourth_reminder_audit check (
   (fourth_mail_state='sent') = (fourth_sent_at is not null)
   and (fourth_mail_state='pending' or (fourth_requested_by is not null and fourth_mail_attempt_at is not null))
 ),
 add column fee_notice_received_on date,
 add column fee_link_attempt_at timestamptz,
 add column fee_link_id text unique,
 add column fee_checkout_url text,
 add column unused_link_closed_at timestamptz,
 add column unused_link_error text,
 add column fee_applied_at timestamptz,
 add column fee_cents integer not null default 0,
 add constraint payment_reminder_order check (
   (second_mail_state='pending' or (customer_reminder_mail_state='sent' and customer_reminder_due_at is not null and second_mail_attempt_at >= customer_reminder_due_at))
   and (third_mail_state='pending' or (second_sent_at is not null and third_mail_attempt_at >= second_sent_at + interval '168 hours'))
   and (fourth_mail_state='pending' or (third_sent_at is not null and fee_notice_received_on is not null
     and fee_notice_received_on >= (third_sent_at at time zone 'Europe/Amsterdam')::date
     and (fourth_mail_attempt_at at time zone 'Europe/Amsterdam')::date > fee_notice_received_on + 14))
 ),
 add constraint payment_fee_once check (
   (fee_link_id is null) = (fee_checkout_url is null)
   and (fee_link_id is null or (fee_link_id <> mollie_link_id and fee_link_attempt_at is not null))
   and (fee_link_attempt_at is null or fourth_mail_state <> 'pending')
   and ((fee_cents=0 and fee_applied_at is null and fourth_sent_at is null)
     or (fee_cents=2500 and fee_applied_at is not null and fee_link_id is not null))
 );
create index payment_second_requester on public.management_payment_requests(second_requested_by);
create index payment_third_requester on public.management_payment_requests(third_requested_by);
create index payment_fourth_requester on public.management_payment_requests(fourth_requested_by);
notify pgrst,'reload schema';
