<?php
// Temporary PDFs for the authenticated internal evening mail only.
add_filter('rest_request_before_callbacks', function ($response, $handler, $request) {
    if ($response !== null || $request->get_method() !== 'POST' ||
        $request->get_route() !== '/strik/v1/wedding-appointments/mail') return $response;
    $in = $request->get_json_params();
    if (!is_array($in) || (!array_key_exists('oliebollenPdf', $in) && !array_key_exists('verdeelvellenPdf', $in))) return $response;
    if (!current_user_can('manage_options')) return new WP_Error('forbidden', 'Geen toegang.', array('status'=>403));
    $subject = $in['subject'] ?? '';
    if (($in['template'] ?? '') !== 'INTERNAL_CONFIRMATION' || ($in['email'] ?? '') !== 'info@strik-patisserie.nl' ||
        !is_string($subject) || !preg_match('/^(?:\[TEST\] )?Oliebollen klaarzetten per winkel · (28|29|30|31) december 2026(?: · Oudjaarsdag)?$/uD', $subject, $day)) {
        return new WP_Error('invalid_crate_job', 'Controleer de krattenlijst.', array('status'=>400));
    }
    // Older, already saved jobs only have the crate overview.
    $parts = array('cratePdf'=>array('Krattenlijst', $in['oliebollenPdf'] ?? null));
    if (array_key_exists('verdeelvellenPdf', $in)) $parts['verdeelvellenPdf'] = array('Verdeelvellen', $in['verdeelvellenPdf']);
    $dir = trailingslashit(get_temp_dir()) . 'strik-' . wp_generate_uuid4();
    $prefix = $dir . '/' . (strpos($subject, '[TEST]') === 0 ? 'TEST-' : '');
    $files = $contents = array();
    foreach ($parts as $key => list($name, $pdf)) {
        $bytes = is_string($pdf) && strlen($pdf) <= 2500000 ? base64_decode($pdf, true) : false;
        if (!$bytes || substr($bytes, 0, 5) !== '%PDF-' || substr(rtrim($bytes), -5) !== '%%EOF') {
            return new WP_Error('invalid_crate_pdf', 'Ongeldige PDF.', array('status'=>400));
        }
        $files[$key] = $prefix . $name . '-' . $day[1] . '-12-2026.pdf';
        $contents[$key] = $bytes;
    }
    if (!wp_mkdir_p($dir)) return new WP_Error('crate_temp', 'Tijdelijke opslag niet beschikbaar.', array('status'=>503));
    register_shutdown_function(function () use ($dir, $files) {
        foreach ($files as $file) if (is_file($file)) @unlink($file);
        @rmdir($dir);
    });
    foreach ($files as $key => $file) {
        if (file_put_contents($file, $contents[$key]) !== strlen($contents[$key])) {
            return new WP_Error('crate_write', 'Bijlage opslaan mislukt.', array('status'=>503));
        }
    }
    add_filter('wp_mail', function ($mail) use ($files, $subject) {
        if ($mail['subject'] === $subject && (array) $mail['to'] === array('info@strik-patisserie.nl')) {
            $mail['attachments'] = array_values($files);
        }
        return $mail;
    }, 99);
    add_filter('rest_request_after_callbacks', function ($result, $handler, $req) use ($request, $files) {
        if ($req === $request && $result instanceof WP_REST_Response && $result->get_status() === 200) {
            $data = $result->get_data();
            if (!empty($data['sent'])) $result->set_data(array_merge($data, array_map('basename', $files)));
        }
        return $result;
    }, 10, 3);
    return $response;
}, 10, 3);
