<?php
// No network or real mail: the WordPress fixtures capture every wp_mail call.
require __DIR__ . '/b2b-confirmation.php';
$wpdb->available = true; $options = array(); $fail_option_key = ''; reset_mails();
function attention_fixture($id = 'attention', $changes = array()) {
    return strik_sinterklaas_sanitize_b2b_order(array_merge(final_fixture($id), array('status' => 'akkoord', 'deliveryDate' => '2026-10-28', 'deliveryWindowType' => 'date', 'deliveryDateEnd' => '', 'entered' => false), $changes));
}
function seed_attention($order) {
    $orders = get_option(STRIK_SINTERKLAAS_B2B_OPTION_NAME, array());
    $orders[strik_sinterklaas_order_key($order['id'])] = $order;
    update_option(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
}
$base = attention_fixture();
foreach (array('2026-10-20', '2026-10-21', '2026-10-26', '2026-10-28', '2026-10-29') as $day) check(strik_business_b2b_attention($base, $day) === null, 'No early, delivery-day or overdue control mails.');
check(strik_business_b2b_attention($base, '2026-10-27')['stage'] === 'one-day', 'Exactly one calendar day before delivery is included.');
foreach (array(array('entered' => true), array('fromWebshop' => true), array('cancelled' => true), array('delivered' => true), array('status' => 'afgewezen'), array('id' => 'historie-2026-order'), array('deliveryDate' => '2026-02-30')) as $changes) check(strik_business_b2b_attention(array_merge($base, $changes), '2026-10-27') === null, 'Resolved, webshop, cancelled, historical or invalid entries are excluded.');
foreach (array('aanvraag', 'offerte') as $status) foreach (array(false, true) as $entered) check(strik_business_b2b_attention(array_merge($base, array('status' => $status, 'entered' => $entered)), '2026-10-27') === null, 'No control mails for inquiries or quotations.');
check(strik_business_b2b_attention(array_merge($base, array('paidInStore' => true)), '2026-10-27') !== null, 'Payment alone does not mean the order is entered in Bake-it.');
$range = array_merge($base, array('deliveryWindowType' => 'range', 'deliveryDate' => '2026-10-28', 'deliveryDateEnd' => '2026-11-03'));
check(strik_business_b2b_attention($range, '2026-10-27')['days'] === 1 && strik_business_b2b_attention($range, '2026-10-30') === null, 'Periods use the day before their earliest delivery, with no ongoing reminders.');
check(strik_business_b2b_attention($range, '2026-10-27')['version'] === strik_business_b2b_attention($base, '2026-10-27')['version'], 'A changed period end or display type cannot duplicate the reminder for the same delivery start.');
$week = array_merge($base, array('deliveryWindowType' => 'week', 'deliveryWeek' => '2026-W44', 'deliveryDate' => '2026-10-30'));
check(strik_business_b2b_attention($week, '2026-10-25')['window']['start'] === '2026-10-26', 'A week starts on Monday, even if a later date was stored.');
check(strik_business_b2b_delivery_window(array_merge($week, array('deliveryWeek' => '2026-W54'))) === null, 'Invalid ISO weeks cannot silently move to another year.');
check(strik_business_b2b_attention(array_merge($base, array('deliveryDate' => '2026-10-26')), '2026-10-25')['days'] === 1, 'The 25-hour daylight-saving day still counts as one calendar day.');
check(strik_business_b2b_delivery_window(array_merge($base, array('sourceSheet' => '__STRIK_LEVERPERIODE__range|2026-11-03|')))['end'] === '2026-11-03', 'Legacy delivery windows remain lossless.');
check(strik_business_b2b_internal_subject(array('customerName' => "  Kobespa\r\n BV  "), 'definitief') === 'KOBESPA BV - definitief', 'Internal subjects normalize whitespace and cannot inject a header.');
echo "PASS one-day eligibility, final-only orders, webshop exclusions, delivery periods, ISO weeks and DST\n";
seed_attention($base); $before = $options;
$preview = strik_business_b2b_reminders_unlocked('2026-10-27', true);
check($preview['eligible'] === 1 && count($mail_calls) === 0 && $options === $before, 'Dry runs cannot send or change receipts.');
$first = strik_business_b2b_reminders_unlocked('2026-10-27');
check($first['sent'] === 1 && count($mail_calls) === 1 && $mail_calls[0]['to'] === STRIK_SINTERKLAAS_RECIPIENT, 'One internal warning goes only to the bakery recipient.');
check($mail_calls[0]['subject'] === 'VOORBEELD & CO - morgen leveren, nog invoeren' && has($mail_calls[0]['body'], 'Levering morgen') && has($mail_calls[0]['body'], 'Voorbeeldstraat') && has($mail_calls[0]['body'], 'ALLEEN INTERN'), 'Warning uses the company-first subject and full operational details.');
check(in_array('Content-Type: text/html; charset=UTF-8', $mail_calls[0]['headers']), 'Reminder is HTML.');
strik_business_b2b_reminders_unlocked('2026-10-27'); strik_business_b2b_reminders_unlocked('2026-10-28');
check(count($mail_calls) === 1, 'Repeated jobs and delivery-day checks do not spam.');
seed_attention($range); strik_business_b2b_reminders_unlocked('2026-10-27');
check(count($mail_calls) === 1, 'Extending a delivery period does not resend.');
$resolved = array_merge($base, array('entered' => true)); seed_attention($resolved); strik_business_b2b_reminders_unlocked('2026-10-27');
check(count($mail_calls) === 1, 'Marking the final order entered stops warnings.');
$offer = attention_fixture('offer', array('season' => 'kerst', 'status' => 'offerte')); seed_attention($offer);
strik_business_b2b_reminders_unlocked('2026-10-27');
check(count($mail_calls) === 1, 'Tentative Christmas orders never receive a control mail.');
$offer['status'] = 'akkoord'; seed_attention($offer); strik_business_b2b_reminders_unlocked('2026-10-27');
check(count($mail_calls) === 2, 'A newly finalized order for tomorrow can receive its reminder.');
$offer['deliveryDate'] = '2026-10-30'; seed_attention($offer); strik_business_b2b_reminders_unlocked('2026-10-29');
check(count($mail_calls) === 3, 'A changed delivery date can receive one reminder on its new preceding day.');
echo "PASS internal-only mails, duplicate protection, finalization and moved deliveries\n";
$options = array(); reset_mails(array(false)); $failed = attention_fixture('retry'); seed_attention($failed);
$result = strik_business_b2b_reminders_unlocked('2026-10-27'); check($result['failed'] === 1, 'Transport failure remains explicit.');
reset_mails(); $result = strik_business_b2b_reminders_unlocked('2026-10-27'); check($result['sent'] === 1 && count($mail_calls) === 1, 'A failed transport is safely retryable.');
$options = array(); reset_mails(); $blocked = attention_fixture('blocked'); seed_attention($blocked);
$attention = strik_business_b2b_attention($blocked, '2026-10-27'); $receipt_key = 'strik_b2b_attention_' . $attention['version']; $fail_option_key = $receipt_key;
$result = strik_business_b2b_reminders_unlocked('2026-10-27'); check(count($mail_calls) === 0 && $result['failed'] === 1, 'No outgoing mail without a durable receipt.');
$fail_option_key = ''; $mail_after_send = function () use ($receipt_key) { global $fail_option_key; $fail_option_key = $receipt_key; };
$result = strik_business_b2b_reminders_unlocked('2026-10-27'); $mail_after_send = null; $fail_option_key = '';
check($result['uncertain'] === 1 && count($mail_calls) === 1, 'An uncertain post-send write is not claimed successful.');
strik_business_b2b_reminders_unlocked('2026-10-27'); check(count($mail_calls) === 1, 'Uncertain sends never automatically duplicate.');
$protected = strik_sinterklaas_sanitize_b2b_order(array_merge($blocked, array('attentionMail' => array('state' => 'forged'))), array('attentionMail' => array('state' => 'sent')));
check($protected['attentionMail']['state'] === 'sent', 'Reminder history belongs to the server.');
if (getenv('STRIK_MAIL_PREVIEW_DIR')) file_put_contents(getenv('STRIK_MAIL_PREVIEW_DIR') . '/definitief.html', strik_business_b2b_attention_html($base, strik_business_b2b_attention($base, '2026-10-27')));
echo "PASS dry runs, failed retries, durable/uncertain sends and protected reminder history\nAll reminder tests passed; no real emails sent.\n";
