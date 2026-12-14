# AEGIS AI – PHPMailer Setup

1. Install **PHP 8.1+** and **Composer** on Windows (for example via XAMPP or PHP for Windows + Composer).
2. Install PHPMailer inside `mailer/`:
   ```powershell
   cd "c:\Users\Mohan\OneDrive\Desktop\women safety\mailer"
   composer install
   ```
3. Generate a **Gmail App Password** for `anish20061010@gmail.com` (Google Account → Security → 2-Step Verification → App passwords).
4. Set these values in `backend/.env`:
   ```env
   NOTIFICATION_PROVIDER=phpmailer
   SMTP_FROM_EMAIL=anish20061010@gmail.com
   SMTP_APP_PASSWORD=your-16-char-gmail-app-password
   SOS_DEFAULT_EMAIL=anishsofficial10@gmail.com
   PHP_BINARY=php
   ```
5. Restart the FastAPI backend. When an SOS is triggered, PHPMailer sends the full emergency details and live GPS map links from `anish20061010@gmail.com` to Safe Circle contact emails (and `anishsofficial10@gmail.com`).
