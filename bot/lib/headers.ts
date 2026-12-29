export function decodeHeader(value: string): string {
  return value.replace(
    /=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g,
    (_match, charset: string, encoding: string, text: string) => {
      try {
        const bytes =
          encoding.toUpperCase() === "B"
            ? Buffer.from(text, "base64")
            : quotedPrintableBytes(text.replace(/_/g, " "));
        return bytes.toString(normalizeCharset(charset));
      } catch {
        return text;
      }
    },
  );
}

export function parseHeaders(raw: string): Record<string, string> {
  const unfolded = raw.replace(/\r\n[ \t]/g, " ");
  const headers: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const name = line.slice(0, idx).trim().toLowerCase();
    const value = decodeHeader(line.slice(idx + 1).trim());
    headers[name] = headers[name] ? `${headers[name]} ${value}` : value;
  }
  return headers;
}

function quotedPrintableBytes(text: string): Buffer {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "=" && i + 2 < text.length) {
      bytes.push(Number.parseInt(text.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(text.charCodeAt(i));
    }
  }
  return Buffer.from(bytes);
}

function normalizeCharset(charset: string): BufferEncoding {
  const lower = charset.toLowerCase();
  if (lower === "utf-8" || lower === "utf8") return "utf8";
  if (lower === "us-ascii" || lower === "ascii") return "ascii";
  return "utf8";
}
