import nodemailer from "nodemailer";
import type { Env } from "../../config/env.js";
import type { Logger } from "../../lib/logger.js";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Mailer {
  send(msg: EmailMessage): Promise<void>;
}

export class ConsoleMailer implements Mailer {
  public readonly sent: EmailMessage[] = [];
  constructor(private readonly logger: Logger) {}

  async send(msg: EmailMessage): Promise<void> {
    this.sent.push(msg);
    this.logger.info(
      { subject: msg.subject },
      "Email dispatched (console mailer)",
    );
  }
}

export class SmtpMailer implements Mailer {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly env: Env) {
    this.transporter = nodemailer.createTransport(env.SMTP_URL);
  }

  async send(msg: EmailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.env.MAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
  }
}

export function createMailer(env: Env, logger: Logger): Mailer {
  if (env.MAIL_PROVIDER === "smtp" && env.SMTP_URL) {
    return new SmtpMailer(env);
  }
  return new ConsoleMailer(logger);
}
