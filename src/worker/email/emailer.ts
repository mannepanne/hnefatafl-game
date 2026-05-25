// ABOUT: Emailer interface and helpers shared by all email provider implementations.

export interface Emailer {
  sendMagicLink(to: string, url: string): Promise<void>;
  sendContactNotification(fromEmail: string, message: string): Promise<void>;
}

export function magicLinkEmailBody(url: string): string {
  return (
    `Click the link below to sign in to Hnefatafl. ` +
    `The link expires in 15 minutes and can only be used once.\r\n\r\n${url}\r\n\r\n` +
    `If you did not request this, you can safely ignore this email.`
  );
}

export function contactEmailBody(fromEmail: string, message: string): string {
  return `From: ${fromEmail}\r\n\r\n${message}`;
}

export function buildRawEmail(
  from: string,
  to: string,
  subject: string,
  body: string,
  replyTo?: string,
): string {
  const headers = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=utf-8`,
  ];
  return [...headers, ``, body].join("\r\n");
}
