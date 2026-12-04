<?php
// Run against the WordPress fixtures: mail stays local and no real orders change.
require __DIR__ . '/b2b-confirmation.php';
$options = array(); reset_mails();
foreach (array('sint', 'kerst', 'sint-kerst') as $season) {
    $saved = b2b_save(array_merge(final_fixture('payment-' . $season, $season), array('status' => 'akkoord')));
    check($saved['paidInStore'] === false, 'New orders default to invoice.');
    $saved = mail_final($saved);
    $versions = $saved['confirmationMail'];
    reset_mails();
    foreach (array(true, false, true) as $paid) {
        $saved = b2b_save(array('id' => $saved['id'], 'paidInStore' => $paid));
        check($saved['paidInStore'] === $paid, 'Payment selection is returned.');
        $stored = get_option(STRIK_SINTERKLAAS_B2B_OPTION_NAME)[strik_sinterklaas_order_key($saved['id'])];
        check($stored['paidInStore'] === $paid, 'Payment selection is durably stored.');
        check($saved['confirmationMail'] === $versions, 'Payment selection leaves sent versions and receipts intact.');
        check(count($mail_calls) === 0, 'Payment changes never send an updated order.');
        $saved = b2b_save(array('id' => $saved['id'], 'entered' => true, 'importantNotes' => 'Intern gecontroleerd'));
        check($saved['paidInStore'] === $paid, 'Unrelated patches preserve the payment selection.');
    }
    foreach (array('false', 'true', 1, array()) as $invalid) {
        check(is_wp_error(b2b_save(array('id' => $saved['id'], 'paidInStore' => $invalid))), 'Malformed payment values are rejected.');
    }
    check(count($mail_calls) === 0, 'No mail from payment or internal changes.');
    // A legacy order has no field yet, but edits must give it the invoice default.
    unset($options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][strik_sinterklaas_order_key($saved['id'])]['paidInStore']);
    $saved = b2b_save(array('id' => $saved['id'], 'entered' => false));
    check($saved['paidInStore'] === false, 'Existing orders without a selection default to invoice.');
}
echo "PASS payment defaults, both directions, durable persistence, legacy orders, unrelated edits and silent mail\n";

foreach (array('sint', 'kerst', 'sint-kerst') as $season) {
    $saved = b2b_save(array_merge(final_fixture('webshop-' . $season, $season), array('status'=>'akkoord', 'deliveryDate'=>'2026-12-03')));
    check($saved['fromWebshop'] === false, 'Legacy and new orders default to no webshop origin.');
    $saved = mail_final($saved); $versions = $saved['confirmationMail']; reset_mails();
    foreach (array(false, true) as $paid) {
        $saved = b2b_save(array('id'=>$saved['id'], 'entered'=>false, 'paidInStore'=>$paid, 'fromWebshop'=>true));
        check($saved['fromWebshop'] === true && $saved['paidInStore'] === $paid && $saved['entered'] === false, 'Webshop source preserves payment and manual entry states.');
        $stored = get_option(STRIK_SINTERKLAAS_B2B_OPTION_NAME)[strik_sinterklaas_order_key($saved['id'])];
        check($stored['fromWebshop'] === true, 'Webshop source is durably stored.');
        check(strik_business_b2b_attention($saved, '2026-12-02') === null, 'Webshop orders do not need an entry reminder.');
        check($saved['confirmationMail'] === $versions && count($mail_calls) === 0, 'Webshop and payment changes leave sent mail intact and send nothing.');
        $html = strik_business_b2b_confirmation_html($saved, true);
        check(strpos($html, 'niet opnieuw invoeren') !== false, 'Internal copies prevent duplicate entry.');
        check(strpos($html, $paid ? 'Al betaald: geen factuur sturen.' : 'Nog betalen in winkel: geen aparte B2B-factuur sturen.') !== false, 'Internal copies show the correct payment state.');
        $saved = b2b_save(array('id'=>$saved['id'], 'importantNotes'=>'Administratie gecontroleerd'));
        check($saved['fromWebshop'] === true, 'Unrelated edits preserve webshop source.');
        $saved = b2b_save(array('id'=>$saved['id'], 'fromWebshop'=>false));
        check(strik_business_b2b_attention($saved, '2026-12-02') !== null, 'Removing webshop source restores the pending entry reminder.');
    }
    foreach (array('false', 'true', 1, array()) as $invalid) check(is_wp_error(b2b_save(array('id'=>$saved['id'], 'fromWebshop'=>$invalid))), 'Malformed source values are rejected.');
    check(count($mail_calls) === 0, 'Administrative changes do not send mail.');
}
echo "PASS webshop persistence, independent payment, reminder exclusion and silent updates\n";

foreach (array('sint','kerst') as $season) {
    $saved=b2b_save(array_merge(final_fixture('store-choice-'.$season,$season),array('status'=>'akkoord','paymentMethod'=>'store','paidInStore'=>false)));
    check($saved['paymentMethod']==='store' && !$saved['paidInStore'] && !$saved['entered'], 'Store payment does not mean paid or entered.');
    $saved=mail_final($saved);$versions=$saved['confirmationMail'];reset_mails();
    $saved=b2b_save(array('id'=>$saved['id'],'importantNotes'=>'Controle'));
    check($saved['paymentMethod']==='store', 'Unrelated edits preserve the chosen payment method.');
    $entry=strik_business_b2b_entry_help($saved)['entry'];
    check($entry['paymentMethod']==='store', 'The entry helper receives the store payment choice.');
    check(strpos(strik_business_b2b_confirmation_html($saved,true),'Transactie klaarzetten in de winkel.')!==false, 'Store transactions are highlighted internally.');
    $saved=b2b_save(array('id'=>$saved['id'],'paidInStore'=>true));
    check($saved['paymentMethod']==='store' && $saved['paidInStore'], 'Marking paid preserves the choice.');
    $saved=b2b_save(array('id'=>$saved['id'],'paymentMethod'=>'invoice'));
    check($saved['paidInStore'] && $saved['paymentMethod']==='invoice','Changing method never resets payment.');
    check($saved['confirmationMail']===$versions && count($mail_calls)===0,'Payment administration does not send order emails.');
    foreach(array('cash',true,array()) as $invalid) check(is_wp_error(b2b_save(array('id'=>$saved['id'],'paymentMethod'=>$invalid))),'Invalid methods are rejected.');
}
echo "PASS payment method, pending store transaction, entry helper and silent persistence\n";
