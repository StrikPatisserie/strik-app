<?php
// Add only the internal crate sheet to Strik's existing, authenticated mail relay.
// All other requests keep the original behaviour and idempotency checks.
add_filter('rest_request_before_callbacks', function ($response, $handler, $request) {
    if ($response !== null || $request->get_method() !== 'POST' ||
        $request->get_route() !== '/strik/v1/wedding-appointments/mail') return $response;
    $in = $request->get_json_params();
    if (!isset($in['oliebollenPdf'])) return $response;
    if (!current_user_can('manage_options')) return new WP_Error('forbidden', 'Geen toegang.', array('status'=>403));
    $pdf = $in['oliebollenPdf'];
    $subject = $in['subject'] ?? '';
    if (($in['template'] ?? '') !== 'INTERNAL_CONFIRMATION' || ($in['email'] ?? '') !== 'info@strik-patisserie.nl' ||
        !is_string($subject) || !preg_match('/^(?:\[TEST\] )?Oliebollen klaarzetten per winkel · (28|29|30|31) december 2026(?: · Oudjaarsdag)?$/uD', $subject, $day) ||
        !is_string($pdf) || strlen($pdf) > 2500000) {
        return new WP_Error('invalid_crate_job', 'Controleer de krattenlijst.', array('status'=>400));
    }
    $bytes = base64_decode($pdf, true);
    if (!$bytes || substr($bytes, 0, 5) !== '%PDF-' || substr(rtrim($bytes), -5) !== '%%EOF') {
        return new WP_Error('invalid_crate_pdf', 'Ongeldige PDF.', array('status'=>400));
    }
    $dir = trailingslashit(get_temp_dir()) . 'strik-' . wp_generate_uuid4();
    $file = $dir . '/' . (strpos($subject, '[TEST]') === 0 ? 'TEST-' : '') . 'Krattenlijst-' . $day[1] . '-12-2026.pdf';
    if (!wp_mkdir_p($dir)) return new WP_Error('crate_temp', 'Tijdelijke opslag niet beschikbaar.', array('status'=>503));
    register_shutdown_function(function () use ($dir, $file) {
        if (is_file($file)) @unlink($file);
        @rmdir($dir);
    });
    if (file_put_contents($file, $bytes) !== strlen($bytes)) {
        return new WP_Error('crate_write', 'Bijlage opslaan mislukt.', array('status'=>503));
    }
    add_filter('wp_mail', function ($mail) use ($file, $subject) {
        if ($mail['subject'] === $subject && (array) $mail['to'] === array('info@strik-patisserie.nl')) {
            $mail['attachments'] = array($file);
        }
        return $mail;
    }, 99);
    add_filter('rest_request_after_callbacks', function ($result, $handler, $req) use ($request, $file) {
        if ($req === $request && $result instanceof WP_REST_Response && $result->get_status() === 200) {
            $data = $result->get_data();
            if (!empty($data['sent'])) $result->set_data(array_merge($data, array('cratePdf'=>basename($file))));
        }
        return $result;
    }, 10, 3);
    return $response;
}, 10, 3);
