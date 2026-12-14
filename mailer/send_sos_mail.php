<?php
/**
 * AEGIS AI - PHPMailer SOS Email Dispatcher
 *
 * Reads a JSON payload from STDIN and sends an emergency SOS email via Gmail SMTP + PHPMailer.
 * Outputs a single JSON line: {"status": "Sent"} or {"status": "Failed", "error": "..."}.
 */

declare(strict_types=1);

$autoload = __DIR__ . '/vendor/autoload.php';
if (!file_exists($autoload)) {
    echo json_encode([
        'status' => 'Failed',
        'error' => 'PHPMailer dependencies not installed. Run "composer install" inside the mailer/ folder.',
    ]);
    exit(1);
}

require_once $autoload;

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

$rawInput = stream_get_contents(STDIN);
$data = json_decode($rawInput ?: '', true);

if (!is_array($data)) {
    echo json_encode(['status' => 'Failed', 'error' => 'Invalid JSON payload provided to PHPMailer script.']);
    exit(1);
}

$fromEmail = $data['from_email'] ?? 'anish20061010@gmail.com';
$fromName = $data['from_name'] ?? 'AEGIS AI Emergency Alert';
$smtpPassword = $data['smtp_password'] ?? getenv('SMTP_APP_PASSWORD') ?: '';
$toEmail = $data['to_email'] ?? 'anishsofficial10@gmail.com';
$toName = $data['to_name'] ?? 'Safe Circle Contact';

if (trim((string)$smtpPassword) === '') {
    echo json_encode([
        'status' => 'Failed',
        'error' => 'SMTP_APP_PASSWORD is not configured for ' . $fromEmail . '.',
    ]);
    exit(1);
}

$alertId = $data['alert_id'] ?? 'N/A';
$userName = $data['user_name'] ?? 'AEGIS User';
$userEmail = $data['user_email'] ?? 'N/A';
$userPhone = $data['user_phone'] ?? 'N/A';
$emergencyType = $data['emergency_type'] ?? 'SOS Distress';
$triggerSource = $data['trigger_source'] ?? 'web_button';
$triggeredAt = $data['triggered_at'] ?? gmdate('c');
$notes = $data['notes'] ?? 'None';
$lat = $data['latitude'] ?? null;
$lng = $data['longitude'] ?? null;
$accuracy = $data['location_accuracy_m'] ?? null;

$locationText = 'GPS coordinates unavailable';
$osmLink = '';
$gmapsLink = '';
if ($lat !== null && $lng !== null) {
    $locationText = sprintf('%.6f, %.6f%s', (float)$lat, (float)$lng, $accuracy !== null ? " (±{$accuracy} m)" : '');
    $osmLink = sprintf('https://www.openstreetmap.org/?mlat=%.6f&mlon=%.6f#map=17/%.6f/%.6f', (float)$lat, (float)$lng, (float)$lat, (float)$lng);
    $gmapsLink = sprintf('https://maps.google.com/?q=%.6f,%.6f', (float)$lat, (float)$lng);
}

$safe = static fn($v): string => htmlspecialchars((string)$v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

$htmlBody = "
<div style='font-family: Arial, sans-serif; background:#0b1324; color:#f1f5f9; padding:24px; border-radius:10px;'>
  <h2 style='color:#ef4444; margin-top:0;'>AEGIS AI EMERGENCY SOS ALERT (#{$safe($alertId)})</h2>
  <p>An emergency SOS alert was triggered and routed to you as a Safe Circle contact.</p>
  <table style='width:100%; border-collapse:collapse; margin:16px 0;'>
    <tr><td style='padding:6px 0; color:#94a3b8;'>User Name:</td><td><strong>{$safe($userName)}</strong></td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>User Email:</td><td>{$safe($userEmail)}</td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>User Phone:</td><td>{$safe($userPhone)}</td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>Emergency Type:</td><td><strong>{$safe($emergencyType)}</strong></td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>Trigger Source:</td><td>{$safe($triggerSource)}</td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>Triggered At:</td><td>{$safe($triggeredAt)}</td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>Current Location:</td><td><strong>{$safe($locationText)}</strong></td></tr>
    <tr><td style='padding:6px 0; color:#94a3b8;'>Notes:</td><td>{$safe($notes)}</td></tr>
  </table>";

if ($osmLink !== '') {
    $htmlBody .= "
  <p style='margin-top:16px;'>
    <a href='{$safe($gmapsLink)}' style='background:#dc2626; color:#fff; padding:10px 16px; text-decoration:none; border-radius:6px; margin-right:8px;'>Open in Google Maps</a>
    <a href='{$safe($osmLink)}' style='background:#0d9488; color:#fff; padding:10px 16px; text-decoration:none; border-radius:6px;'>Open in OpenStreetMap</a>
  </p>";
}

$htmlBody .= "
  <p style='font-size:12px; color:#94a3b8; margin-top:20px;'>Sent via AEGIS AI PHPMailer Emergency Bridge.</p>
</div>";

$plainBody = "AEGIS AI EMERGENCY SOS ALERT (#{$alertId})\n"
    . "User: {$userName} ({$userPhone}, {$userEmail})\n"
    . "Emergency Type: {$emergencyType}\n"
    . "Trigger Source: {$triggerSource}\n"
    . "Time: {$triggeredAt}\n"
    . "Current Location: {$locationText}\n"
    . ($gmapsLink ? "Google Maps: {$gmapsLink}\nOpenStreetMap: {$osmLink}\n" : '')
    . "Notes: {$notes}\n";

$mail = new PHPMailer(true);
try {
    $mail->isSMTP();
    $mail->Host = $data['smtp_host'] ?? 'smtp.gmail.com';
    $mail->SMTPAuth = true;
    $mail->Username = $fromEmail;
    $mail->Password = $smtpPassword;
    $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    $mail->Port = (int)($data['smtp_port'] ?? 587);

    $mail->setFrom($fromEmail, $fromName);
    $mail->addAddress($toEmail, $toName);
    $mail->addReplyTo($fromEmail, $fromName);

    $mail->isHTML(true);
    $mail->Subject = "[AEGIS AI SOS] {$emergencyType} - {$userName}";
    $mail->Body = $htmlBody;
    $mail->AltBody = $plainBody;

    $mail->send();
    echo json_encode(['status' => 'Sent']);
    exit(0);
} catch (Exception $e) {
    echo json_encode([
        'status' => 'Failed',
        'error' => 'PHPMailer error: ' . $mail->ErrorInfo,
    ]);
    exit(1);
}
