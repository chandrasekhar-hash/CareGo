import { config } from "./config.ts";

export interface EmailSendResult {
  configured: boolean;
  sent: boolean;
  reason?: string;
}

export interface EmailDispatchService {
  isConfigured(): boolean;
  sendPasswordResetEmail(params: { to: string; fullName: string; resetUrl: string }): Promise<EmailSendResult>;
  sendVerificationEmail(params: { to: string; fullName: string; verifyUrl: string }): Promise<EmailSendResult>;
  sendAdminInviteEmail(params: { to: string; fullName: string; inviteUrl: string }): Promise<EmailSendResult>;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Optional HTTPS transactional email dispatcher (Resend API).
 * When RESEND_API_KEY and EMAIL_FROM are not set, reports `configured: false, sent: false`
 * cleanly so callers never pretend an email was delivered.
 */
export class ConfigEmailService implements EmailDispatchService {
  isConfigured(): boolean {
    return config.emailConfigured;
  }

  private async sendHtml(to: string, subject: string, html: string): Promise<EmailSendResult> {
    if (!config.emailConfigured) {
      return {
        configured: false,
        sent: false,
        reason: "email_delivery_not_configured",
      };
    }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: config.emailFrom,
          to: [to],
          subject,
          html,
        }),
      });
      if (!response.ok) {
        return {
          configured: true,
          sent: false,
          reason: `email_provider_http_${response.status}`,
        };
      }
      return { configured: true, sent: true };
    } catch {
      return {
        configured: true,
        sent: false,
        reason: "email_provider_network_error",
      };
    }
  }

  async sendPasswordResetEmail(params: {
    to: string;
    fullName: string;
    resetUrl: string;
  }): Promise<EmailSendResult> {
    const name = escapeHtml(params.fullName);
    const url = escapeHtml(params.resetUrl);
    return this.sendHtml(
      params.to,
      "CareGo Portal — Reset your password",
      `<p>Hello ${name},</p><p>Use the link below to reset your CareGo Portal password (expires in 30 minutes):</p><p><a href="${url}">${url}</a></p>`,
    );
  }

  async sendVerificationEmail(params: {
    to: string;
    fullName: string;
    verifyUrl: string;
  }): Promise<EmailSendResult> {
    const name = escapeHtml(params.fullName);
    const url = escapeHtml(params.verifyUrl);
    return this.sendHtml(
      params.to,
      "CareGo Portal — Verify your email address",
      `<p>Hello ${name},</p><p>Confirm your email address by visiting:</p><p><a href="${url}">${url}</a></p>`,
    );
  }

  async sendAdminInviteEmail(params: {
    to: string;
    fullName: string;
    inviteUrl: string;
  }): Promise<EmailSendResult> {
    const name = escapeHtml(params.fullName);
    const url = escapeHtml(params.inviteUrl);
    return this.sendHtml(
      params.to,
      "CareGo Operations — Administrator Invitation",
      `<p>Hello ${name},</p><p>You have been invited to activate a CareGo Admin &amp; Operations account:</p><p><a href="${url}">${url}</a></p>`,
    );
  }
}
