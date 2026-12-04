<?php
// In-memory WordPress + captured wp_mail only. No external invoices or email.
require __DIR__ . '/business-quotes.php';
$options = array(); reset_mails(); $wpdb->available = true; $fail_option_key = ''; $mail_after_send = null;
$clock = strik_invoice_date('2027-12-06');
function invoice_order($id = 'invoice-test', $change = array()) {
    global $options;
    $o = strik_sinterklaas_sanitize_b2b_order(array_merge(array('id'=>$id,'year'=>'2027','season'=>'kerst','department'=>'bakkerij','customerName'=>'Voorbeeld BV','contactName'=>'Eva & Co','customerEmail'=>'contact@example.invalid','status'=>'akkoord','paymentMethod'=>'invoice','orderText'=>'25 × Kerststol · € 10,00 p.s. ex btw','deliveryDate'=>'2027-12-07','deliveryWindowType'=>'date','deliveryMethod'=>'Bezorgen','deliveryAddress'=>"Voorbeeldweg 10\n6500 AA Nijmegen",'totalExVat'=>'247.50','invoiceInfo'=>'ALLEEN INTERN: PO vereist','importantNotes'=>'NIET NAAR KLANT'),$change));
    $options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][strik_sinterklaas_order_key($id)]=$o;
    $options['strik_holiday_seasons']['kerst:2027']=array('state'=>'active','config'=>array('business'=>true));
    return $o;
}
function invoice_draft() {
    return array('name'=>'Voorbeeld BV','address'=>"Voorbeeldweg 10\n6500 AA Nijmegen",'email'=>'invoice@example.invalid','cc'=>'contact@example.invalid','reference'=>'PO-123','referenceRequired'=>true,'rows'=>array(
      array('description'=>'Kerststol met logo en cadeaupapier','quantity'=>25,'unit'=>'10.0000','vat'=>9),
      array('description'=>'Bezorging','quantity'=>1,'unit'=>'10.00','vat'=>9),
      array('description'=>'Afgesproken korting','quantity'=>1,'unit'=>'-12.50','vat'=>9)));
}
function inv($action,$order,$extra=array(),$date=null) {
    global $clock;
    return strik_invoice_process(array_merge(array('action'=>$action,'id'=>$order['id'],'sourceHash'=>strik_invoice_order_hash($order),'draft'=>invoice_draft()),$extra),$date?:$clock);
}
$o=invoice_order(); $valid=strik_invoice_validate(invoice_draft(),$o);
check(!is_wp_error($valid)&&$valid['net']===24750&&$valid['tax']===2228&&$valid['gross']===26978,'Net, discount, shipping and VAT reconcile to cents.');
$d=invoice_draft();$d['rows'][]=null;check(is_wp_error(strik_invoice_validate($d,$o)),'Malformed row rejected.');
$d=invoice_draft();$d['rows'][0]['unit']='';check(is_wp_error(strik_invoice_validate($d,$o)),'Unknown price is not free.');
$d=invoice_draft();$d['reference']='';check(is_wp_error(strik_invoice_validate($d,$o)),'Required PO blocks.');
$d=invoice_draft();$d['email']="a@example.com\r\nBcc: other@example.com";check(is_wp_error(strik_invoice_validate($d,$o)),'Header injection rejected.');
$d=invoice_draft();$d['rows'][0]['quantity']=26;check(is_wp_error(strik_invoice_validate($d,$o)),'Agreed amount must match.');
foreach(array(array('year'=>'2026'),array('status'=>'aanvraag'),array('paidInStore'=>true),array('fromWebshop'=>true),array('paymentMethod'=>'store'),array('deliveryWindowType'=>'week'),array('deliveryAddress'=>''),array('cancelled'=>true)) as $change) check(strik_invoice_eligible(array_merge($o,$change))!=='','Ineligible orders excluded.');
check(strik_invoice_due_date('2027-12-06')==='2027-12-24','Fourteen working days exclude weekends.');
check(strik_invoice_due_date('2027-12-24')==='2028-01-13','Christmas/New Year and weekends excluded across years.');
check(strik_invoice_due_date('2027-03-25')==='2027-04-16','Good Friday and Easter Monday excluded.');
$preview=inv('preview',$o);
check(!is_wp_error($preview)&&count($mail_calls)===0&&get_option('strik_b2b_invoice_sequence_2027',0)===0,'Preview allocates nothing and sends nothing.');
check(has($preview['html'],'bezorgen wij')&&has($preview['html'],'Eva &amp; Co')&&!has($preview['html'],'ALLEEN INTERN')&&!has($preview['html'],'NIET NAAR KLANT'),'Customer email is escaped and only contains customer information.');
$pick=$preview['snapshot'];$pick['deliveryMethod']='Afhalen';check(has(strik_invoice_html($pick),'ligt je bestelling'),'Pickup wording is different from delivery.');
if(getenv('STRIK_INVOICE_PREVIEW_DIR')) {file_put_contents(getenv('STRIK_INVOICE_PREVIEW_DIR').'/snapshot.json',wp_json_encode($preview['snapshot']));file_put_contents(getenv('STRIK_INVOICE_PREVIEW_DIR').'/mail.html', $preview['html']);}
check(!is_wp_error(inv('schedule',$o)),'Schedule succeeds after validation.');
check(inv('get',$o)['state']==='scheduled','Schedule persisted.');
check(!is_wp_error(inv('pause',$o))&&is_wp_error(inv('issue',$o)),'Paused orders cannot issue.');
inv('schedule',$o);check(is_wp_error(inv('issue',$o,array(),strik_invoice_date('2027-12-05'))),'Not before day prior.');
check(is_wp_error(inv('schedule',$o,array(),strik_invoice_date('2027-12-07'))),'Missed day not backdated.');
check(inv('due',$o)['ids']===array($o['id']),'Only approved, current, due order selected.');
$o2=invoice_order('not-approved');check(in_array($o2['id'],inv('due',$o)['attention'],true),'Missing review appears in attention.');
$key=strik_sinterklaas_order_key($o['id']);$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][$key]['packed']=true;
check(in_array($o['id'],inv('due',$o)['ids'],true),'Packing status cannot invalidate invoice.');
$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][$key]['totalExVat']='249.00';
check(is_wp_error(inv('issue',$o))&&inv('get',$o)['changed'],'Commercial edit invalidates approval.');
$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][$key]=$o;
$issued=inv('issue',$o);check(!is_wp_error($issued)&&$issued['snapshot']['number']==='B2B-2027-00001','Invoice number allocated once.');
check(inv('issue',$o)['snapshot']===$issued['snapshot'],'Retry keeps immutable snapshot.');
check(is_wp_error(inv('schedule',$o))&&is_wp_error(inv('pause',$o)),'Issued invoice cannot be overwritten.');
check(is_wp_error(inv('send',$o,array('number'=>'wrong','pdf'=>'')))&&count($mail_calls)===0,'Number mismatch never sends.');
$pdf=base64_encode("%PDF-1.7\nFake PDF only in mock tests\n%%EOF");
$send=array('number'=>$issued['snapshot']['number'],'pdf'=>$pdf);
$sent=inv('send',$o,$send);check(!is_wp_error($sent)&&$sent['state']==='sent'&&count($mail_calls)===1,'One mail sent.');
check($mail_calls[0]['to']==='invoice@example.invalid'&&in_array('Cc: facturen@strik-banket.nl, contact@example.invalid',$mail_calls[0]['headers'],true),'Invoice recipient, accounting copy and contact copy correct.');
check($mail_calls[0]['attachment_content']===array(base64_decode($pdf))&&!file_exists($mail_calls[0]['attachments'][0]),'Exact PDF attached and temporary file removed.');
check(inv('download',$o)['base64']===$pdf,'Original PDF archived privately.');
inv('send',$o,$send);inv('issue',$o);check(count($mail_calls)===1,'Retries cannot duplicate successful invoice.');
$alias=$o;$alias['id']=strtoupper($o['id']);check(inv('get',$alias)['state']==='sent','Order ID case cannot create duplicate invoice.');
// Mail/storage errors retain identity and prevent uncertain duplicate sends.
$failure=invoice_order('mail-failure');inv('schedule',$failure);$issued=inv('issue',$failure);$send=array('number'=>$issued['snapshot']['number'],'pdf'=>$pdf);
reset_mails(array(false));check(inv('send',$failure,$send)['state']==='failed','Transport false is retryable.');
check(inv('issue',$failure)['snapshot']===$issued['snapshot'],'Retry uses same number and amounts.');
check(inv('send',$failure,$send)['state']==='sent'&&count($mail_calls)===2,'Retry after definite failure sends once successfully.');
$uncertain=invoice_order('uncertain');inv('schedule',$uncertain);$issued=inv('issue',$uncertain);$send=array('number'=>$issued['snapshot']['number'],'pdf'=>$pdf);
reset_mails();$mail_after_send=function()use($uncertain){global $fail_option_key;$fail_option_key=strik_invoice_key($uncertain['id']);};
check(is_wp_error(inv('send',$uncertain,$send)),'Post-mail storage failure is uncertain.');$mail_after_send=null;$fail_option_key='';
check(inv('get',$uncertain)['state']==='sending'&&is_wp_error(inv('send',$uncertain,$send))&&count($mail_calls)===1,'Uncertain result never auto-resends.');
$blocked=invoice_order('storage-fail');$fail_option_key=strik_invoice_key($blocked['id']);reset_mails();check(is_wp_error(inv('schedule',$blocked))&&count($mail_calls)===0,'No schedule or send without storage.');$fail_option_key='';
$wpdb->available=false;check(is_wp_error(inv('issue',$blocked))&&count($mail_calls)===0,'Concurrent lock failure blocks.');$wpdb->available=true;
echo "PASS invoices: eligibility, totals, VAT, due dates, PO, previews, scheduling, immutable identity, PDFs, mail copies, concurrency and safe retries. No real emails sent.\n";
