import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Notification } from '@prisma/client';
import { DEFAULT_LOCALE, isLocale } from '../../../shared/i18n/locales';
import {
  isEmailed,
  localizeNotification,
  notificationPage,
} from '../../../shared/i18n/notifications';
import { t } from '../../../shared/i18n/translate';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { GmailDelivery } from './gmail-delivery';

const MAX_ATTEMPTS = 5;
/** Longer than an SMTP exchange can take, so a second worker never sends the same email. */
const LEASE_MS = 90_000;
/** Older news is not worth an email, e.g. when email is switched on for the first time. */
const FRESH_MS = 24 * 3600_000;

type Due = Notification & { user: { email: string; locale: string } };

/**
 * Emails the notifications people should not miss (isEmailed), in the language they
 * last used. The in-app notification is the record; the email only points to it, so a
 * failure here never affects the invoice or the ticket behind it.
 */
@Injectable()
export class NotificationMailer {
  private readonly logger = new Logger(NotificationMailer.name);
  private busy = false;

  constructor(
    private readonly gmail: GmailDelivery,
    private readonly prisma: PrismaService,
  ) {}

  @Interval(5000)
  async dispatch(): Promise<void> {
    if (!this.gmail.enabled || this.busy) return;
    this.busy = true;
    try {
      const now = new Date();
      const due = await this.prisma.notification.findMany({
        where: {
          emailNextAt: { lte: now },
          emailAttempts: { lt: MAX_ATTEMPTS },
          createdAt: { gt: new Date(now.getTime() - FRESH_MS) },
          // An address nobody confirmed may belong to someone else.
          user: { isDeleted: false, status: 'ACTIVE', verifiedAt: { not: null } },
        },
        include: { user: { select: { email: true, locale: true } } },
        orderBy: { emailNextAt: 'asc' },
        take: 5,
      });
      await Promise.all(due.map((item) => this.deliver(item, now)));
    } catch {
      this.logger.error('Notification email queue unavailable');
    } finally {
      this.busy = false;
    }
  }

  private async deliver(item: Due, now: Date): Promise<void> {
    const attempt = item.emailAttempts + 1;
    const lease = await this.prisma.notification.updateMany({
      where: { id: item.id, emailAttempts: item.emailAttempts, emailNextAt: { lte: now } },
      data: { emailAttempts: attempt, emailNextAt: new Date(Date.now() + LEASE_MS) },
    });
    if (!lease.count) return;
    const finish = (data: { emailNextAt: Date | null; emailedAt?: Date }) =>
      this.prisma.notification.updateMany({ where: { id: item.id, emailAttempts: attempt }, data });

    const page = notificationPage(item.messageKey);
    // Outside production only the configured mailbox receives anything.
    if (!page || !isEmailed(item.messageKey) || !this.gmail.allows(item.user.email)) {
      await finish({ emailNextAt: null });
      return;
    }
    const locale = isLocale(item.user.locale) ? item.user.locale : DEFAULT_LOCALE;
    const { title, content } = localizeNotification(item, locale);
    try {
      await this.gmail.send({
        to: item.user.email,
        locale,
        subject: title,
        text: content,
        page,
        button: t('mail.open_console', undefined, locale),
        note: t('mail.notification_reason', undefined, locale),
      });
    } catch {
      const final = attempt >= MAX_ATTEMPTS;
      await finish({ emailNextAt: final ? null : new Date(Date.now() + 60_000 * 2 ** attempt) });
      this.logger.warn(
        final ? `Notification not emailed: ${item.id}` : 'Notification email will retry',
      );
      return;
    }
    await finish({ emailNextAt: null, emailedAt: new Date() });
  }
}
