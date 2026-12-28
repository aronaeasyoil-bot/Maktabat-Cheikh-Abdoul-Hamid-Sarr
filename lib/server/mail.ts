import "server-only";
export const hasMail = () => Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendMail(to: string, subject: string, title: string, text: string, button?: { label: string; url: string }): Promise<boolean> {
  if (!hasMail()) return false;
  const html = `<div style="background:#090909;padding:32px 16px;font-family:Arial,sans-serif"><div style="max-width:520px;margin:auto;background:#181818;border-radius:16px;padding:32px;color:#fff">
    <h1 style="margin:0 0 16px;font-size:24px">${esc(title)}</h1><p style="color:#c9c9c9;line-height:1.6">${esc(text)}</p>
    ${button ? `<p style="margin:28px 0"><a href="${esc(button.url)}" style="background:#E50914;color:#fff;padding:14px 24px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(button.label)}</a></p>` : ""}
    <p style="color:#a7a7a7;font-size:13px">Nafahat Hamidiya · Cheikh Abdoul Hamid Sarr</p></div></div>`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM, to: [to], subject, html, text: `${title}\n\n${text}${button ? `\n\n${button.url}` : ""}` }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error("mail_error", r.status);
    return r.ok;
  } catch { console.error("mail_error", "network"); return false; }
}
