-- Single temporary fixture. This test never commits and never contacts the payment or mail provider.
begin;
do $$
declare
 actor uuid := (select actor_id from public.management_payment_requests limit 1);
 fixture uuid := gen_random_uuid();
begin
 insert into public.management_payment_requests
  (id,actor_id,recipient_email,amount_cents,description,link_state,mode,mollie_link_id,checkout_url,customer_mail_state,sent_at,
   customer_reminder_mail_state,customer_reminder_sent_at,customer_reminder_due_at)
  values(fixture,actor,'smoke@example.invalid',2550,'Rollback-only','ready','test','pl_'||fixture,'https://example.invalid','sent',now()-interval '70 days',
   'sent',now()-interval '55 days',now()-interval '48 days');
 begin
  update public.management_payment_requests set fee_cents=2500 where id=fixture;
  raise exception 'Fee without reminder accepted';
 exception when check_violation then null; end;
 begin
  update public.management_payment_requests set third_mail_state='sending',third_requested_by=actor,third_mail_attempt_at=now() where id=fixture;
  raise exception 'Skipping the second reminder was accepted';
 exception when check_violation then null; end;
 update public.management_payment_requests set second_mail_state='sent',second_requested_by=actor,second_mail_attempt_at=now()-interval '45 days',second_sent_at=now()-interval '45 days' where id=fixture;
 update public.management_payment_requests set third_mail_state='sent',third_requested_by=actor,third_mail_attempt_at=now()-interval '30 days',third_sent_at=now()-interval '30 days' where id=fixture;
 begin
  update public.management_payment_requests set fourth_mail_state='sending',fourth_requested_by=actor,fourth_mail_attempt_at=now(),
    fee_notice_received_on=(now() at time zone 'Europe/Amsterdam')::date-14 where id=fixture;
  raise exception 'Fee accepted during the last free day';
 exception when check_violation then null; end;
 update public.management_payment_requests set fourth_mail_state='sending',fourth_requested_by=actor,fourth_mail_attempt_at=now(),
  fee_notice_received_on=(now() at time zone 'Europe/Amsterdam')::date-25 where id=fixture;
 update public.management_payment_requests set fee_link_attempt_at=now(),fee_link_id='pl_Fee'||fixture,fee_checkout_url='https://example.invalid/fee' where id=fixture;
 update public.management_payment_requests set fee_cents=2500,fee_applied_at=now() where id=fixture;
 update public.management_payment_requests set fourth_mail_state='sent',fourth_sent_at=now() where id=fixture;
 begin
  update public.management_payment_requests set fee_cents=fee_cents+2500 where id=fixture;
  raise exception 'Duplicate fee accepted';
 exception when check_violation then null; end;
 if not exists (select 1 from public.management_payment_requests where id=fixture and amount_cents=2550 and fee_cents=2500 and fourth_mail_state='sent')
  then raise exception 'Missing receipt or incorrect amount'; end if;
end $$;
select true as reminder_guard_checks_passed;
rollback;
