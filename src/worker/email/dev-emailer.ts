// ABOUT: Emailer implementation for local development — logs to console instead of sending.

import type { Emailer } from "./emailer.js";

export class DevEmailer implements Emailer {
  async sendMagicLink(to: string, url: string): Promise<void> {
    console.log(`[DevEmailer] Magic link for ${to}:\n  ${url}`);
  }

  async sendContactNotification(fromEmail: string, message: string): Promise<void> {
    console.log(`[DevEmailer] Contact from ${fromEmail}:\n  ${message}`);
  }
}
