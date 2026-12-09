<?php
require __DIR__.'/business-invoices.php';
$options=array();reset_mails();$wpdb->available=true;$fail_option_key='';$mail_after_send=null;
$date=strik_invoice_date('2026-12-09');
function correction_fixture($id,$parts) {
    global $options;
    $gross=0;$rows=array();foreach($parts as $part){$gross+=$part[0]*$part[1];$rows[]=array('description'=>'Cadeaubon € '.$part[1]/100,'quantity'=>$part[0],'unit'=>number_format($part[1]/100,2,'.',''),'vat'=>0);}
    $o=invoice_order($id,array('year'=>'2026','deliveryDate'=>'2026-12-02','productionDone'=>true,'delivered'=>true,'totalExVat'=>number_format($gross/100,2,'.','')));
    $draft=invoice_draft();$draft['cc']='';$draft['rows']=$rows;$billing=strik_invoice_validate($draft,$o);
    $s=strik_invoice_snapshot($o,$billing,'2026-12-09','TEST-'.$id);$s['manual']=true;
    $record=array('snapshot'=>$s,'draft'=>$draft,'sourceHash'=>strik_invoice_order_hash($o),'state'=>'sent','sentAt'=>'2026-12-09T12:00:00Z','mode'=>'manual');
    $options[strik_invoice_key($id)]=$record;
    $options[strik_invoice_key($id).'_pdf']=array('base64'=>base64_encode('%PDF-original-'.$id."\n%%EOF"));
    return $o;
}
function correct($action,$ids,$extra=array()) {global $date;return strik_invoice_vat_correction_process(array_merge(array('action'=>$action,'ids'=>$ids),$extra),$date);}
$a=correction_fixture('voucher-a',array(array(15,1000)));$b=correction_fixture('voucher-b',array(array(11,1500),array(4,500)));$ids=array($a['id'],$b['id']);
$originalA=$options[strik_invoice_key($a['id'])];$originalPdf=inv('download',$a);
$r=correct('review',$ids);
check(!is_wp_error($r)&&count($mail_calls)===0,'Correction review sends nothing.');
check($r['items'][0]['snapshot']['billing']['net']===13761&&$r['items'][0]['snapshot']['billing']['tax']===1239&&$r['items'][0]['snapshot']['billing']['gross']===15000,'150 remains 150 including 12.39 VAT.');
$s=$r['items'][1]['snapshot'];
check($s['billing']['net']===16972&&$s['billing']['tax']===1528&&$s['billing']['gross']===18500,'185 remains 185 including 15.28 VAT.');
check(array_sum(array_column($s['billing']['rows'],'net'))===16972&&array_sum(array_column($s['billing']['rows'],'gross'))===18500,'Line allocation reconciles to exact gross and net totals.');
check($s['billing']['rows'][0]['unitGross']===150000&&$s['billing']['rows'][1]['unitGross']===50000,'Original voucher face values stay unchanged.');
check(is_wp_error(correct('prepare',$ids,array('confirmed'=>true,'reviewToken'=>'stale'))),'Stale approval is rejected.');
check(is_wp_error(correct('prepare',$ids,array('confirmed'=>true,'reviewToken'=>$r['reviewToken'],'pdfs'=>array()))),'Missing PDFs are rejected.');
$pdf=base64_encode("%PDF-corrected\n%%EOF");$confirm=array('confirmed'=>true,'reviewToken'=>$r['reviewToken'],'pdfs'=>array($a['id']=>$pdf,$b['id']=>$pdf));
check(correct('prepare',$ids,$confirm)['state']==='issued'&&count($mail_calls)===0,'Preparation archives corrected PDFs without sending.');
$sent=correct('send',$ids);
check(!is_wp_error($sent)&&$sent['state']==='sent'&&count($mail_calls)===1,'One correction mail contains both corrected invoices.');
check($mail_calls[0]['to']==='invoice@example.invalid'&&in_array('Cc: facturen@strik-banket.nl',$mail_calls[0]['headers'],true)&&count($mail_calls[0]['attachments'])===2,'Only original customer and accounting receive both PDFs.');
check(has($mail_calls[0]['body'],'Sorry')&&has($mail_calls[0]['body'],'vervangen')&&has($mail_calls[0]['body'],'€ 150,00')&&has($mail_calls[0]['body'],'€ 185,00'),'Apology explains replacement and unchanged amounts.');
check($options[strik_invoice_key($a['id'])]===$originalA,'Original invoice record remains byte-for-byte unchanged.');
check(inv('download',$a,array('original'=>true))===$originalPdf&&inv('download',$a)['base64']===$pdf,'Original PDF retained; default download serves correction.');
$context=inv('get',$a);
check(!$context['changed']&&$context['snapshot']['corrected']&&$context['agreedNet']===13761,'Context shows correction with matching B2B net amount.');
$stored=$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][strik_sinterklaas_order_key($a['id'])];
check($stored['productionDone']&&$stored['delivered']&&$stored['totalExVat']==='137.61','Made/collected status preserved and net corrected.');
correct('send',$ids);correct('prepare',$ids,$confirm);check(count($mail_calls)===1,'Repeated correction commands never resend accepted mail.');
check(is_wp_error(correct('review',array($a['id']))),'Already corrected invoice cannot enter another batch.');
// Abort after preparation if commercial details changed.
$c=correction_fixture('voucher-stale',array(array(1,1000)));$cr=correct('review',array($c['id']));correct('prepare',array($c['id']),array('confirmed'=>true,'reviewToken'=>$cr['reviewToken'],'pdfs'=>array($c['id']=>$pdf)));
$options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][strik_sinterklaas_order_key($c['id'])]['totalExVat']='11.00';
check(is_wp_error(correct('send',array($c['id'])))&&count($mail_calls)===1,'Intervening commercial change blocks sending.');
// An uncertain transport receipt cannot cause another send.
$u=correction_fixture('voucher-unknown',array(array(1,1000)));$ur=correct('review',array($u['id']));correct('prepare',array($u['id']),array('confirmed'=>true,'reviewToken'=>$ur['reviewToken'],'pdfs'=>array($u['id']=>$pdf)));
$unknownKey='strik_invoice_vat_correction_'.hash('sha256',$u['id']);
$mail_after_send=function()use($unknownKey){global $fail_option_key;$fail_option_key=$unknownKey;};
check(is_wp_error(correct('send',array($u['id']))),'Uncertain receipt reports uncertainty.');$mail_after_send=null;$fail_option_key='';
check(correct('get',array($u['id']))['state']==='sending'&&is_wp_error(correct('send',array($u['id'])))&&count($mail_calls)===2,'Uncertain correction does not resend.');
echo "PASS VAT corrections: exact inclusive totals, immutable originals, reviewed recipients, two PDFs, no extra notifications, stale protection and idempotent mail. No real emails sent.\n";
