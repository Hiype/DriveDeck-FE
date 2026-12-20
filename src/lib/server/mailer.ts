import nodemailer, { type Transporter } from 'nodemailer';

let cachedTransporter: Transporter | null | undefined;

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_FROM?.trim()
  );
}

function getTransporter(): Transporter | null {
  if (cachedTransporter !== undefined) return cachedTransporter;
  if (!isSmtpConfigured()) {
    cachedTransporter = null;
    return null;
  }

  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user ? { auth: { user, pass: pass || '' } } : {}),
  });

  return cachedTransporter;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSafeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    // Fall through to empty string
  }
  return '';
}

export async function sendVerificationEmail(params: {
  to: string;
  name?: string;
  url: string;
}): Promise<void> {
  const safeUrl = sanitizeSafeHttpUrl(params.url);
  if (!safeUrl) return;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[auth] Email verification link for ${params.to}: ${safeUrl}`);
    return;
  }

  const from = process.env.SMTP_FROM!.trim();
  const greeting = params.name?.trim() ? `Hi ${escapeHtml(params.name.trim())},` : 'Hi,';
  const escapedUrl = escapeHtml(safeUrl);

  await transporter.sendMail({
    from,
    to: params.to,
    subject: 'Verify your DriveDeck email address',
    text: `${params.name ? `Hi ${params.name},\n\n` : ''}Confirm your email address for DriveDeck:\n${safeUrl}\n\nIf you did not create this account, you can ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#0B0D11; color:#F4F5F7; padding:32px;">
        <div style="max-width:480px; margin:0 auto; background:#14171D; border:1px solid #262B35; border-radius:16px; padding:28px;">
          <h1 style="margin:0 0 12px; font-size:20px; color:#F4F5F7;">Verify your email</h1>
          <p style="margin:0 0 20px; font-size:14px; color:#A1A8B3; line-height:1.5;">
            ${greeting} click below to verify your email address and unlock your DriveDeck garage.
          </p>
          <a href="${escapedUrl}" style="display:inline-block; background:#F59E0B; color:#0B0D11; text-decoration:none; font-weight:700; font-size:14px; padding:12px 20px; border-radius:10px;">
            Verify email address
          </a>
          <p style="margin:20px 0 0; font-size:12px; color:#707887; word-break:break-all;">
            Or copy this link: ${escapedUrl}
          </p>
        </div>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name?: string;
  url: string;
}): Promise<void> {
  const safeUrl = sanitizeSafeHttpUrl(params.url);
  if (!safeUrl) return;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[auth] Password reset link for ${params.to}: ${safeUrl}`);
    return;
  }

  const from = process.env.SMTP_FROM!.trim();
  const greeting = params.name?.trim() ? `Hi ${escapeHtml(params.name.trim())},` : 'Hi,';
  const escapedUrl = escapeHtml(safeUrl);

  await transporter.sendMail({
    from,
    to: params.to,
    subject: 'Reset your DriveDeck password',
    text: `${params.name ? `Hi ${params.name},\n\n` : ''}Reset your DriveDeck password:\n${safeUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#0B0D11; color:#F4F5F7; padding:32px;">
        <div style="max-width:480px; margin:0 auto; background:#14171D; border:1px solid #262B35; border-radius:16px; padding:28px;">
          <h1 style="margin:0 0 12px; font-size:20px; color:#F4F5F7;">Reset your password</h1>
          <p style="margin:0 0 20px; font-size:14px; color:#A1A8B3; line-height:1.5;">
            ${greeting} click below to choose a new password for your DriveDeck account.
          </p>
          <a href="${escapedUrl}" style="display:inline-block; background:#F59E0B; color:#0B0D11; text-decoration:none; font-weight:700; font-size:14px; padding:12px 20px; border-radius:10px;">
            Reset password
          </a>
          <p style="margin:20px 0 0; font-size:12px; color:#707887; word-break:break-all;">
            Or copy this link: ${escapedUrl}
          </p>
        </div>
      </div>
    `,
  });
}
