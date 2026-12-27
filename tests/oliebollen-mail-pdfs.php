<?php
// Standalone check for the WordPress attachment filter. Never connects to a mail server.
$filters = array();
function add_filter($name, $callback) { global $filters; $filters[$name] = $callback; }
function current_user_can($permission) { return $permission === 'manage_options'; }
function get_temp_dir() { return __DIR__; }
function trailingslashit($dir) { return rtrim($dir, '/') . '/'; }
function wp_generate_uuid4() { return bin2hex(random_bytes(16)); }
function wp_mkdir_p($dir) { return mkdir($dir); }
class WP_Error { public function __construct(public $code) {} }
class WP_REST_Response {
    public $data = array('sent'=>true);
    function get_status() { return 200; }
    function get_data() { return $this->data; }
    function set_data($data) { $this->data = $data; }
}
class MailRequest {
    public function __construct(public $input) {}
    function get_method() { return 'POST'; }
    function get_route() { return '/strik/v1/wedding-appointments/mail'; }
    function get_json_params() { return $this->input; }
}
function check_mail($ok, $what) { if (!$ok) throw new Exception($what); }
require __DIR__ . '/../app/wordpress-snippets/strik-oliebollen-pdf.php';
$prepare = $filters['rest_request_before_callbacks'];
$job = array('template'=>'INTERNAL_CONFIRMATION', 'email'=>'info@strik-patisserie.nl',
    'subject'=>'Oliebollen klaarzetten per winkel · 28 december 2026',
    'oliebollenPdf'=>base64_encode("%PDF-1.7\nsummary\n%%EOF"),
    'verdeelvellenPdf'=>base64_encode("%PDF-1.7\nsheets\n%%EOF"));
foreach (array(array('verdeelvellenPdf'=>'bad'), array('oliebollenPdf'=>null),
    array('verdeelvellenPdf'=>null), array('email'=>'other@example.test'),
    array('template'=>'CUSTOMER_REMINDER'), array('subject'=>'Other')) as $bad) {
    check_mail($prepare(null, null, new MailRequest($bad + $job)) instanceof WP_Error, 'invalid mail');
    check_mail(!isset($filters['wp_mail']), 'no partial attachment');
}
check_mail($prepare(null, null, new MailRequest(array())) === null && !isset($filters['wp_mail']), 'unrelated message');
foreach (array('live','test','legacy') as $case) {
    $payload = $job;
    $prefix = $case === 'test' ? 'TEST-' : '';
    if ($prefix) $payload['subject'] = '[TEST] ' . $job['subject'];
    if ($case === 'legacy') unset($payload['verdeelvellenPdf']);
    $req = new MailRequest($payload);
    check_mail($prepare(null, null, $req) === null,'valid request');
    $mail = array('subject'=>$payload['subject'], 'to'=>$job['email']);
    $other = array('to'=>'other@example.test') + $mail;
    check_mail($filters['wp_mail']($other) === $other, 'unrelated recipient');
    $files = $filters['wp_mail']($mail)['attachments'];
    $confirmed = $filters['rest_request_after_callbacks'](new WP_REST_Response(), null, $req)->get_data();
    $expected = array('cratePdf'=>array('Krattenlijst','oliebollenPdf'));
    if ($case !== 'legacy') $expected['verdeelvellenPdf'] = array('Verdeelvellen','verdeelvellenPdf');
    check_mail(count($files) === count($expected), 'attachment count');
    foreach ($expected as $key => list($name, $field)) {
        $path = array_shift($files);
        check_mail(basename($path) === $prefix . $name . '-28-12-2026.pdf', 'attachment name');
        check_mail(basename($path) === $confirmed[$key], 'confirmed attachment');
        check_mail(file_get_contents($path) === base64_decode($job[$field]), 'unchanged content');
        register_shutdown_function(function () use ($path) {
            clearstatcache();
            check_mail(!file_exists($path) && !is_dir(dirname($path)), 'temporary files cleaned up');
        });
    }
}
echo "Evening PDFs OK\n";
