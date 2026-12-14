// SMTP로 Mailer 포트를 구현한다.
export {
  createSmtpMailer,
  gmailSmtpDefaults,
  isMailTransportKind,
  localDefaultFrom,
  localSmtpDefaults,
  mailTransportKinds,
  SmtpMailer,
  smtpTransportOptions,
  type MailTransporter,
  type MailTransportKind,
  type SmtpMailerConfig,
} from './smtp-mailer';
