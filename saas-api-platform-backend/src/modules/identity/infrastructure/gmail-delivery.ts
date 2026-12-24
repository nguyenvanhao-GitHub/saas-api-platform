import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { EmailAction } from '@prisma/client';
import { createHash, createHmac } from 'crypto';
import { createTransport } from 'nodemailer';
import { isLocale, Locale } from '../../../shared/i18n/locales';
import { PrismaService } from '../../../shared/prisma/prisma.service';

type Purpose = 'INVITE' | 'RESET' | 'VERIFY';
type Copy = Record<Purpose | 'minutes' | 'from' | 'day' | 'ignore', string>;
const copy: Record<Locale, Copy> = {
  vi: {
    RESET: 'Đặt lại mật khẩu',
    VERIFY: 'Xác minh email',
    INVITE: 'Nhận lời mời vào tổ chức',
    minutes: 'Mã dùng một lần, có hiệu lực trong 15 phút.',
    from: '{email} mời bạn tham gia tổ chức của họ. Chưa có tài khoản? Hãy đăng ký bằng chính email này.',
    day: 'Lời mời có hiệu lực trong 24 giờ.',
    ignore: 'Không chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua thư.',
  },
  en: {
    RESET: 'Reset your password',
    VERIFY: 'Verify your email',
    INVITE: 'Accept your organization invitation',
    minutes: 'This code is valid once for 15 minutes.',
    from: '{email} invites you to join their organization. No account yet? Register with this email address.',
    day: 'This invitation expires in 24 hours.',
    ignore: 'Keep this code private. Ignore this message if you did not request it.',
  },
  ja: {
    RESET: 'パスワードを再設定',
    VERIFY: 'メールアドレスを確認',
    INVITE: '組織への招待を承認',
    minutes: 'このコードは15分間、1回のみ有効です。',
    from: '{email} さんから組織への招待が届いています。アカウントがない場合は、このメールアドレスで登録してください。',
    day: '招待の有効期限は24時間です。',
    ignore: 'コードを共有しないでください。心当たりがない場合はこのメールを無視してください。',
  },
  ko: {
    RESET: '비밀번호 재설정',
    VERIFY: '이메일 확인',
    INVITE: '조직 초대 수락',
    minutes: '이 코드는 15분 동안 한 번만 유효합니다.',
    from: '{email} 님이 조직에 초대했습니다. 계정이 없다면 이 이메일 주소로 가입하세요.',
    day: '초대는 24시간 후 만료됩니다.',
    ignore: '코드를 공유하지 마세요. 요청하지 않았다면 이 이메일을 무시하세요.',
  },
  zh: {
    RESET: '重置密码',
    VERIFY: '验证电子邮箱',
    INVITE: '接受组织邀请',
    minutes: '此验证码在15分钟内有效，仅可使用一次。',
    from: '{email} 邀请您加入其组织。还没有账号？请使用此邮箱注册。',
    day: '此邀请将在24小时后过期。',
    ignore: '请勿分享验证码。如果不是您本人操作，请忽略此邮件。',
  },
};

export interface Mail {
  to: string;
  locale: Locale;
  subject: string;
  text: string;
  /** One-time code, shown in a box of its own. */
  code?: string;
  /** Path of the console page the button opens. */
  page: string;
  button: string;
  note: string;
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

// SMTP is intentionally outside the database transaction. The queue contains a
// nonce, not a usable reset token. A retry after a crash sends the same token.
// Gmail is one preset of the account; MAIL_PROVIDER=smtp uses any other server.
@Injectable()
export class GmailDelivery {
  private readonly logger = new Logger(GmailDelivery.name);
  private readonly transport;
  private busy = false;
  readonly enabled: boolean;
  private readonly sender: string;
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const provider = config.get<string>('MAIL_PROVIDER');
    const production = config.get('NODE_ENV') === 'production';
    this.enabled =
      config.get('NODE_ENV') !== 'test' && (provider === 'gmail' || provider === 'smtp');
    this.sender = (
      config.get<string>(provider === 'smtp' ? 'SMTP_FROM' : 'GMAIL_USER') ?? ''
    ).toLowerCase();
    if (this.enabled) {
      const server =
        provider === 'smtp'
          ? {
              host: config.getOrThrow<string>('SMTP_HOST'),
              port: Number(config.getOrThrow('SMTP_PORT')),
              user: config.getOrThrow<string>('SMTP_USER'),
              pass: config.getOrThrow<string>('SMTP_PASSWORD'),
            }
          : {
              host: 'smtp.gmail.com',
              port: 465,
              user: this.sender,
              pass: config.getOrThrow<string>('GMAIL_APP_PASSWORD'),
            };
      const secure = server.port === 465;
      this.transport = createTransport({
        host: server.host,
        port: server.port,
        secure,
        // Without it a server that offers no STARTTLS would get the password in clear text.
        requireTLS: production && !secure,
        tls: { minVersion: 'TLSv1.2' },
        auth: { user: server.user, pass: server.pass },
        disableFileAccess: true,
        disableUrlAccess: true,
        connectionTimeout: 10000,
        greetingTimeout: 8000,
        socketTimeout: 15000,
      });
    } else if (production) {
      this.logger.warn(
        'MAIL_PROVIDER is disabled: nobody can confirm an email address, so new accounts ' +
          'cannot change anything and no administrator can be set up.',
      );
    }
  }
  allows(email: string) {
    return (
      this.enabled &&
      (this.config.get('NODE_ENV') === 'production' || email.toLowerCase() === this.sender)
    );
  }
  /** Sends one email in the common layout, or throws. Texts may come from customers. */
  async send(mail: Mail): Promise<void> {
    if (!this.transport || !this.allows(mail.to)) throw new Error('Email recipient not allowed');
    const link = this.config.getOrThrow<string>('MAIL_CONSOLE_URL') + mail.page;
    const [subject, text, code, href, button, note] = [
      mail.subject,
      mail.text,
      mail.code ?? '',
      link,
      mail.button,
      mail.note,
    ].map(escapeHtml);
    const codeBox = code
      ? `<p style="padding:16px;background:#eef4ff;font-family:monospace;word-break:break-all">${code}</p>`
      : '';
    await this.transport.sendMail({
      from: { name: 'SaaS Developer API', address: this.sender },
      to: { name: '', address: mail.to },
      subject: 'SaaS Developer API · ' + mail.subject,
      text: [mail.subject, mail.text, mail.code, link, mail.note].filter(Boolean).join('\n\n'),
      html: `<div lang="${mail.locale}" style="font:16px/1.6 Arial,sans-serif;color:#14233e;max-width:520px;margin:auto;padding:28px"><b style="color:#155cd6">SaaS Developer API</b><h2>${subject}</h2><p>${text}</p>${codeBox}<p><a href="${href}" style="display:inline-block;color:#fff;background:#1953cc;padding:12px 20px;border-radius:10px;text-decoration:none">${button}</a></p><p style="font-size:13px;color:#475569">${note}</p></div>`,
    });
  }
  token(email: string, purpose: Purpose, nonce: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('MAIL_TOKEN_SECRET'))
      .update(JSON.stringify([purpose, email, nonce]))
      .digest('hex');
  }

  @Interval(2000)
  async dispatch() {
    if (!this.enabled || this.busy) return;
    this.busy = true;
    try {
      const now = new Date();
      const due = await this.prisma.emailAction.findMany({
        where: {
          deliveryNonce: { not: null },
          sentAt: null,
          nextSendAt: { lte: now },
          attempts: { lt: 5 },
          expiresAt: { gt: now },
        },
        orderBy: { nextSendAt: 'asc' },
        take: 5,
      });
      await Promise.all(due.map((action) => this.deliver(action, now)));
    } catch {
      this.logger.error('Email delivery queue unavailable');
    } finally {
      this.busy = false;
    }
  }

  private async deliver(action: EmailAction, now: Date) {
    const { digest, deliveryNonce, email, attempts } = action;
    const purpose = action.purpose as Purpose;
    if (!deliveryNonce || !this.transport || !['VERIFY', 'INVITE', 'RESET'].includes(purpose))
      return;
    const lock = await this.prisma.emailAction.updateMany({
      where: { digest, attempts, nextSendAt: { lte: now }, sentAt: null, expiresAt: { gt: now } },
      data: { attempts: { increment: 1 }, nextSendAt: new Date(Date.now() + 90000) },
    });
    if (!lock.count) return;
    const where = { digest, attempts: attempts + 1, sentAt: null };
    const token = this.token(email, purpose, deliveryNonce);
    if (!this.allows(email) || createHash('sha256').update(token).digest('hex') !== digest) {
      await this.prisma.emailAction.updateMany({
        where,
        data: { attempts: 5, nextSendAt: null, deliveryNonce: null },
      });
      this.logger.error('Email delivery blocked by sender or token configuration');
      return;
    }
    const locale = isLocale(action.locale) ? action.locale : 'vi';
    const strings = copy[locale];
    try {
      await this.send({
        to: email,
        locale,
        subject: strings[purpose],
        text: purpose === 'INVITE' ? await this.invitation(action, strings) : strings.minutes,
        code: token,
        page: {
          RESET: '/forgot-password#',
          VERIFY: '/profile#verify=',
          INVITE: '/profile#invite=',
        }[purpose].concat(token),
        button: strings[purpose],
        note: strings.ignore,
      });
    } catch {
      const final = attempts >= 4;
      await this.prisma.emailAction.updateMany({
        where,
        data: {
          nextSendAt: final ? null : new Date(Date.now() + 15000 * 2 ** attempts),
          ...(final ? { deliveryNonce: null } : {}),
        },
      });
      this.logger.warn(final ? 'Email delivery exhausted retries' : 'Email delivery will retry');
      return;
    }
    await this.prisma.emailAction.updateMany({
      where,
      data: { sentAt: new Date(), nextSendAt: null, deliveryNonce: null },
    });
  }

  /**
   * Says who invites. The organization's name is left out on purpose: anybody can choose
   * one, and it would let them write to strangers in our name.
   */
  private async invitation({ memberId }: EmailAction, strings: Copy): Promise<string> {
    const member =
      memberId && (await this.prisma.teamMember.findUnique({ where: { id: memberId } }));
    const from = member ? member.createdBy : null;
    return (from ? strings.from.replace('{email}', from) + ' ' : '') + strings.day;
  }

  @Interval(3600000)
  async purgeExpired() {
    if (this.config.get('NODE_ENV') !== 'test')
      await this.prisma.emailAction.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  }
}
