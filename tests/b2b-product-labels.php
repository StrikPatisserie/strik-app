<?php
require __DIR__.'/b2b-entry-help.php';
foreach(json_decode(file_get_contents(__DIR__.'/fixtures/b2b-product-labels.json'),true) as $case) {
 check(strik_business_product_label($case[0])===$case[1], 'PHP selected variant: '.$case[0]);
 check(strik_business_product_label($case[1])===$case[1], 'Repeated formatting preserves selected variant.');
}
$description='Amandelletter & gevulde staven · Gevulde speculaasstaaf';
$o=entry_fixture(array('letterLines'=>array(),'orderText'=>"PRODUCTEN EN PRIJS\n11 × ".$description.' · € 7,29 p.s. ex btw · € 80,19','totalExVat'=>'80.19','packaging'=>'','logo'=>'','deliveryMethod'=>'Afhalen · Lent'));
$before=$o; $canonical=strik_business_b2b_entry_rows($o)['rows']; $fingerprint=strik_business_b2b_mail_content($o); reset_mails();
$e=strik_business_b2b_entry_help($o)['entry'];
check(count($e['rows'])===1 && $e['rows'][0]['description']==='Gevulde speculaasstaaf' && $e['rows'][0]['article']==='90217', 'Entry aid names only selected product and retains its exact Bake-it article.');
check($e['rows'][0]['quantity']===11 && $e['rows'][0]['unit']===729 && $e['rows'][0]['total']===8019 && $e['total']===8019, 'Saved quantities and prices stay exact.');
check($canonical[0]['description']===$description, 'Canonical row remains available to pricing and change detection.');
foreach(array(true,false) as $internal) {
 $html=strik_business_b2b_confirmation_html($o,$internal);
 check(has($html,'Gevulde speculaasstaaf')&&!has($html,'Amandelletter &amp; gevulde staven'), 'Mail shows the selected product without other options.');
}
$html=strik_business_quote_details_html("GEKOZEN SINTERKLAASPRODUCTEN\n11 × ".$description."\n€ 80,19 totaal");
check(has($html,'Gevulde speculaasstaaf')&&!has($html,'Amandelletter &amp; gevulde staven'), 'Quote renderer uses the same clear product name.');
check($o===$before && strik_business_b2b_mail_content($o)===$fingerprint && count($mail_calls)===0, 'Display formatting never changes saved orders, mail versions or sends mail.');
echo "PASS selected labels across mail and entry aid, unchanged canonical rows, prices and no side effects\n";
