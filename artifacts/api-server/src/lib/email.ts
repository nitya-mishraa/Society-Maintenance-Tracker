/**
 * Email service – uses real SMTP when SMTP_HOST is configured,
 * otherwise falls back to Ethereal (a free catch-all test inbox) so
 * no credentials are needed in development / demo mode.
 *
 * Environment variables (all optional):
 *   SMTP_HOST, SMTP_PORT, SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS
 *   EMAIL_FROM  (or legacy FROM_EMAIL)
 *   SOCIETY_NAME (default: "HomeHub Society")
 */
import nodemailer, { type Transporter } from "nodemailer";
import type { SentMessageInfo } from "nodemailer";
import { logger } from "./logger";

let _transporter: Transporter | null = null;
let _transporterPromise: Promise<Transporter> | null = null;
const societyName = process.env.SOCIETY_NAME?.trim() || "HomeHub Society";
let _fromEmail = process.env.EMAIL_FROM
  ?? process.env.FROM_EMAIL
  ?? `${societyName} Desk <noreply@homehub.local>`;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatEmailDate(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

async function getTransporter(): Promise<Transporter> {
  if (_transporter) return _transporter;

  if (!_transporterPromise) {
    _transporterPromise = (async () => {
      if (process.env.SMTP_HOST) {
        // Production / configured SMTP
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT ?? 587),
          secure: process.env.SMTP_SECURE === "true",
          auth: process.env.SMTP_USER
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
            : undefined,
        });
        logger.info({ host: process.env.SMTP_HOST }, "Email: using configured SMTP");
        return transporter;
      }

      // Ethereal test account (no signup needed – Nodemailer creates one)
      const testAccount = await nodemailer.createTestAccount();
      _fromEmail = `${societyName} Desk <${testAccount.user}>`;
      logger.info(
        { user: testAccount.user, inbox: "https://ethereal.email/messages" },
        "Email: using Ethereal test transport – view sent mail at https://ethereal.email/messages"
      );
      return nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
    })();
  }

  try {
    _transporter = await _transporterPromise;
    return _transporter;
  } catch (error) {
    _transporterPromise = null;
    throw error;
  }
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  try {
    const transporter = await getTransporter();
    const info: SentMessageInfo = await transporter.sendMail({
      from: _fromEmail,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });
    const previewUrl = nodemailer.getTestMessageUrl(info);
    logger.info(
      { to: opts.to, subject: opts.subject, messageId: info.messageId, previewUrl: previewUrl || undefined },
      "Email sent"
    );
  } catch (err) {
    // Non-fatal – log and continue so the main operation always succeeds
    logger.error({ err, to: opts.to, subject: opts.subject }, "Email delivery failed");
  }
}

// ── Templated emails ────────────────────────────────────────────────────────

export async function sendStatusChangeEmail(opts: {
  to: string;
  residentName: string;
  complaintId: number;
  category: string;
  description: string;
  oldStatus: string | null;
  newStatus: string;
  actorName: string;
  note: string | null;
  timestamp: string;
}): Promise<void> {
  const { to, residentName, complaintId, category, description, oldStatus, newStatus, actorName, note, timestamp } = opts;
  const transition = oldStatus ? `${oldStatus} → ${newStatus}` : newStatus;
  const subject = `[HomeHub] Complaint #${String(complaintId).padStart(4, "0")} updated: ${newStatus}`;
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f8f5ee;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fffdf9;border-radius:16px;border:1px solid #e3ded5;overflow:hidden;">
        <tr><td style="background:#1e3544;padding:24px 32px;">
          <p style="margin:0;font-size:20px;font-weight:700;color:#fffaf3;letter-spacing:-0.02em;">${escapeHtml(societyName)} Desk</p>
          <p style="margin:4px 0 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.15em;color:#aebfca;">Maintenance update</p>
        </td></tr>
        <tr><td style="padding:32px;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#879497;">Hello, ${escapeHtml(residentName)}</p>
          <h1 style="margin:0 0 20px;font-size:24px;font-weight:700;color:#213746;line-height:1.2;">Your complaint has been updated</h1>
          <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f0e9;border-radius:12px;margin-bottom:20px;">
            <tr><td style="padding:16px 20px;">
              <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#879497;">Complaint #${String(complaintId).padStart(4, "0")}</p>
              <p style="margin:0 0 12px;font-size:13px;color:#405963;"><strong>Category:</strong> ${escapeHtml(category)}</p>
              <p style="margin:0 0 12px;font-size:15px;color:#2b4350;line-height:1.5;">${escapeHtml(description)}</p>
              <p style="margin:0;font-size:13px;color:#405963;"><strong>Status:</strong> ${escapeHtml(transition)}</p>
              <p style="margin:4px 0 0;font-size:13px;color:#405963;"><strong>Updated by:</strong> ${escapeHtml(actorName)}</p>
              <p style="margin:4px 0 0;font-size:13px;color:#405963;"><strong>Updated:</strong> ${escapeHtml(formatEmailDate(timestamp))}</p>
              ${note ? `<p style="margin:12px 0 0;font-size:13px;background:#e8f0ed;border-radius:8px;padding:10px 14px;color:#2f6056;">${escapeHtml(note)}</p>` : ""}
            </td></tr>
          </table>
          ${newStatus === "Resolved" ? `<p style="margin:0 0 20px;font-size:14px;color:#24634f;background:#e3f1e9;border-radius:8px;padding:12px 16px;">✓ This complaint has been marked as <strong>Resolved</strong> and is now closed.</p>` : `<p style="margin:0 0 20px;font-size:14px;color:#738285;">You will receive another update when the status changes again.</p>`}
          <p style="margin:0;font-size:12px;color:#a0a8a6;">This is an automated message from the ${escapeHtml(societyName)} Desk. Please do not reply to this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  const text = `Hello ${residentName},\n\nYour complaint #${String(complaintId).padStart(4, "0")} has been updated.\n\nCategory: ${category}\nDescription: ${description}\nPrevious status: ${oldStatus ?? "Not available"}\nNew status: ${newStatus}\nUpdated by: ${actorName}\nTimestamp: ${formatEmailDate(timestamp)}${note ? `\nAdmin note: ${note}` : ""}\n\n${newStatus === "Resolved" ? "This complaint is now closed." : "You will receive another update when the status changes."}\n\n— ${societyName} Desk`;
  await sendEmail({ to, subject, html, text });
}

export async function sendImportantNoticeEmail(opts: {
  to: string;
  residentName: string;
  noticeTitle: string;
  noticeContent: string;
  postedBy: string;
  timestamp: string;
}): Promise<void> {
  const { to, residentName, noticeTitle, noticeContent, postedBy, timestamp } = opts;
  const subject = `[HomeHub] Important notice: ${noticeTitle.replace(/[\r\n]+/g, " ")}`;
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f8f5ee;font-family:sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr><td align="center" style="padding:32px 16px;">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fffdf9;border-radius:16px;border:1px solid #e3ded5;overflow:hidden;">
        <tr><td style="background:#1e3544;padding:24px 32px;">
          <p style="margin:0;font-size:20px;font-weight:700;color:#fffaf3;letter-spacing:-0.02em;">${escapeHtml(societyName)} Desk</p>
          <p style="margin:4px 0 0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.15em;color:#f5c670;">Important notice</p>
        </td></tr>
        <tr><td style="padding:32px;">
          <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#879497;">Hello, ${escapeHtml(residentName)}</p>
          <h1 style="margin:0 0 20px;font-size:24px;font-weight:700;color:#213746;line-height:1.2;">A new important notice has been posted</h1>
          <table width="100%" cellpadding="0" cellspacing="0" style="background:#fffaf0;border-radius:12px;border:1px solid #e8c986;margin-bottom:20px;">
            <tr><td style="padding:16px 20px;">
              <p style="margin:0 0 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#9b6420;">📌 Important</p>
              <h2 style="margin:0 0 12px;font-size:18px;font-weight:700;color:#213746;">${escapeHtml(noticeTitle)}</h2>
              <p style="margin:0;font-size:14px;color:#627578;line-height:1.7;white-space:pre-line;">${escapeHtml(noticeContent)}</p>
              <p style="margin:16px 0 0;font-size:12px;color:#9b6420;">Posted by ${escapeHtml(postedBy)}</p>
              <p style="margin:4px 0 0;font-size:12px;color:#9b6420;">Date/time: ${escapeHtml(formatEmailDate(timestamp))}</p>
            </td></tr>
          </table>
          <p style="margin:0;font-size:12px;color:#a0a8a6;">This is an automated message from the ${escapeHtml(societyName)} Desk. Please do not reply to this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  const text = `Hello ${residentName},\n\nAn important notice has been posted to your society board.\n\n${noticeTitle}\n\n${noticeContent}\n\nSociety: ${societyName}\nDate/time: ${formatEmailDate(timestamp)}\nPosted by: ${postedBy}\n\n— ${societyName} Desk`;
  await sendEmail({ to, subject, html, text });
}
