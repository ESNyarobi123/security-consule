import { randomUUID } from 'node:crypto';
import * as tls from 'node:tls';

export type SmtpMailInput = {
  to: string;
  subject: string;
  text: string;
};

type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function readConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim() ?? '';
  const user = process.env.SMTP_USER?.trim() ?? '';
  const password = process.env.SMTP_PASSWORD ?? '';
  const from = (process.env.SMTP_FROM ?? process.env.EMAIL_FROM ?? user).trim();
  const port = Number(process.env.SMTP_PORT ?? '465');
  if (!host || !user || !password || !from || !Number.isFinite(port)) return null;
  return { host, port, user, password, from };
}

export function smtpMailConfigured(): boolean {
  return readConfig() !== null;
}

function assertSafeAddress(value: string, label: string): string {
  const trimmed = value.trim();
  if (!EMAIL_RE.test(trimmed) || /[\r\n]/.test(trimmed)) {
    throw new Error(`INVALID_${label}`);
  }
  return trimmed;
}

function encodeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function dotStuff(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

class SmtpSession {
  private buffer = '';
  private readonly waiters: Array<(line: string) => void> = [];
  private closed: Error | null = null;

  constructor(private readonly socket: tls.TLSSocket) {
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => {
      this.buffer += chunk;
      this.flush();
    });
    socket.on('error', (err) => this.fail(err));
    socket.on('close', () => this.fail(new Error('SMTP_CLOSED')));
  }

  private fail(err: Error) {
    if (this.closed) return;
    this.closed = err;
    while (this.waiters.length) this.waiters.shift()?.('');
  }

  private flush() {
    while (this.waiters.length) {
      const lines = this.buffer.split(/\r?\n/);
      let end = -1;
      for (let i = 0; i < lines.length - 1; i += 1) {
        if (/^\d{3} /.test(lines[i] ?? '')) {
          end = i;
          break;
        }
      }
      if (end < 0) return;
      const response = lines.slice(0, end + 1).join('\n');
      this.buffer = lines.slice(end + 1).join('\n');
      this.waiters.shift()?.(response);
    }
  }

  read(): Promise<string> {
    if (this.closed) return Promise.reject(this.closed);
    return new Promise((resolve, reject) => {
      this.waiters.push((response) => {
        if (this.closed && !response) reject(this.closed);
        else resolve(response);
      });
      this.flush();
    });
  }

  async command(line: string, expect: number): Promise<string> {
    this.socket.write(`${line}\r\n`);
    const response = await this.read();
    const code = Number(response.slice(0, 3));
    if (code !== expect) {
      throw new Error(`SMTP_${expect}_GOT_${code || 'NONE'}`);
    }
    return response;
  }
}

/** Send one plain-text message over implicit TLS (port 465). Never logs the body. */
export async function sendSmtpMail(input: SmtpMailInput): Promise<void> {
  const config = readConfig();
  if (!config) throw new Error('SMTP_NOT_CONFIGURED');

  const to = assertSafeAddress(input.to, 'RECIPIENT');
  const from = assertSafeAddress(config.from, 'FROM');
  const subject = input.subject.replace(/[\r\n]+/g, ' ').trim();
  if (!subject) throw new Error('INVALID_SUBJECT');

  const socket = tls.connect({
    host: config.host,
    port: config.port,
    servername: config.host,
    timeout: 20_000,
  });

  const session = new SmtpSession(socket);
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once('secureConnect', () => {
        if (!socket.authorized) {
          reject(new Error('SMTP_TLS_UNAUTHORIZED'));
          return;
        }
        resolve();
      });
      socket.once('error', reject);
      socket.once('timeout', () => reject(new Error('SMTP_TIMEOUT')));
    });

    const greeting = await session.read();
    if (!greeting.startsWith('220')) throw new Error('SMTP_GREETING');

    await session.command('EHLO hisgc.local', 250);
    await session.command('AUTH LOGIN', 334);
    await session.command(Buffer.from(config.user, 'utf8').toString('base64'), 334);
    await session.command(
      Buffer.from(config.password, 'utf8').toString('base64'),
      235,
    );
    await session.command(`MAIL FROM:<${from}>`, 250);
    await session.command(`RCPT TO:<${to}>`, 250);
    await session.command('DATA', 354);

    const message = [
      `From: HIGHLINK Password <${from}>`,
      `To: <${to}>`,
      `Subject: ${encodeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${randomUUID()}@hisgc.net>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(input.text),
      '.',
    ].join('\r\n');
    socket.write(`${message}\r\n`);
    const accepted = await session.read();
    if (!accepted.startsWith('250')) throw new Error('SMTP_DATA_REJECTED');
    socket.write('QUIT\r\n');
  } finally {
    socket.end();
    socket.destroy();
  }
}
