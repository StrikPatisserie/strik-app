<?php
require __DIR__.'/business-invoices.php';
$parent = invoice_order('one-delivery-two-invoices',array('totalExVat'=>'1669.13'));
$d = invoice_draft();
$d['rows'] = array(
    array('description'=>'Doosje', 'quantity'=>200, 'unit'=>'8.30','vat'=>9),
    array('description'=>'Bezorging', 'quantity'=>1, 'unit'=>'9.13','vat'=>9)
);
$setup = array('draft'=>$d,'allocation'=>array(40,0),'references'=>array('PO-B','PO-A'));
foreach (array(array('allocation'=>array(201,0)),array('allocation'=>array(0,0)),array('references'=>array('PO','PO'))) as $bad)
    check(is_wp_error(inv('create-split',$parent,array_merge($setup,$bad))),'Reject inconsistent split before persisting.');
$created=inv('create-split',$parent,$setup);
check(!is_wp_error($created) && array_column($created['parts'],'net')===array(33200,133713),'Both split net amounts match.');
check(is_wp_error(inv('issue-print',$parent)) && is_wp_error(inv('review-now',$parent)) && is_wp_error(inv('schedule',$parent)), 'No full invoice after creating a split.');
check(!is_wp_error(inv('undo-split',$parent)), 'Can undo an unissued split.');
inv('create-split',$parent,$setup); reset_mails();
$numbers=array();
foreach (array(1=>36188,2=>145747) as $part=>$gross) {
    $ctx=inv('get',$parent,array('part'=>$part)); $input=array('part'=>$part,'sourceHash'=>$ctx['sourceHash']);
    $review=inv('review-now',$parent,$input);
    check($review['snapshot']['billing']['gross']===$gross && $review['snapshot']['billing']['reference']===$setup['references'][$part-1], 'Reviewed amount, shipping and reference per part.');
    $input+=array('reviewToken'=>$review['reviewToken'],'confirmed'=>true,'notPreviouslyInvoiced'=>true);
    $issued=inv('issue-now',$parent,$input);
    check(!is_wp_error($issued) && is_wp_error(inv('undo-split',$parent)),'Cannot change split after numbering.');
    $numbers[]=$issued['snapshot']['number'];
    $send=array_merge($input,array('number'=>$issued['snapshot']['number'],'reviewToken'=>$issued['reviewToken'],'pdf'=>$pdf));
    check(inv('send-now',$parent,$send)['state']==='sent','Part accepted by simulated mailer.');
    inv('send-now',$parent,$send);
    check(inv('download',$parent,array('part'=>$part))['number']===$numbers[$part-1],'Part archive available.');
    check(inv('get',$parent)['state']===($part===1?'draft':'sent'),'Parent only sent once both parts accepted.');
}
check($numbers[0]!==$numbers[1] && count($mail_calls)===2,'Two unique invoice numbers and exactly two emails on retry.');
check($options[STRIK_SINTERKLAAS_B2B_OPTION_NAME][strik_sinterklaas_order_key($parent['id'])]===$parent,'Original order untouched.');
echo "Split invoice tests passed.\n";
