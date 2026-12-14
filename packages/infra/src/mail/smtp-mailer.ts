import type { Mail, Mailer } from '@gmep-hej/core';
import { createTransport, type SendMailOptions } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

/**
 * gmail: Gmail SMTP에 앱 비밀번호로 로그인해 보낸다.
 * local: 로컬 메일함(Supabase 로컬 스택의 Inbucket/Mailpit)에 인증 없이 보낸다. 실제 주소로 나가지 않는다.
 */
export type MailTransportKind = 'gmail' | 'local';

export const mailTransportKinds: readonly MailTransportKind[] = ['gmail', 'local'];

export function isMailTransportKind(value: string): value is MailTransportKind {
  return (mailTransportKinds as readonly string[]).includes(value);
}

export interface SmtpMailerConfig {
  readonly transport: MailTransportKind;
  /** 발신자 표시. 예: 'GMEP Hej 동문회 <no-reply@example.test>'. local에서는 생략할 수 있다. */
  readonly from?: string;
  /** 생략하면 gmail은 smtp.gmail.com, local은 127.0.0.1 */
  readonly host?: string;
  /** 생략하면 gmail은 465, local은 54325(Supabase 로컬 스택의 메일함 SMTP 포트) */
  readonly port?: number;
  /** gmail에서는 필수. Gmail 주소 */
  readonly user?: string;
  /** gmail에서는 필수. Gmail 앱 비밀번호 */
  readonly password?: string;
}

export const gmailSmtpDefaults = { host: 'smtp.gmail.com', port: 465 } as const;
export const localSmtpDefaults = { host: '127.0.0.1', port: 54325 } as const;
export const localDefaultFrom = 'GMEP Hej 동문회 <no-reply@example.test>';

// 서버리스 함수가 응답 없는 SMTP 서버를 오래 기다리지 않게 한다. 승인 메일은 실패해도 승인이 유지된다.
const timeoutMs = 10_000;

/** 설정 값을 nodemailer SMTP 전송 옵션으로 바꾼다. 필수 값이 없으면 오류를 발생시킨다. */
export function smtpTransportOptions(config: SmtpMailerConfig): SMTPTransport.Options {
  const timeouts = { connectionTimeout: timeoutMs, greetingTimeout: timeoutMs, socketTimeout: timeoutMs };
  if (config.transport === 'gmail') {
    if (!config.user || !config.password) throw new Error('gmail 메일 전송에는 SMTP 사용자와 비밀번호가 필요합니다.');
    const port = config.port ?? gmailSmtpDefaults.port;
    return {
      host: config.host ?? gmailSmtpDefaults.host,
      port,
      // 465는 처음부터 TLS로 접속한다. 587 같은 다른 포트는 STARTTLS를 요구한다.
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: config.user, pass: config.password },
      ...timeouts,
    };
  }
  return {
    host: config.host ?? localSmtpDefaults.host,
    port: config.port ?? localSmtpDefaults.port,
    secure: false,
    // 로컬 메일함은 TLS를 지원하지 않거나 자체 서명 인증서를 쓴다.
    ignoreTLS: true,
    ...(config.user && config.password ? { auth: { user: config.user, pass: config.password } } : {}),
    ...timeouts,
  };
}

/** 테스트에서 nodemailer의 jsonTransport·streamTransport나 직접 만든 객체로 바꿀 수 있는 부분 */
export interface MailTransporter {
  sendMail(options: SendMailOptions): Promise<{ rejected?: unknown[] }>;
}

export class SmtpMailer implements Mailer {
  constructor(
    private readonly transporter: MailTransporter,
    private readonly from: string,
    readonly transport: MailTransportKind | 'custom' = 'custom',
  ) {}

  async send(mail: Mail): Promise<void> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
    });
    // 받는 사람이 한 명이라 거부되면 nodemailer가 오류를 발생시키지만, 일부 거부만 알리는 서버도 있다.
    if (info.rejected !== undefined && info.rejected.length > 0) throw new Error('메일 서버가 받는 사람을 거부했습니다.');
  }
}

/** 설정에 맞는 SMTP 전송을 만든다. 접속은 첫 발송 때 한다. */
export function createSmtpMailer(config: SmtpMailerConfig): SmtpMailer {
  const from = config.from ?? (config.transport === 'local' ? localDefaultFrom : undefined);
  if (!from) throw new Error('메일 발신자(MAIL_FROM)가 필요합니다.');
  return new SmtpMailer(createTransport(smtpTransportOptions(config)), from, config.transport);
}
