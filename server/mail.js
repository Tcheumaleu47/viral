// Envoi d'emails (code de vérification). Réglages SMTP dans .env :
// SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM.
// Sans SMTP, le message est affiché dans le terminal du serveur (pratique pour tester).
import nodemailer from "nodemailer";

let transport = null;
export const mailReady = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

export async function sendMail(to, subject, text, html) {
  if (!mailReady()) {
    console.log(`\n📧 [pas de SMTP dans .env] Email pour ${to}\n   ${subject}\n   ${text.replace(/\n/g, "\n   ")}\n`);
    return false;
  }
  const port = Number(process.env.SMTP_PORT) || 465;
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({ from: process.env.MAIL_FROM || `Viral <${process.env.SMTP_USER}>`, to, subject, text, html });
  return true;
}

// Email du code, dans le style du site
export function codeEmail(name, code) {
  const text = `Salut ${name},\n\nTon code Viral : ${code}\nIl expire dans 10 minutes.\n\nSi ce n'est pas toi, ignore ce message.`;
  const digits = code.split("").map((d) => `<td style="width:42px;height:54px;background:#0e0f12;border:1px solid #33363e;border-radius:6px;text-align:center;font:700 26px monospace;color:#eceef2">${d}</td>`).join('<td style="width:6px"></td>');
  const html = `<div style="background:#0b0c0f;padding:32px 16px;font-family:Arial,sans-serif;color:#eceef2">
  <div style="max-width:460px;margin:0 auto;background:#121317;border:1px solid #262931;border-radius:12px;padding:28px">
    <div style="font:700 12px monospace;color:#ff3b30;letter-spacing:1px">● REC · VÉRIFICATION</div>
    <h1 style="margin:10px 0 6px;font-size:24px">Salut ${name.replace(/[<>&]/g, "")} 👋</h1>
    <p style="color:#9aa0aa;margin:0 0 20px">Voici ton code pour confirmer ton adresse sur Viral.</p>
    <table role="presentation" style="border-collapse:separate;margin:0 auto"><tr>${digits}</tr></table>
    <p style="color:#868b96;font-size:13px;margin:20px 0 0">Il expire dans 10 minutes. Si ce n'est pas toi, ignore ce message.</p>
  </div></div>`;
  return { subject: `${code} est ton code Viral`, text, html };
}
