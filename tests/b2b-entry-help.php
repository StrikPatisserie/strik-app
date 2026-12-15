<?php
require __DIR__.'/b2b-bakeit-mail.php';

$o=entry_fixture(); $e=strik_business_b2b_entry_help($o)['entry'];
check($e['total']===38413 && $e['subtotal']===38413 && $e['difference']===0, 'Entry aid reconciles the saved amount in integer cents.');
check($e['rows'][0]['unit']===1150 && $e['rows'][0]['article']==='70280', 'Logo-inclusive price is the exact saved entry price.');
check($e['rows'][2]['subtext'] && $e['rows'][2]['article']==='' && $e['rows'][3]['article']==='310102', 'Wrapping subtext and postcode delivery remain distinct.');
$discount=$o; $discount['totalExVat']='350.00'; $discount['priceAgreement']='Winkelprijs invoeren, daarna factuurkorting.';
$e=strik_business_b2b_entry_help($discount)['entry'];
check($e['difference']===-3413 && $e['rows'][0]['unit']===1150 && count($e['warnings'])===2, 'A price agreement never silently distributes a discount into entry prices.');
$unknown=$o; $unknown['letterLines'][0]['quantity']=30;
$e=strik_business_b2b_entry_help($unknown)['entry'];
check($e['subtotal']===null && $e['difference']===null && $e['total']===38413, 'Incomplete entry prices cannot pretend to reconcile.');
$missing=$o; $missing['totalExVat']='';
check(strik_business_b2b_entry_help($missing)['entry']['total']===null, 'A missing total is not shown as zero.');
$zero=$o; $zero['totalExVat']='0';
check(strik_business_b2b_entry_help($zero)['entry']['total']===0, 'An explicit free order remains zero.');
$round=$o; $round['orderText']=str_replace('€ 287,50','€ 287,49',$round['orderText']);
check(count(strik_business_b2b_entry_help($round)['entry']['warnings'])>=1, 'Unit multiplication differences are highlighted.');
$inquiry=$o; $inquiry['status']='aanvraag';
check(in_array('Dit is nog geen definitieve bestelling.',strik_business_b2b_entry_help($inquiry)['entry']['warnings']), 'Inquiry cannot be mistaken for an approved order.');

class EntryRequest {
    private $id;
    function __construct($id) { $this->id=$id; }
    function get_param($key) { return $key==='entryId' ? $this->id : null; }
}
$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME]=array(strik_sinterklaas_order_key($o['id'])=>$o);
$before=$options; reset_mails();
$preview=strik_sinterklaas_b2b_get(new EntryRequest($o['id']));
check($preview['entry']['id']===$o['id'] && $options===$before && count($mail_calls)===0, 'Opening entry aid never mutates orders, captures contacts or sends messages.');
check(is_wp_error(strik_sinterklaas_b2b_get(new EntryRequest('nonexistent'))), 'Missing order returns an error.');
check(is_wp_error(strik_sinterklaas_b2b_get(new EntryRequest(array('bad')))), 'Malformed entry ID is rejected.');
check($options===$before && count($mail_calls)===0, 'Invalid entry requests also have no side effects.');

// The list shows only confirmed dispatch status, without exposing invoice contents.
foreach (array('draft','scheduled','issued','sending','failed','sent') as $state) {
    $options[strik_invoice_key($o['id'])]=array('state'=>$state,'logisticsEnabled'=>true);
    $before=$options;
    $list=strik_sinterklaas_b2b_get(new EntryRequest(null));
    check($list['orders'][0]['invoiceViaApp'] && $list['orders'][0]['appInvoiceState']===$state && $options===$before, 'Read-only list includes actual invoice state.');
}
$options[strik_invoice_key($o['id'])]=array('state'=>'issued','mode'=>'print','snapshot'=>array());
$list=strik_sinterklaas_b2b_get(new EntryRequest(null));
check(!$list['orders'][0]['invoiceViaApp'] && !isset($list['orders'][0]['appInvoiceState']), 'Handing over a printed invoice does not mark the order for email.');
$options=array();reset_mails();submit_quote(quote_fixture());
check($mail_calls[0]['subject']==='VOORBEELD & CO - offerteaanvraag', 'New folder quote subject uses normal capitalization.');
$options=array();reset_mails();$saved=b2b_save(array_merge(final_fixture('entry-subject'),array('status'=>'akkoord')));$saved=mail_final($saved);
check(count($mail_calls)===2, 'New final order sends one internal and one explicitly requested customer mail in the mock.');
check($mail_calls[0]['subject']==='VOORBEELD & CO - definitief', 'Internal subject starts with the company and a concise status.');
check($mail_calls[1]['subject']==='DEFINITIEVE BESTELBEVESTIGING SINTERKLAAS - VOORBEELD & CO - 2026-12-18', 'Customer confirmation subject is unchanged.');
echo "PASS read-only entry aid, saved prices, totals, uncertainty and mail subject capitalization\n";
