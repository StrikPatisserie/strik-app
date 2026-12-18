<?php
/**
 * Strik app - Sinterklaas API
 *
 * Plaats deze snippet in WordPress via Code Snippets.
 *
 * De app gebruikt:
 * GET    /wp-json/strik/v1/sinterklaas-letter-orders?key=...&year=2026
 * POST   /wp-json/strik/v1/sinterklaas-letter-orders?key=...
 * PATCH  /wp-json/strik/v1/sinterklaas-letter-orders?key=...&id=...
 * DELETE /wp-json/strik/v1/sinterklaas-letter-orders?key=...&id=...
 *
 * GET    /wp-json/strik/v1/sinterklaas-b2b-orders?key=...&year=2026
 * POST   /wp-json/strik/v1/sinterklaas-b2b-orders?key=...
 * PATCH  /wp-json/strik/v1/sinterklaas-b2b-orders?key=...&id=...
 * DELETE /wp-json/strik/v1/sinterklaas-b2b-orders?key=...&id=...
 */

if (!defined('STRIK_SINTERKLAAS_API_KEY')) {
    define('STRIK_SINTERKLAAS_API_KEY', 'schoonmaak-ijs-strik');
}

if (!defined('STRIK_SINTERKLAAS_LETTERS_OPTION_NAME')) {
    define('STRIK_SINTERKLAAS_LETTERS_OPTION_NAME', 'strik_sinterklaas_letter_orders');
}

if (!defined('STRIK_SINTERKLAAS_B2B_OPTION_NAME')) {
    define('STRIK_SINTERKLAAS_B2B_OPTION_NAME', 'strik_sinterklaas_b2b_orders');
}

if (!defined('STRIK_SINTERKLAAS_MAILING_OPTION_NAME')) {
    define('STRIK_SINTERKLAAS_MAILING_OPTION_NAME', 'strik_sinterklaas_mailing_campaigns');
}

if (!defined('STRIK_SINTERKLAAS_MAIL_TEMPLATE_VERSION')) {
    define('STRIK_SINTERKLAAS_MAIL_TEMPLATE_VERSION', 'strik-html-v4');
}

if (!defined('STRIK_SINTERKLAAS_RECIPIENT')) {
    define('STRIK_SINTERKLAAS_RECIPIENT', 'info@strik-patisserie.nl');
}

if (!defined('STRIK_SINTERKLAAS_MAX_ORDERS')) {
    define('STRIK_SINTERKLAAS_MAX_ORDERS', 2500);
}

if (!function_exists('strik_sinterklaas_permission')) {
function strik_sinterklaas_permission($request) {
    return hash_equals(STRIK_SINTERKLAAS_API_KEY, (string) $request->get_param('key'))
        ? true
        : new WP_Error('strik_sinterklaas_forbidden', 'Geen toegang tot Sinterklaas bestellingen.', array('status' => 403));
}
}

if (!function_exists('strik_sinterklaas_text')) {
function strik_sinterklaas_text($value, $max_length = 240) {
    $value = trim((string) $value);
    if (strlen($value) > $max_length) {
        $value = substr($value, 0, $max_length);
    }

    return sanitize_text_field($value);
}
}

if (!function_exists('strik_sinterklaas_textarea')) {
function strik_sinterklaas_textarea($value, $max_length = 8000) {
    $value = trim((string) $value);
    if (strlen($value) > $max_length) {
        $value = substr($value, 0, $max_length);
    }

    return sanitize_textarea_field($value);
}
}

if (!function_exists('strik_sinterklaas_bool')) {
function strik_sinterklaas_bool($value) {
    if (is_bool($value)) return $value;

    $normalized = strtolower(trim((string) $value));
    return in_array($normalized, array('1', 'true', 'ja', 'yes', 'x', '✓', 'klaar'), true);
}
}

if (!function_exists('strik_sinterklaas_date')) {
function strik_sinterklaas_date($value) {
    $value = strik_sinterklaas_text($value, 40);
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) ? $value : '';
}
}

if (!function_exists('strik_sinterklaas_year')) {
function strik_sinterklaas_year($value, $fallback_date = '') {
    $year = preg_replace('/[^0-9]/', '', (string) $value);
    if (strlen($year) === 4) return $year;

    $fallback_date = strik_sinterklaas_date($fallback_date);
    if ($fallback_date !== '') return substr($fallback_date, 0, 4);

    return wp_date('Y');
}
}

if (!function_exists('strik_sinterklaas_email')) {
function strik_sinterklaas_email($value) {
    $email = sanitize_email((string) $value);
    return is_email($email) ? $email : '';
}
}

if (!function_exists('strik_sinterklaas_get_orders')) {
function strik_sinterklaas_get_orders($option_name) {
    $orders = get_option($option_name, array());
    return is_array($orders) ? $orders : array();
}
}

if (!function_exists('strik_sinterklaas_save_orders')) {
function strik_sinterklaas_save_orders($option_name, $orders) {
    uasort($orders, function ($a, $b) {
        $a_date = isset($a['deliveryDate']) ? $a['deliveryDate'] : (isset($a['pickupDate']) ? $a['pickupDate'] : '');
        $b_date = isset($b['deliveryDate']) ? $b['deliveryDate'] : (isset($b['pickupDate']) ? $b['pickupDate'] : '');
        $date_compare = strcmp($a_date, $b_date);
        if ($date_compare) return $date_compare;

        return strcmp(
            isset($a['customerName']) ? $a['customerName'] : '',
            isset($b['customerName']) ? $b['customerName'] : ''
        );
    });

    // Preserve all years. Completed editions also receive an immutable app archive.
    update_option($option_name, $orders, false);
}
}

if (!function_exists('strik_sinterklaas_letter_paid_amount')) {
function strik_sinterklaas_letter_paid_amount($order) {
    if (!is_array($order)) return 0;
    if (isset($order['paidAmountCents'])) return absint($order['paidAmountCents']);
    return !empty($order['paid']) && isset($order['totalCents']) ? absint($order['totalCents']) : 0;
}
}

if (!function_exists('strik_sinterklaas_request_id')) {
function strik_sinterklaas_request_id($request) {
    $id = strik_sinterklaas_text($request->get_param('id'), 120);
    if ($id !== '') return $id;

    $params = $request->get_json_params();
    return is_array($params) && isset($params['id'])
        ? strik_sinterklaas_text($params['id'], 120)
        : '';
}
}

if (!function_exists('strik_sinterklaas_order_key')) {
function strik_sinterklaas_order_key($id) {
    return sanitize_key(strtolower((string) $id));
}
}

if (!function_exists('strik_sinterklaas_create_id')) {
function strik_sinterklaas_create_id($prefix, $customer_name = '') {
    $name = sanitize_key(substr(strtolower($customer_name), 0, 24));
    return sanitize_key($prefix . '-' . wp_date('ymd-His') . '-' . ($name !== '' ? $name : wp_generate_password(6, false)));
}
}

if (!function_exists('strik_sinterklaas_normalize_letter_order_number')) {
function strik_sinterklaas_normalize_letter_order_number($code) {
    $code = strtoupper(strik_sinterklaas_text($code, 80));

    if (!preg_match('/^CL([0-9]{2})-([0-9]+)$/', $code, $matches)) {
        return '';
    }

    return 'CL' . $matches[1] . '-' . str_pad((string) absint($matches[2]), 3, '0', STR_PAD_LEFT);
}
}

if (!function_exists('strik_sinterklaas_letter_order_year')) {
function strik_sinterklaas_letter_order_year($order) {
    $pickup_date = is_array($order) && isset($order['pickupDate']) ? $order['pickupDate'] : '';
    $year = is_array($order) && isset($order['year']) ? $order['year'] : '';

    return strik_sinterklaas_year($year, $pickup_date);
}
}

if (!function_exists('strik_sinterklaas_next_letter_order_number')) {
function strik_sinterklaas_next_letter_order_number($orders, $year) {
    $suffix = substr((string) $year, -2);
    $highest = 0;

    foreach ($orders as $order) {
        if (!is_array($order) || empty($order['code'])) continue;

        $code = strik_sinterklaas_normalize_letter_order_number($order['code']);
        if ($code === '') continue;

        if (preg_match('/^CL' . preg_quote($suffix, '/') . '-([0-9]+)$/', $code, $matches)) {
            $highest = max($highest, absint($matches[1]));
        }
    }

    return 'CL' . $suffix . '-' . str_pad((string) ($highest + 1), 3, '0', STR_PAD_LEFT);
}
}

if (!function_exists('strik_sinterklaas_assign_letter_order_number')) {
function strik_sinterklaas_assign_letter_order_number($order, $orders) {
    if (!is_array($order)) return $order;

    $normalized_code = strik_sinterklaas_normalize_letter_order_number(
        isset($order['code']) ? $order['code'] : ''
    );

    if ($normalized_code !== '') {
        $order['code'] = $normalized_code;
        return $order;
    }

    $year = strik_sinterklaas_letter_order_year($order);
    $order['year'] = $year;
    $order['code'] = strik_sinterklaas_next_letter_order_number($orders, $year);

    return $order;
}
}

if (!function_exists('strik_sinterklaas_ensure_letter_order_numbers')) {
function strik_sinterklaas_ensure_letter_order_numbers($orders) {
    $changed = false;

    foreach ($orders as $key => $order) {
        if (!is_array($order)) continue;

        $next_order = strik_sinterklaas_assign_letter_order_number($order, $orders);
        $old_code = isset($order['code']) ? (string) $order['code'] : '';
        $new_code = isset($next_order['code']) ? (string) $next_order['code'] : '';
        $old_year = isset($order['year']) ? (string) $order['year'] : '';
        $new_year = isset($next_order['year']) ? (string) $next_order['year'] : '';

        if ($old_code !== $new_code || $old_year !== $new_year) {
            $orders[$key] = $next_order;
            $changed = true;
        }
    }

    if ($changed) {
        strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME, $orders);
    }

    return $orders;
}
}

if (!function_exists('strik_sinterklaas_ensure_letter_payment_amounts')) {
function strik_sinterklaas_ensure_letter_payment_amounts($orders) {
    $changed = false;

    foreach ($orders as $key => $order) {
        if (!is_array($order)) continue;

        $total_cents = isset($order['totalCents']) ? absint($order['totalCents']) : 0;
        $paid_amount_cents = strik_sinterklaas_letter_paid_amount($order);
        $fully_paid = $total_cents > 0 && $paid_amount_cents >= $total_cents;

        if (!isset($order['paidAmountCents']) || absint($order['paidAmountCents']) !== $paid_amount_cents || !isset($order['paid']) || !empty($order['paid']) !== $fully_paid) {
            $order['paidAmountCents'] = $paid_amount_cents;
            $order['paid'] = $fully_paid;
            $orders[$key] = $order;
            $changed = true;
        }
    }

    if ($changed) {
        strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME, $orders);
    }

    return $orders;
}
}

if (!function_exists('strik_sinterklaas_sanitize_letter_lines')) {
function strik_sinterklaas_sanitize_letter_lines($lines) {
    if (!is_array($lines)) return array();

    $clean = array();
    foreach (array_slice($lines, 0, 120) as $index => $line) {
        if (!is_array($line)) continue;

        $quantity = isset($line['quantity']) ? absint($line['quantity']) : 0;
        if ($quantity < 1) continue;

        $letter = isset($line['letter']) ? strtoupper(strik_sinterklaas_text($line['letter'], 12)) : '';
        if ($letter === '') continue;

        $clean[] = array(
            'id' => isset($line['id']) ? strik_sinterklaas_text($line['id'], 80) : 'line-' . ($index + 1),
            'letter' => $letter,
            'chocolate' => isset($line['chocolate']) ? strik_sinterklaas_text($line['chocolate'], 40) : 'melk',
            'size' => isset($line['size']) ? strik_sinterklaas_text($line['size'], 40) : 'groot',
            'style' => isset($line['style']) ? strik_sinterklaas_text($line['style'], 40) : 'spuit',
            'quantity' => $quantity,
            'logo' => !empty($line['logo']),
            'notes' => isset($line['notes']) ? strik_sinterklaas_text($line['notes'], 300) : '',
            'specialRequests' => isset($line['specialRequests']) && is_array($line['specialRequests'])
                ? array_values(array_intersect(array('glutenvrij', 'notenvrij', 'vegan', 'lactosevrij'), $line['specialRequests']))
                : array(),
        );
    }

    return $clean;
}
}

// Serialize read/modify/write of the shared letter option, including reminders.
function strik_sinterklaas_letters_locked($callback) {
    global $wpdb;
    $lock = 'strik_letters_' . md5($wpdb->prefix);
    if ((string) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock)) !== '1') return new WP_Error('letters_busy', 'De letterbestellingen worden al bijgewerkt. Probeer opnieuw.', array('status'=>409));
    try { return call_user_func($callback); }
    finally { $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock)); }
}

// Store-letter delivery uses the same inclusive postcode tariff as B2B.
// Keep the table in parity with app/lib/businessDeliveryPricing.ts (tested).
function strik_sinterklaas_letter_delivery_rate($postcode) {
    $prefix = (int) substr($postcode, 0, 4);
    $rates = array(array(6511,6514,995),array(6516,6542,995),array(6601,6605,1495),array(6561,6562,1695),array(6641,6642,1195),array(6573,6573,1195),array(6571,6572,1195),array(6581,6581,695),array(6582,6582,1000),array(6663,6663,1200),array(6515,6515,1695),array(6543,6560,1395),array(6563,6564,1395),array(6574,6574,1195),array(6584,6585,1195));
    foreach ($rates as $rate) if ($prefix >= $rate[0] && $prefix <= $rate[1]) return $rate[2];
    return 1000;
}
function strik_sinterklaas_letter_product_price($lines) {
    $total = 0;
    foreach ($lines as $line) $total += $line['quantity'] * (($line['size'] === 'klein' ? 895 : 1395) + (!empty($line['logo']) ? 50 : 0));
    return $total;
}
function strik_sinterklaas_prepare_letter_delivery($input, $existing) {
    $delivery = isset($input['delivery']) ? $input['delivery'] : null;
    if ($delivery !== null && !is_array($delivery)) return new WP_Error('invalid_delivery', 'Controleer de bezorggegevens.', array('status'=>400));
    if ($delivery === null && empty($existing['delivery'])) return $input;
    $lines = strik_sinterklaas_sanitize_letter_lines(isset($input['lines']) ? $input['lines'] : array());
    $count = array_sum(array_column($lines, 'quantity'));
    $wrap = 25;
    if (!empty($existing['giftWrap']) && !empty($existing['lines'])) {
        $old_count = array_sum(array_column($existing['lines'], 'quantity'));
        $old_fee = isset($existing['delivery']['feeCents']) ? (int) $existing['delivery']['feeCents'] : 0;
        $old_wrap = $old_count > 0 ? ((int) $existing['totalCents'] - $old_fee - strik_sinterklaas_letter_product_price($existing['lines'])) / $old_count : 0;
        if ($old_wrap == 100 || $old_wrap == 25) $wrap = (int) $old_wrap;
    }
    $subtotal = strik_sinterklaas_letter_product_price($lines) + (!empty($input['giftWrap']) ? $wrap * $count : 0);
    $input['delivery'] = null;
    $input['totalCents'] = $subtotal;
    if ($delivery === null) return $input;
    if ($subtotal < 5000) return new WP_Error('delivery_minimum', 'Bezorgen kan vanaf € 50,00 bestelwaarde, exclusief bezorgkosten.', array('status'=>400));
    $address = strik_sinterklaas_text(isset($delivery['address']) ? $delivery['address'] : '', 240);
    $city = strik_sinterklaas_text(isset($delivery['city']) ? $delivery['city'] : '', 120);
    $postcode = strtoupper(preg_replace('/\s+/', '', isset($delivery['postcode']) ? (string) $delivery['postcode'] : ''));
    if (strlen($address) < 4 || !preg_match('/\d/', $address) || strlen($city) < 2 || !preg_match('/^[1-9][0-9]{3}[A-Z]{2}$/', $postcode)) return new WP_Error('delivery_address', 'Vul straat, huisnummer, volledige postcode en plaats in.', array('status'=>400));
    if (empty($input['pickupDate']) || !strik_sinterklaas_date($input['pickupDate']) || empty($input['phone'])) return new WP_Error('delivery_contact', 'Vul een bezorgdatum en telefoonnummer in.', array('status'=>400));
    $fee = strik_sinterklaas_letter_delivery_rate($postcode);
    $input['delivery'] = array('address'=>$address, 'postcode'=>substr($postcode,0,4).' '.substr($postcode,4), 'city'=>$city, 'feeCents'=>$fee);
    $input['totalCents'] = $subtotal + $fee;
    return $input;
}
function strik_sinterklaas_letter_delivery_address($order) {
    $delivery = $order['delivery'];
    return $delivery['address'] . ', ' . $delivery['postcode'] . ' ' . $delivery['city'];
}

if (!function_exists('strik_sinterklaas_sanitize_letter_order')) {
function strik_sinterklaas_sanitize_letter_order($order, $existing = array()) {
    if (!is_array($order)) return null;

    $customer_name = isset($order['customerName']) ? strik_sinterklaas_text($order['customerName'], 180) : '';
    $pickup_date = isset($order['pickupDate']) ? strik_sinterklaas_date($order['pickupDate']) : '';
    $lines = isset($order['lines']) ? strik_sinterklaas_sanitize_letter_lines($order['lines']) : array();

    if ($customer_name === '' || empty($lines)) return null;

    $id = isset($order['id']) ? strik_sinterklaas_text($order['id'], 120) : '';
    if ($id === '') {
        $id = strik_sinterklaas_create_id('letter', $customer_name);
    }

    $now = wp_date(DATE_ATOM);

    $source = isset($order['source']) ? strik_sinterklaas_text($order['source'], 40) : 'winkel';
    $source = $source === 'online' ? 'online' : 'winkel';
    $total_cents = isset($order['totalCents']) ? absint($order['totalCents']) : 0;
    $existing_paid_amount_cents = strik_sinterklaas_letter_paid_amount($existing);
    if (array_key_exists('paidAmountCents', $order)) {
        $submitted_paid_amount_cents = min(absint($order['paidAmountCents']), $total_cents);
    } elseif ($existing_paid_amount_cents === 0 && !empty($order['paid'])) {
        $submitted_paid_amount_cents = $total_cents;
    } else {
        $submitted_paid_amount_cents = $existing_paid_amount_cents;
    }
    $paid_amount_cents = max($existing_paid_amount_cents, $submitted_paid_amount_cents);
    $fully_paid = $total_cents > 0 && $paid_amount_cents >= $total_cents;
    $paid_at = $paid_amount_cents > 0
        ? (isset($order['paidAt']) && $order['paidAt'] !== '' ? strik_sinterklaas_text($order['paidAt'], 80) : $now)
        : '';

    return array(
        'id' => $id,
        'year' => strik_sinterklaas_year(isset($order['year']) ? $order['year'] : '', $pickup_date),
        'code' => isset($order['code']) ? strik_sinterklaas_text($order['code'], 80) : strtoupper(substr($id, 0, 10)),
        'customerName' => $customer_name,
        'customerEmail' => isset($order['customerEmail']) ? strik_sinterklaas_email($order['customerEmail']) : '',
        'phone' => isset($order['phone']) ? strik_sinterklaas_text($order['phone'], 80) : '',
        'shop' => isset($order['shop']) ? strik_sinterklaas_text($order['shop'], 120) : '',
        'pickupDate' => $pickup_date,
        'delivery' => isset($order['delivery']) && is_array($order['delivery']) ? $order['delivery'] : null,
        'pickupLocation' => isset($order['pickupLocation']) ? strik_sinterklaas_text($order['pickupLocation'], 120) : '',
        'source' => $source,
        'sourceKey' => isset($order['sourceKey']) ? strik_sinterklaas_text($order['sourceKey'], 180) : '',
        'sourceImportedAt' => isset($order['sourceImportedAt']) ? strik_sinterklaas_text($order['sourceImportedAt'], 80) : '',
        'sourceBatch' => isset($order['sourceBatch']) ? strik_sinterklaas_text($order['sourceBatch'], 180) : '',
        'status' => isset($order['status']) ? strik_sinterklaas_text($order['status'], 60) : 'besteld',
        'notes' => isset($order['notes']) ? strik_sinterklaas_textarea($order['notes'], 1800) : '',
        'lines' => $lines,
        'sendCustomerEmail' => !empty($order['sendCustomerEmail']),
        'giftWrap' => !empty($order['giftWrap']),
        'paid' => $fully_paid,
        'paidAmountCents' => $paid_amount_cents,
        'paidAt' => $paid_at,
        'totalCents' => $total_cents,
        'productionDone' => !empty($order['productionDone']),
        'productionDoneAt' => isset($order['productionDoneAt']) ? strik_sinterklaas_text($order['productionDoneAt'], 80) : '',
        'productionDoneBy' => isset($order['productionDoneBy']) ? strik_sinterklaas_text($order['productionDoneBy'], 120) : '',
        'pickedUp' => !empty($order['pickedUp']),
        'pickedUpAt' => isset($order['pickedUpAt']) ? strik_sinterklaas_text($order['pickedUpAt'], 80) : '',
        'bakeryEmailSentAt' => isset($order['bakeryEmailSentAt']) ? strik_sinterklaas_text($order['bakeryEmailSentAt'], 80) : '',
        'bakeryEmailError' => isset($order['bakeryEmailError']) ? strik_sinterklaas_text($order['bakeryEmailError'], 240) : '',
        'customerConfirmationSentAt' => isset($order['customerConfirmationSentAt']) ? strik_sinterklaas_text($order['customerConfirmationSentAt'], 80) : '',
        'customerConfirmationError' => isset($order['customerConfirmationError']) ? strik_sinterklaas_text($order['customerConfirmationError'], 240) : '',
        'customerReminderSentForDate' => isset($order['customerReminderSentForDate']) ? strik_sinterklaas_date($order['customerReminderSentForDate']) : '',
        'customerReminderError' => isset($order['customerReminderError']) ? strik_sinterklaas_text($order['customerReminderError'], 240) : '',
        'createdAt' => isset($existing['createdAt']) ? $existing['createdAt'] : $now,
        'updatedAt' => $now,
    );
}
}

if (!function_exists('strik_sinterklaas_letter_summary_lines')) {
function strik_sinterklaas_letter_summary_lines($order) {
    $lines = array();
    foreach ($order['lines'] as $line) {
        $lines[] = sprintf(
            '- %sx %s %s %s %s%s',
            $line['quantity'],
            strtoupper($line['letter']),
            $line['size'],
            $line['style'],
            $line['chocolate'],
            !empty($line['logo']) ? ' met logo' : ''
        );

        if (!empty($line['notes'])) {
            $lines[] = '  Opmerking: ' . $line['notes'];
        }
        if (!empty($line['specialRequests'])) {
            $lines[] = '  Speciaal: ' . implode(', ', $line['specialRequests']);
        }
    }

    return $lines;
}
}

if (!function_exists('strik_sinterklaas_create_letter_mail_body')) {
function strik_sinterklaas_create_letter_mail_body($order, $for_customer = false) {
    $lines = array(
        $for_customer ? 'Bedankt voor uw chocoladeletter bestelling bij Strik Patisserie.' : 'Nieuwe chocoladeletter bestelling.',
        '',
        'Klant: ' . $order['customerName'],
        'Ordernummer: ' . $order['code'],
        (!empty($order['delivery']) ? 'BEZORGEN 10:00–14:00 uur: ' : 'Ophaaldatum: ') . ($order['pickupDate'] ?: '-'),
        !empty($order['delivery']) ? 'Bezorgadres: ' . strik_sinterklaas_letter_delivery_address($order) : 'Ophaallocatie: ' . ($order['pickupLocation'] ?: $order['shop'] ?: '-'),
        'Telefoon: ' . ($order['phone'] ?: '-'),
        'E-mail: ' . ($order['customerEmail'] ?: '-'),
        '',
        'Bestelling:',
    );

    $lines = array_merge($lines, strik_sinterklaas_letter_summary_lines($order));

    if (!empty($order['notes'])) {
        $lines[] = '';
        $lines[] = 'Opmerking:';
        $lines[] = $order['notes'];
    }

    if (!empty($order['giftWrap'])) $lines[] = 'Alles in cadeaupapier';
    if (!empty($order['totalCents'])) {
        $lines[] = 'Prijs: € ' . number_format($order['totalCents'] / 100, 2, ',', '.');
        $paid_amount_cents = strik_sinterklaas_letter_paid_amount($order);
        $open_amount_cents = max(0, absint($order['totalCents']) - $paid_amount_cents);
        if ($paid_amount_cents > 0) $lines[] = 'Betaald: € ' . number_format($paid_amount_cents / 100, 2, ',', '.');
        if ($open_amount_cents > 0) $lines[] = 'Nog open: € ' . number_format($open_amount_cents / 100, 2, ',', '.');
    }

    if ($for_customer) {
        $lines[] = '';
        $lines[] = !empty($order['delivery']) ? 'Wij bezorgen tussen 10:00 en 14:00 uur op het opgegeven adres.' : 'Neem dit ordernummer mee bij het ophalen. Dan vinden we uw bestelling sneller.';
        $lines[] = '';
        $lines[] = 'We nemen contact op als er iets onduidelijk is. Deze bevestiging is automatisch verstuurd.';
    } else {
        $lines[] = '';
        $lines[] = 'Automatisch verstuurd vanuit de Strik Team app.';
    }

    return implode("\n", $lines);
}
}

if (!function_exists('strik_sinterklaas_letter_mail_html')) {
function strik_sinterklaas_letter_mail_html($order, $reminder = false, $updated = false, $internal = false) {
    $delivery = !empty($order['delivery']);
    $name = esc_html($order['customerName']);
    $code = esc_html($order['code']);
    $date = !empty($order['pickupDate']) ? esc_html(date('d-m-Y', strtotime($order['pickupDate']))) : '-';
    $shops = array(
        'Ziekerstraat' => 'Strik Centrum · Ziekerstraat 124',
        'Heyendaal' => 'Strik Brakkenstein · Heyendaalseweg 217',
        'Daalseweg' => 'Strik Nijmegen-Oost · Daalseweg 254',
        'Lent' => 'Strik Lent · Oranje Marieplein 11',
    );
    $shop_key = !empty($order['pickupLocation']) ? $order['pickupLocation'] : $order['shop'];
    $shop = esc_html(isset($shops[$shop_key]) ? $shops[$shop_key] : $shop_key);
    $title = $reminder ? 'Morgen is het zover!' : ($updated ? 'Uw bestelling is aangepast' : 'Uw chocoladeletters zijn besteld!');
    $intro = $reminder
        ? 'Morgen liggen uw chocoladeletters voor u klaar. We zien u graag in de winkel!'
        : ($updated ? 'Hieronder vindt u de nieuwste gegevens van uw chocoladeletterbestelling.' : 'Wat leuk dat u chocoladeletters bij Strik heeft besteld. Wij maken ze met zorg voor u klaar.');
    if ($delivery && $reminder) $intro = 'Morgen bezorgen wij uw chocoladeletters tussen 10:00 en 14:00 uur op onderstaand adres.';
    if ($internal) $title = $updated ? 'Gewijzigde winkelbestelling' : 'Nieuwe winkelbestelling';
    if ($delivery) $title = 'BEZORGEN · ' . $title;
    $items = '';
    $has_special_request = false;
    foreach ($order['lines'] as $line) {
        $description = strtoupper($line['letter']) . ' · ' . $line['chocolate'] . ' · ' . $line['style'] . ' · ' . $line['size'];
        if (!empty($line['logo'])) $description .= ' · met logo';
        if (!empty($line['specialRequests'])) {
            $description .= ' · ' . implode(', ', $line['specialRequests']);
            $has_special_request = true;
        }
        $line_notes = $internal && !empty($line['notes'])
            ? '<div style="margin-top:5px;font-size:13px;line-height:1.5;color:#536b57;">Opmerking: ' . nl2br(esc_html($line['notes'])) . '</div>'
            : '';
        $items .= '<tr><td style="padding:9px 0;border-bottom:1px solid #edf0e9;font-size:14px;color:#293c2e;"><strong>' . absint($line['quantity']) . '×</strong> ' . esc_html($description) . $line_notes . '</td></tr>';
    }
    $wrap = !empty($order['giftWrap']) ? '<p style="margin:12px 0 0;font-size:14px;color:#536b57;">🎁 Alles feestelijk ingepakt in cadeaupapier.</p>' : '';
    $allergen_note = $has_special_request ? '<p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#755b4f;">Let op: chocoladeletters kunnen altijd sporen van allergenen bevatten. Bij een ernstige allergie raden we consumptie af.</p>' : '';
    $price = !empty($order['totalCents']) ? '<p style="margin:12px 0 0;font-size:16px;color:#263b2b;"><strong>Totaal: € ' . esc_html(number_format($order['totalCents'] / 100, 2, ',', '.')) . '</strong></p>' : '';
    $paid_amount_cents = strik_sinterklaas_letter_paid_amount($order);
    $open_amount_cents = max(0, (isset($order['totalCents']) ? absint($order['totalCents']) : 0) - $paid_amount_cents);
    if ($paid_amount_cents > 0 && $open_amount_cents > 0) {
        $payment = 'Er is al € ' . number_format($paid_amount_cents / 100, 2, ',', '.') . ' betaald. Nog open bij afhalen: € ' . number_format($open_amount_cents / 100, 2, ',', '.') . '.';
    } elseif ($paid_amount_cents > 0) {
        $payment = 'Deze bestelling is volledig afgerekend.';
    } else {
        $payment = 'U betaalt bij het afhalen in de winkel.';
    }
    if ($delivery && $open_amount_cents > 0) $payment = 'Nog te betalen: € ' . number_format($open_amount_cents / 100, 2, ',', '.') . '. Regel de betaling vóór bezorging met de winkel.';
    if ($delivery) $price .= '<p style="margin:6px 0;font-size:14px;">Inclusief bezorgkosten: € ' . esc_html(number_format($order['delivery']['feeCents'] / 100, 2, ',', '.')) . '</p>';
    $heading = $reminder ? ($delivery ? 'Bezorgherinnering' : 'Ophaalherinnering') : ($updated ? 'Gewijzigde bestelling' : 'Bestelbevestiging');
    if ($internal) $heading = $updated ? 'Gewijzigde interne bestelkopie' : 'Interne bestelkopie';
    $greeting = $internal
        ? '<p style="margin:0 0 18px;font-size:16px;line-height:1.55;"><strong>Klant:</strong> ' . $name . '</p>'
        : '<p style="margin:0 0 14px;font-size:16px;line-height:1.55;">Beste ' . $name . ',</p><p style="margin:0 0 22px;font-size:16px;line-height:1.55;">' . esc_html($intro) . '</p>';
    $contacts = '';
    $notes = '';
    if ($internal) {
        $phone = !empty($order['phone']) ? esc_html($order['phone']) : 'Niet opgegeven';
        $email = !empty($order['customerEmail'])
            ? '<a href="' . esc_attr('mailto:' . $order['customerEmail']) . '" style="color:#244b37;">' . esc_html($order['customerEmail']) . '</a>'
            : 'Niet opgegeven';
        $contacts = '<p style="margin:12px 0 7px;font-size:15px;"><strong>Telefoon:</strong> ' . $phone . '</p><p style="margin:0;font-size:15px;"><strong>E-mail:</strong> ' . $email . '</p>';
        if (!empty($order['notes'])) $notes = '<h2 style="margin:20px 0 7px;font-size:17px;">Opmerkingen</h2><p style="margin:0;font-size:14px;line-height:1.55;">' . nl2br(esc_html($order['notes'])) . '</p>';
    }
    $payment_html = $internal
        ? '<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#536b57;"><strong>Betaald:</strong> € ' . esc_html(number_format($paid_amount_cents / 100, 2, ',', '.')) . '<br><strong>Nog open:</strong> € ' . esc_html(number_format($open_amount_cents / 100, 2, ',', '.')) . '</p>'
        : '<p style="margin:20px 0 0;font-size:14px;line-height:1.5;color:#536b57;">' . esc_html($payment) . ($delivery ? ' Uw ordernummer: <strong>' : ' Neem bij het afhalen gerust dit ordernummer mee: <strong>') . $code . '</strong>.</p>';
    $closing = $internal
        ? 'Automatische interne back-up · aangenomen in de winkel.<br>De bestelling staat ook in de Strik Team app.'
        : 'Vragen of verhinderd? Neem dan even contact met ons op.<br><strong>Tot snel bij Strik!</strong>';
    $origin_badge = $internal
        ? '<p style="display:inline-block;margin:16px 0 0;padding:7px 10px;background:#e8cf90;border-radius:6px;color:#244b37;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">Winkelbestelling · interne back-up</p>'
        : '';
    $origin_band = $internal
        ? '<tr><td style="padding:12px 28px;background:#faf3df;border-left:5px solid #e8cf90;font-size:13px;font-weight:700;color:#244b37;">Chocoladeletters · aangenomen in de winkel</td></tr>'
        : '';

    return '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#edf4ec;font-family:Arial,Helvetica,sans-serif;color:#263b2b;">'
        . '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:580px;margin:0 auto;border-collapse:collapse;"><tr><td style="padding:25px 28px;background:#244b37;color:#fff;border-radius:16px 16px 0 0;">'
        . '<div style="font-size:12px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:#e8cf90;">Strik Patisserie</div>' . $origin_badge . '<h1 style="margin:14px 0 0;font-size:27px;line-height:1.2;color:#fff;">' . esc_html($title) . '</h1></td></tr>'
        . $origin_band
        . '<tr><td style="padding:25px 28px;background:#fffdf8;border-radius:0 0 16px 16px;">'
        . $greeting
        . '<div style="padding:18px;background:#f1f7ef;border-radius:12px;"><p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#547762;">' . esc_html($heading) . ' · ' . $code . '</p>'
        . ($delivery ? '<p style="margin:0 0 7px;font-size:18px;"><strong>BEZORGEN: ' . $date . ' · 10:00–14:00 uur</strong></p><p style="margin:0;font-size:15px;"><strong>Bezorgadres:</strong> ' . esc_html(strik_sinterklaas_letter_delivery_address($order)) . '</p>' : '<p style="margin:0 0 7px;font-size:16px;"><strong>Afhalen:</strong> ' . $date . '</p><p style="margin:0;font-size:15px;"><strong>Winkel:</strong> ' . $shop . '</p>') . $contacts . '</div>'
        . '<h2 style="margin:22px 0 7px;font-size:17px;">' . ($internal ? 'Bestelling' : 'Uw bestelling') . '</h2><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">' . $items . '</table>'
        . $notes . $wrap . $allergen_note . $price . $payment_html
        . '<p style="margin:24px 0 0;font-size:14px;line-height:1.5;">' . $closing . '</p>'
        . '</td></tr><tr><td style="padding:16px;text-align:center;font-size:12px;color:#65806a;">Met liefde gemaakt door Strik Patisserie</td></tr></table></body></html>';
}
}

if (!function_exists('strik_sinterklaas_letter_customer_mail_html')) {
function strik_sinterklaas_letter_customer_mail_html($order, $reminder = false, $updated = false) {
    return strik_sinterklaas_letter_mail_html($order, $reminder, $updated);
}
}

if (!function_exists('strik_sinterklaas_letter_internal_details')) {
function strik_sinterklaas_letter_internal_details($order) {
    $details = array();
    foreach (array('customerName', 'customerEmail', 'phone', 'pickupDate', 'pickupLocation', 'shop', 'notes', 'totalCents', 'giftWrap', 'delivery') as $field) {
        $details[$field] = isset($order[$field]) ? $order[$field] : '';
    }
    $details['lines'] = array_map(function ($line) {
        unset($line['id']);
        return $line;
    }, isset($order['lines']) && is_array($order['lines']) ? $order['lines'] : array());
    return $details;
}
}

if (!function_exists('strik_sinterklaas_send_letter_emails')) {
function strik_sinterklaas_send_letter_emails($order, $existing = array(), $internal_changed = false) {
    if (!empty($order['source']) && $order['source'] === 'online') {
        return $order;
    }

    $headers = array(
        'Content-Type: text/html; charset=UTF-8',
        'From: Strik Patisserie <info@strik-patisserie.nl>',
        'Reply-To: info@strik-patisserie.nl',
    );

    if ((empty($order['bakeryEmailSentAt']) && empty($existing['bakeryEmailSentAt'])) || $internal_changed) {
        $internal_updated = !empty($existing['bakeryEmailSentAt']);
        $order['bakeryEmailSentAt'] = '';
        $sent = wp_mail(
            STRIK_SINTERKLAAS_RECIPIENT,
            (!empty($order['delivery']) ? 'BEZORGEN · ' : '') . ($internal_updated ? 'Gewijzigde winkelbestelling chocoladeletters ' : 'Winkelbestelling chocoladeletters ') . $order['code'] . ' - ' . $order['customerName'] . ' - ' . ($order['pickupDate'] ?: 'geen datum'),
            strik_sinterklaas_letter_mail_html($order, false, $internal_updated, true),
            $headers
        );

        if ($sent) {
            $order['bakeryEmailSentAt'] = wp_date(DATE_ATOM);
            $order['bakeryEmailError'] = '';
        } else {
            $order['bakeryEmailError'] = 'Mail naar bakkerij niet verstuurd.';
        }
    }

    if (
        !empty($order['sendCustomerEmail'])
        && $order['customerEmail'] !== ''
        && empty($order['customerConfirmationSentAt'])
    ) {
        $updated = !empty($existing['customerConfirmationSentAt']);
        $customer_headers = array(
            'Content-Type: text/html; charset=UTF-8',
            'From: Strik Patisserie <info@strik-patisserie.nl>',
            'Reply-To: info@strik-patisserie.nl',
        );
        $sent_customer = wp_mail(
            $order['customerEmail'],
            ($updated ? 'Uw chocoladeletterbestelling is aangepast: ' : 'Bevestiging chocoladeletter bestelling ') . $order['code'] . ' - Strik Patisserie',
            strik_sinterklaas_letter_customer_mail_html($order, false, $updated),
            $customer_headers
        );

        if ($sent_customer) {
            $order['customerConfirmationSentAt'] = wp_date(DATE_ATOM);
            $order['customerConfirmationError'] = '';
        } else {
            $order['customerConfirmationError'] = 'Bevestiging naar klant niet verstuurd.';
        }
    }

    return $order;
}
}

function strik_sinterklaas_delivery_digest_orders($orders, $tomorrow) {
    $result = array();
    foreach ($orders as $order) {
        if (!is_array($order) || !strik_holiday_order_open($order,'letters') || empty($order['delivery']) || (isset($order['source']) && $order['source'] !== 'winkel')) continue;
        if (!isset($order['pickupDate']) || $order['pickupDate'] !== $tomorrow || !empty($order['pickedUp']) || (isset($order['status']) && in_array($order['status'], array('opgehaald', 'geannuleerd'), true))) continue;
        $result[$order['id']] = $order;
    }
    ksort($result);
    return $result;
}
function strik_sinterklaas_delivery_digest_html($orders, $tomorrow) {
    $html = '<!doctype html><html lang="nl"><meta charset="utf-8"><body style="font-family:Arial,sans-serif;color:#244b37;background:#f3f7f0;padding:24px;"><div style="max-width:650px;margin:auto;background:white;padding:24px;"><h1>Let op: morgen chocoladeletters bezorgen</h1><p><strong>' . esc_html(date('d-m-Y', strtotime($tomorrow))) . ' · altijd 10:00–14:00 uur</strong></p><p>Houd deze bestellingen apart voor bezorging. Controleer ook logo’s, cadeaupapier en betaling.</p>';
    foreach ($orders as $order) {
        $open = max(0, $order['totalCents'] - strik_sinterklaas_letter_paid_amount($order));
        $html .= '<section style="border:2px solid #477e9a;padding:16px;margin:18px 0;"><h2>' . esc_html($order['code'] . ' · ' . $order['customerName']) . '</h2><p><strong>BEZORGEN · 10:00–14:00 uur</strong><br>' . esc_html(strik_sinterklaas_letter_delivery_address($order)) . '<br>Telefoon: ' . esc_html($order['phone']) . '<br>Winkel: ' . esc_html($order['shop']) . '</p><p>' . nl2br(esc_html(implode("\n", strik_sinterklaas_letter_summary_lines($order)))) . '</p>';
        if (!empty($order['giftWrap'])) $html .= '<p><strong>Alles in cadeaupapier.</strong></p>';
        if (!empty($order['notes'])) $html .= '<p>Opmerking: ' . nl2br(esc_html($order['notes'])) . '</p>';
        $html .= '<p>' . ($open > 0 ? '<strong>Nog € ' . esc_html(number_format($open / 100, 2, ',', '.')) . ' afrekenen vóór bezorging.</strong>' : 'Volledig betaald.') . '</p></section>';
    }
    return $html . '<p>De actuele bestellingen en verdeellijsten staan in de <a href="https://app.strik-patisserie.nl/sinterklaas/letters/winkel">Strik Team app</a>.</p></div></body></html>';
}
function strik_sinterklaas_send_delivery_digest($orders, $tomorrow) {
    $deliveries = strik_sinterklaas_delivery_digest_orders($orders, $tomorrow);
    if (empty($deliveries)) return array('orders'=>0, 'state'=>'empty');
    $html = strik_sinterklaas_delivery_digest_html($deliveries, $tomorrow);
    $receipt_key = 'strik_letter_delivery_' . hash('sha256', $tomorrow . '|' . $html);
    global $wpdb;
    $lock = 'strik_letter_delivery_' . md5($wpdb->prefix);
    if ((string) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $lock)) !== '1') return array('orders'=>count($deliveries), 'state'=>'busy');
    try {
        $receipt = get_option($receipt_key, array());
        if (!empty($receipt['state']) && in_array($receipt['state'], array('sent', 'sending'), true)) return array('orders'=>count($deliveries), 'state'=>$receipt['state'] === 'sent' ? 'already-sent' : 'uncertain');
        // Persist the intent before sending. An interrupted/ambiguous send is
        // held for checking instead of blindly sending the same overview twice.
        $receipt = array('state'=>'sending', 'date'=>$tomorrow, 'at'=>wp_date(DATE_ATOM));
        update_option($receipt_key, $receipt, false);
        if (get_option($receipt_key) !== $receipt) return array('orders'=>count($deliveries), 'state'=>'storage-failed');
        try {
            $ok = wp_mail('info@strik-patisserie.nl', 'Let op: morgen chocoladeletters bezorgen · ' . date('d-m-Y', strtotime($tomorrow)) . ' · ' . count($deliveries) . ' bestelling(en)', $html, array('Content-Type: text/html; charset=UTF-8', 'From: Strik Patisserie <info@strik-patisserie.nl>', 'Reply-To: info@strik-patisserie.nl'));
        } catch (Throwable $error) {
            return array('orders'=>count($deliveries), 'state'=>'uncertain');
        }
        $receipt['state'] = $ok ? 'sent' : 'failed';
        update_option($receipt_key, $receipt, false);
        return array('orders'=>count($deliveries), 'state'=>get_option($receipt_key) === $receipt ? $receipt['state'] : 'uncertain');
    } finally {
        $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $lock));
    }
}

if (!function_exists('strik_sinterklaas_send_letter_reminders')) {
function strik_sinterklaas_send_letter_reminders($request) {
    return strik_sinterklaas_letters_locked(function () use ($request) { return strik_sinterklaas_send_letter_reminders_unlocked($request); });
}
function strik_sinterklaas_send_letter_reminders_unlocked($request) {
    $tomorrow = (new DateTimeImmutable('now', new DateTimeZone('Europe/Amsterdam')))->modify('+1 day')->format('Y-m-d');
    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME);
    $sent = 0;
    $failed = 0;

    foreach ($orders as $key => $order) {
        if (!is_array($order)) continue;
        if (!strik_holiday_order_open($order, 'letters')) continue;
        if (isset($order['source']) && $order['source'] !== 'winkel') continue;
        if (empty($order['sendCustomerEmail']) || empty($order['customerEmail']) || !is_email($order['customerEmail'])) continue;
        if (!isset($order['pickupDate']) || $order['pickupDate'] !== $tomorrow) continue;
        if (!empty($order['pickedUp']) || (isset($order['status']) && in_array($order['status'], array('opgehaald', 'geannuleerd'), true))) continue;
        if (isset($order['customerReminderSentForDate']) && $order['customerReminderSentForDate'] === $tomorrow) continue;

        $ok = wp_mail(
            $order['customerEmail'],
            !empty($order['delivery']) ? 'Morgen bezorgen wij uw chocoladeletters · 10:00–14:00 - Strik Patisserie' : 'Morgen liggen uw chocoladeletters klaar - Strik Patisserie',
            strik_sinterklaas_letter_customer_mail_html($order, true),
            array(
                'Content-Type: text/html; charset=UTF-8',
                'From: Strik Patisserie <info@strik-patisserie.nl>',
                'Reply-To: info@strik-patisserie.nl',
            )
        );
        if ($ok) {
            $order['customerReminderSentForDate'] = $tomorrow;
            $order['customerReminderError'] = '';
            $sent++;
        } else {
            $order['customerReminderError'] = 'WordPress kon de e-mail niet versturen.';
            $failed++;
        }
        $orders[$key] = $order;
        strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME, $orders);
    }

    $delivery_result = strik_sinterklaas_send_delivery_digest($orders, $tomorrow);
    return rest_ensure_response(array('date' => $tomorrow, 'sent' => $sent, 'failed' => $failed, 'delivery' => $delivery_result));
}
}

if (!function_exists('strik_sinterklaas_sanitize_b2b_order')) {
function strik_sinterklaas_sanitize_b2b_letter_lines($lines) {
    if (!is_array($lines) || count($lines) > 120) return array();
    $clean = array();
    foreach ($lines as $index => $line) {
        if (!is_array($line)) continue;
        $letter = isset($line['letter']) ? strtoupper(strik_sinterklaas_text($line['letter'], 12)) : '';
        $style = isset($line['style']) ? strik_sinterklaas_text($line['style'], 12) : '';
        $chocolate = isset($line['chocolate']) ? strik_sinterklaas_text($line['chocolate'], 12) : '';
        $size = isset($line['size']) ? strik_sinterklaas_text($line['size'], 12) : '';
        $quantity = isset($line['quantity']) ? intval($line['quantity']) : 0;
        $exceptions = isset($line['exceptions']) ? $line['exceptions'] : array();
        if (!is_array($exceptions)) continue;
        foreach ($exceptions as $exception) {
            if (!is_string($exception) || !in_array($exception, array('notenvrij', 'vegan', 'glutenvrij', 'lactosevrij'), true)) continue 2;
        }
        if (!preg_match('/^[A-Z]$/', $letter) || !in_array($chocolate, array('melk', 'puur', 'wit'), true) || !in_array($style, array('spuit', 'vorm'), true) || !in_array($size, array('groot', 'klein'), true) || $quantity < 1 || $quantity > 10000) continue;
        if ($style === 'vorm' && ($size !== 'groot' || !in_array($letter, array('A', 'B', 'S', 'P', 'M', 'Q'), true))) continue;
        $clean[] = array(
            'id' => isset($line['id']) ? strik_sinterklaas_text($line['id'], 80) : 'b2b-line-' . ($index + 1),
            'letter' => $letter,
            'chocolate' => $chocolate,
            'style' => $style,
            'size' => $size,
            'quantity' => $quantity,
            'exceptions' => array_values(array_unique($exceptions)),
            'withLogo' => isset($line['withLogo']) ? $line['withLogo'] === true : null,
        );
        $decoration = isset($line['decoration']) ? strik_sinterklaas_text($line['decoration'], 240) : '';
        if ($decoration !== '') $clean[count($clean) - 1]['decoration'] = $decoration;
    }
    return $clean;
}

function strik_sinterklaas_b2b_has_package_letters($text) {
    // Package letters live in the product row, not in the separately sold
    // letterLines. Do not insert them there: production derives them already.
    $products = explode("\nOVERIGE ORDERAFSPRAKEN", str_replace(array("\r\n", "\r"), "\n", $text))[0];
    $found = false;
    foreach (explode("\n", $products) as $row) {
        if (!preg_match('/^(\d+)\s*[×x]\s*(.+?)(?: · €\s*[\d.,]+ p\.s\. ex btw.*)?$/u', trim($row), $match)) continue;
        $description = $match[2];
        if (preg_match('/^(?:Amandelletter & gevulde staven|Marsepein letter)(?: ·|$)/iu', $description)) continue;
        if (!preg_match('/(?:letter|Sintpakket)/i', $description)) continue;
        if ((int) $match[1] < 1 || (int) $match[1] > 10000) return false;
        if (!preg_match('/^(?:Speculaasbrok met letter · Speculaasbrok (?:zonder|met) amandel · (?:kleine|grote) spuitletter(?: · letter [A-Z])?|Klein Sintpakket · (?:zonder|met) amandel · letter [A-Z]) · chocolade (?:melk|puur|wit)(?: · eigen logo)?$/iu', $description)) return false;
        $found = true;
    }
    return $found;
}

function strik_sinterklaas_sanitize_b2b_order($order, $existing = array(), &$validation_error = null) {
    $validation_error = 'Geen geldige B2B-bestelling ontvangen.';
    if (!is_array($order)) return null;

    $customer_name = isset($order['customerName']) ? strik_sinterklaas_text($order['customerName'], 180) : '';
    $order_text = isset($order['orderText']) ? strik_sinterklaas_textarea($order['orderText'], !empty($existing['folderQuote']) ? 50000 : 5000) : '';
    $delivery_window_type = isset($order['deliveryWindowType']) ? strik_sinterklaas_text($order['deliveryWindowType'], 20) : 'date';
    if (!in_array($delivery_window_type, array('date', 'range', 'week'), true)) $delivery_window_type = 'date';
    $delivery_date = isset($order['deliveryDate']) ? strik_sinterklaas_date($order['deliveryDate']) : '';
    $delivery_date_end = isset($order['deliveryDateEnd']) ? strik_sinterklaas_date($order['deliveryDateEnd']) : '';
    $delivery_week = isset($order['deliveryWeek']) ? strik_sinterklaas_text($order['deliveryWeek'], 12) : '';
    $letter_lines = isset($order['letterLines']) ? strik_sinterklaas_sanitize_b2b_letter_lines($order['letterLines']) : array();

    if (isset($order['letterLines']) && (!is_array($order['letterLines']) || count($letter_lines) !== count($order['letterLines']))) {
        $validation_error = 'Controleer de chocoladeletterregels: kies per regel een geldige letter, chocoladesmaak, soort, formaat en aantal (1–10.000).';
        return null;
    }

    if ($customer_name === '') { $validation_error = 'Vul de klantnaam in.'; return null; }
    if ($delivery_window_type === 'range' && ($delivery_date === '' || $delivery_date_end === '' || $delivery_date_end < $delivery_date)) { $validation_error = 'Controleer de leverperiode: vul een begin- en einddatum in; de einddatum mag niet eerder zijn.'; return null; }
    if ($delivery_window_type === 'week' && !preg_match('/^\d{4}-W\d{2}$/', $delivery_week)) { $validation_error = 'Kies een geldige leverweek.'; return null; }

    $id = isset($order['id']) ? strik_sinterklaas_text($order['id'], 120) : '';
    if ($id === '') {
        $id = strik_sinterklaas_create_id('b2b', $customer_name);
    }

    $now = wp_date(DATE_ATOM);
    $status = isset($order['status']) ? strik_sinterklaas_text($order['status'], 20) : 'akkoord';
    if (!in_array($status, array('aanvraag', 'offerte', 'akkoord', 'afgewezen'), true)) $status = 'aanvraag';
    if ($status === 'akkoord' && $delivery_date === '') { $validation_error = 'Kies een leverdatum voordat je de bestelling definitief maakt.'; return null; }
    if ($status === 'akkoord' && $order_text === '') { $validation_error = 'Voeg de bestelde producten toe voordat je de bestelling definitief maakt.'; return null; }
    $department = isset($order['department']) ? strik_sinterklaas_text($order['department'], 80) : 'chocolade';
    if ($status === 'akkoord' && $department !== 'bakkerij' && empty($letter_lines) && (empty($existing) || (isset($existing['status']) && $existing['status'] !== 'akkoord')) && (!isset($order['source']) || $order['source'] !== 'excel') && !strik_sinterklaas_b2b_has_package_letters($order_text)) {
        $validation_error = 'Vul de chocoladeletterregels in. Bij een combinatiepakket kies je de letter en chocoladesmaak bij het product.';
        return null;
    }
    if (array_key_exists('paidInStore', $order) && !is_bool($order['paidInStore'])) {
        $validation_error = 'Kies Op factuur of Al betaald.';
        return null;
    }
    if (array_key_exists('fromWebshop', $order) && !is_bool($order['fromWebshop'])) {
        $validation_error = 'Controleer Komt via webshop.';
        return null;
    }
    if (isset($order['paymentMethod']) && !in_array($order['paymentMethod'], array('invoice', 'store'), true)) {
        $validation_error = 'Kies op factuur of in de winkel betalen.';
        return null;
    }
    $validation_error = null;

    return array(
        'id' => $id,
        'year' => strik_sinterklaas_year(isset($order['year']) ? $order['year'] : '', $delivery_date),
        'season' => isset($order['season']) ? strik_sinterklaas_text($order['season'], 40) : 'sint',
        'customerName' => $customer_name,
        'contactName' => isset($order['contactName']) ? strik_sinterklaas_text($order['contactName'], 160) : '',
        'customerEmail' => isset($order['customerEmail']) ? strik_sinterklaas_email($order['customerEmail']) : '',
        'phone' => isset($order['phone']) ? strik_sinterklaas_text($order['phone'], 80) : '',
        'deliveryWindowType' => $delivery_window_type,
        'deliveryDate' => $delivery_date,
        'deliveryDateEnd' => $delivery_date_end,
        'deliveryWeek' => $delivery_week,
        'productionDate' => isset($order['productionDate']) ? strik_sinterklaas_date($order['productionDate']) : '',
        'department' => $department,
        'orderText' => $order_text,
        'letterOrderText' => isset($order['letterOrderText']) ? strik_sinterklaas_textarea($order['letterOrderText'], 5000) : '',
        'letterLines' => $letter_lines,
        'logo' => isset($order['logo']) ? strik_sinterklaas_textarea($order['logo'], 1000) : '',
        'packaging' => isset($order['packaging']) ? strik_sinterklaas_textarea($order['packaging'], 1000) : '',
        'importantNotes' => isset($order['importantNotes']) ? strik_sinterklaas_textarea($order['importantNotes'], 2000) : '',
        'priceAgreement' => isset($order['priceAgreement']) ? strik_sinterklaas_text($order['priceAgreement'], 300) : '',
        'totalExVat' => isset($order['totalExVat']) ? strik_sinterklaas_text($order['totalExVat'], 120) : '',
        'deliveryMethod' => isset($order['deliveryMethod']) ? strik_sinterklaas_text($order['deliveryMethod'], 160) : '',
        'deliveryAddress' => isset($order['deliveryAddress']) ? strik_sinterklaas_textarea($order['deliveryAddress'], 1400) : '',
        'invoiceInfo' => isset($order['invoiceInfo']) ? strik_sinterklaas_textarea($order['invoiceInfo'], 2200) : '',
        'source' => isset($order['source']) ? strik_sinterklaas_text($order['source'], 80) : 'handmatig',
        'sourceSheet' => isset($order['sourceSheet']) ? strik_sinterklaas_text($order['sourceSheet'], 120) : '',
        'status' => $status,
        'entered' => !empty($order['entered']),
        'paymentMethod' => isset($order['paymentMethod']) ? $order['paymentMethod'] : 'invoice',
        'paidInStore' => !empty($order['paidInStore']),
        'fromWebshop' => !empty($order['fromWebshop']),
        'productionScheduled' => !empty($order['productionScheduled']),
        'logoChecked' => !empty($order['logoChecked']),
        'packagingChecked' => !empty($order['packagingChecked']),
        'textChecked' => !empty($order['textChecked']),
        'textInstructions' => isset($order['textInstructions']) ? strik_sinterklaas_textarea($order['textInstructions'], 1200) : '',
        'productionDone' => !empty($order['productionDone']),
        'letterProductionDone' => array_key_exists('letterProductionDone', $order) ? !empty($order['letterProductionDone']) : !empty($order['productionDone']),
        'packed' => !empty($order['packed']),
        'delivered' => !empty($order['delivered']),
        'cancelled' => !empty($order['cancelled']),
        'productionDoneAt' => isset($order['productionDoneAt']) ? strik_sinterklaas_text($order['productionDoneAt'], 80) : '',
        'packedAt' => isset($order['packedAt']) ? strik_sinterklaas_text($order['packedAt'], 80) : '',
        'deliveredAt' => isset($order['deliveredAt']) ? strik_sinterklaas_text($order['deliveredAt'], 80) : '',
        'reminderEmailedAt' => (isset($existing['deliveryDate']) && $existing['deliveryDate'] !== $delivery_date) || (isset($existing['status']) && $existing['status'] !== 'akkoord' && $status === 'akkoord') ? '' : (isset($order['reminderEmailedAt']) ? strik_sinterklaas_text($order['reminderEmailedAt'], 80) : ''),
        'reminderEmailError' => isset($order['reminderEmailError']) ? strik_sinterklaas_text($order['reminderEmailError'], 240) : '',
        'confirmationEmailedAt' => isset($existing['confirmationEmailedAt']) ? $existing['confirmationEmailedAt'] : '',
        'confirmationEmailError' => isset($existing['confirmationEmailError']) ? $existing['confirmationEmailError'] : '',
        'confirmationMail' => isset($existing['confirmationMail']) ? $existing['confirmationMail'] : array(),
        'quotationMail' => isset($existing['quotationMail']) ? $existing['quotationMail'] : array(),
        'attentionMail' => isset($existing['attentionMail']) ? $existing['attentionMail'] : array(),
        // The original website request and its mail receipt belong to the server.
        // An edit from management must neither erase nor forge this history.
        'folderQuote' => isset($existing['folderQuote']) ? $existing['folderQuote'] : null,
        'createdAt' => isset($existing['createdAt']) ? $existing['createdAt'] : $now,
        'updatedAt' => $now,
    );
}
}

if (!function_exists('strik_sinterklaas_filter_orders')) {
function strik_sinterklaas_filter_orders($orders, $request, $date_key) {
    $year = strik_sinterklaas_text($request->get_param('year'), 4);
    $search = strtolower(strik_sinterklaas_text($request->get_param('search'), 120));

    $filtered = array();
    foreach ($orders as $order) {
        if (!is_array($order)) continue;

        if ($year !== '') {
            $order_year = isset($order['year']) ? (string) $order['year'] : '';
            $order_date = isset($order[$date_key]) ? (string) $order[$date_key] : '';
            if ($order_year !== $year && substr($order_date, 0, 4) !== $year) {
                continue;
            }
        }

        if ($search !== '') {
            $haystack = strtolower(implode(' ', array(
                isset($order['customerName']) ? $order['customerName'] : '',
                isset($order['code']) ? $order['code'] : '',
                isset($order['source']) ? $order['source'] : '',
                isset($order['sourceBatch']) ? $order['sourceBatch'] : '',
                isset($order['sourceKey']) ? $order['sourceKey'] : '',
                isset($order['orderText']) ? $order['orderText'] : '',
                isset($order[$date_key]) ? $order[$date_key] : '',
            )));

            if (strpos($haystack, $search) === false) continue;
        }

        $filtered[] = $order;
    }

    usort($filtered, function ($a, $b) use ($date_key) {
        $date_compare = strcmp(
            isset($a[$date_key]) ? $a[$date_key] : '',
            isset($b[$date_key]) ? $b[$date_key] : ''
        );
        if ($date_compare) return $date_compare;

        return strcmp(
            isset($a['customerName']) ? $a['customerName'] : '',
            isset($b['customerName']) ? $b['customerName'] : ''
        );
    });

    return $filtered;
}
}

if (!function_exists('strik_sinterklaas_letter_get')) {
function strik_sinterklaas_letter_get($request) {
    return strik_sinterklaas_letters_locked(function () use ($request) { return strik_sinterklaas_letter_get_unlocked($request); });
}
function strik_sinterklaas_letter_get_unlocked($request) {
    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME);
    $orders = strik_sinterklaas_ensure_letter_order_numbers($orders);
    $orders = strik_sinterklaas_ensure_letter_payment_amounts($orders);
    $filtered = strik_sinterklaas_filter_orders($orders, $request, 'pickupDate');

    return rest_ensure_response(array(
        'features' => array('storeLetterDelivery' => true),
        'orders' => array_values($filtered),
        'total' => count($filtered),
        'generatedAt' => wp_date(DATE_ATOM),
    ));
}
}

if (!function_exists('strik_sinterklaas_letter_customer_lines')) {
function strik_sinterklaas_letter_customer_lines($lines) {
    $result = array();
    if (!is_array($lines)) return $result;
    foreach ($lines as $line) {
        if (!is_array($line)) continue;
        $result[] = array(
            'letter' => isset($line['letter']) ? $line['letter'] : '',
            'chocolate' => isset($line['chocolate']) ? $line['chocolate'] : '',
            'size' => isset($line['size']) ? $line['size'] : '',
            'style' => isset($line['style']) ? $line['style'] : '',
            'quantity' => isset($line['quantity']) ? absint($line['quantity']) : 0,
            'logo' => !empty($line['logo']),
            'specialRequests' => isset($line['specialRequests']) && is_array($line['specialRequests']) ? $line['specialRequests'] : array(),
        );
    }
    return $result;
}
}

if (!function_exists('strik_sinterklaas_letter_save')) {
function strik_sinterklaas_letter_save($request, $send_emails = true) {
    return strik_sinterklaas_letters_locked(function () use ($request, $send_emails) { return strik_sinterklaas_letter_save_unlocked($request, $send_emails); });
}
function strik_sinterklaas_letter_save_unlocked($request, $send_emails = true) {
    $season_check = strik_holiday_guard($request, 'letters'); if (is_wp_error($season_check)) return $season_check;
    $params = $request->get_json_params();
    if (!is_array($params)) {
        return new WP_Error('strik_sinterklaas_invalid_json', 'Geen geldige letterbestelling ontvangen.', array('status' => 400));
    }

    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME);
    $id = isset($params['id']) ? strik_sinterklaas_text($params['id'], 120) : '';
    $existing = $id !== '' && isset($orders[strik_sinterklaas_order_key($id)])
        ? $orders[strik_sinterklaas_order_key($id)]
        : array();
    $input = strik_sinterklaas_prepare_letter_delivery(array_merge($existing, $params), $existing);
    if ($input instanceof WP_Error) return $input;
    $params = array_merge($params, array('totalCents' => isset($input['totalCents']) ? $input['totalCents'] : 0, 'delivery' => isset($input['delivery']) ? $input['delivery'] : null));
    $existing_paid_amount_cents = strik_sinterklaas_letter_paid_amount($existing);
    $requested_total_cents = isset($params['totalCents'])
        ? absint($params['totalCents'])
        : (isset($existing['totalCents']) ? absint($existing['totalCents']) : 0);
    if (!empty($existing) && $requested_total_cents < $existing_paid_amount_cents) {
        return new WP_Error(
            'strik_sinterklaas_paid_total_cannot_decrease',
            'Deze bestelling is al betaald. Het totaalbedrag kan niet lager worden; bijbestellen kan wel en alleen het verschil blijft dan open.',
            array('status' => 409)
        );
    }
    $order = strik_sinterklaas_sanitize_letter_order(array_merge(is_array($existing) ? $existing : array(), $params), is_array($existing) ? $existing : array());

    if ($order === null) {
        return new WP_Error('strik_sinterklaas_invalid_letter_order', 'Vul minimaal klantnaam en letters in.', array('status' => 400));
    }

    // Preserve stored provenance, ignoring any creator/history supplied by a client.
    $order['createdBy'] = isset($existing['createdBy']) ? $existing['createdBy'] : null;
    $order['audit'] = isset($existing['audit']) && is_array($existing['audit']) ? $existing['audit'] : array();
    $actor_input = isset($params['_actor']) && is_array($params['_actor']) ? $params['_actor'] : array();
    $actor = array('id' => strik_sinterklaas_text(isset($actor_input['id']) ? $actor_input['id'] : '', 120), 'name' => strik_sinterklaas_text(isset($actor_input['name']) ? $actor_input['name'] : '', 180));
    $fields = array('customerName', 'customerEmail', 'phone', 'shop', 'pickupDate', 'pickupLocation', 'status', 'notes', 'lines', 'giftWrap', 'paidAmountCents', 'totalCents', 'productionDone', 'pickedUp', 'delivery');
    $changes = array();
    foreach ($fields as $field) {
        $before = isset($existing[$field]) ? $existing[$field] : null;
        $after = isset($order[$field]) ? $order[$field] : null;
        if (!empty($existing) && $before !== $after) $changes[] = array('field' => $field, 'before' => $before, 'after' => $after);
    }
    if ($actor['id'] !== '' && $actor['name'] !== '' && (empty($existing) || !empty($changes))) {
        if (empty($existing)) $order['createdBy'] = $actor;
        $order['audit'][] = array('actor' => $actor, 'at' => $order['updatedAt'], 'action' => empty($existing) ? 'created' : 'updated', 'changes' => $changes);
    }

    $email_changed = !empty($existing) && isset($existing['customerEmail']) && $existing['customerEmail'] !== $order['customerEmail'];
    $details_changed = !empty($existing) && (
        $email_changed
        || (isset($existing['delivery']) ? $existing['delivery'] : null) !== $order['delivery']
        || (isset($existing['pickupDate']) ? $existing['pickupDate'] : '') !== $order['pickupDate']
        || (isset($existing['shop']) ? $existing['shop'] : '') !== $order['shop']
        || strik_sinterklaas_letter_customer_lines(isset($existing['lines']) ? $existing['lines'] : array()) !== strik_sinterklaas_letter_customer_lines($order['lines'])
        || !empty($existing['giftWrap']) !== !empty($order['giftWrap'])
    );
    if ($details_changed) {
        $order['customerConfirmationSentAt'] = '';
        $order['customerConfirmationError'] = '';
    }
    if ($email_changed || (isset($existing['delivery']) ? $existing['delivery'] : null) !== $order['delivery']) {
        $order['customerReminderSentForDate'] = '';
        $order['customerReminderError'] = '';
    }

    $order = strik_sinterklaas_assign_letter_order_number($order, $orders);
    $order_key = strik_sinterklaas_order_key($order['id']);
    $orders[$order_key] = $order;
    strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME, $orders);
    $stored = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME);
    if (!isset($stored[$order_key]) || $stored[$order_key] !== $order) return new WP_Error('letter_storage_failed', 'Bestelling niet opgeslagen; er is geen bevestiging verstuurd. Probeer opnieuw.', array('status'=>503));

    if ($send_emails) {
        $internal_changed = !empty($existing)
            && strik_sinterklaas_letter_internal_details($existing) !== strik_sinterklaas_letter_internal_details($order);
        $order = strik_sinterklaas_send_letter_emails($order, is_array($existing) ? $existing : array(), $internal_changed);
    }

    $orders[strik_sinterklaas_order_key($order['id'])] = $order;
    strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME, $orders);

    return rest_ensure_response($order);
}
}

if (!function_exists('strik_sinterklaas_letter_patch')) {
function strik_sinterklaas_letter_patch($request) {
    return strik_sinterklaas_letter_save($request, false);
}
}

if (!function_exists('strik_business_b2b_internal_subject')) {
function strik_business_b2b_internal_subject($order, $label) {
    $name = trim(preg_replace('/\s+/u', ' ', sanitize_text_field(isset($order['customerName']) ? $order['customerName'] : '')));
    if ($name === '') $name = 'B2B';
    $name = function_exists('mb_strtoupper') ? mb_strtoupper($name, 'UTF-8') : strtoupper($name);
    return $name . ' - ' . $label;
}
}

if (!function_exists('strik_business_b2b_locked')) {
function strik_business_b2b_locked($callback) {
    global $wpdb;
    // Serialize read/modify/write of the shared B2B option, including retries,
    // management edits and reminders. MySQL releases the lock on disconnect.
    $name = 'strik_b2b_' . md5($wpdb->prefix);
    if ((string) $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, 5)', $name)) !== '1') {
        return new WP_Error('quote_busy', 'De aanvraag wordt al verwerkt. Probeer opnieuw.', array('status' => 409));
    }
    try { return call_user_func($callback); }
    finally { $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $name)); }
}
function strik_business_quote_response($order) {
    $meta = $order['folderQuote'];
    return rest_ensure_response(array('ok' => !empty($meta['mailSentAt']) && !empty($meta['b2bStoredAt']), 'saved' => !empty($meta['b2bStoredAt']), 'mailSent' => !empty($meta['mailSentAt']), 'reference' => $meta['reference']));
}
// Explicit HTML rows and breaks also work in Outlook, which ignores pre-wrap.
// Render the immutable quote text: prices and details stay exactly as submitted.
function strik_business_quote_date_label($date, $year = true) {
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone('UTC'));
    if (!$parsed || $parsed->format('Y-m-d') !== $date) return $date;
    $days = array('zo', 'ma', 'di', 'wo', 'do', 'vr', 'za');
    $months = array(1=>'jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec');
    return $days[(int) $parsed->format('w')] . ' ' . $parsed->format('j') . ' ' . $months[(int) $parsed->format('n')] . ($year ? ' ' . $parsed->format('Y') : '');
}
function strik_business_quote_delivery_label($line) {
    if (preg_match('/^(?:Week van |Tussen )?(\d{4}-\d{2}-\d{2}) (?:t\/m|en) (\d{4}-\d{2}-\d{2})$/', $line, $dates)) {
        return 'Tussen ' . strik_business_quote_date_label($dates[1], substr($dates[1], 0, 4) !== substr($dates[2], 0, 4)) . ' en ' . strik_business_quote_date_label($dates[2]);
    }
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $line) ? strik_business_quote_date_label($line) : $line;
}
// Display-only names. Keep stored descriptions and mail-version comparisons
// canonical so a clearer label cannot change production, prices or send mail.
function strik_business_product_label($text) {
    $text = preg_replace_callback('/Amandelletter & gevulde staven\s*·\s*(Gevulde speculaasstaaf|Gevulde amandelstaaf|Amandelletter)(?![\p{L}\p{N}])/iu', function($m) { return ucfirst(strtolower($m[1])); }, $text);
    $text = preg_replace_callback('/Speculaasplak \(met gedicht\)\s*·\s*(Zonder|Met) amandel(\s*·\s*met gedicht(?:\s*\(\+\s*€\s*2\))?)?(?![\p{L}\p{N}])/iu', function($m) { return 'Speculaasplak ' . strtolower($m[1]) . ' amandel · ' . (!empty($m[2]) ? strtolower(preg_replace('/^\s*·\s*/u', '', $m[2])) : 'zonder gedicht'); }, $text);
    $text = preg_replace_callback('/Speculaasbrok met letter\s*·\s*Speculaasbrok (zonder|met) amandel\s*·\s*(kleine|grote) spuitletter(?![\p{L}\p{N}])/iu', function($m) { return 'Speculaasbrok ' . strtolower($m[1]) . ' amandel + ' . strtolower($m[2]) . ' spuitletter'; }, $text);
    $text = preg_replace_callback('/Klein Sintpakket\s*·\s*(Zonder|Met) amandel(?![\p{L}\p{N}])/iu', function($m) { return 'Klein Sintpakket · speculaaspop ' . strtolower($m[1]) . ' amandel'; }, $text);
    $text = preg_replace('/Kerstkrans\s*·\s*Gevuld met amandelspijs(?![\p{L}\p{N}])/iu', 'Amandelkerstkrans', $text);
    return preg_replace('/Kerststaaf\s*·\s*Gevuld met amandelspijs(?![\p{L}\p{N}])/iu', 'Amandelkerststaaf', $text);
}
function strik_business_quote_product_label($line) {
    if (preg_match('/^(\d+ × )Chocolade spuitletters · spuitletter ([A-Z]) (klein|groot) · (melk|puur|wit)(.*)$/u', $line, $parts)) return $parts[1] . 'Spuitletter ' . $parts[2] . ' · ' . $parts[4] . ' · ' . $parts[3] . $parts[5];
    if (preg_match('/^(\d+ × )Chocolade vormletter S · vormletter S groot · (melk|puur|wit)(.*)$/u', $line, $parts)) return $parts[1] . 'Vormletter S · ' . $parts[2] . ' · groot' . $parts[3];
    return $line;
}
function strik_business_quote_details_html($text, $compact = false) {
    $headings = array('BEDRIJF EN CONTACT' => 'Bedrijf en contact', 'GEKOZEN SINTERKLAASPRODUCTEN' => 'Gekozen producten', 'LOSSE KERSTCADEAUS' => 'Losse kerstcadeaus', 'KERSTPAKKET OP MAAT' => 'Kerstpakket op maat', 'PRIJSINDICATIE' => 'Prijsindicatie', 'GEWENSTE LEVERING' => 'Gewenste levering', 'BETALING' => 'Betaling', 'LOGO' => 'Logo', 'WENSEN' => 'Aanvullende wensen');
    $sections = array(); $current = array('heading' => '', 'lines' => array());
    foreach (preg_split('/\r\n|\r|\n/', (string) $text) as $line) {
        // Stop interpreting headings after WENSEN; customer wishes are free text.
        if ($current['heading'] !== 'WENSEN' && isset($headings[$line])) {
            if ($current['heading'] !== '' || count($current['lines'])) $sections[] = $current;
            $current = array('heading' => $line, 'lines' => array());
        } else $current['lines'][] = $line;
    }
    $sections[] = $current;
    if ($compact) {
        $priority = array('GEWENSTE LEVERING'=>0, 'GEKOZEN SINTERKLAASPRODUCTEN'=>10, 'LOSSE KERSTCADEAUS'=>10, 'KERSTPAKKET OP MAAT'=>20, 'PRIJSINDICATIE'=>30, 'BETALING'=>32, 'LOGO'=>35, 'WENSEN'=>40, 'BEDRIJF EN CONTACT'=>50);
        usort($sections, function ($a, $b) use ($priority) { return (isset($priority[$a['heading']]) ? $priority[$a['heading']] : 60) <=> (isset($priority[$b['heading']]) ? $priority[$b['heading']] : 60); });
    }
    $html = '';
    foreach ($sections as $section) {
        $heading = $section['heading'];
        $lines = $section['lines'];
        if ($heading === '' || in_array($heading, array('GEKOZEN SINTERKLAASPRODUCTEN', 'LOSSE KERSTCADEAUS', 'KERSTPAKKET OP MAAT'), true)) $lines = array_map('strik_business_product_label', $lines);
        if ($compact) {
            $company = '';
            foreach ($lines as $line) if (strpos($line, 'Bedrijf: ') === 0) $company = trim(substr($line, 9));
            $lines = array_values(array_filter($lines, function ($line) use ($heading, $company) {
                if (in_array(trim($line), array('Geen aanvullende wensen', 'Vrijblijvende aanvraag; beschikbaarheid, levermoment en definitieve prijs moeten nog worden bevestigd.'), true)) return false;
                if ($heading !== 'BEDRIJF EN CONTACT') return true;
                $parts = explode(': ', $line, 2);
                $value = isset($parts[1]) ? trim($parts[1]) : '';
                return $parts[0] !== 'Bedrijf' && $value !== '' && $value !== 'Niet opgegeven' && !($parts[0] === 'Contactpersoon' && strcasecmp($value, $company) === 0);
            }));
            if ($heading === 'GEWENSTE LEVERING') $lines = array_map('strik_business_quote_delivery_label', $lines);
            if ($heading === 'PRIJSINDICATIE') $lines = array_map(function ($line) { return $line === 'Eventuele extra verpakking en bezorging zijn niet inbegrepen; definitieve prijs in overleg.' ? 'Extra verpakking en bezorging in overleg.' : $line; }, $lines);
        }
        while (count($lines) && trim($lines[0]) === '') array_shift($lines);
        while (count($lines) && trim($lines[count($lines) - 1]) === '') array_pop($lines);
        if ((!$heading || $compact) && !count($lines)) continue;
        $price = $heading === 'PRIJSINDICATIE';
        $delivery = $compact && $heading === 'GEWENSTE LEVERING';
        $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:' . ($compact ? '18' : '22') . 'px 0;' . ($price || $delivery ? 'background:#f0f5ee;border:1px solid #dce7dc;' : '') . '"><tr><td style="' . ($price || $delivery ? 'padding:18px;' : '') . 'font-size:15px;line-height:1.55;word-break:break-word">';
        $label = $compact && $heading === 'BEDRIJF EN CONTACT' ? 'Contact' : ($compact && $heading === 'GEKOZEN SINTERKLAASPRODUCTEN' ? 'Bestelling' : (isset($headings[$heading]) ? $headings[$heading] : ''));
        if ($heading) $html .= '<h2 style="font-size:' . ($compact && $heading === 'BEDRIJF EN CONTACT' ? '15' : '18') . 'px;margin:0 0 12px;color:#244b37">' . esc_html($label) . '</h2>';
        if ($heading === 'BEDRIJF EN CONTACT') {
            $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">';
            foreach ($lines as $line) {
                $parts = explode(': ', $line, 2);
                $html .= '<tr><td valign="top" style="padding:5px 12px 5px 0;color:#647367;width:110px">' . esc_html($parts[0]) . '</td><td style="padding:5px 0;font-weight:bold;word-break:break-word">' . esc_html(isset($parts[1]) ? $parts[1] : '') . '</td></tr>';
            }
            $html .= '</table>';
        } elseif (in_array($heading, array('GEKOZEN SINTERKLAASPRODUCTEN', 'LOSSE KERSTCADEAUS', 'KERSTPAKKET OP MAAT'), true)) {
            // Keep each product with its indented price, logo and wrapping detail.
            $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">';
            foreach ($lines as $line) {
                if (trim($line) === '') continue;
                $detail = strpos($line, '  ') === 0;
                if ($compact && !$detail) $line = strik_business_quote_product_label($line);
                $html .= '<tr><td style="padding:' . ($detail ? '0 0 12px' : '10px 0 4px;border-top:1px solid #e2e8df') . ';font-size:' . ($detail ? '13' : '15') . 'px;' . ($detail ? 'color:#647367' : 'font-weight:bold') . '">' . esc_html(trim($line)) . '</td></tr>';
            }
            $html .= '</table>';
        } else {
            foreach ($lines as $index => $line) {
                $html .= '<p style="margin:0 0 8px;' . (($price || $delivery) && $index === 0 ? 'font-size:' . ($delivery ? '19' : '21') . 'px;font-weight:bold;' : '') . '">' . (trim($line) === '' ? '&nbsp;' : esc_html($line)) . '</p>';
            }
        }
        $html .= '</td></tr></table>';
    }
    return $html;
}
function strik_business_quote_html($order) {
    $meta = $order['folderQuote'];
    $season = $order['season'] === 'kerst' ? 'Kerst' : 'Sinterklaas';
    $url = 'https://app.strik-patisserie.nl/' . ($order['season'] === 'kerst' ? 'kerst' : 'sinterklaas') . '/b2b';
    return '<!doctype html><html lang="nl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
        . '<body style="margin:0;background:#edf3ed;font-family:Arial,sans-serif;color:#293e30"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:780px;background:#fffdf8;border-radius:8px;overflow:hidden">'
        . '<tr><td style="background:#244b37;padding:28px;color:white"><div style="color:#e9cc89;font-size:12px;font-weight:bold;letter-spacing:3px">STRIK PATISSERIE</div><h1 style="font-size:27px;margin:16px 0 8px">Nieuwe offerteaanvraag ' . esc_html($season) . '</h1><strong>' . esc_html($order['customerName']) . '</strong><br><span style="font-size:13px">Referentie: ' . esc_html($meta['reference']) . '</span></td></tr>'
        . '<tr><td style="padding:6px 28px 28px">'
        . strik_business_quote_details_html($meta['quoteText'], true)
        . '<p style="margin-top:28px"><a href="' . esc_url($url) . '" style="display:inline-block;background:#244b37;color:white;padding:14px 22px;border-radius:24px;font-weight:bold;text-decoration:none">Open B2B-aanvragen &rarr;</a></p>'
        . '</td></tr></table></td></tr></table></body></html>';
}
function strik_business_quote_contact($order) {
    $campaigns = get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, array());
    $book = strik_business_mailing_contacts(is_array($campaigns) ? $campaigns : array());
    $previous_customers = $book['customers'];
    $email = strtolower($order['customerEmail']);
    $meta = $order['folderQuote'];
    $consent = !empty($meta['snapshot']['consent']);
    $note = 'Folderaanvraag ' . ($order['season'] === 'kerst' ? 'Kerst' : 'Sint') . ' ontvangen: ' . $meta['reference'];
    $ci = -1; $ri = -1;
    foreach ($book['customers'] as $customer_index => $customer) {
        foreach ($customer['recipients'] as $recipient_index => $recipient) {
            if (strtolower($recipient['email']) === $email) { $ci = $customer_index; $ri = $recipient_index; break 2; }
        }
    }
    if ($ci < 0) {
        foreach ($book['customers'] as $index => $customer) if (strtolower($customer['company']) === strtolower($order['customerName'])) { $ci = $index; break; }
        if ($ci < 0) {
            $ci = count($book['customers']);
            $book['customers'][] = array('id' => 'folderlead-' . md5($email), 'company' => $order['customerName'], 'notes' => '', 'recipients' => array());
        }
        $ri = count($book['customers'][$ci]['recipients']);
        $book['customers'][$ci]['recipients'][] = array('id' => 'folderadres-' . md5($email), 'contactName' => $order['contactName'], 'email' => $email, 'doNotEmail' => true, 'sent' => array(), 'interests' => array(), 'consentAt' => '', 'consentSource' => '');
    }
    $customer = &$book['customers'][$ci];
    if (strpos($customer['notes'], $note) === false) $customer['notes'] = strik_sinterklaas_textarea($note . ($customer['notes'] !== '' ? ' · ' . $customer['notes'] : ''), 1600);
    if ($consent) {
        $customer['recipients'][$ri]['doNotEmail'] = false;
        $customer['recipients'][$ri]['interests'] = array('sint', 'kerst');
        $customer['recipients'][$ri]['consentAt'] = $meta['receivedAt'];
        $customer['recipients'][$ri]['consentSource'] = '/' . $order['season'] . '-voor-bedrijven';
    }
    unset($customer);
    if ($book['customers'] !== $previous_customers) {
        $book['revision']++;
        update_option('strik_business_mailing_contacts_v1', $book, false);
    }
}
function strik_business_folder_quote($request) {
    $input = $request->get_json_params();
    if (!is_array($input) || empty($input['order']) || empty($input['snapshot']) || empty($input['quoteText']) || !preg_match('/^[a-f0-9-]{36}$/', isset($input['requestId']) ? $input['requestId'] : '') || !preg_match('/^[a-f0-9]{64}$/', isset($input['payloadHash']) ? $input['payloadHash'] : '')) return new WP_Error('invalid_quote', 'Ongeldige aanvraag.', array('status' => 400));
    return strik_business_b2b_locked(function () use ($input) {
        if (!strik_holiday_order_open($input['order'],'business')) return new WP_Error('holiday_closed','Dit seizoen is nog niet open voor aanvragen.',array('status'=>409));
        $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
        $id = 'folder-' . $input['requestId'];
        $key = strik_sinterklaas_order_key($id);
        // A separate immutable receipt survives even a later deliberate deletion
        // from B2B. A network retry must never re-create a deleted inquiry.
        $receipt_key = 'strik_folder_quote_' . str_replace('-', '', $input['requestId']);
        $receipt = get_option($receipt_key, null);
        if (is_array($receipt)) {
            if (!hash_equals($receipt['folderQuote']['payloadHash'], $input['payloadHash'])) return new WP_Error('quote_changed', 'Deze aanvraag is gewijzigd.', array('status' => 409));
            if (!empty($receipt['folderQuote']['mailSentAt']) || $receipt['folderQuote']['mailState'] === 'sending') return strik_business_quote_response($receipt);
            $order = $receipt;
        } else {
            $meta = array('requestId' => $input['requestId'], 'reference' => strik_sinterklaas_text($input['reference'], 40), 'payloadHash' => $input['payloadHash'], 'receivedAt' => wp_date(DATE_ATOM), 'snapshot' => $input['snapshot'], 'quoteText' => strik_sinterklaas_textarea($input['quoteText'], 50000), 'b2bStoredAt' => '', 'mailState' => 'pending', 'mailSentAt' => '', 'mailError' => '');
            $order = strik_sinterklaas_sanitize_b2b_order(array_merge($input['order'], array('id' => $id, 'status' => 'aanvraag', 'entered' => false, 'productionScheduled' => false, 'productionDone' => false, 'packed' => false, 'delivered' => false)), array('folderQuote' => $meta));
            if (!$order || $order['customerEmail'] === '' || !in_array($order['season'], array('sint', 'kerst'), true)) return new WP_Error('invalid_quote', 'Controleer de aanvraaggegevens.', array('status' => 400));
            if (count(array_filter($orders,function($o) use ($input) { return isset($o['year']) && (string)$o['year'] === (string)$input['order']['year']; })) >= STRIK_SINTERKLAAS_MAX_ORDERS) return new WP_Error('quote_capacity', 'De aanvraag kan nu niet worden opgeslagen.', array('status' => 503));
            $rate_key = 'strik_quote_rate_' . md5(strtolower($order['customerEmail']));
            $attempts = (int) get_transient($rate_key);
            if ($attempts >= 10) return new WP_Error('quote_rate_limit', 'Te veel aanvragen. Probeer later opnieuw.', array('status' => 429));
            set_transient($rate_key, $attempts + 1, HOUR_IN_SECONDS);
            update_option($receipt_key, $order, false);
            if (get_option($receipt_key, null) !== $order) return new WP_Error('quote_storage', 'Opslaan is niet gelukt.', array('status' => 503));
            $orders[$key] = $order;
            strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
            $saved_orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
            if (!isset($saved_orders[$key]) || $saved_orders[$key] !== $order) return strik_business_quote_response($order);
        }
        // Restore a missed first B2B write, but preserve subsequent management edits.
        if (!isset($orders[$key])) {
            if (!empty($order['folderQuote']['b2bStoredAt'])) return strik_business_quote_response($order);
            $orders[$key] = $order;
            strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
        }
        $stored = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
        if (!isset($stored[$key])) return strik_business_quote_response($order);
        $order['folderQuote']['b2bStoredAt'] = wp_date(DATE_ATOM);
        strik_business_quote_contact($order);
        $order['folderQuote']['mailState'] = 'sending';
        update_option($receipt_key, $order, false);
        if (get_option($receipt_key, null) !== $order) return strik_business_quote_response($order);
        $sent = wp_mail('info@strik-patisserie.nl', strik_business_b2b_internal_subject($order, 'offerteaanvraag'), strik_business_quote_html($order), array('Content-Type: text/html; charset=UTF-8', 'From: Strik Patisserie <info@strik-patisserie.nl>', 'Reply-To: ' . $order['customerEmail']));
        $order['folderQuote']['mailState'] = $sent ? 'sent' : 'failed';
        $order['folderQuote']['mailSentAt'] = $sent ? wp_date(DATE_ATOM) : '';
        $order['folderQuote']['mailError'] = $sent ? '' : 'Aanvraag opgeslagen; interne e-mailmelding nog niet verstuurd.';
        update_option($receipt_key, $order, false);
        if (isset($orders[$key])) {
            $orders[$key]['folderQuote'] = $order['folderQuote'];
            strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
        }
        return strik_business_quote_response($order);
    });
}
}

if (!function_exists('strik_sinterklaas_b2b_get')) {
function strik_sinterklaas_b2b_get($request) {
    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    // Read-only entry aid. Opening it never saves an order or sends a mail.
    $entry_id = $request->get_param('entryId');
    if ($entry_id !== null) {
        if (!is_string($entry_id) || !preg_match('/^[a-z0-9_-]{1,120}$/i', $entry_id)) return new WP_Error('invalid_entry_id', 'Controleer het ordernummer.', array('status'=>400));
        $key = strik_sinterklaas_order_key($entry_id);
        if (!isset($orders[$key])) return new WP_Error('entry_not_found', 'Deze bestelling bestaat niet meer. Vernieuw de lijst.', array('status'=>404));
        return rest_ensure_response(strik_business_b2b_entry_help($orders[$key]));
    }
    $filtered = strik_sinterklaas_filter_orders($orders, $request, 'deliveryDate');
    foreach ($filtered as &$order) {
        $record = get_option(strik_invoice_key($order['id']), array());
        $order['invoiceViaApp'] = strik_invoice_logistics_enabled($record);
        if ($order['invoiceViaApp']) $order['appInvoiceState'] = $record['state'] ?? 'draft';
        if (($record['mode'] ?? '') === 'split') $order['appInvoiceState'] = strik_invoice_split_state(strik_invoice_part_summary(strik_invoice_key($order['id']),$record));
    }
    unset($order);

    return rest_ensure_response(array(
        'orders' => array_values($filtered),
        'total' => count($filtered),
        'generatedAt' => wp_date(DATE_ATOM),
    ));
}
}

if (!function_exists('strik_business_b2b_confirmation_data')) {
function strik_business_b2b_confirmation_data($order) {
    $text = str_replace(array("\r\n", "\r"), "\n", $order['orderText']);
    // A folder inquiry also contains its OLD contact, delivery and indicative
    // total. A final confirmation must use the CURRENT saved fields instead.
    $text = preg_replace('/^PRODUCTEN EN PRIJS\n/', '', $text);
    $text = str_replace("OVERIGE ORDERAFSPRAKEN\n", '', $text);
    $start = strpos($text, "BEDRIJF EN CONTACT\n");
    if ($start !== false) {
        $prefix = substr($text, 0, $start);
        $folder = substr($text, $start);
        if (preg_match('/\n(GEKOZEN SINTERKLAASPRODUCTEN|LOSSE KERSTCADEAUS|KERSTPAKKET OP MAAT)\n/', $folder, $match, PREG_OFFSET_CAPTURE)) {
            $products = substr($folder, $match[0][1] + 1);
            $end = strpos($products, "\nPRIJSINDICATIE\n");
            $text = $prefix . ($end === false ? $products : substr($products, 0, $end));
        } else $text = $prefix;
    }
    if (!empty($order['letterLines'])) {
        // Letter quantities/specifications come from the editable letter rows.
        // Remove their old duplicate description (and its old price) from the inquiry.
        $text = preg_replace('/^\d+\s*×\s*Chocolade (?:spuitletters|vormletter S)[^\n]*(?:\n  [^\n]*)?/mu', '', $text);
    }
    if (in_array(trim($text), array('GEKOZEN SINTERKLAASPRODUCTEN', 'LOSSE KERSTCADEAUS', 'KERSTPAKKET OP MAAT'), true)) $text = '';
    $window = isset($order['deliveryWindowType']) ? $order['deliveryWindowType'] : 'date';
    $end = isset($order['deliveryDateEnd']) ? $order['deliveryDateEnd'] : '';
    $week = isset($order['deliveryWeek']) ? $order['deliveryWeek'] : '';
    // Support the existing lossless marker used by older app versions.
    if (preg_match('/__STRIK_LEVERPERIODE__(range|week)\|([^|]*)\|([^|]*)$/', $order['sourceSheet'], $marker)) {
        $window = $marker[1]; $end = $marker[2]; $week = $marker[3];
    }
    $format_date = function ($date) { return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) ? $m[3] . '-' . $m[2] . '-' . $m[1] : $date; };
    $moment = $format_date($order['deliveryDate']);
    if ($window === 'range' && $end !== '') $moment .= ' t/m ' . $format_date($end);
    if ($window === 'week') $moment = 'Leverweek ' . $week . ($moment !== '' ? ' · vanaf ' . $moment : '');
    $agreement = $order['priceAgreement'];
    if (!empty($order['folderQuote']) && strpos($agreement, 'Prijsindicatie:') === 0) $agreement = '';
    $letter_lines = $order['letterLines'];
    foreach ($letter_lines as &$letter_line) {
        if (!isset($letter_line['withLogo'])) $letter_line['withLogo'] = !empty($order['logo']);
    }
    unset($letter_line);
    return array(
        'season' => $order['season'], 'company' => $order['customerName'], 'contact' => $order['contactName'],
        'email' => $order['customerEmail'], 'phone' => $order['phone'], 'products' => trim($text),
        'letters' => $letter_lines, 'legacyLetters' => empty($order['letterLines']) ? $order['letterOrderText'] : '', 'moment' => $moment, 'method' => $order['deliveryMethod'],
        'address' => $order['deliveryAddress'], 'total' => $order['totalExVat'], 'agreement' => $agreement,
        'logo' => $order['logo'], 'packaging' => $order['packaging'], 'text' => $order['textInstructions'],
    );
}
function strik_business_b2b_total_label($value) {
    if ($value === '') return 'Volgens prijsafspraak';
    $number = preg_replace('/[^0-9.,-]/', '', $value);
    if (strpos($number, ',') !== false) $number = str_replace(',', '.', str_replace('.', '', $number));
    return is_numeric($number) ? '€ ' . number_format((float) $number, 2, ',', '.') : $value;
}
function strik_business_b2b_mail_content($order, $internal = false) {
    $data = strik_business_b2b_confirmation_data($order);
    // Compare the actual order, not row IDs, missing legacy flags, formatting,
    // department selection or progress/planning checkboxes.
    $letters = array();
    foreach ($data['letters'] as $line) {
        $exceptions = isset($line['exceptions']) ? array_values(array_unique($line['exceptions'])) : array();
        sort($exceptions);
        $item = array('letter' => $line['letter'], 'chocolate' => $line['chocolate'], 'style' => $line['style'], 'size' => $line['size'], 'withLogo' => !empty($line['withLogo']), 'exceptions' => $exceptions);
        if (!empty($line['decoration'])) $item['decoration'] = $line['decoration'];
        $key = wp_json_encode($item);
        if (!isset($letters[$key])) $letters[$key] = array_merge($item, array('quantity' => 0));
        $letters[$key]['quantity'] += (int) $line['quantity'];
    }
    ksort($letters);
    $data['letters'] = array_values($letters);
    $data['total'] = strik_business_b2b_total_label($data['total']);
    if (in_array(strtolower(trim($data['logo'])), array('ja', 'eigen logo volgens orderregels'), true)) $data['logo'] = 'Eigen logo';
    $entry = strik_business_b2b_entry_rows($order);
    $data['prices'] = implode("\n", array_map(function($row) { return $row['quantity'] . ' × ' . $row['description'] . ' · ' . strik_business_b2b_money($row['unit']) . ' p.s. · ' . strik_business_b2b_money($row['total']); }, $entry['rows']));
    if ($internal) {
        // Internal notes remain in the full backup, but do not trigger a revised-order mail.
        $data['invoiceInfo'] = $order['invoiceInfo'];
    }
    foreach ($data as $field => $value) {
        if (!is_string($value)) continue;
        $lines = explode("\n", str_replace(array("\r\n", "\r"), "\n", $value));
        $lines = array_map(function ($line) { return trim(preg_replace('/[ \t]+/u', ' ', $line)); }, $lines);
        $data[$field] = implode("\n", array_values(array_filter($lines, function ($line) { return $line !== ''; })));
    }
    return $data;
}
function strik_business_b2b_letter_change_label($line) {
    return $line['quantity'] . '× ' . ($line['style'] === 'vorm' ? 'Vormletter ' : 'Spuitletter ') . $line['letter'] . ' · ' . $line['chocolate'] . ' · ' . $line['size'] . (!empty($line['withLogo']) ? ' · eigen logo' : ' · zonder logo') . (!empty($line['exceptions']) ? ' · ' . implode(', ', $line['exceptions']) : '') . (!empty($line['decoration']) ? ' · Decoratie: ' . $line['decoration'] : '');
}
function strik_business_b2b_order_changes($before, $after) {
    $labels = array('season' => 'Seizoen', 'company' => 'Klant', 'contact' => 'Contactpersoon', 'email' => 'E-mailadres', 'phone' => 'Telefoon', 'products' => 'Bestelling / overige producten', 'prices' => 'Artikelen en stuksprijzen', 'letters' => 'Chocoladeletters', 'legacyLetters' => 'Letterbestelling', 'moment' => 'Levermoment', 'method' => 'Levering / afhalen', 'address' => 'Bezorgadres', 'total' => 'Totaal excl. btw', 'agreement' => 'Prijsafspraak', 'logo' => 'Logo-afspraak', 'packaging' => 'Verpakking', 'text' => 'Tekst / personalisatie', 'invoiceInfo' => 'Factuurgegevens');
    $changes = array();
    foreach ($labels as $field => $label) {
        $old = isset($before[$field]) ? $before[$field] : ($field === 'letters' ? array() : '');
        $new = isset($after[$field]) ? $after[$field] : ($field === 'letters' ? array() : '');
        if ($old === $new) continue;
        if ($field === 'letters') {
            $old_lines = array_map('strik_business_b2b_letter_change_label', $old);
            $new_lines = array_map('strik_business_b2b_letter_change_label', $new);
            $old = implode("\n", array_diff($old_lines, $new_lines));
            $new = implode("\n", array_diff($new_lines, $old_lines));
        }
        $changes[] = array('label' => $label, 'before' => $old === '' ? 'Niet ingevuld / niet besteld' : $old, 'after' => $new === '' ? 'Verwijderd / niet meer besteld' : $new);
    }
    return $changes;
}
function strik_business_b2b_prepare_confirmation($order) {
    $meta = isset($order['confirmationMail']) && is_array($order['confirmationMail']) ? $order['confirmationMail'] : array();
    $hash = hash('sha256', wp_json_encode(strik_business_b2b_mail_content($order)));
    $backup_hash = hash('sha256', wp_json_encode(strik_business_b2b_mail_content($order, true)));
    $upgrade = !isset($meta['contentSchema']) || $meta['contentSchema'] !== 4;
    // Seed existing persisted orders without changing their sent versions merely
    // because the comparison format was upgraded. Saves seed BEFORE applying edits.
    if (empty($meta['version']) || (!$upgrade && (!isset($meta['contentHash']) || $meta['contentHash'] !== $hash))) {
        $meta['version'] = hash('sha256', (isset($meta['version']) ? $meta['version'] : '') . $hash);
    }
    if (empty($meta['backupVersion']) || (!$upgrade && (!isset($meta['backupContentHash']) || $meta['backupContentHash'] !== $backup_hash))) {
        $meta['backupVersion'] = hash('sha256', (isset($meta['backupVersion']) ? $meta['backupVersion'] : '') . $backup_hash);
    }
    $meta['contentHash'] = $hash;
    $meta['backupContentHash'] = $backup_hash;
    $meta['contentSchema'] = 4;
    $order['confirmationMail'] = $meta;
    return strik_business_b2b_prepare_quotation($order);
}
function strik_business_b2b_prepare_quotation($order) {
    $meta = isset($order['quotationMail']) && is_array($order['quotationMail']) ? $order['quotationMail'] : array();
    $hash = hash('sha256', wp_json_encode(array('schema' => 1, 'status' => $order['status'], 'content' => strik_business_b2b_mail_content($order))));
    if (empty($meta['version']) || !isset($meta['contentHash']) || $meta['contentHash'] !== $hash) {
        $meta['version'] = hash('sha256', (isset($meta['version']) ? $meta['version'] : '') . $hash);
    }
    $meta['contentHash'] = $hash;
    $receipt = get_option('strik_b2b_mail_' . hash('sha256', $order['id'] . '|quotation|' . $meta['version']), array());
    if (!empty($receipt['state'])) {
        if ($receipt['state'] === 'sending') $receipt['error'] = 'De verzendstatus is onzeker. Controleer eerst de mailbox; deze versie wordt niet automatisch opnieuw verstuurd.';
        $meta['customer'] = $receipt;
    }
    $order['quotationMail'] = $meta;
    return $order;
}
function strik_business_b2b_quotation_subject($order) {
    $season = $order['season'] === 'kerst' ? 'Kerst' : ($order['season'] === 'sint-kerst' ? 'Sint & Kerst' : 'Sinterklaas');
    return ($order['status'] === 'offerte' ? 'Offerte' : 'Overzicht van uw aanvraag') . ' ' . $season . ' - ' . $order['customerName'];
}
// Bake-it numbers: supplied article screenshots (20 November 2026) and the
// existing Strik article list. Unknown products deliberately stay unnumbered.
function strik_business_b2b_article($description) {
    $name = strtolower(trim(explode(' · ', $description)[0]));
    if (preg_match('/^(chocolade )?spuitletter(s)?\b/i', $description)) {
        if (preg_match('/\bklein\b/i', $description)) return '70281';
        if (preg_match('/\bgroot\b/i', $description)) return '70280';
    }
    if (preg_match('/^(chocolade )?vormletter\b/i', $description) && preg_match('/\bgroot\b|^Chocolade vormletter S/i', $description)) return '70282';
    if ($name === 'amandelletter & gevulde staven') {
        if (strpos($description, ' · Gevulde amandelstaaf') !== false) return '90218';
        if (strpos($description, ' · Gevulde speculaasstaaf') !== false) return '90217';
        if (strpos($description, ' · Amandelletter') !== false) return '90220';
        return '';
    }
    if ($name === 'bezorgkosten') {
        if (strpos($description, ' · handmatig') !== false) return '310199';
        if (preg_match('/postcode (\d{4})/', $description, $m)) {
            $ranges = array(array(6511,6514,310102),array(6516,6542,310103),array(6601,6605,310104),array(6561,6562,310105),array(6641,6642,310106),array(6573,6573,310107),array(6571,6572,310108),array(6581,6581,310109),array(6582,6582,310110),array(6663,6663,310111),array(6515,6515,310112),array(6543,6560,310113),array(6563,6564,310114),array(6574,6574,310115),array(6584,6585,310116));
            foreach ($ranges as $range) if ((int)$m[1] >= $range[0] && (int)$m[1] <= $range[1]) return (string)$range[2];
            return '310100';
        }
        return '310199';
    }
    $numbers = array(
        'sint pakket stafwerk'=>'90212', 'stafwerk pakket'=>'90212',
        'sint cadeaupakket winkel'=>'90213', 'pakket pakjesavond'=>'90214',
        'sint proef tasje'=>'90215', 'sint giftbox los'=>'90216',
        'roomboter speculaas staaf'=>'90217', 'gevulde speculaasstaaf'=>'90217',
        'roomboter amandelstaaf'=>'90218', 'gevulde amandelstaaf'=>'90218',
        'gevulde hartige staaf'=>'90219', 'roomboter amandelletter'=>'90220',
        'hartige letter'=>'90221', 'strik duo'=>'90222', 'filmavond kado'=>'90223',
        'strik stoomboot (2 staven)'=>'90224', 'staaf stoomboot'=>'90224',
        'pepernoten (200gr) + borstplaat (150gr)'=>'90225',
        'roomborstplaat voorverpakt (±13st)'=>'90226',
        "kerstpakket santa's favorites"=>'90301', 'kerstpakket jingle bell box'=>'90302',
        'kerst amandelstaaf'=>'90303', 'kerststaaf'=>'90303',
        'amandel kerstkrans'=>'90304', 'kerstkrans'=>'90304', 'marsepein letter'=>'90206'
    );
    return isset($numbers[$name]) ? $numbers[$name] : '';
}
function strik_business_b2b_amount($text) {
    $number = preg_replace('/[^0-9.,-]/', '', $text);
    if (strpos($number, ',') !== false) $number = str_replace(',', '.', str_replace('.', '', $number));
    return $number !== '' && is_numeric($number) ? (int)round((float)$number * 100) : null;
}
function strik_business_b2b_money($cents) {
    return $cents === null ? 'Niet apart vastgelegd' : '€ ' . number_format($cents / 100, 2, ',', '.');
}
function strik_business_b2b_full_date($value) {
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('Europe/Amsterdam'));
    if (!$date || $date->format('Y-m-d') !== $value) return $value === '' ? 'Nog af te spreken' : $value;
    $days = array('maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag');
    $months = array('januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december');
    return 'WEEK ' . $date->format('W') . ' · ' . $days[(int)$date->format('N')-1] . ' · ' . $date->format('j') . ' ' . $months[(int)$date->format('n')-1] . ' ' . $date->format('Y');
}
function strik_business_b2b_full_moment($order) {
    $window = $order['deliveryWindowType']; $end = $order['deliveryDateEnd']; $week = $order['deliveryWeek'];
    if (preg_match('/__STRIK_LEVERPERIODE__(range|week)\|([^|]*)\|([^|]*)$/', $order['sourceSheet'], $m)) { $window=$m[1]; $end=$m[2]; $week=$m[3]; }
    // A week is a period, not a confirmed delivery on its first day.
    if ($window === 'week' && preg_match('/^(\d{4})-W(\d{2})$/', $week, $m)) return 'WEEK ' . $m[2] . ' · ' . $m[1] . ' · dag nog af te spreken';
    $moment = strik_business_b2b_full_date($order['deliveryDate']);
    return $window === 'range' && $end !== '' ? $moment . ' t/m ' . strik_business_b2b_full_date($end) : $moment;
}
function strik_business_b2b_entry_rows($order) {
    // Read saved prices, never today's catalogue prices. Keep current letter
    // specifications authoritative even when an old inquiry still has prices.
    $copy = $order; $copy['letterLines'] = array();
    $sections = explode("\nOVERIGE ORDERAFSPRAKEN\n", str_replace(array("\r\n", "\r"), "\n", $copy['orderText']), 2);
    $copy['orderText'] = $sections[0];
    $data = strik_business_b2b_confirmation_data($copy);
    $lines = explode("\n", $data['products']); $rows = array(); $notes = isset($sections[1]) ? array($sections[1]) : array();
    for ($i=0; $i<count($lines); $i++) {
        $line = trim($lines[$i]);
        if ($line === '' || in_array($line, array('GEKOZEN SINTERKLAASPRODUCTEN','LOSSE KERSTCADEAUS','KERSTPAKKET OP MAAT'), true)) continue;
        $matched = preg_match('/^(\d+)\s*×\s*(.+) · €\s*([\d.,]+) p\.s\. ex btw · €\s*([\d.,]+)(.*)$/u', $line, $m);
        if (!$matched && preg_match('/^(\d+)\s*×\s*(.+)$/u', $line, $item) && isset($lines[$i+1]) && preg_match('/^\s*€\s*([\d.,]+) p\.s\. excl\. btw · €\s*([\d.,]+) totaal excl\. btw(.*)$/u', $lines[$i+1], $price)) {
            $m = array('', $item[1], $item[2], $price[1], $price[2], $price[3]); $matched = true; $i++;
        }
        if (!$matched) {
            // Old letter descriptions/prices must not contradict edited letters.
            if (!empty($order['letterLines']) && preg_match('/^\d+\s*×\s*Chocolade (spuitletters|vormletter S)/u', $line)) { if (isset($lines[$i+1]) && preg_match('/^\s*€/', $lines[$i+1])) $i++; continue; }
            $notes[] = $line; continue;
        }
        $unit = strik_business_b2b_amount($m[3]); $total = strik_business_b2b_amount($m[4]);
        $rows[] = array('quantity'=>(int)$m[1], 'description'=>$m[2], 'unit'=>$unit, 'total'=>$total, 'extras'=>$m[5], 'article'=>strik_business_b2b_article($m[2]));
    }
    $current = array(); $priced = array();
    foreach ($order['letterLines'] as $letter) {
        if (strpos($letter['id'], 'package:') === 0) continue; // Already priced in its package.
        $article = $letter['style'] === 'vorm' ? '70282' : ($letter['size'] === 'klein' ? '70281' : '70280');
        $logo = isset($letter['withLogo']) ? $letter['withLogo'] : !empty($order['logo']);
        $key = $article . ($logo ? '-logo' : '-plain');
        if (!isset($current[$key])) $current[$key] = array('quantity'=>0, 'description'=>($letter['style']==='vorm'?'Vormletter groot':'Spuitletter '.$letter['size']) . ($logo?' · eigen logo':''), 'unit'=>null, 'total'=>null, 'extras'=>'', 'article'=>$article);
        $current[$key]['quantity'] += (int)$letter['quantity'];
    }
    foreach ($rows as $row) if (in_array($row['article'], array('70280','70281','70282'), true)) {
        $key = $row['article'] . (preg_match('/eigen logo|logo .* inbegrepen/u', $row['description'].' '.$row['extras']) ? '-logo' : '-plain');
        $priced[$key] = (isset($priced[$key]) ? $priced[$key] : 0) + $row['quantity'];
    }
    if (!empty($order['letterLines'])) {
        $rows = array_values(array_filter($rows, function($row) use ($current, $priced) {
            if (!in_array($row['article'], array('70280','70281','70282'), true)) return true;
            $key = $row['article'] . (preg_match('/eigen logo|logo .* inbegrepen/u', $row['description'].' '.$row['extras']) ? '-logo' : '-plain');
            return isset($current[$key]) && $current[$key]['quantity'] === $priced[$key];
        }));
        foreach ($current as $key=>$row) if (!isset($priced[$key]) || $priced[$key] !== $row['quantity']) $rows[]=$row;
    }
    $result = array();
    foreach ($rows as $row) {
        $extras = array(); $suffix = $row['extras']; unset($row['extras']);
        // App-edited folder requests retain their included wrapping in an exact
        // per-product note. Only use a unique matching row; never guess a rate.
        $wrap_prefix = 'Bij ' . $row['quantity'] . ' × ' . $row['description'] . ': ';
        $same_rows = array_filter($rows, function($other) use ($row) { return $other['quantity'] === $row['quantity'] && $other['description'] === $row['description']; });
        if (count($same_rows) === 1 && strpos($suffix, 'inclusief cadeaupapier') === false) {
            foreach (explode("\n", implode("\n", $notes)) as $note) if (strpos($note, $wrap_prefix) === 0 && preg_match('/inclusief cadeaupapier \(€\s*[\d.,]+ incl\. btw per letter\)/u', $note, $wrap)) $suffix .= ' · ' . $wrap[0];
        }

        if (!empty($order['letterLines']) && in_array($row['article'], array('70280','70281','70282'), true)) {
            $with_logo = preg_match('/eigen logo|logo .* inbegrepen/u', $row['description'].' '.$suffix);
            $row['description'] = ($row['article'] === '70282' ? 'Vormletter groot' : ($row['article'] === '70281' ? 'Spuitletter klein' : 'Spuitletter groot')) . ($with_logo ? ' · eigen logo' : '');
        }
        if (preg_match('/ · logo €\s*([\d.,]+) p\.s\. ex btw inbegrepen/u', $suffix) || strpos($row['description'], ' · eigen logo') !== false || strpos($suffix, 'inclusief eigen logo') !== false) {
            // The saved unit price already includes the logo. Bake-it receives
            // that one price; the logo is a specification, never an extra row.
            $row['description'] = str_replace(' · eigen logo', '', $row['description']) . ' · inclusief logo';
        }
        $suffix = preg_replace('/ · logo €\s*[\d.,]+ p\.s\. ex btw inbegrepen| · inclusief eigen logo/u', '', $suffix);
        if (preg_match('/inclusief cadeaupapier \(€\s*([\d.,]+) incl\. btw per letter\)/u', $suffix, $m)) $extras[] = array('label'=>'Inpakpapier', 'unit'=>(int)round(strik_business_b2b_amount($m[1])/1.09));
        $extra_unit = array_sum(array_column($extras, 'unit'));
        if ($row['unit'] !== null && $extra_unit <= $row['unit'] && $row['total'] === $row['unit']*$row['quantity']) {
            $row['unit'] -= $extra_unit; $row['total'] = $row['unit']*$row['quantity'];
            if ($extras) $row['description'] = str_replace(' · eigen logo', '', $row['description']);
            $result[] = $row;
            foreach ($extras as $extra) $result[] = array('quantity'=>$row['quantity'], 'description'=>$extra['label'].' · '.$row['description'], 'unit'=>$extra['unit'], 'total'=>$extra['unit']*$row['quantity'], 'article'=>'', 'subtext'=>true);
        } else { $row['description'] .= $suffix; $result[]=$row; }
    }
    foreach ($result as &$item) if (preg_match('/^(inpakpapier|cadeaupapier|logo|logokosten)(?: ·|$)/iu', $item['description'])) $item['subtext'] = true;
    unset($item);
    return array('rows'=>$result, 'notes'=>implode("\n", $notes));
}
function strik_business_b2b_entry_help($order) {
    $entry = strik_business_b2b_entry_rows($order);
    $known = count($entry['rows']) > 0 && !preg_match('/^\d+\s*[×x]/mu', $entry['notes']);
    $subtotal = 0; $warnings = array();
    foreach ($entry['rows'] as $row) {
        if ($row['unit'] === null || $row['total'] === null) $known = false;
        else $subtotal += $row['total'];
        if ($row['unit'] !== null && $row['total'] !== null && $row['unit'] * $row['quantity'] !== $row['total']) $warnings[] = 'Bij ' . $row['description'] . ' wijkt aantal × stuksprijs af van het opgeslagen regelbedrag. Controleer de afronding of prijsafspraak.';
        if ($row['article'] === '' && empty($row['subtext'])) $warnings[] = 'Artikelnummer nog invullen voor ' . $row['description'] . '.';
    }
    $agreed = strik_business_b2b_amount($order['totalExVat']);
    $difference = $known && $agreed !== null ? $agreed - $subtotal : null;
    if (!$known) $warnings[] = 'Niet alle stuksprijzen zijn apart vastgelegd. Controleer de orderafspraken; vul ontbrekende bedragen niet automatisch met de huidige folderprijs.';
    if ($agreed === null) $warnings[] = 'De afgesproken totaalbonwaarde ontbreekt.';
    if ($difference !== null && $difference !== 0) $warnings[] = 'De regels wijken af van de afgesproken bonwaarde. Controleer de prijsafspraak of factuurkorting; verwerk het verschil niet nogmaals in de stuksprijs.';
    if (preg_match('/factuurkorting/i', $order['priceAgreement'].' '.$order['invoiceInfo'].' '.$order['importantNotes'])) $warnings[] = 'Er is een factuurkorting afgesproken. Controleer de invoerprijs en het bedrag na factuurkorting hieronder; voorkom dubbele korting.';
    if (!empty($order['cancelled'])) $warnings[] = 'Deze bestelling is geannuleerd.';
    elseif ($order['status'] !== 'akkoord') $warnings[] = 'Dit is nog geen definitieve bestelling.';
    $visible_rows = array_map(function($row) { $row['description'] = strik_business_product_label($row['description']); return $row; }, $entry['rows']);
    return array('entry'=>array(
        'id'=>$order['id'], 'customerName'=>$order['customerName'],
        'delivery'=>strik_business_b2b_full_moment($order),
        'rows'=>$visible_rows, 'notes'=>strik_business_product_label($entry['notes']),
        'subtotal'=>$known ? $subtotal : null, 'total'=>$agreed, 'difference'=>$difference,
        'priceAgreement'=>$order['priceAgreement'], 'invoiceInfo'=>$order['invoiceInfo'],
        'importantNotes'=>$order['importantNotes'], 'paymentMethod'=>isset($order['paymentMethod']) ? $order['paymentMethod'] : 'invoice', 'paidInStore'=>!empty($order['paidInStore']), 'fromWebshop'=>!empty($order['fromWebshop']),
        'warnings'=>array_values(array_unique(array_map('strik_business_product_label', $warnings)))
    ));
}
function strik_business_b2b_entry_table($entry, $internal) {
    if (empty($entry['rows'])) return '';
    $html = '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:13px"><thead><tr style="background:#244b37;color:#fff">';
    foreach (array_merge($internal?array('Art.nr.'):array(), array('Aantal','Omschrijving','Stuksprijs','Bedrag')) as $label) $html.='<th scope="col" align="left" style="padding:10px 7px">'.esc_html($label).'</th>';
    $html.='</tr></thead><tbody>';
    foreach ($entry['rows'] as $row) {
        $subtext = !empty($row['subtext']);
        $description = preg_replace('/(Bezorgkosten · postcode [^·]+) · (automatisch|handmatig) · €[^·]+ incl\. btw/u', '$1', $row['description']);
        $html.='<tr style="vertical-align:top;border-bottom:1px solid #dce3dc' . ($subtext ? ';background:#f4f6f1' : '') . '">';
        if ($internal) $html.='<td style="padding:12px 7px;font-weight:bold">'.esc_html($subtext ? '' : ($row['article']!==''?$row['article']:'—')).'</td>';
        $html.='<td style="padding:12px 7px">'.$row['quantity'].'×</td><td style="padding:12px 7px">'.($subtext ? '<span style="font-size:11px;color:#59675d">' . ($internal ? 'Subtekst' : 'Toeslag') . '</span><br>' : '') . esc_html(strik_business_product_label($description)).'</td><td style="padding:12px 7px;min-width:72px">'.esc_html(strik_business_b2b_money($row['unit'])).'</td><td style="padding:12px 7px;min-width:76px">'.esc_html(strik_business_b2b_money($row['total'])).'</td></tr>';
    }
    return $html.'</tbody></table><p style="font-size:12px;color:#59675d">Stuksprijzen en bedragen zijn exclusief btw.'.($internal?' De stuksprijs is inclusief logo waar vermeld. Inpakpapier staat als subtekst, zonder artikelnummer. Een streepje bij een product betekent: artikelnummer nog te koppelen.':'').'</p>';
}

function strik_business_b2b_confirmation_html($order, $internal = false, $updated = false, $quotation = false) {
    $data = strik_business_b2b_confirmation_data($order);
    $season = $order['season'] === 'kerst' ? 'Kerst' : ($order['season'] === 'sint-kerst' ? 'Sinterklaas & Kerst' : 'Sinterklaas');
    $reference = !empty($order['folderQuote']['reference']) ? $order['folderQuote']['reference'] : 'B2B-' . strtoupper(substr(hash('sha256', $order['id']), 0, 10));
    $paragraph = function ($text) { return nl2br(esc_html($text)); };
    $entry = $quotation ? null : strik_business_b2b_entry_rows($order);
    if (!$quotation) $data['moment'] = strik_business_b2b_full_moment($order);
    $heading = $updated ? 'Uw bestelling is aangepast' : 'Uw bestelling is bevestigd!';
    if ($internal) $heading = $updated ? 'Gewijzigde definitieve bestelling' : 'Definitieve bestelling';
    $kind = $order['status'] === 'offerte' ? 'Offerte' : 'Aanvraagoverzicht';
    if ($quotation) {
        $heading = $order['status'] === 'offerte' ? 'Uw offerte van Strik' : 'Uw aanvraag bij Strik';
        $start = $order['deliveryDate'];
        $end = isset($order['deliveryDateEnd']) ? $order['deliveryDateEnd'] : '';
        $data['moment'] = $start !== '' ? strik_business_quote_delivery_label($start . ($end !== '' && $end !== $start ? ' t/m ' . $end : '')) : 'Nog af te spreken';
    }
    $html = '<!doctype html><html lang="nl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#edf3ed;font-family:Arial,sans-serif;color:#293e30"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:780px;background:#fffdf8;border-radius:8px;overflow:hidden">'
        . '<tr><td style="background:#244b37;padding:32px 28px;color:#ffffff"><div style="color:#e9cc89;font-size:12px;font-weight:bold;letter-spacing:3px">STRIK PATISSERIE</div><p style="font-size:12px;letter-spacing:1px;color:#e9cc89">' . esc_html($season) . ($quotation ? ' · ' . esc_html(strtoupper($kind)) : ($internal ? ' · BAKE-IT · INTERNE BACK-UP' : ' · DEFINITIEVE BESTELBEVESTIGING')) . '</p><h1 style="font-size:28px;line-height:1.2;margin:16px 0">' . esc_html($heading) . '</h1><span style="font-size:13px">Referentie: ' . esc_html($reference) . '</span></td></tr><tr><td style="padding:28px;font-size:15px;line-height:1.55;word-break:break-word">';
    $html .= $internal ? '<p><strong>' . esc_html($data['company']) . '</strong><br>Deze bestelling staat op definitief in de Strik Team app. ' . (!empty($order['fromWebshop']) ? 'Deze bestelling is al via de webshop ingevoerd.' : 'Hieronder staan de gegevens voor invoer in Bake-it.') . '</p>' : '<p>Beste ' . esc_html($data['contact'] !== '' ? $data['contact'] : $data['company']) . ',</p>' . ($quotation ? '<p>' . ($order['status'] === 'offerte' ? 'Hierbij ontvangt u onze offerte op basis van uw wensen.' : 'Hieronder vindt u het overzicht van uw aanvraag, zoals met ons besproken.') . '</p>' : '<p>Bedankt voor uw bestelling bij Strik Patisserie. Hieronder vindt u de definitieve afspraken. Wij maken er met zorg iets feestelijks van.</p>');
    if ($internal) {
        $html .= '<h2 style="font-size:18px;margin:24px 0 10px">Klant en factuurgegevens</h2><p><strong>' . esc_html($data['company']) . '</strong>' . ($data['contact'] !== '' ? '<br>Contactpersoon: ' . esc_html($data['contact']) : '') . '<br>E-mailadres: ' . esc_html($data['email'] !== '' ? $data['email'] : 'Niet ingevuld') . ($data['phone'] !== '' ? '<br>Telefoon: ' . esc_html($data['phone']) : '') . '</p><div style="padding:14px;border-left:3px solid #244b37;background:#f0f5ee"><strong>Factuuradres / factuurmail / inkoopnummer</strong><br>' . $paragraph($order['invoiceInfo'] !== '' ? $order['invoiceInfo'] : 'Factuurgegevens nog niet ingevuld.') . '</div>';
    }
    if ($internal && (!empty($order['fromWebshop']) || !empty($order['paidInStore']) || (isset($order['paymentMethod']) && $order['paymentMethod'] === 'store'))) {
        $handling = !empty($order['fromWebshop']) ? 'Komt via webshop: niet opnieuw invoeren in Bake-it. ' : '';
        $handling .= !empty($order['paidInStore']) ? 'Al betaald: geen factuur sturen.' : 'Nog betalen in winkel: geen aparte B2B-factuur sturen.';
        if (empty($order['paidInStore']) && isset($order['paymentMethod']) && $order['paymentMethod'] === 'store') $handling .= ' Transactie klaarzetten in de winkel.';
        $html .= '<p style="padding:14px;background:#f0f5ee"><strong>' . esc_html($handling) . '</strong></p>';
    }
    if ($internal && $updated && !empty($order['confirmationMail']['backupChanges']) && isset($order['confirmationMail']['backupChangesVersion']) && $order['confirmationMail']['backupChangesVersion'] === $order['confirmationMail']['backupVersion']) {
        $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;border:1px solid #e6bcb7;border-radius:14px;background:#fff3f0"><tr><td colspan="2" style="padding:18px 18px 12px;color:#a32f29"><strong style="font-size:18px">Dit is gewijzigd</strong><br><span style="font-size:12px">Ten opzichte van de vorige bestelling. De volledige actuele bestelling staat hieronder.</span></td></tr>';
        foreach ($order['confirmationMail']['backupChanges'] as $change) {
            $html .= '<tr><td colspan="2" style="padding:12px 18px 6px;border-top:1px solid #eed5d0;color:#a32f29;font-weight:bold">' . esc_html($change['label']) . '</td></tr><tr><td width="50%" valign="top" style="padding:0 12px 16px 18px;font-size:13px;color:#756c67"><strong>Was</strong><br>' . $paragraph($change['before']) . '</td><td width="50%" valign="top" style="padding:0 18px 16px 12px;font-size:13px;color:#a32f29"><strong>Wordt</strong><br>' . $paragraph($change['after']) . '</td></tr>';
        }
        $html .= '</table>';
    }
    $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f5ee;border-radius:14px"><tr><td style="padding:18px"><strong>' . ($quotation ? 'Gewenste levering' : 'LEVERMOMENT') . ' · ' . esc_html($data['moment']) . '</strong><br>' . esc_html($data['method'] !== '' ? $data['method'] : ($quotation ? 'Afhalen of bezorgen nog af te spreken' : 'Afhalen of bezorgen volgens afspraak')) . ($data['address'] !== '' ? '<br><strong>' . (preg_match('/afhal|afhaal|ophal/i', $data['method']) ? 'Afhaallocatie' : 'Bezorgadres') . ':</strong><br>' . $paragraph($data['address']) : '') . '</td></tr></table>';
    $html .= '<h2 style="font-size:19px;margin:28px 0 12px">' . ($quotation ? 'Gekozen producten' : ($internal ? 'Bestelling' : 'Uw bestelling')) . '</h2>';
    if ($quotation) {
        if ($data['products'] !== '') $html .= strik_business_quote_details_html($data['products']);
    } else {
        $html .= strik_business_b2b_entry_table($entry, $internal);
        if ($entry['notes'] !== '') $html .= '<p><strong>Aanvullende orderafspraken</strong><br>' . $paragraph(strik_business_product_label($entry['notes'])) . '</p>';
        $known = count($entry['rows']) > 0 && !preg_match('/^\d+\s*×/mu', $entry['notes']);
        $subtotal = 0;
        foreach ($entry['rows'] as $row) { if ($row['total'] === null) $known = false; else $subtotal += $row['total']; }
        $agreed = strik_business_b2b_amount($data['total']);
        if ($known && $agreed !== null && $agreed !== $subtotal) {
            $html .= '<p style="padding:14px;background:#fff3dc"><strong>Prijsafspraak / verschil met bovenstaande regels: ' . esc_html(strik_business_b2b_money($agreed-$subtotal)) . '</strong>' . ($internal ? '<br>Controleer de prijsafspraak voordat je dit verschil in Bake-it verwerkt.' : '') . '</p>';
        }
        if ($internal && preg_match('/bezorg|lever/i', $data['method']) && !preg_match('/afhal|afhaal|ophal|nog af/i', $data['method']) && !preg_match('/^1 × Bezorgkosten ·/mu', $data['products'])) $html .= '<p style="padding:14px;background:#fff3dc"><strong>Bezorgkosten: losse prijs niet vastgelegd.</strong><br>Controleer of deze inbegrepen zijn in de prijsafspraak.</p>';
    }
    if ($data['legacyLetters'] !== '') $html .= '<p>' . $paragraph($data['legacyLetters']) . '</p>';
    if (count($data['letters'])) {
        if (!$quotation) $html .= '<h3 style="font-size:15px;margin:24px 0 8px">Specificatie chocoladeletters</h3><p style="font-size:12px">' . ($internal ? 'Onderdeel van de bestelling; niet nogmaals als extra artikelen invoeren.' : 'De letters uit uw bestelling, uitgesplitst naar letter en smaak.') . '</p>';
        $html .= '<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">';
        foreach ($data['letters'] as $line) {
            $html .= '<tr><td style="padding:11px 10px 11px 0;border-bottom:1px solid #e2e8df;font-weight:bold;vertical-align:top;white-space:nowrap">' . absint($line['quantity']) . '×</td><td style="padding:11px 0;border-bottom:1px solid #e2e8df"><strong>' . esc_html(($line['style'] === 'vorm' ? 'Vormletter ' : 'Spuitletter ') . $line['letter']) . '</strong> · ' . esc_html($line['chocolate'] . ' · ' . $line['size']) . (!empty($line['withLogo']) ? ' · <strong>Eigen logo</strong>' : '') . (!empty($line['exceptions']) ? '<br><span style="font-size:13px">' . esc_html(implode(', ', $line['exceptions'])) . '</span>' : '') . (!empty($line['decoration']) ? '<br><strong>Decoratie: ' . esc_html($line['decoration']) . '</strong>' : '') . '</td></tr>';
        }
        $html .= '</table>';
    }
    $html .= '<div style="margin-top:24px;padding:4px 18px;background:#fff3dc;border-left:4px solid #c48b37"><h2 style="font-size:17px">Belangrijke afspraken</h2>';
    foreach (array('Logo' => $data['logo'], 'Verpakking' => $data['packaging'], 'Tekst of personalisatie' => $data['text']) as $label => $value) if ($value !== '') $html .= '<p><strong>' . esc_html($label) . '</strong><br>' . $paragraph($value) . '</p>';
    if ($internal && $order['importantNotes'] !== '') $html .= '<p><strong>Interne opmerkingen</strong><br>' . $paragraph($order['importantNotes']) . '</p>';
    if ($internal && preg_match('/cadeaupapier|inpakpapier/i', $data['packaging']) && !preg_match('/inpakpapier|cadeaupapier/i', implode(' ', array_column($entry['rows'], 'description')))) $html .= '<p><strong>Inpakpapier: losse stuksprijs niet vastgelegd.</strong><br>Zie de prijsafspraak; niet automatisch opnieuw berekenen.</p>';
    if ($data['logo'] === '' && $data['packaging'] === '' && $data['text'] === '' && (!$internal || $order['importantNotes'] === '')) $html .= '<p>Geen aanvullende afspraken vastgelegd.</p>';
    $html .= '</div>';
    $html .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:#f0f5ee"><tr><td style="padding:18px"><span style="font-size:12px;letter-spacing:1px">' . ($quotation ? ($order['status'] === 'offerte' ? 'OFFERTETOTAAL EXCL. BTW' : 'PRIJSINDICATIE EXCL. BTW') : 'AFGESPROKEN TOTAAL EXCL. BTW') . '</span><p style="font-size:25px;font-weight:bold;margin:6px 0">' . esc_html($quotation && $data['total'] === '' ? 'Nog af te spreken' : strik_business_b2b_total_label($data['total'])) . '</p>' . ($data['agreement'] !== '' ? '<span style="font-size:13px">' . $paragraph($data['agreement']) . '</span>' : '') . '</td></tr></table>';
    if ($quotation) $html .= '<p style="padding:16px;background:#f0f5ee;border-left:3px solid #244b37">Dit is nog geen definitieve bestelling. ' . ($order['status'] === 'offerte' ? 'Wilt u akkoord geven of iets wijzigen? Antwoord op deze e-mail. Na onze bevestiging is uw bestelling definitief.' : 'Klopt dit overzicht of wilt u iets aanpassen? Antwoord op deze e-mail; we stemmen de prijs en levering samen af.') . '</p>';
    if (!$internal) $html .= '<h2 style="font-size:18px;margin:24px 0 10px">Contactgegevens</h2><p><strong>' . esc_html($data['company']) . '</strong><br>' . esc_html($data['contact']) . '<br>' . esc_html($data['email'] !== '' ? $data['email'] : 'Geen e-mailadres opgegeven') . ($data['phone'] !== '' ? '<br>' . esc_html($data['phone']) : '') . '</p>';
    if ($internal) {
        foreach (array('Productiedatum' => $order['productionDate']) as $label => $value) if ($value !== '') $html .= '<p style="padding-top:12px;border-top:1px solid #e2e8df"><strong>' . esc_html($label) . '</strong><br>' . $paragraph($value) . '</p>';
        $url = 'https://app.strik-patisserie.nl/' . ($order['season'] === 'kerst' ? 'kerst' : 'sinterklaas') . '/b2b';
        $html .= '<p><a style="display:inline-block;background:#244b37;color:#fff;padding:13px 20px;border-radius:24px;text-decoration:none;font-weight:bold" href="' . esc_url($url) . '">Open B2B-bestellingen &rarr;</a></p>';
    } elseif ($quotation) $html .= '<p style="margin-top:24px"><strong>Met vriendelijke groet,<br>Team Strik Patisserie</strong></p>';
    else $html .= '<p style="margin-top:28px">Vragen of een wijziging doorgeven? Antwoord gerust op deze e-mail. Vermeld daarbij uw referentie <strong>' . esc_html($reference) . '</strong>.</p><p><strong>Met feestelijke groet,<br>Team Strik Patisserie</strong></p>';
    return $html . '</td></tr></table></td></tr></table></body></html>';
}
function strik_business_b2b_store_confirmed($order) {
    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    $key = strik_sinterklaas_order_key($order['id']);
    $orders[$key] = $order;
    strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
    $stored = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    return isset($stored[$key]) && $stored[$key] === $order;
}
function strik_business_b2b_send_confirmation($order, $audience, $updated = false) {
    $version = $order['confirmationMail'][$audience === 'customer' ? 'version' : 'backupVersion'];
    $email = $audience === 'customer' ? $order['customerEmail'] : STRIK_SINTERKLAAS_RECIPIENT;
    $key = 'strik_b2b_mail_' . hash('sha256', $order['id'] . '|' . $audience . '|' . $version);
    $receipt = get_option($key, array());
    if (empty($receipt['state']) || $receipt['state'] === 'failed') {
        if (isset($receipt['updated'])) $updated = $receipt['updated'];
        $receipt = array('version' => $version, 'email' => $email, 'state' => 'sending', 'sentAt' => '', 'error' => '', 'updated' => $updated);
        if ($audience === 'backup') $receipt['snapshot'] = strik_business_b2b_mail_content($order, true);
        update_option($key, $receipt, false);
        if (get_option($key) !== $receipt) {
            $receipt['state'] = 'failed'; $receipt['error'] = 'Verzending gestopt: de verzendregistratie kon niet worden opgeslagen. Probeer opnieuw.';
        } else {
            $season = $order['season'] === 'kerst' ? 'Kerst' : ($order['season'] === 'sint-kerst' ? 'Sint & Kerst' : 'Sinterklaas');
            $headers = array('Content-Type: text/html; charset=UTF-8', $audience === 'backup' && is_email($order['customerEmail']) ? 'Reply-To: ' . $order['customerEmail'] : 'Reply-To: Strik Patisserie <info@strik-patisserie.nl>');
            if ($audience === 'backup') {
                $subject = strik_business_b2b_internal_subject($order, $updated ? 'gewijzigd' : 'definitief');
            } else {
                $subject = ($updated ? 'Gewijzigde bestelbevestiging' : 'Definitieve bestelbevestiging') . ' ' . $season . ' - ' . $order['customerName'] . ' - ' . $order['deliveryDate'];
                $subject = function_exists('mb_strtoupper') ? mb_strtoupper($subject, 'UTF-8') : strtoupper($subject);
            }
            $sent = wp_mail($email, $subject, strik_business_b2b_confirmation_html($order, $audience === 'backup', $updated), $headers);
            $receipt['state'] = $sent ? 'sent' : 'failed';
            $receipt['sentAt'] = $sent ? wp_date(DATE_ATOM) : '';
            $receipt['error'] = $sent ? '' : 'Bestelling opgeslagen, maar deze mail is niet verstuurd. Probeer opnieuw.';
            update_option($key, $receipt, false);
            if (get_option($key) !== $receipt) { $receipt['state'] = 'sending'; $receipt['sentAt'] = ''; }
        }
    }
    if ($receipt['state'] === 'sending') $receipt['error'] = 'De verzendstatus is onzeker. Controleer eerst de mailbox; deze versie wordt niet automatisch nogmaals verstuurd.';
    $order['confirmationMail'][$audience] = $receipt;
    if ($audience === 'backup' && $receipt['state'] === 'sent' && isset($receipt['snapshot'])) $order['confirmationMail']['lastBackupSnapshot'] = $receipt['snapshot'];
    if ($audience === 'backup') {
        $order['confirmationEmailedAt'] = $receipt['sentAt'];
        $order['confirmationEmailError'] = $receipt['error'];
    }
    return $order;
}
function strik_business_b2b_send_quotation($order) {
    // Called inside the same database lock as ordinary order updates. Claim a
    // durable per-version receipt before sending; uncertain attempts stay put.
    $version = $order['quotationMail']['version'];
    $key = 'strik_b2b_mail_' . hash('sha256', $order['id'] . '|quotation|' . $version);
    $receipt = get_option($key, array());
    if (empty($receipt['state']) || $receipt['state'] === 'failed') {
        $receipt = array('version' => $version, 'email' => $order['customerEmail'], 'state' => 'sending', 'sentAt' => '', 'error' => '');
        update_option($key, $receipt, false);
        if (get_option($key) !== $receipt) {
            $receipt['state'] = 'failed'; $receipt['error'] = 'Verzending gestopt: de verzendregistratie kon niet worden opgeslagen.';
        } else {
            $sent = wp_mail($order['customerEmail'], strik_business_b2b_quotation_subject($order), strik_business_b2b_confirmation_html($order, false, false, true), array('Content-Type: text/html; charset=UTF-8', 'Reply-To: Strik Patisserie <info@strik-patisserie.nl>'));
            $receipt['state'] = $sent ? 'sent' : 'failed';
            $receipt['sentAt'] = $sent ? wp_date(DATE_ATOM) : '';
            $receipt['error'] = $sent ? '' : 'De mail is niet verstuurd. Je kunt dezelfde versie opnieuw proberen.';
            update_option($key, $receipt, false);
            if (get_option($key) !== $receipt) { $receipt['state'] = 'sending'; $receipt['sentAt'] = ''; }
        }
    }
    if ($receipt['state'] === 'sending') $receipt['error'] = 'De verzendstatus is onzeker. Controleer eerst de mailbox; deze versie wordt niet automatisch opnieuw verstuurd.';
    $order['quotationMail']['customer'] = $receipt;
    return $order;
}
}

if (!function_exists('strik_sinterklaas_b2b_save')) {
function strik_sinterklaas_b2b_save($request) {
    return strik_business_b2b_locked(function () use ($request) { return strik_sinterklaas_b2b_save_unlocked($request); });
}
function strik_sinterklaas_b2b_save_unlocked($request) {
    $season_check = strik_holiday_guard($request, 'business'); if (is_wp_error($season_check)) return $season_check;
    $params = $request->get_json_params();
    if (!is_array($params)) {
        return new WP_Error('strik_sinterklaas_invalid_json', 'Geen geldige B2B-bestelling ontvangen.', array('status' => 400));
    }

    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    $id = isset($params['id']) ? strik_sinterklaas_text($params['id'], 120) : '';
    $existing = $id !== '' && isset($orders[strik_sinterklaas_order_key($id)])
        ? $orders[strik_sinterklaas_order_key($id)]
        : array();
    if (!empty($params['previewCustomerQuotation']) || !empty($params['sendCustomerQuotation'])) {
        if (empty($existing) || !in_array($existing['status'], array('aanvraag', 'offerte'), true) || !empty($existing['cancelled']) || strpos($existing['id'], 'historie-') === 0) return new WP_Error('quotation_not_active', 'Alleen een actieve aanvraag of offerte kan op deze manier worden gemaild.', array('status' => 409));
        if (trim($existing['orderText']) === '' && empty($existing['letterLines'])) return new WP_Error('quotation_empty', 'Voeg eerst de producten of een omschrijving van de aanvraag toe.', array('status' => 400));
        $order = strik_business_b2b_prepare_confirmation($existing);
        if (!empty($params['previewCustomerQuotation'])) return rest_ensure_response(array('order' => $order, 'subject' => strik_business_b2b_quotation_subject($order), 'html' => strik_business_b2b_confirmation_html($order, false, false, true)));
        if (empty($params['quotationVersion']) || !hash_equals($order['quotationMail']['version'], (string) $params['quotationVersion'])) return new WP_Error('quotation_changed', 'De aanvraag, offerte of ontvanger is intussen gewijzigd. Open het mailvoorbeeld opnieuw.', array('status' => 409));
        if (!is_email($order['customerEmail'])) return new WP_Error('quotation_missing_email', 'Vul eerst een geldig e-mailadres bij de aanvraag of offerte in.', array('status' => 400));
        if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('quotation_storage', 'Verzending gestopt: de aanvraag of offerte kon niet worden opgeslagen.', array('status' => 503));
        $order = strik_business_b2b_send_quotation($order);
        if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('quotation_receipt_storage', 'Verzending verwerkt, maar de mailstatus kon niet worden opgeslagen. Haal de gegevens opnieuw op; dezelfde versie wordt niet dubbel verstuurd.', array('status' => 503));
        return rest_ensure_response($order);
    }
    if (!empty($params['previewCustomerConfirmation']) || !empty($params['sendCustomerConfirmation'])) {
        if (empty($existing) || $existing['status'] !== 'akkoord' || !empty($existing['cancelled'])) return new WP_Error('confirmation_not_final', 'Alleen een actieve definitieve bestelling kan worden bevestigd.', array('status' => 409));
        $order = strik_business_b2b_prepare_confirmation($existing);
        if (!empty($params['previewCustomerConfirmation'])) {
            $previous = isset($order['confirmationMail']['customer']) ? $order['confirmationMail']['customer'] : array();
            $updated = isset($previous['version']) && $previous['version'] === $order['confirmationMail']['version'] ? !empty($previous['updated']) : !empty($previous['sentAt']);
            return rest_ensure_response(array('order' => $order, 'html' => strik_business_b2b_confirmation_html($order, false, $updated)));
        }
        if (empty($params['confirmationVersion']) || !hash_equals($order['confirmationMail']['version'], (string) $params['confirmationVersion'])) return new WP_Error('confirmation_changed', 'De bestelling is intussen gewijzigd. Open het mailvoorbeeld opnieuw en controleer de nieuwe gegevens.', array('status' => 409));
        if (!is_email($order['customerEmail'])) return new WP_Error('confirmation_missing_email', 'Vul eerst een geldig e-mailadres bij de bestelling in.', array('status' => 400));
        if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('confirmation_storage', 'Verzending gestopt: de bestelling kon niet worden opgeslagen.', array('status' => 503));
        $updated = !empty($order['confirmationMail']['customer']['sentAt']);
        $order = strik_business_b2b_send_confirmation($order, 'backup', $updated);
        $order = strik_business_b2b_send_confirmation($order, 'customer', $updated);
        if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('confirmation_receipt_storage', 'De verzending is verwerkt, maar de status kon niet bij de bestelling worden opgeslagen. Probeer opnieuw; dezelfde versie wordt niet dubbel verstuurd.', array('status' => 503));
        return rest_ensure_response($order);
    }
    $validation_error = null;
    $order = strik_sinterklaas_sanitize_b2b_order(array_merge(is_array($existing) ? $existing : array(), $params), is_array($existing) ? $existing : array(), $validation_error);

    if ($order === null) {
        return new WP_Error('strik_sinterklaas_invalid_b2b_order', $validation_error, array('status' => 400));
    }

    if (!empty($existing)) {
        $previous = strik_business_b2b_prepare_confirmation($existing);
        $order['confirmationMail'] = $previous['confirmationMail'];
        $order['quotationMail'] = $previous['quotationMail'];
    }
    $order = strik_business_b2b_prepare_confirmation($order);
    $became_confirmed = $order['status'] === 'akkoord'
        && (empty($existing) || (isset($existing['status']) && $existing['status'] !== 'akkoord'));
    $before = !empty($existing) ? strik_business_b2b_mail_content($existing, true) : array();
    $after = strik_business_b2b_mail_content($order, true);
    $details_changed = !empty($existing) && $before !== $after;
    if ($became_confirmed) {
        $order['confirmationMail']['backupChanges'] = array();
        $order['confirmationMail']['backupChangesVersion'] = $order['confirmationMail']['backupVersion'];
    } elseif ($details_changed) {
        $baseline = isset($order['confirmationMail']['lastBackupSnapshot']) ? $order['confirmationMail']['lastBackupSnapshot'] : $before;
        $changes = strik_business_b2b_order_changes($baseline, $after);
        $order['confirmationMail']['backupChanges'] = count($changes) ? $changes : strik_business_b2b_order_changes($before, $after);
        $order['confirmationMail']['backupChangesVersion'] = $order['confirmationMail']['backupVersion'];
    }
    if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('b2b_storage_failed', 'De bestelling kon niet worden opgeslagen. Er is geen mail verstuurd.', array('status' => 503));
    $retry_requested = !empty($params['resendConfirmation']) && $order['status'] === 'akkoord';
    $skip_historical_import = empty($existing) && $order['source'] === 'excel';
    // Administrative registration of an already completed order may explicitly omit the internal notification.
    $skip_completed_registration = empty($existing) && !empty($params['skipCompletedOrderNotification'])
        && !empty($order['productionDone']) && !empty($order['delivered'])
        && $order['deliveryDate'] !== '' && $order['deliveryDate'] < wp_date('Y-m-d');
    if ($order['status'] === 'akkoord' && empty($order['cancelled']) && !$skip_historical_import && !$skip_completed_registration && ($became_confirmed || $details_changed || $retry_requested)) {
        $order = strik_business_b2b_send_confirmation($order, 'backup', !$became_confirmed);
        if (!strik_business_b2b_store_confirmed($order)) return new WP_Error('confirmation_receipt_storage', 'Bestelling opgeslagen; de mailstatus kon niet worden bijgewerkt. Probeer opnieuw; dezelfde versie wordt niet dubbel verstuurd.', array('status' => 503));
    }

    return rest_ensure_response($order);
}
}

if (!function_exists('strik_sinterklaas_create_b2b_confirmation_body')) {
function strik_sinterklaas_create_b2b_confirmation_body($order, $is_new_confirmation = true) {
    $fields = array(
        'Klant' => $order['customerName'],
        'Contactpersoon' => $order['contactName'],
        'E-mail klant' => $order['customerEmail'],
        'Telefoon' => $order['phone'],
        'Leverdatum' => $order['deliveryDate'],
        'Einde gewenste leverperiode' => isset($order['deliveryDateEnd']) ? $order['deliveryDateEnd'] : '',
        'Gewenste leverweek' => isset($order['deliveryWeek']) ? $order['deliveryWeek'] : '',
        'Afdeling' => $order['department'],
        'Bestelling' => $order['orderText'],
        'Logo' => $order['logo'],
        'Tekst' => $order['textInstructions'],
        'Verpakking' => $order['packaging'],
        'Belangrijke opmerkingen' => $order['importantNotes'],
        'Levering / afhalen' => $order['deliveryMethod'],
        'Bezorgadres' => $order['deliveryAddress'],
        'Prijsafspraak' => $order['priceAgreement'],
        'Totaal ex btw' => $order['totalExVat'],
        'Factuurgegevens' => $order['invoiceInfo'],
    );
    $lines = array($is_new_confirmation ? 'Nieuwe definitieve B2B-bestelling.' : 'Bijgewerkte definitieve B2B-bestelling: gebruik deze versie.', (!empty($order['fromWebshop']) ? 'Komt via webshop: niet opnieuw invoeren in Bake-it. Controleer de productieplanning.' : 'Zet deze bestelling in Bake-it en controleer de productieplanning.'), '');
    foreach ($fields as $label => $value) {
        $lines[] = $label . ': ' . ($value !== '' ? $value : 'nog niet ingevuld');
    }
    if (!empty($order['productionDate'])) $lines[] = 'Optioneel geplande productiedag: ' . $order['productionDate'];
    if (!empty($order['letterOrderText'])) $lines[] = 'Oude vrije letteromschrijving: ' . $order['letterOrderText'];
    if (!empty($order['letterLines'])) {
        $lines[] = 'Chocoladeletterregels:';
        foreach ($order['letterLines'] as $line) $lines[] = sprintf('%d x %s - %s %s - %s%s', $line['quantity'], $line['letter'], $line['chocolate'], $line['style'], $line['size'], !empty($line['exceptions']) ? ' - VEREIST: ' . implode(', ', $line['exceptions']) : '') . ((isset($line['withLogo']) ? $line['withLogo'] : !empty($order['logo'])) ? ' - EIGEN LOGO' : '') . (!empty($line['decoration']) ? ' - DECORATIE: ' . $line['decoration'] : '');
    }
    $lines[] = '';
    $lines[] = 'Order-id: ' . $order['id'];
    $lines[] = 'Dit is de back-upkopie van de bestelling uit de Strik Team app.';
    return implode("\n", $lines);
}
}

if (!function_exists('strik_sinterklaas_delete_order')) {
function strik_sinterklaas_delete_order($request, $option_name) {
    $id = strik_sinterklaas_request_id($request);
    if ($id === '') {
        return new WP_Error('strik_sinterklaas_missing_id', 'Geen bestelling gekozen om te verwijderen.', array('status' => 400));
    }

    $orders = strik_sinterklaas_get_orders($option_name);
    $key = strik_sinterklaas_order_key($id);

    if (!isset($orders[$key])) {
        return rest_ensure_response(array('deleted' => false, 'id' => $id));
    }

    unset($orders[$key]);
    strik_sinterklaas_save_orders($option_name, $orders);

    return rest_ensure_response(array('deleted' => true, 'id' => $id));
}
}

if (!function_exists('strik_sinterklaas_letter_delete')) {
function strik_sinterklaas_letter_delete($request) {
    return strik_sinterklaas_letters_locked(function () use ($request) { return strik_sinterklaas_letter_delete_unlocked($request); });
}
function strik_sinterklaas_letter_delete_unlocked($request) {
    $season_check = strik_holiday_guard($request, 'letters'); if (is_wp_error($season_check)) return $season_check;
    return strik_sinterklaas_delete_order($request, STRIK_SINTERKLAAS_LETTERS_OPTION_NAME);
}
}

if (!function_exists('strik_sinterklaas_b2b_delete')) {
function strik_sinterklaas_b2b_delete($request) {
    return strik_business_b2b_locked(function () use ($request) { return strik_sinterklaas_b2b_delete_unlocked($request); });
}
function strik_sinterklaas_b2b_delete_unlocked($request) {
    $season_check = strik_holiday_guard($request, 'business'); if (is_wp_error($season_check)) return $season_check;
    $id = strik_sinterklaas_request_id($request);
    $params = $request->get_json_params();
    $reason = is_array($params) && isset($params['reason']) ? strik_sinterklaas_text($params['reason'], 40) : '';
    $reason_note = is_array($params) && isset($params['reasonNote']) ? strik_sinterklaas_textarea($params['reasonNote'], 500) : '';
    $reason_labels = array(
        'geannuleerd_door_klant' => 'Geannuleerd door klant',
        'verkeerd_ingevoerd' => 'Verkeerd ingevoerd',
        'anders' => 'Anders',
    );
    if ($id === '' || !isset($reason_labels[$reason]) || ($reason === 'anders' && $reason_note === '')) {
        return new WP_Error('strik_sinterklaas_invalid_delete', 'Kies een reden voor het verwijderen en licht Anders toe.', array('status' => 400));
    }

    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    $key = strik_sinterklaas_order_key($id);
    if (!isset($orders[$key])) return rest_ensure_response(array('deleted' => false, 'id' => $id));

    $order = $orders[$key];
    if (!isset($order['status']) || $order['status'] === 'akkoord') {
        $lines = array(
            'LET OP: deze definitieve B2B-bestelling is verwijderd uit de Strik Team app.',
            'Reden: ' . $reason_labels[$reason] . ($reason_note !== '' ? ' - ' . $reason_note : ''),
            '',
            'Klant: ' . $order['customerName'],
            'Leverdatum: ' . $order['deliveryDate'],
            'Bestelling: ' . $order['orderText'],
            'Alleen chocoladeletters: ' . (isset($order['letterOrderText']) ? $order['letterOrderText'] : ''),
            'Letterregels: ' . wp_json_encode(isset($order['letterLines']) ? $order['letterLines'] : array()),
            'Order-id: ' . $order['id'],
            '',
            'Controleer Bake-it en de productieplanning; daar wordt niets automatisch verwijderd.',
        );
        $sent = wp_mail(
            STRIK_SINTERKLAAS_RECIPIENT,
            'LET OP: DEFINITIEVE B2B-BESTELLING VERWIJDERD - ' . $order['customerName'],
            implode("\n", $lines),
            array('Content-Type: text/plain; charset=UTF-8')
        );
        if (!$sent) return new WP_Error('strik_sinterklaas_delete_mail_failed', 'Verwijderen gestopt: de waarschuwingsmail kon niet worden verstuurd.', array('status' => 503));
    }

    unset($orders[$key]);
    strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
    return rest_ensure_response(array('deleted' => true, 'id' => $id));
}
}

if (!function_exists('strik_business_b2b_delivery_window')) {
function strik_business_b2b_delivery_window($order) {
    $type = isset($order['deliveryWindowType']) ? $order['deliveryWindowType'] : 'date';
    $start = isset($order['deliveryDate']) ? $order['deliveryDate'] : '';
    $end = isset($order['deliveryDateEnd']) ? $order['deliveryDateEnd'] : '';
    $week = isset($order['deliveryWeek']) ? $order['deliveryWeek'] : '';
    if (!empty($order['sourceSheet']) && preg_match('/__STRIK_LEVERPERIODE__(range|week)\|([^|]*)\|([^|]*)$/', $order['sourceSheet'], $m)) {
        $type = $m[1]; $end = $m[2]; $week = $m[3];
    }
    $valid = function ($value) {
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) return false;
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('Europe/Amsterdam'));
        return $date && $date->format('Y-m-d') === $value;
    };
    if ($type === 'week' && preg_match('/^(\d{4})-W(\d{2})$/', $week, $m)) {
        $monday = (new DateTimeImmutable('today', new DateTimeZone('Europe/Amsterdam')))->setISODate((int) $m[1], (int) $m[2], 1);
        if ($monday->format('o-\WW') !== $week) return null;
        return array('start' => $monday->format('Y-m-d'), 'end' => $monday->modify('+6 days')->format('Y-m-d'), 'type' => 'week');
    }
    if (!$valid($start)) return null;
    return array('start' => $start, 'end' => $type === 'range' && $valid($end) && $end >= $start ? $end : $start, 'type' => $type);
}

function strik_business_b2b_attention($order, $today) {
    if (!is_array($order) || empty($order['id']) || strpos($order['id'], 'historie-') === 0 || !empty($order['cancelled']) || !empty($order['delivered'])) return null;
    $status = isset($order['status']) ? $order['status'] : 'aanvraag';
    if ($status !== 'akkoord' || !empty($order['entered']) || !empty($order['fromWebshop'])) return null;
    $window = strik_business_b2b_delivery_window($order);
    if (!$window || $window['end'] < $today) return null;
    $timezone = new DateTimeZone('Europe/Amsterdam');
    $days = (int) (new DateTimeImmutable($today, $timezone))->diff(new DateTimeImmutable($window['start'], $timezone))->format('%r%a');
    // One reminder on the calendar day before the first possible delivery.
    if ($days !== 1) return null;
    $reason = 'not-entered';
    $stage = 'one-day';
    return array('reason' => $reason, 'stage' => $stage, 'days' => $days, 'window' => $window,
        // Changing a period's end or its display type must not send another reminder.
        'version' => hash('sha256', wp_json_encode(array($order['id'], $window['start'], $reason, $stage))));
}

function strik_business_b2b_attention_html($order, $attention) {
    $data = strik_business_b2b_confirmation_data($order);
    $title = 'Morgen leveren, nog invoeren';
    $action = 'Deze bestelling is definitief, maar nog niet als ingevoerd gemarkeerd. Voer de bestelling in Bake-it in en vink in de B2B-lijst aan dat deze is ingevoerd.';
    $season = $order['season'] === 'kerst' ? 'Kerst' : ($order['season'] === 'sint-kerst' ? 'Sint & Kerst' : 'Sinterklaas');
    $url = 'https://app.strik-patisserie.nl/' . ($order['season'] === 'kerst' ? 'kerst' : 'sinterklaas') . '/b2b';
    $p = function ($text) { return nl2br(esc_html($text)); };
    $html = '<!doctype html><html lang="nl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#edf3ed;font-family:Arial,sans-serif;color:#293e30"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:680px;background:#fffdf8;border-radius:22px;overflow:hidden"><tr><td style="padding:28px;background:#244b37;color:#fff"><p style="color:#e9cc89;font-size:12px;letter-spacing:2px">STRIK PATISSERIE · INTERNE CONTROLE</p><p>' . esc_html($season) . '</p><h1 style="font-size:26px;line-height:1.2">' . esc_html($title) . '</h1><strong>' . esc_html($data['company']) . '</strong></td></tr><tr><td style="padding:28px;font-size:15px;line-height:1.55">';
    $html .= '<p style="padding:18px;background:#fff2d7;border-radius:12px"><strong>' . ($attention['window']['type'] === 'date' ? 'Levering morgen' : 'Eerste mogelijke levering morgen') . '</strong><br>' . esc_html($action) . '</p>';
    $html .= '<h2 style="font-size:18px">Levering</h2><p><strong>' . esc_html($data['moment']) . '</strong><br>' . esc_html($data['method'] ?: 'Leverwijze nog afspreken') . ($data['address'] !== '' ? '<br>' . $p($data['address']) : '') . '</p>';
    $html .= '<p><strong>Fase:</strong> Definitief<br><strong>Bake-it:</strong> ' . (!empty($order['entered']) ? 'Gemarkeerd als ingevoerd' : 'Nog niet gemarkeerd als ingevoerd') . '</p>';
    $html .= '<h2 style="font-size:18px">Bestelling</h2>' . strik_business_quote_details_html($data['products']);
    foreach ($data['letters'] as $line) $html .= '<p><strong>' . absint($line['quantity']) . '× ' . esc_html(($line['style'] === 'vorm' ? 'Vormletter ' : 'Spuitletter ') . $line['letter']) . '</strong> · ' . esc_html($line['chocolate'] . ' · ' . $line['size']) . (!empty($line['withLogo']) ? ' · <strong>Eigen logo</strong>' : '') . (!empty($line['exceptions']) ? '<br>' . esc_html(implode(', ', $line['exceptions'])) : '') . (!empty($line['decoration']) ? '<br><strong>Decoratie: ' . esc_html($line['decoration']) . '</strong>' : '') . '</p>';
    if ($data['legacyLetters'] !== '') $html .= '<p>' . $p($data['legacyLetters']) . '</p>';
    foreach (array('Logo' => $data['logo'], 'Verpakking' => $data['packaging'], 'Tekst' => $data['text'], 'Interne opmerkingen' => $order['importantNotes']) as $label => $value) if ($value !== '') $html .= '<p><strong>' . esc_html($label) . '</strong><br>' . $p($value) . '</p>';
    $html .= '<h2 style="font-size:18px">Contact</h2><p>' . $p(implode("\n", array_filter(array($data['company'], $data['contact'], $data['email'], $data['phone'])))) . '</p><p><strong>Afgesproken totaal:</strong> ' . esc_html(strik_business_b2b_total_label($data['total'])) . ' excl. btw</p>';
    return $html . '<p><a href="' . esc_url($url) . '" style="display:inline-block;padding:13px 20px;background:#244b37;color:#fff;border-radius:24px;text-decoration:none;font-weight:bold">Open B2B-bestellingen &rarr;</a></p><p style="font-size:12px;color:#637568">Automatische interne controle. Deze mail gaat uitsluitend naar info@strik-patisserie.nl.</p></td></tr></table></td></tr></table></body></html>';
}

function strik_business_b2b_reminders_unlocked($today, $dry_run = false) {
    $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
    $result = array('date' => $today, 'eligible' => 0, 'sent' => 0, 'failed' => 0, 'uncertain' => 0, 'alreadySent' => 0, 'dryRun' => $dry_run);
    foreach ($orders as $key => $order) {
        if (!strik_holiday_order_open($order,'business')) continue;
        $attention = strik_business_b2b_attention($order, $today);
        if (!$attention) continue;
        $result['eligible']++;
        $receipt_key = 'strik_b2b_attention_' . $attention['version'];
        $receipt = get_option($receipt_key, array());
        if (!empty($receipt['state']) && $receipt['state'] === 'sent') { $orders[$key]['attentionMail'] = $receipt; $orders[$key]['reminderEmailedAt'] = $receipt['sentAt']; $orders[$key]['reminderEmailError'] = ''; $result['alreadySent']++; continue; }
        if (!empty($receipt['state']) && $receipt['state'] === 'sending') { $orders[$key]['attentionMail'] = $receipt; $orders[$key]['reminderEmailError'] = 'Verzendstatus onzeker; controleer de mailbox.'; $result['uncertain']++; continue; }
        if ($dry_run) continue;
        $receipt = array('state' => 'sending', 'version' => $attention['version'], 'reason' => $attention['reason'], 'stage' => $attention['stage'], 'sentAt' => '', 'error' => '');
        update_option($receipt_key, $receipt, false);
        if (get_option($receipt_key) !== $receipt) { $orders[$key]['reminderEmailError'] = 'Interne controlewaarschuwing gestopt: verzendregistratie kon niet worden opgeslagen.'; $result['failed']++; continue; }
        $subject = strik_business_b2b_internal_subject($order, 'morgen leveren, nog invoeren');
        try {
            $sent = wp_mail(STRIK_SINTERKLAAS_RECIPIENT, $subject, strik_business_b2b_attention_html($order, $attention), array('Content-Type: text/html; charset=UTF-8'));
            $receipt['state'] = $sent ? 'sent' : 'failed';
            $receipt['sentAt'] = $sent ? wp_date(DATE_ATOM) : '';
            $receipt['error'] = $sent ? '' : 'Interne controlewaarschuwing kon niet worden verstuurd.';
        } catch (Throwable $error) {
            $receipt['state'] = 'sending';
            $receipt['error'] = 'Verzendstatus onzeker; controleer de mailbox voordat opnieuw wordt verstuurd.';
        }
        update_option($receipt_key, $receipt, false);
        if (get_option($receipt_key) !== $receipt) { $receipt['state'] = 'sending'; $receipt['sentAt'] = ''; $receipt['error'] = 'Verzendstatus onzeker; controleer de mailbox.'; }
        $result[$receipt['state'] === 'sent' ? 'sent' : ($receipt['state'] === 'failed' ? 'failed' : 'uncertain')]++;
        $orders[$key]['attentionMail'] = $receipt;
        $orders[$key]['reminderEmailedAt'] = $receipt['sentAt'];
        $orders[$key]['reminderEmailError'] = $receipt['error'];
    }
    if (!$dry_run) strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME, $orders);
    return $result;
}

function strik_business_b2b_send_reminders($request) {
    $params = $request->get_json_params();
    $dry_run = is_array($params) && !empty($params['dryRun']);
    $today = (new DateTimeImmutable('today', new DateTimeZone('Europe/Amsterdam')))->format('Y-m-d');
    $result = strik_business_b2b_locked(function () use ($today, $dry_run) { return strik_business_b2b_reminders_unlocked($today, $dry_run); });
    return is_wp_error($result) ? $result : rest_ensure_response($result);
}
}


if (!function_exists('strik_business_mailing_selection')) {
function strik_business_mailing_selection($value) {
    return in_array($value, array('sint', 'kerst', 'sint-kerst'), true) ? $value : 'sint';
}
function strik_business_mailing_key($year, $selection) {
    return $selection === 'sint' ? $year : $year . ':' . $selection;
}
function strik_business_mailing_contacts($campaigns) {
    $book = get_option('strik_business_mailing_contacts_v1', null);
    if (is_array($book) && isset($book['customers'], $book['revision'])) return $book;
    // Start with the newest saved campaign, retaining contacts from older years.
    krsort($campaigns);
    $customers = array();
    $seen = array();
    foreach ($campaigns as $campaign) {
        foreach (isset($campaign['customers']) ? $campaign['customers'] : array() as $customer) {
            $recipients = array();
            foreach ($customer['recipients'] as $recipient) {
                $email = strtolower(trim($recipient['email']));
                if (isset($seen[$email])) {
                    // Never lose an unsubscribe when joining historical lists.
                    if (!empty($recipient['doNotEmail'])) {
                        foreach ($customers as &$saved_customer) foreach ($saved_customer['recipients'] as &$saved_recipient) {
                            if (strtolower($saved_recipient['email']) === $email) $saved_recipient['doNotEmail'] = true;
                        }
                        unset($saved_customer, $saved_recipient);
                    }
                    continue;
                }
                $seen[$email] = true;
                $recipient['sent'] = array();
                $recipients[] = $recipient;
            }
            if (!$recipients) continue;
            unset($customer['ordered'], $customer['orderedAt']);
            $customer['recipients'] = $recipients;
            $customers[] = $customer;
        }
    }
    return array('revision' => 0, 'customers' => strik_business_mailing_address_book($customers));
}
function strik_business_mailing_address_book($customers) {
    $result = array(); $seen = array(); $groups = array();
    foreach ($customers as $customer) {
        unset($customer['ordered'], $customer['orderedAt']);
        $group = strtolower(trim($customer['company']));
        if ($group === '') $group = $customer['id'];
        if (!isset($groups[$group])) {
            $groups[$group] = count($result);
            $copy = $customer; $copy['recipients'] = array();
            $result[] = $copy;
        }
        $ci = $groups[$group];
        foreach ($customer['recipients'] as $recipient) {
            $email = strtolower(trim($recipient['email']));
            if (isset($seen[$email])) {
                if (!empty($recipient['doNotEmail'])) {
                    $indices = $seen[$email];
                    $result[$indices[0]]['recipients'][$indices[1]]['doNotEmail'] = true;
                }
                continue;
            }
            $seen[$email] = array($ci, count($result[$ci]['recipients']));
            $recipient['sent'] = array();
            $result[$ci]['recipients'][] = $recipient;
        }
    }
    return array_values(array_filter($result, function ($customer) { return !empty($customer['recipients']); }));
}
function strik_business_mailing_overlay($campaign, $book) {
    $history = array(); $states = array();
    foreach (isset($campaign['customers']) ? $campaign['customers'] : array() as $customer) {
        foreach ($customer['recipients'] as $recipient) {
            $email = strtolower(trim($recipient['email']));
            $history[$email] = isset($recipient['sent']) ? $recipient['sent'] : array();
            $states[$email] = array('ordered' => !empty($customer['ordered']), 'orderedAt' => isset($customer['orderedAt']) ? $customer['orderedAt'] : '');
        }
    }
    $customers = $book['customers'];
    foreach ($customers as &$customer) {
        $customer['ordered'] = false; $customer['orderedAt'] = '';
        foreach ($customer['recipients'] as &$recipient) {
            $email = strtolower(trim($recipient['email']));
            $recipient['sent'] = isset($history[$email]) ? $history[$email] : array();
            if (!empty($states[$email]['ordered'])) {
                $customer['ordered'] = true; $customer['orderedAt'] = $states[$email]['orderedAt'];
            }
        }
        unset($recipient);
    }
    unset($customer);
    $campaign['customers'] = $customers;
    $campaign['contactsRevision'] = $book['revision'];
    return $campaign;
}
}

if (!function_exists('strik_sinterklaas_mailing_clean')) {
function strik_sinterklaas_mailing_clean($input, $existing = array()) {
    $customers = array(); $history_by_email = array();
    foreach (isset($existing['customers']) ? $existing['customers'] : array() as $old_customer) foreach ($old_customer['recipients'] as $old_recipient) $history_by_email[strtolower($old_recipient['email'])] = isset($old_recipient['sent']) ? $old_recipient['sent'] : array();
    foreach (array_slice(isset($input['customers']) && is_array($input['customers']) ? $input['customers'] : array(), 0, 2000) as $customer) {
        if (!is_array($customer)) continue;
        $customer_id = strik_sinterklaas_text(isset($customer['id']) ? $customer['id'] : '', 100);
        if ($customer_id === '') $customer_id = strik_sinterklaas_create_id('mailcustomer', isset($customer['company']) ? $customer['company'] : '');
        $recipients = array();
        foreach (array_slice(isset($customer['recipients']) && is_array($customer['recipients']) ? $customer['recipients'] : array(), 0, 30) as $recipient) {
            if (!is_array($recipient)) continue;
            $email = strik_sinterklaas_email(isset($recipient['email']) ? $recipient['email'] : '');
            if ($email === '') continue;
            $recipient_id = strik_sinterklaas_text(isset($recipient['id']) ? $recipient['id'] : '', 100);
            if ($recipient_id === '') $recipient_id = strik_sinterklaas_create_id('mailaddress', $email);
            // Delivery history belongs to the server, never to a stale browser.
            $sent = isset($history_by_email[strtolower($email)]) ? $history_by_email[strtolower($email)] : array();
            $interests = array_values(array_intersect(array('sint', 'kerst'), isset($recipient['interests']) && is_array($recipient['interests']) ? $recipient['interests'] : array()));
            $recipients[] = array('id' => $recipient_id, 'contactName' => strik_sinterklaas_text(isset($recipient['contactName']) ? $recipient['contactName'] : '', 160), 'email' => $email, 'doNotEmail' => !empty($recipient['doNotEmail']), 'sent' => $sent, 'interests' => $interests, 'consentAt' => strik_sinterklaas_text(isset($recipient['consentAt']) ? $recipient['consentAt'] : '', 80), 'consentSource' => strik_sinterklaas_text(isset($recipient['consentSource']) ? $recipient['consentSource'] : '', 160));
        }
        $customers[] = array('id' => $customer_id, 'company' => strik_sinterklaas_text(isset($customer['company']) ? $customer['company'] : '', 180), 'notes' => strik_sinterklaas_textarea(isset($customer['notes']) ? $customer['notes'] : '', 1600), 'ordered' => !empty($customer['ordered']), 'orderedAt' => strik_sinterklaas_text(isset($customer['orderedAt']) ? $customer['orderedAt'] : '', 80), 'recipients' => $recipients);
    }
    $result = array('year' => strik_sinterklaas_year(isset($input['year']) ? $input['year'] : ''), 'selection' => strik_business_mailing_selection(isset($input['selection']) ? $input['selection'] : 'sint'), 'customers' => $customers, 'updatedAt' => wp_date(DATE_ATOM));
    foreach (array('subject', 'reminder1Subject', 'reminder2Subject') as $key) $result[$key] = strik_sinterklaas_text(isset($input[$key]) ? $input[$key] : '', 240);
    foreach (array('body', 'reminder1Body', 'reminder2Body') as $key) $result[$key] = strik_sinterklaas_textarea(isset($input[$key]) ? $input[$key] : '', 12000);
    foreach (array('folderUrl', 'kerstFolderUrl') as $key) $result[$key] = esc_url_raw(isset($input[$key]) ? $input[$key] : '');
    return $result;
}
}

if (!function_exists('strik_sinterklaas_mailing_response')) {
function strik_sinterklaas_mailing_response($campaign) {
    if (!is_array($campaign)) $campaign = array();
    $campaign['mailTemplateVersion'] = 'strik-seasons-v1';
    $campaign['mailingSeasonsVersion'] = 'shared-v1';
    return rest_ensure_response($campaign);
}
}

if (!function_exists('strik_sinterklaas_mailing_get')) {
function strik_sinterklaas_mailing_get($request) {
    $year = strik_sinterklaas_year($request->get_param('year'));
    $selection = strik_business_mailing_selection($request->get_param('season'));
    $campaigns = get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, array());
    if (!is_array($campaigns)) $campaigns = array();
    $key = strik_business_mailing_key($year, $selection);
    $campaign = isset($campaigns[$key]) ? $campaigns[$key] : array('year' => $year, 'selection' => $selection, 'customers' => array());
    return strik_sinterklaas_mailing_response(strik_business_mailing_overlay($campaign, strik_business_mailing_contacts($campaigns)));
}
}

if (!function_exists('strik_business_mailing_prepare')) {
function strik_business_mailing_prepare($input, $selection) {
    $campaigns = get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, array());
    if (!is_array($campaigns)) $campaigns = array();
    $year = strik_sinterklaas_year(isset($input['year']) ? $input['year'] : '');
    $key = strik_business_mailing_key($year, $selection);
    $existing = isset($campaigns[$key]) ? $campaigns[$key] : array();
    $campaign = strik_sinterklaas_mailing_clean($input, $existing);
    $campaign['selection'] = $selection;
    $book = strik_business_mailing_contacts($campaigns);
    $contacts = strik_business_mailing_address_book($campaign['customers']);
    $changed = json_encode($contacts) !== json_encode(strik_business_mailing_address_book($book['customers']));
    $revision = isset($input['contactsRevision']) ? (int) $input['contactsRevision'] : 0;
    if ($changed && $revision !== (int) $book['revision']) return new WP_Error('contacts_changed', 'De gedeelde contactenlijst is intussen gewijzigd. Ververs de pagina voordat je opslaat; je campagne is niet overschreven.', array('status' => 409));
    if ($changed || (int) $book['revision'] === 0) {
        $book = array('revision' => (int) $book['revision'] + 1, 'customers' => $contacts);
        update_option('strik_business_mailing_contacts_v1', $book, false);
    }
    $campaign = strik_business_mailing_overlay($campaign, $book);
    $campaigns[$key] = $campaign;
    update_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, $campaigns, false);
    return $campaign;
}
}

if (!function_exists('strik_sinterklaas_mailing_save')) {
function strik_sinterklaas_mailing_save($request) {
    return strik_business_b2b_locked(function () use ($request) { $check=strik_holiday_guard($request,'mailing'); return is_wp_error($check)?$check:strik_sinterklaas_mailing_save_holiday_unlocked($request); });
}
function strik_sinterklaas_mailing_save_holiday_unlocked($request) {
    $input = $request->get_json_params();
    if (!is_array($input)) return new WP_Error('invalid_mailing', 'Ongeldige mailing.', array('status' => 400));
    $campaign = strik_business_mailing_prepare($input, strik_business_mailing_selection($request->get_param('season')));
    return is_wp_error($campaign) ? $campaign : strik_sinterklaas_mailing_response($campaign);
}
}

if (!function_exists('strik_sinterklaas_mailing_send')) {
function strik_sinterklaas_mailing_paragraphs($body) {
    $parts = preg_split('/\r?\n\s*\r?\n/', trim((string) $body)); $html = '';
    foreach ($parts as $part) if (trim($part) !== '') $html .= '<p style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:16px;line-height:1.65;color:#4d4039;">' . nl2br(esc_html(trim($part)), false) . '</p>';
    return $html;
}
function strik_sinterklaas_mailing_html($body, $folder_url, $kind, $year, $selection = 'sint', $kerst_url = '') {
    $label = $selection === 'sint-kerst' ? 'Sint & Kerst' : ($selection === 'kerst' ? 'Kerst' : 'Sinterklaas');
    $header = $selection === 'sint' ? '#efb800' : '#244b37';
    $accent = $selection === 'sint' ? '#d62d1d' : '#79233c';
    $heading = $selection === 'sint' ? '#d62d1d' : '#f2d38b';
    $links = $selection === 'sint-kerst' ? array('Bekijk de Sintfolder' => $folder_url, 'Bekijk de Kerstfolder' => $kerst_url) : array('Bekijk de ' . ($selection === 'kerst' ? 'Kerstfolder' : 'Sintfolder') => $folder_url);
    $cta = '';
    foreach ($links as $button_label => $url) {
        if (!$url) continue;
        $cta .= '<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:16px 0;"><tr><td bgcolor="' . $accent . '" style="border-radius:999px;"><a href="' . esc_url($url) . '" style="display:inline-block;padding:14px 24px;font-family:Arial,sans-serif;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">' . esc_html($button_label) . ' &rarr;</a></td></tr></table>';
    }
    return '<!doctype html><html lang="nl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f4f0e9;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:24px 12px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;background:#ffffff;border-radius:24px;overflow:hidden;">'
        . '<tr><td bgcolor="' . $header . '" style="padding:26px 30px;"><img src="https://app.strik-patisserie.nl/strik-logo.png" width="52" height="52" alt="Strik Patisserie" style="display:block;border:0;">'
        . '<div style="margin-top:12px;font-family:Arial,sans-serif;font-size:11px;font-weight:800;letter-spacing:.18em;color:#ffffff;">Zakelijk ' . esc_html($label) . ' ' . esc_html($year) . '</div><div style="font-family:Georgia,serif;font-size:28px;font-style:italic;color:' . $heading . ';">Met een Strik</div></td></tr>'
        . '<tr><td style="padding:30px;">' . strik_sinterklaas_mailing_paragraphs($body) . $cta . '</td></tr>'
        . '<tr><td bgcolor="#244b37" style="padding:20px 30px;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#f9e7cd;"><strong>Strik Patisserie</strong> &middot; Nijmegen &middot; <a href="mailto:info@strik-patisserie.nl" style="color:#ffffff;">info@strik-patisserie.nl</a><br>Je ontvangt deze zakelijke mail omdat je contact hebt gehad met Strik Patisserie. Geen mails meer ontvangen? Antwoord met <strong>afmelden</strong>.</td></tr></table></td></tr></table></body></html>';
}
function strik_sinterklaas_mailing_send($request) {
    return strik_business_b2b_locked(function () use ($request) { $check=strik_holiday_guard($request,'mailing'); return is_wp_error($check)?$check:strik_sinterklaas_mailing_send_holiday_unlocked($request); });
}
function strik_sinterklaas_mailing_send_holiday_unlocked($request) {
    $input = $request->get_json_params();
    if (!is_array($input) || empty($input['campaign'])) return new WP_Error('invalid_mailing', 'Ongeldige verzending.', array('status' => 400));
    $selection = strik_business_mailing_selection($request->get_param('season'));
    $kind = strik_sinterklaas_text(isset($input['kind']) ? $input['kind'] : '', 20);
    if (!in_array($kind, array('folder', 'reminder1', 'reminder2'), true)) return new WP_Error('invalid_kind', 'Onbekend mailingtype.', array('status' => 400));
    $campaign = strik_business_mailing_prepare($input['campaign'], $selection);
    if (is_wp_error($campaign)) return $campaign;
    foreach ($campaign['customers'] as $ci => $customer) {
        if ($customer['id'] !== $input['customerId']) continue;
        foreach ($customer['recipients'] as $ri => $contact) {
            if ($contact['id'] !== $input['recipientId']) continue;
            $required_interests = $selection === 'sint-kerst' ? array('sint', 'kerst') : array($selection);
            if ($contact['doNotEmail'] || $contact['email'] === '' || (!empty($contact['interests']) && array_diff($required_interests, $contact['interests']))) return new WP_Error('invalid_recipient', 'Dit contact mag niet voor deze campagne worden gemaild.', array('status' => 400));
            if (!empty($customer['ordered'])) return new WP_Error('already_ordered', 'Deze klant staat voor deze campagne op besteld.', array('status' => 400));
            $request_id = strik_sinterklaas_text(isset($input['requestId']) ? $input['requestId'] : '', 160);
            $has_previous = false; $has_requirement = $kind === 'folder';
            foreach ($contact['sent'] as $event) {
                if ($request_id !== '' && isset($event['requestId']) && $event['requestId'] === $request_id) return strik_sinterklaas_mailing_response($campaign);
                if ($event['kind'] === $kind) $has_previous = true;
                if ($event['kind'] === ($kind === 'reminder1' ? 'folder' : 'reminder1')) $has_requirement = true;
            }
            if ($has_previous && empty($input['includePreviouslySent'])) return strik_sinterklaas_mailing_response($campaign);
            if (!$has_requirement) return new WP_Error('missing_previous_mail', 'Verstuur eerst de eerdere nieuwsbrief of herinnering.', array('status' => 400));
            $subject_key = $kind === 'folder' ? 'subject' : ($kind === 'reminder1' ? 'reminder1Subject' : 'reminder2Subject');
            $body_key = $kind === 'folder' ? 'body' : ($kind === 'reminder1' ? 'reminder1Body' : 'reminder2Body');
            $subject = isset($input['subject']) ? strik_sinterklaas_text($input['subject'], 240) : $campaign[$subject_key];
            $body = str_replace('{{contactpersoon}}', $contact['contactName'] !== '' ? $contact['contactName'] : 'heer/mevrouw', isset($input['body']) ? strik_sinterklaas_textarea($input['body'], 12000) : $campaign[$body_key]);
            $url = isset($campaign['folderUrl']) ? $campaign['folderUrl'] : '';
            $kerst_url = isset($campaign['kerstFolderUrl']) ? $campaign['kerstFolderUrl'] : '';
            if (!preg_match('~^https://~i', $url) || ($selection === 'sint-kerst' && !preg_match('~^https://~i', $kerst_url))) return new WP_Error('invalid_folder', 'Controleer de https-folderlinks.', array('status' => 400));
            $html = strik_sinterklaas_mailing_html($body, $url, $kind, $campaign['year'], $selection, $kerst_url);
            $headers = array('Content-Type: text/html; charset=UTF-8', 'From: Strik Patisserie <info@strik-patisserie.nl>', 'Reply-To: Strik Patisserie <info@strik-patisserie.nl>', 'List-Unsubscribe: <mailto:info@strik-patisserie.nl?subject=Afmelden%20B2B%20nieuwsbrief>');
            if (!wp_mail($contact['email'], $subject, $html, $headers)) return new WP_Error('mail_failed', 'WordPress kon de e-mail niet versturen.', array('status' => 502));
            $campaign['customers'][$ci]['recipients'][$ri]['sent'][] = array('kind' => $kind, 'sentAt' => wp_date(DATE_ATOM), 'requestId' => $request_id);
            $campaigns = get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, array());
            $campaigns[strik_business_mailing_key($campaign['year'], $selection)] = $campaign;
            update_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME, $campaigns, false);
            return strik_sinterklaas_mailing_response($campaign);
        }
    }
    return new WP_Error('contact_missing', 'Contact niet gevonden.', array('status' => 404));
}
}

add_action('rest_api_init', function () {
    register_rest_route('strik/v1', '/business-folder-quote', array(
        'methods' => WP_REST_Server::CREATABLE,
        'callback' => 'strik_business_folder_quote',
        'permission_callback' => 'strik_sinterklaas_permission',
    ));
    register_rest_route('strik/v1', '/sinterklaas-mailing', array(
        array('methods' => WP_REST_Server::READABLE, 'callback' => 'strik_sinterklaas_mailing_get', 'permission_callback' => 'strik_sinterklaas_permission'),
        array('methods' => WP_REST_Server::CREATABLE, 'callback' => 'strik_sinterklaas_mailing_save', 'permission_callback' => 'strik_sinterklaas_permission'),
        array('methods' => WP_REST_Server::EDITABLE, 'callback' => 'strik_sinterklaas_mailing_send', 'permission_callback' => 'strik_sinterklaas_permission'),
    ));
});

add_action('rest_api_init', function () {
    register_rest_route('strik/v1', '/sinterklaas-letter-orders', array(
        array(
            'methods' => WP_REST_Server::READABLE,
            'callback' => 'strik_sinterklaas_letter_get',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => 'strik_sinterklaas_letter_save',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::EDITABLE,
            'callback' => 'strik_sinterklaas_letter_patch',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::DELETABLE,
            'callback' => 'strik_sinterklaas_letter_delete',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
    ));

    register_rest_route('strik/v1', '/sinterklaas-letter-reminders', array(
        'methods' => WP_REST_Server::CREATABLE,
        'callback' => 'strik_sinterklaas_send_letter_reminders',
        'permission_callback' => 'strik_sinterklaas_permission',
    ));

    register_rest_route('strik/v1', '/business-order-reminders', array(
        'methods' => WP_REST_Server::CREATABLE,
        'callback' => 'strik_business_b2b_send_reminders',
        'permission_callback' => 'strik_sinterklaas_permission',
    ));

    register_rest_route('strik/v1', '/sinterklaas-b2b-orders', array(
        array(
            'methods' => WP_REST_Server::READABLE,
            'callback' => 'strik_sinterklaas_b2b_get',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => 'strik_sinterklaas_b2b_save',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::EDITABLE,
            'callback' => 'strik_sinterklaas_b2b_save',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
        array(
            'methods' => WP_REST_Server::DELETABLE,
            'callback' => 'strik_sinterklaas_b2b_delete',
            'permission_callback' => 'strik_sinterklaas_permission',
        ),
    ));
});

// Holiday lifecycle. Closing takes both existing order locks before capturing
// the source so an in-flight save cannot fall outside the year archive.
function strik_holiday_open($season, $year, $module = '') {
    $states = get_option('strik_holiday_seasons', array());
    $key = $season . ':' . $year;
    if (!isset($states[$key])) return (int) $year <= 2026;
    $state = $states[$key];
    return $state['state'] === 'active' && ($module === '' || !empty($state['config'][$module]));
}
function strik_holiday_order_open($order, $kind) {
    $year = strik_sinterklaas_year(isset($order['year']) ? $order['year'] : '', isset($order['pickupDate']) ? $order['pickupDate'] : (isset($order['deliveryDate']) ? $order['deliveryDate'] : ''));
    $season = $kind === 'letters' ? 'sint' : (isset($order['season']) ? $order['season'] : 'sint');
    if ($season === 'sint-kerst') return strik_holiday_open('sint', $year, $kind) || strik_holiday_open('kerst', $year, $kind);
    return strik_holiday_open($season, $year, $kind);
}
function strik_holiday_guard($request, $kind) {
    $input = $request->get_json_params(); if (!is_array($input)) $input = array();
    if ($kind === 'mailing') {
        $campaign = isset($input['campaign']) ? $input['campaign'] : $input;
        $year = strik_sinterklaas_year(isset($campaign['year']) ? $campaign['year'] : $request->get_param('year'));
        $selection = isset($campaign['selection']) ? $campaign['selection'] : ($request->get_param('season') ?: 'sint');
        $open = true;
        foreach ($selection === 'sint-kerst' ? array('sint','kerst') : array($selection) as $season) $open = $open && strik_holiday_open($season, $year, 'mailing');
    } else {
        if (isset($input['order'])) $input = $input['order'];
        $id = isset($input['id']) ? $input['id'] : $request->get_param('id');
        $orders = strik_sinterklaas_get_orders($kind === 'letters' ? STRIK_SINTERKLAAS_LETTERS_OPTION_NAME : STRIK_SINTERKLAAS_B2B_OPTION_NAME);
        $existing = array();
        foreach ($orders as $order) if ($id && isset($order['id']) && strtolower($order['id']) === strtolower($id)) { $existing = $order; break; }
        $open = (!$existing || strik_holiday_order_open($existing,$kind)) && strik_holiday_order_open(array_merge($existing,$input),$kind);
    }
    return $open ? true : new WP_Error('holiday_closed','Dit seizoen of onderdeel staat uit. Open het eerst via Feestdagen.',array('status'=>409));
}
function strik_holiday_season($request) {
    $input=$request->get_json_params();
    $season=isset($input['season'])?$input['season']:''; $year=isset($input['year'])?(int)$input['year']:0; $action=isset($input['action'])?$input['action']:'';
    if (!in_array($season,array('sint','kerst'),true) || $year<2020 || $year>2100 || !in_array($action,array('read','open','close'),true)) return new WP_Error('invalid_season','Controleer seizoen en jaar.',array('status'=>400));
    return strik_sinterklaas_letters_locked(function() use ($input,$season,$year,$action) {
      return strik_business_b2b_locked(function() use ($input,$season,$year,$action) {
        $states=get_option('strik_holiday_seasons',array()); $key=$season.':'.$year;
        if ($action==='open' && isset($states[$key]) && $states[$key]['state']==='closed') return new WP_Error('closed_archive','Een afgesloten editie kan niet opnieuw worden geopend.',array('status'=>409));
        if ($action==='open' || $action==='close') {
            $config=$action==='open' && isset($input['config']) && is_array($input['config']) ? array_intersect_key($input['config'],array_flip(array('letters','business','mailing'))) : (isset($states[$key]['config'])?$states[$key]['config']:array());
            $states[$key]=array('state'=>$action==='open'?'active':'closed','config'=>$config);
            update_option('strik_holiday_seasons',$states,false);
            if(get_option('strik_holiday_seasons')!==$states) return new WP_Error('season_storage','Seizoensstatus kon niet worden bewaard.',array('status'=>503));
        }
        $letters=array();$b2b=array();$mailing=array();
        if($season==='sint') foreach(strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_LETTERS_OPTION_NAME) as $o) if((int)strik_sinterklaas_letter_order_year($o)===$year) $letters[]=$o;
        foreach(strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME) as $o) if((int)(isset($o['year'])?$o['year']:substr($o['deliveryDate'],0,4))===$year && in_array(isset($o['season'])?$o['season']:'sint',array($season,'sint-kerst'),true)) $b2b[]=$o;
        foreach(get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME,array()) as $c) if(is_array($c) && (int)$c['year']===$year && in_array(isset($c['selection'])?$c['selection']:'sint',array($season,'sint-kerst'),true)) $mailing[]=$c;
        return rest_ensure_response(array('complete'=>true,'capturedAt'=>wp_date(DATE_ATOM),'letters'=>$letters,'b2b'=>$b2b,'mailing'=>$mailing,'addressBook'=>strik_business_mailing_contacts(get_option(STRIK_SINTERKLAAS_MAILING_OPTION_NAME,array()))));
      });
    });
}
add_action('rest_api_init',function(){ register_rest_route('strik/v1','/holiday-season',array('methods'=>WP_REST_Server::CREATABLE,'callback'=>'strik_holiday_season','permission_callback'=>'strik_sinterklaas_permission')); });

// B2B invoices: reviewed manual sending, automatic scheduling from edition 2027. Separate immutable records, never payment tracking.
function strik_invoice_error($message, $status = 409) { return new WP_Error('business_invoice', $message, array('status'=>$status)); }
function strik_invoice_store($key, $value) {
    update_option($key, $value, false);
    if (get_option($key, null) !== $value) return strik_invoice_error('De factuur kon niet veilig worden opgeslagen. Er is niets verstuurd.', 503);
    return true;
}
function strik_invoice_key($id) { return 'strik_b2b_invoice_' . hash('sha256', $id); }
function strik_invoice_today() { return new DateTimeImmutable('today', new DateTimeZone('Europe/Amsterdam')); }
function strik_invoice_date($text) {
    $date = is_string($text) ? DateTimeImmutable::createFromFormat('!Y-m-d', $text, new DateTimeZone('Europe/Amsterdam')) : false;
    return $date && $date->format('Y-m-d') === $text ? $date : false;
}
function strik_invoice_due_date($issue) {
    $date = strik_invoice_date($issue);
    // Contract: Monday-Friday, excluding the official Dutch public holidays.
    for ($remaining = 14; $remaining > 0;) {
        $date = $date->modify('+1 day'); $year = (int)$date->format('Y');
        $a=$year%19; $b=intdiv($year,100); $c=$year%100; $d=intdiv($b,4); $e=$b%4; $f=intdiv($b+8,25); $g=intdiv($b-$f+1,3);
        $h=(19*$a+$b-$d-$g+15)%30; $i=intdiv($c,4); $k=$c%4; $l=(32+2*$e+2*$i-$h-$k)%7; $m=intdiv($a+11*$h+22*$l,451);
        $month=intdiv($h+$l-7*$m+114,31); $day=($h+$l-7*$m+114)%31+1;
        $easter = new DateTimeImmutable(sprintf('%04d-%02d-%02d',$year,$month,$day), new DateTimeZone('Europe/Amsterdam'));
        $kings = new DateTimeImmutable($year . '-04-27', new DateTimeZone('Europe/Amsterdam'));
        if ($kings->format('N') === '7') $kings = $kings->modify('-1 day');
        $holidays = array($year.'-01-01', $year.'-05-05', $year.'-12-25', $year.'-12-26', $kings->format('Y-m-d'));
        foreach (array(-2, 0, 1, 39, 49, 50) as $offset) $holidays[] = $easter->modify(($offset >= 0 ? '+' : '') . $offset . ' days')->format('Y-m-d');
        if ((int)$date->format('N') < 6 && !in_array($date->format('Y-m-d'), $holidays, true)) $remaining--;
    }
    return $date->format('Y-m-d');
}
function strik_invoice_seller() {
    return array('name'=>'Strik Banketbakkerij BV', 'address'=>"Ambachtsweg 4\n6581 AX Malden", 'kvk'=>'09147975', 'vatId'=>'NL814243738B01', 'iban'=>'NL36RABO0167935798', 'email'=>'info@strik-patisserie.nl');
}
function strik_invoice_order_hash($order) {
    $relevant = array();
    foreach (array('id','year','season','customerName','contactName','customerEmail','invoiceInfo','status','cancelled','fromWebshop','paidInStore','paymentMethod','deliveryDate','deliveryDateEnd','deliveryWeek','deliveryWindowType','deliveryMethod','deliveryAddress','orderText','letterLines','totalExVat','priceAgreement','packaging','logo','sourceSheet') as $key) $relevant[$key] = isset($order[$key]) ? $order[$key] : null;
    return hash('sha256', wp_json_encode($relevant));
}
function strik_invoice_eligible($order, $manual = false) {
    if (!$manual && (int)($order['year'] ?? 0) < 2027) return 'Facturatie vanuit de app geldt vanaf editie 2027.';
    if (($order['status'] ?? '') !== 'akkoord' || !empty($order['cancelled'])) return 'Maak de bestelling eerst definitief.';
    if (!empty($order['paidInStore']) || !empty($order['fromWebshop']) || ($order['paymentMethod'] ?? 'invoice') !== 'invoice') return 'Deze bestelling wordt elders betaald; geen app-factuur.';
    $window = $order['deliveryWindowType'] ?? 'date';
    $date = strik_invoice_date($order['deliveryDate'] ?? '');
    if ($manual) {
        $end = strik_invoice_date($order['deliveryDateEnd'] ?? '');
        if (!$date || !in_array($window,array('date','range'),true) || ($window === 'range' && (!$end || $end < $date))) return 'Vul eerst een vaste leverdatum of een volledige leverperiode in.';
    } elseif ($window !== 'date' || !$date || (int)$date->format('Y') < 2027) return 'Kies eerst één vaste leverdatum vanaf 2027.';
    if (empty($order['deliveryMethod']) || empty($order['deliveryAddress'])) return 'Vul de afhaalplek of het bezorgadres in.';
    return '';
}
function strik_invoice_clean($value, $limit = 250) {
    return is_string($value) && strlen($value) <= $limit ? sanitize_textarea_field($value) : '';
}
function strik_invoice_validate($input, $order, $printOnly = false) {
    if (!is_array($input)) return strik_invoice_error('Controleer de factuurgegevens.');
    $draft = array();
    foreach (array('name','address','email','cc','reference') as $field) $draft[$field] = strik_invoice_clean($input[$field] ?? '', $field === 'address' ? 1000 : 250);
    $draft['referenceRequired'] = ($input['referenceRequired'] ?? false) === true;
    if (!$draft['name'] || !$draft['address'] || (!$printOnly && !is_email($draft['email'])) || preg_match('/[\r\n]/', $draft['email']) || ($draft['cc'] && (!is_email($draft['cc']) || preg_match('/[\r\n]/', $draft['cc'])))) return strik_invoice_error('Vul de volledige factuurnaam, het adres en een geldig factuurmailadres in.');
    if ($draft['referenceRequired'] && !$draft['reference']) return strik_invoice_error('Het verplichte PO-/inkoopnummer ontbreekt nog.');
    if (!isset($input['rows']) || !is_array($input['rows']) || count($input['rows']) < 1 || count($input['rows']) > 150) return strik_invoice_error('Controleer de factuurregels (1 tot 150 regels).');
    $draft['rows'] = array(); $net = 0; $taxable = array();
    foreach ($input['rows'] as $row) {
        if (!is_array($row)) return strik_invoice_error('Controleer de factuurregels.');
        $description = strik_invoice_clean($row['description'] ?? '', 1000);
        $quantity = $row['quantity'] ?? null; $unit = $row['unit'] ?? null; $vat = $row['vat'] ?? null;
        if (!$description || !is_int($quantity) || $quantity < 1 || $quantity > 100000 || !is_string($unit) || !preg_match('/^-?\d{1,6}(?:[.,]\d{1,4})?$/D', $unit) || !in_array($vat, array(0,9,21), true)) return strik_invoice_error('Vul per regel een omschrijving, aantal, stuksprijs en btw-percentage in.');
        $unitValue = (int)round((float)str_replace(',', '.', $unit) * 10000);
        $total = (int)round($unitValue * $quantity / 100);
        $net += $total; $taxable[$vat] = ($taxable[$vat] ?? 0) + $total;
        $draft['rows'][] = array('description'=>$description, 'quantity'=>$quantity, 'unit'=>$unitValue, 'vat'=>$vat, 'net'=>$total);
    }
    $agreed = strik_business_b2b_amount($order['totalExVat'] ?? '');
    if ($agreed === null || $net <= 0 || $net > 100000000 || $net !== $agreed) return strik_invoice_error('Het factuurtotaal exclusief btw moet exact overeenkomen met de afgesproken bonwaarde. Verwerk korting, logo, verpakking en bezorging in de regels.');
    $draft['net'] = $net; $draft['tax'] = 0; $draft['taxes'] = array();
    ksort($taxable);
    foreach ($taxable as $rate=>$base) {
        if ($base < 0) return strik_invoice_error('Controleer de korting en het btw-percentage.');
        $amount = (int)round($base*$rate/100); $draft['tax'] += $amount;
        $draft['taxes'][] = array('rate'=>$rate, 'base'=>$base, 'amount'=>$amount);
    }
    $draft['gross'] = $net + $draft['tax'];
    return $draft;
}
function strik_invoice_seed($order) {
    $entry = strik_business_b2b_entry_help($order)['entry']; $rows = array();
    foreach ($entry['rows'] as $row) $rows[] = array('description'=>$row['description'], 'quantity'=>$row['quantity'], 'unit'=>$row['unit'] === null ? '' : number_format($row['unit']/100, 2, '.', ''), 'vat'=>9);
    return array('name'=>$order['customerName'], 'address'=>'', 'email'=>$order['customerEmail'], 'cc'=>'', 'reference'=>'', 'referenceRequired'=>false, 'rows'=>$rows);
}
function strik_invoice_snapshot($order, $draft, $issueDate, $number = 'CONCEPT') {
    return array('number'=>$number, 'orderId'=>$order['id'], 'issueDate'=>$issueDate, 'dueDate'=>strik_invoice_due_date($issueDate), 'deliveryDate'=>$order['deliveryDate'], 'deliveryDateEnd'=>($order['deliveryWindowType'] ?? 'date') === 'range' ? ($order['deliveryDateEnd'] ?? '') : '', 'deliveryMethod'=>$order['deliveryMethod'], 'deliveryAddress'=>$order['deliveryAddress'], 'contactName'=>$order['contactName'], 'seller'=>strik_invoice_seller(), 'billing'=>$draft, 'accountingEmail'=>'facturen@strik-banket.nl');
}
function strik_invoice_subject($invoice) { return $invoice['billing']['name'] . ' - factuur ' . $invoice['number'] . (empty($invoice['manual']) ? ' - bestelling morgen' : ''); }
function strik_invoice_html($invoice) {
    $escape = function($s) { return esc_html((string)$s); };
    $date = strik_business_quote_date_label($invoice['deliveryDate']);
    $pickup = stripos($invoice['deliveryMethod'], 'afhal') !== false;
    $intro = $pickup ? 'Morgen, '.$date.', ligt je bestelling voor je klaar bij '.$invoice['deliveryAddress'].'.' : 'Morgen, '.$date.', bezorgen wij je bestelling op '.$invoice['deliveryAddress'].'.';
    if (!empty($invoice['manual'])) {
        if (!empty($invoice['deliveryDateEnd']) && $invoice['deliveryDateEnd'] !== $invoice['deliveryDate']) $date .= ' t/m '.strik_business_quote_date_label($invoice['deliveryDateEnd']);
        $intro = ($pickup ? 'Afhalen' : 'Bezorging').' op '.$date.': '.$invoice['deliveryAddress'].'.';
    }
    $heading = empty($invoice['manual']) ? 'Je bestelling komt eraan' : 'De factuur voor je bestelling';
    $name = $invoice['contactName'] ?: $invoice['billing']['name'];
    return '<div style="font-family:Arial,sans-serif;color:#27382e;max-width:620px;margin:auto"><div style="background:#c3d3bc;padding:24px"><b>STRIK PATISSERIE</b><h1 style="font-size:25px">' . $escape($heading) . '</h1></div><div style="padding:24px"><p>Beste '.$escape($name).',</p><p>'.$escape($intro).'</p><p>In de bijlage vind je de factuur. Wil je het bedrag van <b>€ '.number_format($invoice['billing']['gross']/100,2,',','.').'</b> binnen <b>14 werkdagen</b> betalen? De uiterste betaaldatum is <b>'.$escape(strik_business_quote_date_label($invoice['dueDate'])).'</b>.</p><p>Je kunt betalen op <b>'.$escape($invoice['seller']['iban']).'</b> ten name van '.$escape($invoice['seller']['name']).', onder vermelding van <b>'.$escape($invoice['number']).'</b>.</p><p>Alvast bedankt en veel plezier met de bestelling!</p><p>Hartelijke groet,<br>Team Strik Patisserie</p></div></div>';
}
function strik_invoice_logistics_enabled($record) {
    if (($record['mode'] ?? '') === 'print') return false;
    return !empty($record['logisticsEnabled']) || isset($record['snapshot']) || ($record['state'] ?? '') === 'scheduled';
}
function strik_invoice_context($order, $record) {
    $correction = get_option(strik_invoice_key($order['id']).'_vat_correction',array());
    if ($correction) $record = array_merge($record,$correction);
    $hash = strik_invoice_order_hash($order); $reason = ($record['mode'] ?? '') === 'print' ? 'Deze factuur is alleen om mee te geven. Er wordt geen e-mail verstuurd.' : strik_invoice_eligible($order, true);
    $date = strik_invoice_date($order['deliveryDate'] ?? '');
    $changed = $record && (($record['mode'] ?? '') === 'print' ? ($record['printHash'] ?? '') !== strik_invoice_print_hash($order) : ($record['sourceHash'] ?? '') !== $hash);
    return array('orderId'=>$order['id'], 'customer'=>$order['customerName'], 'sourceHash'=>$hash, 'reason'=>$reason, 'manualAvailable'=>true, 'mode'=>$record['mode'] ?? 'automatic', 'logisticsEnabled'=>strik_invoice_logistics_enabled($record), 'scheduleReason'=>strik_invoice_eligible($order), 'changed'=>(bool)$changed, 'agreedNet'=>strik_business_b2b_amount($order['totalExVat'] ?? ''), 'invoiceInfo'=>$order['invoiceInfo'], 'priceAgreement'=>$order['priceAgreement'], 'sendDate'=>$date ? $date->modify('-1 day')->format('Y-m-d') : '', 'draft'=>$record['draft'] ?? strik_invoice_seed($order), 'state'=>$record['state'] ?? 'draft', 'number'=>$record['snapshot']['number'] ?? '', 'sentAt'=>$record['sentAt'] ?? '', 'error'=>$record['error'] ?? '', 'snapshot'=>$record['snapshot'] ?? null);
}
// The review binds the recipients, amounts, dates and exact source version. It expires at midnight.
function strik_invoice_review_token($order, $snapshot, $today) {
    return hash('sha256', wp_json_encode(array(strik_invoice_order_hash($order),$snapshot,$today->format('Y-m-d'))));
}
function strik_invoice_manual_review($order, $record, $input, $today) {
    if ($reason = strik_invoice_eligible($order, true)) return strik_invoice_error($reason);
    if (!strik_holiday_order_open($order,'business')) return strik_invoice_error('Dit seizoen staat uit.');
    if (($input['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is ondertussen gewijzigd. Open de factuur opnieuw.');
    if (isset($record['snapshot'])) {
        if (($record['mode'] ?? '') !== 'manual' || !in_array($record['state'],array('issued','failed'),true)) return strik_invoice_error('Deze factuur is al vastgesteld of heeft een onzekere verzendstatus. Controleer de administratie.');
        if (($record['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is gewijzigd nadat de factuur is vastgesteld. Laat de administratie een correctie maken.');
        $snapshot = $record['snapshot'];
    } else {
        $draft = strik_invoice_validate($input['draft'] ?? null,$order); if (is_wp_error($draft)) return $draft;
        $snapshot = strik_invoice_snapshot($order,$draft,$today->format('Y-m-d'));
        $snapshot['manual'] = true;
    }
    return array('snapshot'=>$snapshot, 'html'=>strik_invoice_html($snapshot), 'subject'=>strik_invoice_subject($snapshot), 'reviewToken'=>strik_invoice_review_token($order,$snapshot,$today));
}
// Print invoices share the ordinary invoice identity, but can never enter a mail queue.
function strik_invoice_print_hash($order) {
    unset($order['paidInStore']); // Payment can change after issue; commercial details cannot.
    return strik_invoice_order_hash($order);
}
function strik_invoice_print_reason($order, $record) {
    if (isset($record['snapshot'])) {
        if (($record['mode'] ?? '') !== 'print') return 'Er bestaat al een factuur. Download deze via Facturatie; maak geen tweede factuur.';
        if (($record['printHash'] ?? '') !== strik_invoice_print_hash($order)) return 'De bestelling is gewijzigd na het maken van de factuur. Laat de administratie eerst een correctie maken.';
        return '';
    }
    if (($record['state'] ?? '') === 'scheduled') return 'Zet eerst de automatische factuur uit bij Facturatie.';
    if (!empty($order['fromWebshop'])) return 'Gebruik de bestaande factuur uit de webshop.';
    if (empty($order['paidInStore']) && ($order['paymentMethod'] ?? 'invoice') !== 'store') return 'Kies voor deze bestelling eerst Betalen in de winkel, of gebruik Facturatie.';
    $check = $order; $check['paidInStore'] = false; $check['paymentMethod'] = 'invoice';
    // The shop picker stores the full pickup address in deliveryMethod.
    if (empty($check['deliveryAddress']) && preg_match('/^Afhalen bij Strik .+/u',$check['deliveryMethod'] ?? '')) $check['deliveryAddress'] = $check['deliveryMethod'];
    return strik_invoice_eligible($check, true);
}
function strik_invoice_print_seed($order) {
    $draft = strik_invoice_seed($order); $draft['email'] = ''; $draft['cc'] = '';
    // Recover at most two cents lost by displaying a single line's unit price rounded.
    $agreed = strik_business_b2b_amount($order['totalExVat'] ?? '');
    if (count($draft['rows']) === 1 && $draft['rows'][0]['unit'] !== '' && $agreed > 0) {
        $row = $draft['rows'][0]; $quantity = $row['quantity'];
        if ($quantity > 0 && abs((int)round((float)$row['unit']*$quantity*100)-$agreed) <= 2) {
            $unit = number_format($agreed/$quantity/100,4,'.','');
            if ((int)round((float)$unit*$quantity*100) === $agreed) $draft['rows'][0]['unit'] = $unit;
        }
    }
    return $draft;
}
function strik_invoice_print_snapshot($order, $snapshot) {
    $snapshot['printOnly'] = true;
    $snapshot['paid'] = !empty($order['paidInStore']);
    return $snapshot;
}
function strik_invoice_print_review($order, $record, $input, $today) {
    if ($reason = strik_invoice_print_reason($order,$record)) return strik_invoice_error($reason);
    if (($input['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is ondertussen gewijzigd. Open de bon opnieuw.');
    if (isset($record['snapshot'])) $snapshot = $record['snapshot'];
    else {
        if (!strik_holiday_order_open($order,'business')) return strik_invoice_error('Dit seizoen staat uit.');
        $draft = strik_invoice_validate($input['draft'] ?? null,$order,true); if (is_wp_error($draft)) return $draft;
        $draft['email'] = ''; $draft['cc'] = '';
        $snapshot = strik_invoice_snapshot($order,$draft,$today->format('Y-m-d'));
    }
    $snapshot = strik_invoice_print_snapshot($order,$snapshot);
    return array('snapshot'=>$snapshot,'reviewToken'=>strik_invoice_review_token($order,$snapshot,$today));
}
function strik_invoice_print_process($order, $record, $input, $today, $storage) {
    $action = $input['action'];
    if ($action === 'get-print') {
        $context = strik_invoice_context($order,$record);
        $context['reason'] = strik_invoice_print_reason($order,$record);
        $context['paid'] = !empty($order['paidInStore']);
        $context['draft'] = $record['draft'] ?? strik_invoice_print_seed($order);
        if ($context['snapshot'] && ($record['mode'] ?? '') === 'print') $context['snapshot'] = strik_invoice_print_snapshot($order,$context['snapshot']);
        return $context;
    }
    $review = strik_invoice_print_review($order,$record,$input,$today);
    if (is_wp_error($review) || $action === 'review-print') return $review;
    if (!hash_equals($review['reviewToken'], (string)($input['reviewToken'] ?? ''))) return strik_invoice_error('Controleer de bon opnieuw; de gegevens zijn gewijzigd.');
    if ($action === 'issue-print') {
        if (!isset($record['snapshot'])) {
            if (($input['confirmed'] ?? false) !== true || ($input['notPreviouslyInvoiced'] ?? false) !== true) return strik_invoice_error('Bevestig de gegevens en dat er nog geen andere factuur bestaat.');
            $counterKey = 'strik_b2b_invoice_sequence_'.$today->format('Y');
            $next = (int)get_option($counterKey,0)+1;
            $stored = strik_invoice_store($counterKey,$next); if (is_wp_error($stored)) return $stored;
            $snapshot = $review['snapshot']; $snapshot['number'] = 'STRI-'.$today->format('Y').'-'.str_pad((string)$next,3,'0',STR_PAD_LEFT);
            $record = array('mode'=>'print','state'=>'issued','snapshot'=>$snapshot,'sourceHash'=>strik_invoice_order_hash($order),'printHash'=>strik_invoice_print_hash($order),'draft'=>$input['draft'],'approvedAt'=>gmdate(DATE_ATOM),'actor'=>strik_invoice_clean($input['_actor'] ?? ''));
            $stored = strik_invoice_store($storage,$record); if (is_wp_error($stored)) return $stored;
        }
        return strik_invoice_print_review($order,$record,$input,$today);
    }
    if ($action === 'archive-print') {
        if (($record['mode'] ?? '') !== 'print' || !isset($record['snapshot']) || ($input['number'] ?? '') !== $record['snapshot']['number']) return strik_invoice_error('Maak de bon eerst definitief.');
        $base64 = $input['pdf'] ?? ''; $bytes = is_string($base64) && strlen($base64) <= 3000000 ? base64_decode($base64,true) : false;
        if (!$bytes || substr($bytes,0,5) !== '%PDF-' || strpos(substr($bytes,-100),'%%EOF') === false) return strik_invoice_error('Geen geldige factuur-PDF ontvangen.');
        // Retain both the original and a later paid copy, without new invoice numbers.
        $archiveKey = $storage.(!empty($review['snapshot']['paid']) ? '_pdf_paid' : '_pdf');
        $pdf = get_option($archiveKey,array());
        if (empty($pdf['base64'])) {
            $pdf = array('base64'=>$base64,'sha256'=>hash('sha256',$bytes));
            $stored = strik_invoice_store($archiveKey,$pdf); if (is_wp_error($stored)) return $stored;
        }
        return array('base64'=>$pdf['base64'],'number'=>$record['snapshot']['number']);
    }
    return strik_invoice_error('Onbekende printactie.',400);
}
// Split billing is attached to the original delivery. A part is never an operational order.
function strik_invoice_part_summary($storage, $plan) {
    $parts = array();
    foreach ($plan['parts'] as $index => $part) {
        $entry = get_option($storage . '_part_' . ($index + 1), array());
        $parts[] = array('part'=>$index + 1, 'reference'=>$part['draft']['reference'], 'net'=>$part['net'],
            'state'=>$entry['state'] ?? 'draft', 'number'=>$entry['snapshot']['number'] ?? '', 'sentAt'=>$entry['sentAt'] ?? '');
    }
    return $parts;
}
function strik_invoice_split_state($parts) {
    return count(array_filter($parts, function ($part) { return $part['state'] === 'sent'; })) === count($parts) ? 'sent' : 'draft';
}
function strik_invoice_create_split($order, $record, $input, $storage) {
    if (isset($record['snapshot']) || isset($record['parts']) || !in_array($record['state'] ?? 'draft',array('draft','paused'),true))
        return strik_invoice_error('Deze bestelling heeft al een factuur of een ingeplande verzending.');
    if ($reason = strik_invoice_eligible($order,true)) return strik_invoice_error($reason);
    if (!strik_holiday_order_open($order,'business')) return strik_invoice_error('Dit seizoen staat uit.');
    $hash = strik_invoice_order_hash($order);
    if (($input['sourceHash'] ?? '') !== $hash) return strik_invoice_error('De bestelling is gewijzigd. Open de factuur opnieuw.');
    $draft = $input['draft'] ?? null;
    $full = strik_invoice_validate($draft,$order);
    if (is_wp_error($full)) return $full;
    $refs = $input['references'] ?? null;
    $allocation = $input['allocation'] ?? null;
    if (!is_array($refs) || count($refs) !== 2 || !is_array($allocation) || count($allocation) !== count($full['rows']))
        return strik_invoice_error('Geef twee inkoopnummers en een verdeling per regel op.');
    $parts = array();
    foreach (array(0,1) as $index) {
        $reference = strik_invoice_clean($refs[$index] ?? '');
        if ($reference === '' || ($index && strcasecmp($parts[0]['draft']['reference'],$reference) === 0))
            return strik_invoice_error('Gebruik twee verschillende inkoopnummers.');
        $part = $draft;
        $part['reference'] = $reference; $part['referenceRequired'] = true; $part['rows'] = array();
        $net = 0;
        foreach ($full['rows'] as $i => $line) {
            $first = $allocation[$i] ?? null;
            if (!is_int($first) || $first < 0 || $first > $line['quantity']) return strik_invoice_error('Controleer de aantallen per deel.');
            $qty = $index === 0 ? $first : $line['quantity'] - $first;
            if ($qty === 0) continue;
            $row = $draft['rows'][$i]; $row['quantity'] = $qty; $part['rows'][] = $row;
            $net += (int)round($line['unit']*$qty/100);
        }
        $partialOrder = $order; $partialOrder['totalExVat'] = number_format($net / 100,2,'.','');
        $valid = strik_invoice_validate($part,$partialOrder);
        if (is_wp_error($valid)) return $valid;
        $parts[] = array('draft'=>$part, 'net'=>$net);
    }
    if ($parts[0]['net'] + $parts[1]['net'] !== $full['net']) return strik_invoice_error('De deelbedragen sluiten na afronding niet aan op de prijsafspraak.');
    $plan = array('mode'=>'split','state'=>'draft','logisticsEnabled'=>true,'sourceHash'=>$hash,'parts'=>$parts,
        'previous'=>$record, 'actor'=>strik_invoice_clean($input['_actor'] ?? ''));
    $stored = strik_invoice_store($storage,$plan);
    return is_wp_error($stored) ? $stored : strik_invoice_split_context($order,$plan,$storage);
}
function strik_invoice_split_context($order, $plan, $storage) {
    $context = strik_invoice_context($order,$plan);
    $context['parts'] = strik_invoice_part_summary($storage,$plan);
    $context['state'] = strik_invoice_split_state($context['parts']);
    return $context;
}

function strik_invoice_process($input, $clock = null) {
    // The optional clock is for isolated tests; REST clients cannot supply it.
    $today = $clock instanceof DateTimeImmutable ? $clock : strik_invoice_today();
    return strik_business_b2b_locked(function() use ($input, $today) {
        $action = $input['action'] ?? 'get';
        if ($action === 'due') {
            $tomorrow = $today->modify('+1 day')->format('Y-m-d'); $ids = array(); $attention = array();
            $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
            foreach ($orders as $order) {
                if ((int)($order['year'] ?? 0) < 2027 || ($order['deliveryDate'] ?? '') !== $tomorrow || strik_invoice_eligible($order)) continue;
                $record = get_option(strik_invoice_key($order['id']), array());
                if (($record['state'] ?? '') === 'sent' || in_array($record['mode'] ?? '',array('manual','print','split'),true)) continue;
                if (in_array($record['state'] ?? '', array('scheduled','issued','failed'), true) && ($record['sourceHash'] ?? '') === strik_invoice_order_hash($order)) $ids[] = $order['id'];
                else $attention[] = $order['id'];
            }
            return array('ids'=>array_slice($ids,0,20), 'remaining'=>max(0,count($ids)-20), 'attention'=>$attention, 'date'=>$today->format('Y-m-d'));
        }
        $id = $input['id'] ?? '';
        if (!is_string($id) || !preg_match('/^[a-z0-9_-]{1,120}$/iD',$id)) return strik_invoice_error('Controleer het ordernummer.',400);
        $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME); $key = strik_sinterklaas_order_key($id);
        if (!isset($orders[$key])) return strik_invoice_error('Bestelling niet gevonden.',404);
        $order = $orders[$key]; $id = $order['id']; $storage = strik_invoice_key($id); $record = get_option($storage, array());
        if ($action === 'create-split') return strik_invoice_create_split($order,$record,$input,$storage);
        if (($record['mode'] ?? '') === 'split') {
            $part = $input['part'] ?? null;
            if ($part === null && $action === 'get') return strik_invoice_split_context($order,$record,$storage);
            if ($part === null && $action === 'undo-split') {
                if (($input['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('Open de bestelling opnieuw.');
                foreach (array(1,2) as $i) if (get_option($storage.'_part_'.$i,array())) return strik_invoice_error('Er is al een deelfactuur vastgesteld.');
                $previous = $record['previous']; $saved = strik_invoice_store($storage,$previous);
                return is_wp_error($saved) ? $saved : strik_invoice_context($order,$previous);
            }
            if (!in_array($part,array(1,2),true) || !in_array($action,array('get','review-now','issue-now','send-now','download'),true))
                return strik_invoice_error('Kies een deelfactuur bij deze bestelling.');
            $plan = $record; $allocation = $plan['parts'][$part - 1];
            $changed = $plan['sourceHash'] !== strik_invoice_order_hash($order);
            if ($changed && !in_array($action,array('get','download'),true)) return strik_invoice_error('De bestelling is na de verdeling gewijzigd. Controleer de facturatie.');
            $storage .= '_part_'.$part; $record = get_option($storage,array());
            $order['totalExVat'] = number_format($allocation['net']/100,2,'.','');
            // Include the immutable allocation (including its PO) in the review identity.
            $order['invoiceInfo'] = $allocation['draft']['reference'];
            if ($action === 'get') {
                $context = strik_invoice_context($order,$record);
                $context['draft'] = $allocation['draft']; $context['part'] = $part;
                $context['logisticsEnabled'] = true;
                if ($changed) { $context['changed'] = true; $context['reason'] = 'De bestelling is na de verdeling gewijzigd.'; }
                return $context;
            }
            $input['draft'] = $allocation['draft'];
        } elseif (isset($input['part'])) {
            return strik_invoice_error('Deze bestelling heeft geen deelfacturen.');
        }
        if (in_array($action,array('get-print','review-print','issue-print','archive-print'),true)) return strik_invoice_print_process($order,$record,$input,$today,$storage);
        if ($action === 'get') return strik_invoice_context($order,$record);
        if (($record['mode'] ?? '') === 'print' && $action !== 'download') return strik_invoice_error('Deze factuur wordt uitsluitend geprint; e-mailverzending staat uit.');
        if ($action === 'logistics') {
            if (!is_bool($input['enabled'] ?? null)) return strik_invoice_error('Kies of de bezorging via B2B loopt.',400);
            if (($input['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is ondertussen gewijzigd. Open de factuur opnieuw.');
            if ($input['enabled'] && ($reason = strik_invoice_eligible($order,true))) return strik_invoice_error($reason);
            if (!$input['enabled'] && (isset($record['snapshot']) || ($record['state'] ?? '') === 'scheduled')) return strik_invoice_error('Deze bestelling heeft al een factuur of staat klaar voor facturatie vanuit de app. De bezorging blijft op de route.');
            $record['logisticsEnabled'] = $input['enabled'];
            if (!isset($record['sourceHash'])) $record['sourceHash'] = strik_invoice_order_hash($order);
            $stored = strik_invoice_store($storage,$record);
            return is_wp_error($stored) ? $stored : strik_invoice_context($order,$record);
        }

        if ($action === 'download') {
            $correction = empty($input['original']) ? get_option($storage.'_vat_correction',array()) : array();
            $pdf = $correction['pdf'] ?? get_option($storage.'_pdf', array());
            return !empty($pdf['base64']) ? array('base64'=>$pdf['base64'], 'number'=>$record['snapshot']['number']) : strik_invoice_error('Er is nog geen definitieve PDF.');
        }
        if ($action === 'pause') {
            if (isset($record['snapshot'])) return strik_invoice_error('Er bestaat al een factuur. Gebruik een correctie of creditnota via de administratie.');
            $record['state'] = 'paused'; $stored = strik_invoice_store($storage,$record);
            return is_wp_error($stored) ? $stored : strik_invoice_context($order,$record);
        }
        if ($action === 'review-now' || $action === 'issue-now') {
            // Successful retries may acknowledge an existing invoice, never create/send another.
            if ($action === 'issue-now' && ($record['state'] ?? '') === 'sent') return array('state'=>'sent','number'=>$record['snapshot']['number']);
            $review = strik_invoice_manual_review($order,$record,$input,$today);
            if (is_wp_error($review) || $action === 'review-now') return $review;
            if (($input['confirmed'] ?? false) !== true || ($input['notPreviouslyInvoiced'] ?? false) !== true || !hash_equals($review['reviewToken'], (string)($input['reviewToken'] ?? ''))) return strik_invoice_error('Controleer de factuur opnieuw en bevestig dat deze nog niet elders is gefactureerd.');
            if (!isset($record['snapshot'])) {
                $counterKey = 'strik_b2b_invoice_sequence_'.$today->format('Y');
                $next = (int)get_option($counterKey,0) + 1;
                $stored = strik_invoice_store($counterKey,$next); if (is_wp_error($stored)) return $stored;
                $snapshot = $review['snapshot']; $snapshot['number'] = 'STRI-'.$today->format('Y').'-'.str_pad((string)$next,3,'0',STR_PAD_LEFT);
                $record = array('mode'=>'manual','state'=>'issued','snapshot'=>$snapshot,'sourceHash'=>strik_invoice_order_hash($order),'draft'=>$input['draft'],'approvedAt'=>gmdate(DATE_ATOM),'actor'=>strik_invoice_clean($input['_actor'] ?? ''));
                $stored = strik_invoice_store($storage,$record); if (is_wp_error($stored)) return $stored;
            }
            return array('state'=>$record['state'],'snapshot'=>$record['snapshot'],'reviewToken'=>strik_invoice_review_token($order,$record['snapshot'],$today));
        }
        if ($action === 'preview' || $action === 'schedule') {
            if (isset($record['snapshot'])) return strik_invoice_error('Deze factuur is al vastgesteld en kan niet worden overschreven.');
            if (($input['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is ondertussen gewijzigd. Open de factuur opnieuw.');
            if ($reason = strik_invoice_eligible($order)) return strik_invoice_error($reason);
            $draft = strik_invoice_validate($input['draft'] ?? null,$order); if (is_wp_error($draft)) return $draft;
            $sendDate = strik_invoice_date($order['deliveryDate'])->modify('-1 day');
            if ($sendDate < $today) return strik_invoice_error('Het automatische factuurmoment is al voorbij. Regel deze factuur via de administratie.');
            $snapshot = strik_invoice_snapshot($order,$draft,$sendDate->format('Y-m-d'));
            if ($action === 'preview') return array('snapshot'=>$snapshot, 'html'=>strik_invoice_html($snapshot),'subject'=>strik_invoice_subject($snapshot));
            $record = array('logisticsEnabled'=>true,'mode'=>'automatic','state'=>'scheduled','sourceHash'=>strik_invoice_order_hash($order),'draft'=>$input['draft'],'approvedAt'=>gmdate(DATE_ATOM),'actor'=>strik_invoice_clean($input['_actor'] ?? ''));
            $stored = strik_invoice_store($storage,$record);
            return is_wp_error($stored) ? $stored : strik_invoice_context($order,$record);
        }
        if (!in_array($action,array('issue','send','send-now'),true)) return strik_invoice_error('Onbekende factuuractie.',400);
        if (($record['state'] ?? '') === 'sent') return array('state'=>'sent','number'=>$record['snapshot']['number']);
        if (!in_array($record['state'] ?? '',array('scheduled','issued','failed'),true)) return strik_invoice_error('De factuur is nog niet gecontroleerd, staat uit of heeft een onzekere verzendstatus.');
        $manual = ($record['mode'] ?? '') === 'manual';
        if ($manual !== ($action === 'send-now')) return strik_invoice_error('Gebruik de gecontroleerde verzendactie voor deze factuur.');
        if ($manual && (!isset($record['snapshot']) || !hash_equals(strik_invoice_review_token($order,$record['snapshot'],$today), (string)($input['reviewToken'] ?? '')))) return strik_invoice_error('Controleer de factuur opnieuw voordat je verstuurt.');
        if ($reason = strik_invoice_eligible($order,$manual)) return strik_invoice_error($reason);
        if (($record['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De bestelling is gewijzigd na de factuurcontrole. Controleer opnieuw.');
        if (!$manual && $today->modify('+1 day')->format('Y-m-d') !== $order['deliveryDate']) return strik_invoice_error('De factuur wordt uitsluitend één dag voor levering verstuurd.');
        if (!strik_holiday_order_open($order,'business')) return strik_invoice_error('Dit seizoen staat uit.');
        if ($action === 'issue') {
            if (isset($record['snapshot'])) return array('state'=>$record['state'],'snapshot'=>$record['snapshot']);
            $draft = strik_invoice_validate($record['draft'],$order); if (is_wp_error($draft)) return $draft;
            $counterKey = 'strik_b2b_invoice_sequence_'.$today->format('Y');
            $next = (int)get_option($counterKey,0) + 1;
            $stored = strik_invoice_store($counterKey,$next); if (is_wp_error($stored)) return $stored;
            $record['snapshot'] = strik_invoice_snapshot($order,$draft,$today->format('Y-m-d'),'STRI-'.$today->format('Y').'-'.str_pad((string)$next,3,'0',STR_PAD_LEFT));
            $record['state'] = 'issued'; $stored = strik_invoice_store($storage,$record);
            return is_wp_error($stored) ? $stored : array('state'=>'issued','snapshot'=>$record['snapshot']);
        }
        if (!isset($record['snapshot']) || ($input['number'] ?? '') !== $record['snapshot']['number']) return strik_invoice_error('Factuurnummer komt niet overeen.');
        $pdf = get_option($storage.'_pdf',array());
        if (empty($pdf['base64'])) {
            $base64 = $input['pdf'] ?? ''; $bytes = is_string($base64) && strlen($base64) <= 3000000 ? base64_decode($base64,true) : false;
            if (!$bytes || substr($bytes,0,5) !== '%PDF-' || strpos(substr($bytes,-100),'%%EOF') === false) return strik_invoice_error('Geen geldige factuur-PDF ontvangen.');
            $pdf = array('base64'=>$base64,'sha256'=>hash('sha256',$bytes));
            $stored = strik_invoice_store($storage.'_pdf',$pdf); if (is_wp_error($stored)) return $stored;
        }
        // Private temporary attachment; invoice archive lives in non-autoload DB options, not public uploads.
        $dir = sys_get_temp_dir().'/strik-invoice-'.bin2hex(random_bytes(16));
        $path = $dir.'/'.$record['snapshot']['number'].'.pdf';
        if (!mkdir($dir,0700)) return strik_invoice_error('De PDF-bijlage kon niet worden klaargezet.',503);
        $bytes = base64_decode($pdf['base64'],true);
        if (file_put_contents($path,$bytes) !== strlen($bytes)) { @unlink($path); @rmdir($dir); return strik_invoice_error('De PDF-bijlage kon niet worden opgeslagen.',503); }
        $record['state']='sending'; $record['error']='Verzending gestart; bij onderbreking eerst mailadministratie controleren.';
        $stored = strik_invoice_store($storage,$record);
        if (is_wp_error($stored)) { @unlink($path); @rmdir($dir); return $stored; }
        $invoice=$record['snapshot']; $cc=array($invoice['accountingEmail']);
        if ($invoice['billing']['cc']) $cc[]=$invoice['billing']['cc'];
        $cc=array_values(array_diff(array_unique($cc),array($invoice['billing']['email'])));
        $headers=array('Content-Type: text/html; charset=UTF-8','From: Strik Patisserie <info@strik-patisserie.nl>','Reply-To: info@strik-patisserie.nl');
        if ($cc) $headers[]='Cc: '.implode(', ',$cc);
        try { $sent=wp_mail($invoice['billing']['email'],strik_invoice_subject($invoice),strik_invoice_html($invoice),$headers,array($path)); }
        catch (Throwable $e) { return strik_invoice_error('Verzending is onzeker; controleer de mailadministratie voordat je opnieuw verstuurt.',502); }
        finally { @unlink($path); @rmdir($dir); }
        $record['state']=$sent?'sent':'failed'; $record['error']=$sent?'':'De mailverbinding heeft de factuur niet geaccepteerd. Probeer dezelfde factuur opnieuw te versturen.';
        if ($sent) $record['sentAt']=gmdate(DATE_ATOM);
        $stored=strik_invoice_store($storage,$record);
        if (is_wp_error($stored)) return strik_invoice_error('Verzendstatus onzeker. Controleer de mailadministratie; niet opnieuw versturen.',502);
        return array('state'=>$record['state'],'number'=>$invoice['number'],'error'=>$record['error']);
    });
}
add_action('rest_api_init',function(){
    register_rest_route('strik/v1','/business-invoices',array('methods'=>WP_REST_Server::CREATABLE,'permission_callback'=>'strik_sinterklaas_permission','callback'=>function($request){ $input=$request->get_json_params(); return is_array($input)?rest_ensure_response(strik_invoice_process($input)):strik_invoice_error('Ongeldige invoer.',400); }));
});

// Audited VAT-only correction: original invoice/PDF remain immutable; gross amounts and recipients cannot change.
function strik_invoice_vat_correction_snapshot($original, $date) {
    if (($original['billing']['tax'] ?? -1) !== 0 || ($original['billing']['gross'] ?? 0) <= 0 || !empty($original['corrected'])) return strik_invoice_error('Alleen een oorspronkelijke factuur zonder btw kan zo worden gecorrigeerd.');
    $s = $original; $gross = $s['billing']['gross']; $net = (int)round($gross * 100 / 109);
    $rows = array(); $remainders = array(); $allocated = 0;
    foreach ($s['billing']['rows'] as $i => $row) {
        if ($row['vat'] !== 0 || $row['net'] <= 0 || $row['quantity'] < 1) return strik_invoice_error('Deze correctie vereist positieve cadeaubonregels zonder btw.');
        $raw = $row['net'] * 100; $base = intdiv($raw, 109);
        $remainders[$i] = $raw % 109; $allocated += $base;
        $rows[$i] = array_merge($row, array('net'=>$base,'vat'=>9,'gross'=>$row['net'],'unitGross'=>$row['unit']));
    }
    if (array_sum(array_column($rows,'gross')) !== $gross) return strik_invoice_error('De oorspronkelijke regels sluiten niet aan op het factuurbedrag.');
    arsort($remainders); $remaining = $net - $allocated;
    foreach ($remainders as $i => $rest) if ($remaining > 0) { $rows[$i]['net']++; $remaining--; }
    foreach ($rows as &$row) $row['unit'] = (int)round($row['net'] * 100 / $row['quantity']); unset($row);
    $s['billing']['rows'] = array_values($rows); $s['billing']['net'] = $net; $s['billing']['tax'] = $gross - $net;
    $s['billing']['taxes'] = array(array('rate'=>9,'base'=>$net,'amount'=>$gross-$net));
    $s['pricesIncludeVat'] = true; $s['corrected'] = true; $s['correctionDate'] = $date;
    $s['correctionOf'] = $original['number'];
    $s['correctionReason'] = 'Btw-correctie: deze cadeaubonnen zijn uitsluitend te besteden aan producten met 9% btw. De btw is bij uitgifte verschuldigd en inbegrepen in de bonwaarde.';
    return $s;
}
function strik_invoice_vat_correction_process($input, $clock = null) {
    $today = $clock instanceof DateTimeImmutable ? $clock : strik_invoice_today();
    return strik_business_b2b_locked(function() use ($input,$today) {
        $ids = $input['ids'] ?? null;
        if (!is_array($ids) || count($ids)<1 || count($ids)>10 || count(array_unique($ids))!==count($ids)) return strik_invoice_error('Kies de oorspronkelijke facturen.');
        foreach ($ids as $id) if (!is_string($id) || !preg_match('/^[a-z0-9_-]{1,120}$/iD',$id)) return strik_invoice_error('Ongeldig ordernummer.');
        sort($ids); $batchKey = 'strik_invoice_vat_correction_'.hash('sha256',implode('|',$ids));
        $action = $input['action'] ?? 'review'; $batch = get_option($batchKey,array());
        if ($action === 'get') return $batch ? array('state'=>$batch['state'],'sentAt'=>$batch['sentAt'] ?? '', 'numbers'=>array_column(array_column($batch['items'],'snapshot'),'number')) : array('state'=>'none');
        if (!in_array($action,array('review','prepare','send'),true)) return strik_invoice_error('Onbekende correctieactie.');
        if ($batch && $action === 'review') return array('state'=>$batch['state'],'items'=>array_map(function($item){unset($item['pdf']);return $item;},$batch['items']));
        $orders = strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME);
        if (!$batch) {
            if ($action === 'send') return strik_invoice_error('Controleer en leg eerst de correctie vast.');
            $items = array(); $recipient = null; $cc = null;
            foreach ($ids as $id) {
                $order = $orders[strik_sinterklaas_order_key($id)] ?? null;
                $record = get_option(strik_invoice_key($id),array());
                if (!$order || ($record['state'] ?? '') !== 'sent' || !isset($record['snapshot']) || ($record['sourceHash'] ?? '') !== strik_invoice_order_hash($order)) return strik_invoice_error('De oorspronkelijke verstuurde factuur of bestelling is gewijzigd.');
                if (get_option(strik_invoice_key($id).'_vat_correction',array())) return strik_invoice_error('Voor deze factuur bestaat al een btw-correctie.');
                $snapshot = strik_invoice_vat_correction_snapshot($record['snapshot'],$today->format('Y-m-d'));
                if (is_wp_error($snapshot)) return $snapshot;
                $to = $snapshot['billing']['email']; $copies = array_values(array_filter(array($snapshot['accountingEmail'],$snapshot['billing']['cc'])));
                if (($recipient !== null && $recipient !== $to) || ($cc !== null && $cc !== $copies)) return strik_invoice_error('Een gezamenlijke correctiemail vereist dezelfde ontvangers.');
                $recipient = $to; $cc = $copies;
                $items[] = array('id'=>$id,'snapshot'=>$snapshot,'sourceHash'=>strik_invoice_order_hash($order),'originalOrder'=>$order,'originalSentAt'=>$record['sentAt'] ?? '');
            }
            $token = hash('sha256',wp_json_encode(array($items,$today->format('Y-m-d'))));
            if ($action === 'review') return array('items'=>$items,'reviewToken'=>$token,'to'=>$recipient,'cc'=>$cc);
            if (($input['confirmed'] ?? false)!==true || !hash_equals($token,(string)($input['reviewToken'] ?? ''))) return strik_invoice_error('Controleer de correctie opnieuw.');
            foreach ($items as &$item) {
                $pdf = $input['pdfs'][$item['id']] ?? ''; $bytes = is_string($pdf) && strlen($pdf)<=3000000 ? base64_decode($pdf,true) : false;
                if (!$bytes || substr($bytes,0,5)!=='%PDF-' || strpos(substr($bytes,-100),'%%EOF')===false) return strik_invoice_error('Geen geldige correctiefactuur-PDF.');
                $item['pdf'] = array('base64'=>$pdf,'sha256'=>hash('sha256',$bytes));
            } unset($item);
            $batch = array('state'=>'issued','items'=>$items,'to'=>$recipient,'cc'=>$cc,'approvedAt'=>gmdate(DATE_ATOM),'actor'=>strik_invoice_clean($input['_actor'] ?? ''));
            $stored = strik_invoice_store($batchKey,$batch); if (is_wp_error($stored)) return $stored;
            return array('state'=>'issued','numbers'=>array_column(array_column($items,'snapshot'),'number'));
        }
        if ($action === 'prepare') return array('state'=>$batch['state'],'numbers'=>array_column(array_column($batch['items'],'snapshot'),'number'));
        if ($batch['state'] === 'sending') return strik_invoice_error('Verzendstatus onzeker. Controleer de mailadministratie; niet opnieuw versturen.');
        if (!in_array($batch['state'],array('issued','sent'),true)) return strik_invoice_error('Verzending niet hervatten zonder controle.');
        if ($batch['state'] === 'issued') {
            foreach ($batch['items'] as $item) {
                $current = $orders[strik_sinterklaas_order_key($item['id'])] ?? array();
                if (strik_invoice_order_hash($current)!==$item['sourceHash']) return strik_invoice_error('De bestelling is veranderd na de correctiecontrole.');
            }
            $dir = sys_get_temp_dir().'/strik-invoice-correction-'.bin2hex(random_bytes(16));
            if (!mkdir($dir,0700)) return strik_invoice_error('Bijlagen konden niet worden klaargezet.');
            $paths = array();
            try {
                foreach ($batch['items'] as $item) {
                    $path = $dir.'/'.$item['snapshot']['number'].'-gecorrigeerd.pdf'; $paths[] = $path;
                    $bytes = base64_decode($item['pdf']['base64'],true);
                    if (file_put_contents($path,$bytes)!==strlen($bytes)) return strik_invoice_error('Bijlage kon niet worden opgeslagen.');
                }
                $batch['state']='sending'; $stored=strik_invoice_store($batchKey,$batch); if(is_wp_error($stored))return $stored;
                $first=$batch['items'][0]['snapshot'];
                $html='<div style="font-family:Arial,sans-serif;color:#27382e;max-width:620px;margin:auto"><div style="background:#c3d3bc;padding:22px"><b>STRIK PATISSERIE</b><h1 style="font-size:23px;margin-bottom:0">Gecorrigeerde facturen cadeaubonnen</h1></div><div style="padding:22px"><p>Beste '.esc_html($first['contactName']).',</p><p>Sorry, in de facturen die we je zojuist stuurden was de btw niet juist verwerkt. In de bijlagen vind je de gecorrigeerde versies met 9% btw.</p><p>Deze vervangen de eerdere versies van dezelfde facturen. De te betalen bedragen blijven gelijk:</p><ul>';
                foreach($batch['items'] as $item)$html.='<li>'.esc_html($item['snapshot']['number']).': € '.number_format($item['snapshot']['billing']['gross']/100,2,',','.').' inclusief 9% btw</li>';
                $html.='</ul><p>Er komt dus niets bij. Heb je al betaald, dan hoef je niet opnieuw te betalen.</p><p>Excuses voor de verwarring en bedankt voor je begrip!</p><p>Met vriendelijke groet,<br>Feline<br>Strik Patisserie</p></div></div>';
                $headers=array('Content-Type: text/html; charset=UTF-8','From: Strik Patisserie <info@strik-patisserie.nl>','Reply-To: info@strik-patisserie.nl');
                $cc=array_values(array_diff(array_unique($batch['cc']),array($batch['to']))); if($cc)$headers[]='Cc: '.implode(', ',$cc);
                $numbers=implode(' en ',array_column(array_column($batch['items'],'snapshot'),'number'));
                $sent=wp_mail($batch['to'],'Gecorrigeerde facturen cadeaubonnen — '.$numbers,$html,$headers,$paths);
                $batch['state']=$sent?'sent':'failed'; if($sent)$batch['sentAt']=gmdate(DATE_ATOM);
                $stored=strik_invoice_store($batchKey,$batch);if(is_wp_error($stored))return strik_invoice_error('Verzendstatus onzeker; controleer de mailbox.');
                if(!$sent)return strik_invoice_error('De correctiemail is niet geaccepteerd.');
            } catch(Throwable $e){return strik_invoice_error('Verzendstatus onzeker; controleer de mailbox voordat je opnieuw verstuurt.');}
            finally {foreach($paths as $path)@unlink($path);@rmdir($dir);}
        }
        // Finalization can be retried after accepted mail without ever sending it again.
        foreach($batch['items'] as $item) {
            $key=strik_sinterklaas_order_key($item['id']);$current=$orders[$key];$s=$item['snapshot'];
            $already=get_option(strik_invoice_key($item['id']).'_vat_correction',array());
            if($already && ($already['batchKey'] ?? '')!==$batchKey)return strik_invoice_error('Er bestaat een andere correctie.');
            $corrected=$item['originalOrder'];
            $corrected['totalExVat']=number_format($s['billing']['net']/100,2,'.','');
            $corrected['priceAgreement']='Te betalen € '.number_format($s['billing']['gross']/100,2,',','.').' inclusief 9% btw (€ '.number_format($s['billing']['net']/100,2,',','.').' excl. btw en € '.number_format($s['billing']['tax']/100,2,',','.').' btw). Bonnen uitsluitend voor 9%-producten; btw bij uitgifte.';
            $lines=array();foreach($s['billing']['rows'] as $row)$lines[]=$row['quantity'].' × '.$row['description'].' · € '.number_format($row['unitGross']/10000,2,',','.').' p.s. incl. 9% btw';
            $corrected['orderText']=implode("\n",$lines)."\nReeds gemaakt en opgehaald in Lent. Btw-correctie op ".$s['correctionDate'].'.';
            $corrected['importantNotes']=$item['originalOrder']['importantNotes']."\nCORRECTIE ".$s['correctionDate'].': eerdere vermelding van btw bij besteding vervalt. Bonnen uitsluitend voor producten met 9% btw; btw is bij uitgifte verschuldigd en inbegrepen in de bonwaarde. Gecorrigeerde factuur vervangt oorspronkelijke versie; beide versies blijven bewaard.';
            $targetHash=strik_invoice_order_hash($corrected);
            if(!in_array(strik_invoice_order_hash($current),array($item['sourceHash'],$targetHash),true))return strik_invoice_error('Factuur verstuurd; bestelling intussen gewijzigd. Controleer de verwerking.');
            // Preserve operational progress made after review.
            foreach(array('totalExVat','priceAgreement','orderText','importantNotes') as $field)$orders[$key][$field]=$corrected[$field];
            $draft=$s['billing'];$draft['rows']=array_map(function($row){return array('description'=>$row['description'],'quantity'=>$row['quantity'],'unit'=>number_format($row['unit']/10000,4,'.',''),'vat'=>9);},$s['billing']['rows']);
            $revision=array('batchKey'=>$batchKey,'snapshot'=>$s,'draft'=>$draft,'sourceHash'=>$targetHash,'state'=>'sent','sentAt'=>$batch['sentAt'],'error'=>'','mode'=>'manual','pdf'=>$item['pdf'],'originalSentAt'=>$item['originalSentAt']);
            $stored=strik_invoice_store(strik_invoice_key($item['id']).'_vat_correction',$revision);if(is_wp_error($stored))return $stored;
        }
        strik_sinterklaas_save_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME,$orders);
        if(strik_sinterklaas_get_orders(STRIK_SINTERKLAAS_B2B_OPTION_NAME)!==$orders)return strik_invoice_error('Facturen verstuurd; opslaan van de aangepaste bonwaarden is nog niet gelukt.');
        return array('state'=>'sent','sentAt'=>$batch['sentAt'],'numbers'=>array_column(array_column($batch['items'],'snapshot'),'number'),'to'=>$batch['to'],'cc'=>$batch['cc']);
    });
}
add_action('rest_api_init',function(){
    register_rest_route('strik/v1','/business-invoice-corrections',array('methods'=>WP_REST_Server::CREATABLE,'permission_callback'=>'strik_sinterklaas_permission','callback'=>function($request){$input=$request->get_json_params();return is_array($input)?rest_ensure_response(strik_invoice_vat_correction_process($input)):strik_invoice_error('Ongeldige invoer.');}));
});
