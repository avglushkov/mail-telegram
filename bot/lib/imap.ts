import tls from "node:tls";

type ImapResult = {
  lines: string[];
  literals: Buffer[];
};

export class ImapClient {
  private buffer = Buffer.alloc(0);
  private waiters: Array<() => void> = [];
  private tag = 0;
  private closed = false;

  private constructor(private readonly socket: tls.TLSSocket) {
    socket.on("data", (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      this.flushWaiters();
    });
    socket.on("error", () => {
      this.closed = true;
      this.flushWaiters();
    });
    socket.on("close", () => {
      this.closed = true;
      this.flushWaiters();
    });
  }

  static async connect(host: string, port: number): Promise<ImapClient> {
    const socket = tls.connect({ host, port, servername: host });
    await new Promise<void>((resolve, reject) => {
      socket.once("secureConnect", () => resolve());
      socket.once("error", reject);
    });
    const client = new ImapClient(socket);
    await client.readGreeting();
    return client;
  }

  async login(user: string, password: string): Promise<void> {
    await this.command(`LOGIN ${quote(user)} ${quote(password)}`);
  }

  async examineInbox(): Promise<void> {
    await this.command("EXAMINE INBOX");
  }

  async uidSearch(criteria: string): Promise<number[]> {
    const result = await this.command(`UID SEARCH ${criteria}`);
    const line = result.lines.find((entry) => entry.startsWith("* SEARCH"));
    if (!line) return [];
    return line
      .slice("* SEARCH".length)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((value) => Number.parseInt(value, 10))
      .filter((value) => Number.isFinite(value));
  }

  async uidFetchHeaders(uids: number[]): Promise<Map<number, string>> {
    const headers = new Map<number, string>();
    if (uids.length === 0) return headers;
    const result = await this.command(
      `UID FETCH ${uids.join(",")} (UID BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)])`,
    );
    let currentUid: number | undefined;
    let literalIndex = 0;
    for (const line of result.lines) {
      const uidMatch = line.match(/\bUID (\d+)\b/);
      if (uidMatch) currentUid = Number.parseInt(uidMatch[1], 10);
      if (line.includes("BODY[HEADER.FIELDS") && currentUid !== undefined) {
        const literal = result.literals[literalIndex];
        literalIndex += 1;
        if (literal) headers.set(currentUid, literal.toString("utf8"));
      }
    }
    return headers;
  }

  async logout(): Promise<void> {
    try {
      await this.command("LOGOUT");
    } finally {
      this.socket.end();
    }
  }

  private async readGreeting(): Promise<void> {
    const line = await this.readLine();
    if (!line.startsWith("* OK")) {
      throw new Error(`IMAP greeting failed: ${line}`);
    }
  }

  private async command(text: string): Promise<ImapResult> {
    this.tag += 1;
    const tag = `A${this.tag}`;
    this.socket.write(`${tag} ${text}\r\n`);
    const lines: string[] = [];
    const literals: Buffer[] = [];
    while (true) {
      const line = await this.readLine();
      const literalMatch = line.match(/\{(\d+)\}$/);
      if (literalMatch) {
        lines.push(line);
        literals.push(await this.readBytes(Number.parseInt(literalMatch[1], 10)));
        continue;
      }
      if (line.startsWith(`${tag} `)) {
        if (!line.startsWith(`${tag} OK`)) {
          throw new Error(`IMAP command failed: ${line}`);
        }
        return { lines, literals };
      }
      lines.push(line);
    }
  }

  private async readLine(): Promise<string> {
    while (true) {
      const idx = this.buffer.indexOf("\r\n");
      if (idx >= 0) {
        const line = this.buffer.subarray(0, idx).toString("utf8");
        this.buffer = this.buffer.subarray(idx + 2);
        return line;
      }
      await this.waitForData();
    }
  }

  private async readBytes(size: number): Promise<Buffer> {
    while (this.buffer.length < size) {
      await this.waitForData();
    }
    const bytes = this.buffer.subarray(0, size);
    this.buffer = this.buffer.subarray(size);
    return bytes;
  }

  private async waitForData(): Promise<void> {
    if (this.closed) {
      throw new Error("IMAP connection closed");
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("IMAP timeout"));
      }, 30_000);
      this.waiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  private flushWaiters(): void {
    const pending = this.waiters;
    this.waiters = [];
    for (const waiter of pending) waiter();
  }
}

function quote(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
