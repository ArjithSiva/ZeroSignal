/**
 * Responsive HTML + plain-text email templates for ZeroSignal.
 * Zero external assets so emails render cleanly in strict clients and offline previews.
 */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layoutHtml({ title, bodyHtml, ctaLabel, ctaUrl, footerNote }) {
  const safeTitle = escapeHtml(title);
  const safeFooter = escapeHtml(footerNote || 'ZeroSignal Emergency Broadcasting');
  const buttonHtml = ctaUrl && ctaLabel
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 20px;background:#0f172a;color:#f8fafc;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">${escapeHtml(ctaLabel)}</a></p>`
    : '';
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="padding:18px 24px;border-bottom:1px solid #e2e8f0;background:#0f172a;color:#f8fafc;">
      <strong style="font-size:15px;letter-spacing:0.02em;">ZeroSignal</strong>
    </div>
    <div style="padding:24px;">
      <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">${safeTitle}</h1>
      ${bodyHtml}
      ${buttonHtml}
      ${ctaUrl ? `<p style="margin:12px 0 0;font-size:12px;color:#475569;word-break:break-all;">Direct link: ${escapeHtml(ctaUrl)}</p>` : ''}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      ${safeFooter}
    </div>
  </div>
</body>
</html>`;
}

export function renderInviteEmail({ name, role, inviteUrl, expiresHours = 72 }) {
  const subject = 'You have been invited to ZeroSignal';
  const text = [
    `Hi ${name || 'there'},`,
    '',
    `An administrator created a ${role || 'staff'} account for you on ZeroSignal.`,
    `Set your password using this one-time link (valid for ${expiresHours} hours):`,
    inviteUrl,
    '',
    'If you were not expecting this invitation, you can safely ignore this email.',
  ].join('\n');
  const html = layoutHtml({
    title: 'Welcome to ZeroSignal',
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Hi ${escapeHtml(name || 'there')}, an administrator created a <strong>${escapeHtml(role || 'staff')}</strong> account for you.</p><p style="margin:0;font-size:14px;line-height:1.6;">Use the one-time button below to set your password (valid for ${escapeHtml(expiresHours)} hours).</p>`,
    ctaLabel: 'Set up your account',
    ctaUrl: inviteUrl,
    footerNote: 'One-time setup link — do not forward this email.',
  });
  return { subject, text, html };
}

export function renderPasswordResetEmail({ name, resetUrl, expiresMinutes = 30 }) {
  const subject = 'ZeroSignal password reset';
  const text = [
    `Hi ${name || 'there'},`,
    '',
    `We received a request to reset your ZeroSignal password. Use this one-time link (valid for ${expiresMinutes} minutes):`,
    resetUrl,
    '',
    'If you did not request a reset, you can safely ignore this email.',
  ].join('\n');
  const html = layoutHtml({
    title: 'Reset your password',
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Hi ${escapeHtml(name || 'there')}, we received a request to reset your ZeroSignal password.</p><p style="margin:0;font-size:14px;line-height:1.6;">This one-time link expires in ${escapeHtml(expiresMinutes)} minutes.</p>`,
    ctaLabel: 'Reset password',
    ctaUrl: resetUrl,
    footerNote: 'If you did not request this, no action is needed.',
  });
  return { subject, text, html };
}

export function renderCriticalDigestEmail({ severity = 'CRITICAL', title, body, region, appUrl }) {
  const subject = `[${severity}] ${title || 'ZeroSignal Emergency Alert'}`;
  const text = [
    `ZeroSignal ${severity} Alert`,
    region ? `Region: ${region}` : null,
    '',
    title || '',
    body || '',
    '',
    appUrl ? `Open ZeroSignal: ${appUrl}` : null,
    '',
    'You are receiving this digest because you opted in to critical alert emails in Settings.',
  ].filter((l) => l !== null).join('\n');
  const html = layoutHtml({
    title: `${severity}: ${title || 'Emergency Alert'}`,
    bodyHtml: [
      region ? `<p style="margin:0 0 10px;font-size:13px;color:#b91c1c;font-weight:600;">Region: ${escapeHtml(region)}</p>` : '',
      `<p style="margin:0;font-size:14px;line-height:1.6;">${escapeHtml(body || '')}</p>`,
    ].join(''),
    ctaLabel: appUrl ? 'Open ZeroSignal' : null,
    ctaUrl: appUrl || null,
    footerNote: 'Opt-in critical alert digest — manage preferences in Settings.',
  });
  return { subject, text, html };
}
