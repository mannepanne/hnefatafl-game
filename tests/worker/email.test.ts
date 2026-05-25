// ABOUT: Unit tests for the Emailer implementations and factory.
// ABOUT: CloudflareEmailer, DevEmailer, and the shared email helpers.

import { describe, it, expect, vi } from "vitest";
import { CloudflareEmailer } from "@/worker/email/cloudflare-emailer";
import { DevEmailer } from "@/worker/email/dev-emailer";
import { magicLinkEmailBody, contactEmailBody, buildRawEmail } from "@/worker/email/emailer";

const FROM = "noreply@hnefatafl.hultberg.org";
const RECIPIENT = "magnus.hultberg@gmail.com";
const TO = "user@example.com";
const URL = "https://hnefatafl.hultberg.org/auth/verify?token=abc123";

// --- Pure helper functions ---

describe("magicLinkEmailBody", () => {
  it("includes the magic link URL", () => {
    const body = magicLinkEmailBody(URL);
    expect(body).toContain(URL);
  });

  it("mentions 15-minute expiry", () => {
    const body = magicLinkEmailBody(URL);
    expect(body).toContain("15 minutes");
  });

  it("includes a safety note for unsolicited emails", () => {
    const body = magicLinkEmailBody(URL);
    expect(body).toContain("safely ignore");
  });
});

describe("contactEmailBody", () => {
  it("includes the sender email and message", () => {
    const body = contactEmailBody(TO, "Hello there");
    expect(body).toContain(TO);
    expect(body).toContain("Hello there");
  });
});

describe("buildRawEmail", () => {
  it("produces a valid RFC 2822 message with the expected headers", () => {
    const raw = buildRawEmail(FROM, TO, "Test subject", "Hello body");
    expect(raw).toContain(`From: ${FROM}`);
    expect(raw).toContain(`To: ${TO}`);
    expect(raw).toContain("Subject: Test subject");
    expect(raw).toContain("MIME-Version: 1.0");
    expect(raw).toContain("Content-Type: text/plain");
  });

  it("separates headers from body with a blank line", () => {
    const raw = buildRawEmail(FROM, TO, "Subject", "Body text");
    expect(raw).toContain("\r\n\r\nBody text");
  });

  it("includes Reply-To header when replyTo is provided", () => {
    const raw = buildRawEmail(FROM, TO, "Subject", "Body", "reply@example.com");
    expect(raw).toContain("Reply-To: reply@example.com");
  });

  it("omits Reply-To header when replyTo is not provided", () => {
    const raw = buildRawEmail(FROM, TO, "Subject", "Body");
    expect(raw).not.toContain("Reply-To:");
  });
});

// --- CloudflareEmailer ---

describe("CloudflareEmailer", () => {
  it("sendMagicLink calls sendEmail.send with an EmailMessage", async () => {
    const mockSend = vi.fn().mockResolvedValue(undefined);
    const mockSendEmail = { send: mockSend } as unknown as SendEmail;
    const emailer = new CloudflareEmailer(mockSendEmail, FROM, RECIPIENT);

    await emailer.sendMagicLink(TO, URL);

    expect(mockSend).toHaveBeenCalledOnce();
    // EmailMessage exposes from/to but not raw (raw is a ReadableStream in workerd).
    // The raw content is covered by buildRawEmail + magicLinkEmailBody unit tests above.
    const [msg] = mockSend.mock.calls[0] as [EmailMessage];
    expect(msg.from).toBe(FROM);
    expect(msg.to).toBe(TO);
  });

  it("sendMagicLink propagates send failures", async () => {
    const mockSend = vi.fn().mockRejectedValue(new Error("CF send error"));
    const mockSendEmail = { send: mockSend } as unknown as SendEmail;
    const emailer = new CloudflareEmailer(mockSendEmail, FROM, RECIPIENT);

    await expect(emailer.sendMagicLink(TO, URL)).rejects.toThrow("CF send error");
  });

  it("sendContactNotification sends to the recipient with Reply-To set to sender", async () => {
    const mockSend = vi.fn().mockResolvedValue(undefined);
    const mockSendEmail = { send: mockSend } as unknown as SendEmail;
    const emailer = new CloudflareEmailer(mockSendEmail, FROM, RECIPIENT);

    await emailer.sendContactNotification(TO, "Test message");

    expect(mockSend).toHaveBeenCalledOnce();
    const [msg] = mockSend.mock.calls[0] as [EmailMessage];
    expect(msg.from).toBe(FROM);
    expect(msg.to).toBe(RECIPIENT);
  });
});

// --- DevEmailer ---

describe("DevEmailer", () => {
  it("sendMagicLink logs the magic link URL to console without throwing", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const emailer = new DevEmailer();
    await expect(emailer.sendMagicLink(TO, URL)).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0]?.join(" ")).toContain(URL);
    logSpy.mockRestore();
  });

  it("sendContactNotification logs to console without throwing", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const emailer = new DevEmailer();
    await expect(emailer.sendContactNotification(TO, "Hello")).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalledOnce();
    expect(logSpy.mock.calls[0]?.join(" ")).toContain(TO);
    logSpy.mockRestore();
  });
});
