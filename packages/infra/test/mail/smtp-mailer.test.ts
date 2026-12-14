import { createServer, type AddressInfo, type Server } from 'node:net';
import { createTransport } from 'nodemailer';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSmtpMailer,
  isMailTransportKind,
  localDefaultFrom,
  SmtpMailer,
  smtpTransportOptions,
  type MailTransporter,
} from '../../src/mail';

const mail = { to: 'member1@example.test', subject: '[GMEP Hej 동문회] 가입이 승인되었습니다', text: '회원1님, 승인되었습니다.\nhttps://app.example.test' };

describe('smtpTransportOptions', () => {
  it('gmail은 smtp.gmail.com:465에 TLS로 접속하고 앱 비밀번호로 로그인한다', () => {
    expect(smtpTransportOptions({ transport: 'gmail', user: 'sender@example.test', password: 'app-password' })).toMatchObject({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: 'sender@example.test', pass: 'app-password' },
    });
  });

  it('gmail에 SMTP_HOST·SMTP_PORT를 주면 그 서버를 쓰고, 465가 아니면 STARTTLS를 요구한다', () => {
    expect(
      smtpTransportOptions({ transport: 'gmail', host: 'smtp.example.test', port: 587, user: 'u@example.test', password: 'p' }),
    ).toMatchObject({ host: 'smtp.example.test', port: 587, secure: false, requireTLS: true });
  });

  it('gmail에 사용자나 비밀번호가 없으면 오류를 발생시킨다', () => {
    expect(() => smtpTransportOptions({ transport: 'gmail', user: 'u@example.test' })).toThrow('SMTP 사용자와 비밀번호');
    expect(() => smtpTransportOptions({ transport: 'gmail', password: 'p' })).toThrow('SMTP 사용자와 비밀번호');
  });

  it('local은 기본으로 127.0.0.1:54325에 인증 없이 평문으로 접속한다', () => {
    const options = smtpTransportOptions({ transport: 'local' });
    expect(options).toMatchObject({ host: '127.0.0.1', port: 54325, secure: false, ignoreTLS: true });
    expect(options.auth).toBeUndefined();
  });

  it('local의 주소와 포트를 바꿀 수 있다', () => {
    expect(smtpTransportOptions({ transport: 'local', host: 'mail.local.test', port: 2500 })).toMatchObject({
      host: 'mail.local.test',
      port: 2500,
    });
  });

  it('응답 없는 서버를 오래 기다리지 않도록 시간 제한을 둔다', () => {
    expect(smtpTransportOptions({ transport: 'local' }).connectionTimeout).toBeLessThanOrEqual(10_000);
  });
});

describe('createSmtpMailer', () => {
  it('local은 MAIL_FROM이 없어도 기본 발신자로 만든다', () => {
    expect(createSmtpMailer({ transport: 'local' }).transport).toBe('local');
  });

  it('gmail에 발신자가 없으면 오류를 발생시킨다', () => {
    expect(() => createSmtpMailer({ transport: 'gmail', user: 'u@example.test', password: 'p' })).toThrow('MAIL_FROM');
  });

  it('MAIL_TRANSPORT 값을 확인한다', () => {
    expect(isMailTransportKind('gmail')).toBe(true);
    expect(isMailTransportKind('local')).toBe(true);
    expect(isMailTransportKind('smtp')).toBe(false);
  });
});

describe('SmtpMailer', () => {
  it('발신자, 받는 사람, 제목, 일반 텍스트 본문으로 보낸다', async () => {
    const transporter = createTransport({ jsonTransport: true });
    const sent: string[] = [];
    const mailer = new SmtpMailer(
      {
        async sendMail(options) {
          const info = await transporter.sendMail(options);
          sent.push(info.message);
          return info;
        },
      },
      'GMEP Hej 동문회 <no-reply@example.test>',
    );

    await mailer.send(mail);

    expect(sent).toHaveLength(1);
    const message = JSON.parse(sent[0]!) as Record<string, unknown>;
    expect(message).toMatchObject({
      from: { address: 'no-reply@example.test', name: 'GMEP Hej 동문회' },
      to: [{ address: 'member1@example.test', name: '' }],
      subject: mail.subject,
      text: mail.text,
    });
    expect(message.html).toBeUndefined();
  });

  it('전송이 실패하면 오류를 그대로 발생시킨다', async () => {
    const failure = new Error('연결 실패');
    const mailer = new SmtpMailer({ sendMail: () => Promise.reject(failure) }, localDefaultFrom);

    await expect(mailer.send(mail)).rejects.toBe(failure);
  });

  it('서버가 받는 사람을 거부했다고 알리면 오류를 발생시킨다', async () => {
    const transporter: MailTransporter = { sendMail: async () => ({ rejected: ['member1@example.test'] }) };

    await expect(new SmtpMailer(transporter, localDefaultFrom).send(mail)).rejects.toThrow('거부');
  });
});

describe('local 전송으로 로컬 SMTP 서버에 보낸다', () => {
  let server: Server | undefined;

  afterEach(async () => {
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    server = undefined;
  });

  /** 인증과 TLS 없이 메일 한 통을 받는 최소 SMTP 서버. 받은 명령과 본문을 기록한다. */
  async function startFakeSmtp(): Promise<{ port: number; commands: string[]; data: string[] }> {
    const commands: string[] = [];
    const data: string[] = [];
    server = createServer((socket) => {
      let buffer = '';
      let inData = false;
      let body = '';
      socket.write('220 fake-smtp ready\r\n');
      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        let index;
        while ((index = buffer.indexOf('\r\n')) >= 0) {
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          if (inData) {
            if (line === '.') {
              inData = false;
              data.push(body);
              socket.write('250 queued\r\n');
            } else {
              body += `${line}\n`;
            }
            continue;
          }
          commands.push(line.split(' ')[0]!.toUpperCase());
          if (/^(EHLO|HELO)/i.test(line)) socket.write('250-fake-smtp\r\n250 8BITMIME\r\n');
          else if (/^DATA/i.test(line)) {
            inData = true;
            body = '';
            socket.write('354 go ahead\r\n');
          } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
          else socket.write('250 ok\r\n');
        }
      });
    });
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    return { port: (server!.address() as AddressInfo).port, commands, data };
  }

  it('인증과 STARTTLS 없이 메일을 넘긴다', async () => {
    const smtp = await startFakeSmtp();
    const mailer = createSmtpMailer({ transport: 'local', host: '127.0.0.1', port: smtp.port });

    await mailer.send(mail);

    expect(smtp.commands).not.toContain('AUTH');
    expect(smtp.commands).not.toContain('STARTTLS');
    expect(smtp.commands).toEqual(expect.arrayContaining(['EHLO', 'MAIL', 'RCPT', 'DATA']));
    expect(smtp.data).toHaveLength(1);
    expect(smtp.data[0]).toContain('To: member1@example.test');
    expect(smtp.data[0]).toContain('no-reply@example.test');
  });
});
