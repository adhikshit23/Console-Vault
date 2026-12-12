import nodemailer from "nodemailer";
import { requireThat } from "./security.js";
export function mailer(local) {
  const {
    SMTP_HOST,
    SMTP_PORT = "465",
    SMTP_USER,
    SMTP_PASS,
    MAIL_FROM,
  } = process.env;
  if (!SMTP_HOST || !MAIL_FROM) {
    if (local)
      return async ({ url }) => console.info("[ConsoleVault dev mail]", url);
    return async () =>
      requireThat(false, "Email delivery has not been configured.", 503);
  }
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_PORT === "465",
    requireTLS: true,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return async ({ to, purpose, url }) => {
    const subject =
      purpose === "verify"
        ? "Verify your ConsoleVault email"
        : "Reset your ConsoleVault password";
    await transport.sendMail({
      from: MAIL_FROM,
      to,
      subject,
      text:
        subject +
        " using this link within 30 minutes.\n\n" +
        url +
        "\n\nIf you didn't request this, ignore this email.",
    });
  };
}
