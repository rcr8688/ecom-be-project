// Nodemailer + Handlebars email sender. Identical responsibilities to the old
// monolith EmailService, but its methods now accept the RabbitMQ mail-event
// payloads (from @app/contracts) instead of Mongoose documents.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import {
  UserRegisteredMail, PasswordResetMail, PasswordChangedMail,
  ChatNotificationMail, OrderMail, PaymentFailedMail,
} from '@app/contracts';

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;
  private readonly templatesDir = this.resolveTemplatesDir();
  private readonly templates = new Map<string, handlebars.TemplateDelegate>();

  // The build nests compiled output, so __dirname/templates isn't guaranteed.
  // Try the likely locations and use the first that exists (dev source, compiled
  // asset copy, or next-to-this-file), so it works in both dev and prod.
  private resolveTemplatesDir(): string {
    const candidates = [
      path.join(__dirname, 'templates'),
      path.join(process.cwd(), 'apps/mailer-service/src/templates'),
      path.join(process.cwd(), 'dist/apps/mailer-service/templates'),
    ];
    return candidates.find(dir => fs.existsSync(dir)) ?? candidates[0];
  }

  constructor(private configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host:   this.configService.get('email.host'),
      port:   this.configService.get('email.port'),
      secure: this.configService.get('email.port') === 465,
      auth: {
        user: this.configService.get('email.user'),
        pass: this.configService.get('email.password'),
      },
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      const files = fs.readdirSync(this.templatesDir).filter(f => f.endsWith('.hbs'));
      for (const file of files) {
        const name = file.replace(/\.hbs$/, '');
        const source = fs.readFileSync(path.join(this.templatesDir, file), 'utf8');
        this.templates.set(name, handlebars.compile(source));
      }
      this.logger.log(`Pre-compiled ${this.templates.size} email template(s)`);
    } catch (err: any) {
      this.logger.warn(`Could not pre-compile templates from ${this.templatesDir}: ${err.message}`);
    }

    try {
      await this.transporter.verify();
      this.logger.log('SMTP transporter verified');
    } catch (err: any) {
      this.logger.warn(`SMTP verify failed: ${err.message}`);
    }
  }

  private get frontend(): string {
    return this.configService.get('frontend.url');
  }

  // ── Event-driven email methods ─────────────────────────────────────────────

  async sendWelcome(p: UserRegisteredMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: 'Welcome to EcomStore — Verify Your Email',
      template: 'welcome',
      context: { firstName: p.firstName, verifyUrl: `${this.frontend}/auth/verify?token=${p.verifyToken}` },
    });
  }

  async sendPasswordReset(p: PasswordResetMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: 'Reset Your Password — EcomStore',
      template: 'password-reset',
      context: { firstName: p.firstName, resetUrl: `${this.frontend}/auth/reset-password?token=${p.resetToken}`, expiresIn: '1 hour' },
    });
  }

  async sendPasswordChanged(p: PasswordChangedMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: 'Your Password Was Changed — EcomStore',
      template: 'password-changed',
      context: { firstName: p.firstName, timestamp: new Date().toLocaleString() },
    });
  }

  async sendChatNotification(p: ChatNotificationMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: `New message from ${p.senderName} — EcomStore`,
      template: 'chat-notification',
      context: { firstName: p.firstName, senderName: p.senderName, message: p.message, chatUrl: `${this.frontend}/chat` },
    });
  }

  async sendOrderConfirmation(p: OrderMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: `Order Confirmed — #${p.orderNumber}`,
      template: 'order-confirmation',
      context: {
        firstName: p.firstName,
        orderNumber: p.orderNumber,
        items: p.items,
        total: p.total,
        shippingAddress: p.shippingAddress,
        estimatedDelivery: this.getEstimatedDelivery(),
        trackingUrl: `${this.frontend}/orders/${p.orderId}`,
      },
    });
  }

  async sendOrderShipped(p: OrderMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: `Your Order #${p.orderNumber} Has Shipped!`,
      template: 'order-shipped',
      context: { firstName: p.firstName, orderNumber: p.orderNumber, tracking: p.tracking, trackingUrl: `${this.frontend}/orders/${p.orderId}` },
    });
  }

  async sendOrderCancelled(p: OrderMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: `Order #${p.orderNumber} Cancelled`,
      template: 'order-cancelled',
      context: { firstName: p.firstName, orderNumber: p.orderNumber, total: p.total },
    });
  }

  async sendPaymentFailed(p: PaymentFailedMail): Promise<void> {
    await this.send({
      to: p.email,
      subject: `Payment Failed${p.orderNumber ? ` — Order #${p.orderNumber}` : ''}`,
      template: 'payment-failed',
      context: { firstName: p.firstName, orderNumber: p.orderNumber, amount: (p.amount / 100).toFixed(2), reason: p.reason },
    });
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  private async send(options: {
    to: string; subject: string; template: string; context: Record<string, unknown>;
  }): Promise<void> {
    if (!options.to) {
      this.logger.warn(`Skipping ${options.template}: no recipient in event payload`);
      return;
    }
    const html = this.compileTemplate(options.template, options.context);
    const from = `EcomStore <${this.configService.get('email.from')}>`;

    try {
      await this.transporter.sendMail({ from, to: options.to, subject: options.subject, html });
      this.logger.log(`Email sent: ${options.template} → ${options.to}`);
    } catch (err) {
      this.logger.error(`Failed to send ${options.template} to ${options.to}`, err as any);
      throw err; // let the controller decide whether to nack/retry
    }
  }

  private compileTemplate(templateName: string, context: Record<string, unknown>): string {
    const cached = this.templates.get(templateName);
    if (cached) return cached(context);
    try {
      const source = fs.readFileSync(path.join(this.templatesDir, `${templateName}.hbs`), 'utf8');
      const template = handlebars.compile(source);
      this.templates.set(templateName, template);
      return template(context);
    } catch {
      return `<p>${JSON.stringify(context)}</p>`;
    }
  }

  private getEstimatedDelivery(): string {
    const date = new Date();
    date.setDate(date.getDate() + 5);
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }
}
