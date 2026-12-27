import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachment[];
}

export function getSmtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST || "").trim();
  const portRaw = Number(process.env.SMTP_PORT || "465");
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 465;
  const secureEnv = (process.env.SMTP_SECURE || "").trim().toLowerCase();
  const secure = secureEnv ? secureEnv === "true" || secureEnv === "1" : port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const rawPass = (process.env.SMTP_PASS || "").trim();
  // Gmail App Passwords are 16 chars often copied with spaces ("xxxx xxxx xxxx xxxx")
  const pass =
    host.toLowerCase().includes("gmail") && rawPass.replace(/\s+/g, "").length === 16
      ? rawPass.replace(/\s+/g, "")
      : rawPass;
  const fromName = (process.env.SMTP_FROM_NAME || "BillBadshah POS").trim();
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user).trim();

  if (!host || !user || !pass || !fromEmail) {
    return null;
  }

  return { host, port, secure, user, pass, fromName, fromEmail };
}

class SmtpChannel {
  private socket: net.Socket | tls.TLSSocket;
  private buffer = "";
  private lineQueue: string[] = [];
  private waiter: ((err?: Error) => void) | null = null;
  private closedError: Error | null = null;

  constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    this.bindSocket(socket);
  }

  private bindSocket(sock: net.Socket | tls.TLSSocket) {
    sock.setEncoding("utf8");
    sock.on("data", (chunk: string) => {
      this.buffer += chunk;
      const parts = this.buffer.split(/\r?\n/);
      this.buffer = parts.pop() ?? "";
      for (const line of parts) {
        this.lineQueue.push(line);
      }
      if (this.waiter && this.lineQueue.length > 0) {
        const w = this.waiter;
        this.waiter = null;
        w();
      }
    });
    sock.on("error", (err) => {
      this.closedError = err;
      if (this.waiter) {
        const w = this.waiter;
        this.waiter = null;
        w(err);
      }
    });
    sock.on("close", () => {
      if (!this.closedError) {
        this.closedError = new Error("SMTP connection closed unexpectedly.");
      }
      if (this.waiter) {
        const w = this.waiter;
        this.waiter = null;
        w(this.closedError);
      }
    });
  }

  async upgradeTls(host: string): Promise<void> {
    this.socket.removeAllListeners("data");
    this.socket.removeAllListeners("error");
    this.socket.removeAllListeners("close");
    this.buffer = "";
    this.lineQueue = [];
    this.closedError = null;

    await new Promise<void>((resolve, reject) => {
      const tlsSock = tls.connect(
        {
          socket: this.socket,
          servername: host,
          minVersion: "TLSv1.2",
        },
        () => {
          this.socket = tlsSock;
          this.bindSocket(tlsSock);
          resolve();
        }
      );
      tlsSock.once("error", reject);
    });
  }

  private async nextLine(): Promise<string> {
    while (this.lineQueue.length === 0) {
      if (this.closedError) throw this.closedError;
      await new Promise<void>((resolve, reject) => {
        this.waiter = (err?: Error) => (err ? reject(err) : resolve());
      });
    }
    return this.lineQueue.shift()!;
  }

  async readResponse(): Promise<{ code: number; lines: string[]; raw: string }> {
    const lines: string[] = [];
    let code = 0;
    while (true) {
      const line = await this.nextLine();
      lines.push(line);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (match) {
        code = Number(match[1]);
        if (match[2] === " ") {
          return { code, lines, raw: lines.join("\n") };
        }
      }
    }
  }

  async command(cmd: string, expectedCodes: number[]): Promise<{ code: number; lines: string[]; raw: string }> {
    await new Promise<void>((resolve, reject) => {
      this.socket.write(`${cmd}\r\n`, "utf8", (err) => (err ? reject(err) : resolve()));
    });
    const res = await this.readResponse();
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP error (${res.code}) on "${cmd.split(" ")[0]}": ${res.raw}`);
    }
    return res;
  }

  async writeRaw(payload: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.socket.write(payload, "utf8", (err) => (err ? reject(err) : resolve()));
    });
  }

  close() {
    try {
      this.socket.end();
      this.socket.destroy();
    } catch {
      // ignore
    }
  }
}

function foldBase64(b64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join("\r\n");
}

function encodeMimeHeader(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function buildMimeMessage(cfg: SmtpConfig, opts: SendMailOptions): string {
  const mixedBoundary = `==bb_mixed_${crypto.randomBytes(10).toString("hex")}`;
  const altBoundary = `==bb_alt_${crypto.randomBytes(10).toString("hex")}`;
  const msgId = `<${crypto.randomUUID()}@${cfg.fromEmail.split("@")[1] || "billbadshah.in"}>`;

  const headers = [
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    `From: ${encodeMimeHeader(cfg.fromName)} <${cfg.fromEmail}>`,
    `To: <${opts.to}>`,
    `Subject: ${encodeMimeHeader(opts.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
  ];

  const parts: string[] = [
    ...headers,
    "",
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    "",
    `--${altBoundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    foldBase64(Buffer.from(opts.text, "utf8").toString("base64")),
    "",
    `--${altBoundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    "",
    foldBase64(Buffer.from(opts.html, "utf8").toString("base64")),
    "",
    `--${altBoundary}--`,
  ];

  for (const att of opts.attachments ?? []) {
    const safeName = att.filename.replace(/["\r\n]/g, "");
    parts.push(
      "",
      `--${mixedBoundary}`,
      `Content-Type: ${att.contentType}; name="${safeName}"`,
      `Content-Disposition: attachment; filename="${safeName}"`,
      `Content-Transfer-Encoding: base64`,
      "",
      foldBase64(att.content.toString("base64"))
    );
  }

  parts.push("", `--${mixedBoundary}--`, "");

  // Dot-stuff lines starting with "." per RFC 5321 Section 4.5.2
  return parts
    .join("\r\n")
    .replace(/(^|\r\n)\./g, "$1..");
}

async function connectSmtpSocket(cfg: SmtpConfig): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const timeoutMs = 12000;
    const sock = cfg.secure
      ? tls.connect({
          host: cfg.host,
          port: cfg.port,
          servername: cfg.host,
          minVersion: "TLSv1.2",
        })
      : net.connect({ host: cfg.host, port: cfg.port });

    const timer = setTimeout(() => {
      sock.destroy(new Error(`SMTP connection timed out (${cfg.host}:${cfg.port})`));
    }, timeoutMs);

    const readyEvent = cfg.secure ? "secureConnect" : "connect";
    sock.once(readyEvent, () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function sendSmtpEmail(opts: SendMailOptions): Promise<{
  ok: boolean;
  provider: string;
  error?: string;
}> {
  const cfg = getSmtpConfig();
  if (!cfg) {
    return {
      ok: false,
      provider: "SMTP",
      error:
        "SMTP is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS (Gmail App Password) in .env.",
    };
  }

  let channel: SmtpChannel | null = null;
  try {
    const sock = await connectSmtpSocket(cfg);
    sock.setTimeout(15000, () => {
      sock.destroy(new Error("SMTP operation timed out."));
    });
    channel = new SmtpChannel(sock);

    const greet = await channel.readResponse();
    if (greet.code !== 220) {
      throw new Error(`Unexpected SMTP greeting (${greet.code}): ${greet.raw}`);
    }

    const ehloHost = cfg.fromEmail.split("@")[1] || "billbadshah.in";
    let ehloRes = await channel.command(`EHLO ${ehloHost}`, [250]);

    if (!cfg.secure) {
      const supportsStartTls = ehloRes.lines.some((l) =>
        l.toUpperCase().includes("STARTTLS")
      );
      if (supportsStartTls) {
        await channel.command("STARTTLS", [220]);
        await channel.upgradeTls(cfg.host);
        ehloRes = await channel.command(`EHLO ${ehloHost}`, [250]);
      }
    }

    const authLine = ehloRes.lines.find((l) => l.toUpperCase().includes("AUTH"));
    if (authLine && authLine.toUpperCase().includes("PLAIN") && !authLine.toUpperCase().includes("LOGIN")) {
      const plainToken = Buffer.from(`\0${cfg.user}\0${cfg.pass}`, "utf8").toString("base64");
      await channel.command(`AUTH PLAIN ${plainToken}`, [235]);
    } else {
      await channel.command("AUTH LOGIN", [334]);
      await channel.command(Buffer.from(cfg.user, "utf8").toString("base64"), [334]);
      await channel.command(Buffer.from(cfg.pass, "utf8").toString("base64"), [235]);
    }

    await channel.command(`MAIL FROM:<${cfg.fromEmail}>`, [250]);
    await channel.command(`RCPT TO:<${opts.to}>`, [250, 251]);
    await channel.command("DATA", [354]);

    const mime = buildMimeMessage(cfg, opts);
    await channel.writeRaw(`${mime}\r\n.\r\n`);
    const dataRes = await channel.readResponse();
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA rejected (${dataRes.code}): ${dataRes.raw}`);
    }

    await channel.command("QUIT", [221, 250]).catch(() => null);
    channel.close();

    return { ok: true, provider: `${cfg.host}:${cfg.port}` };
  } catch (err) {
    channel?.close();
    const message = err instanceof Error ? err.message : "Failed to send email via SMTP.";
    console.error("SMTP send error:", message);
    return { ok: false, provider: `${cfg.host}:${cfg.port}`, error: message };
  }
}
