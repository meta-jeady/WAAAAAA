export const DEFAULT_SSH_REMARK = 'KCORP TECH';
export const DEFAULT_SSH_HOST = 'www.peddygist.com';
export const DEFAULT_SSH_PORT = 80;
export const DEFAULT_UDPGW_PORT = 7300;
export const DEFAULT_SSH_USER = 'kcorp5';
export const DEFAULT_SSH_PASS = 'Aerrty31';
export const DEFAULT_SSH_DAYS = 5;
export const DEFAULT_SSH_LIMIT = 1;

export const DEFAULT_SSH_PAYLOAD =
  'GET / HTTP/1.1[crlf]FoxNews.com;www.epicgames.com;us.shop.battle.net;unity3d.com;www.icloud.com;www.bing.com;www.samsung.com;store.nintendo.com.br;www.garena.com;n41-06-05.opera-mini.net[crlf]Host: m.batch.com[crlf][crlf]X / HTTP/1.1[crlf]FoxNews.com;www.epicgames.com;us.shop.battle.net;unity3d.com;www.icloud.com;www.bing.com;www.samsung.com;store.nintendo.com.br;www.garena.com;n41-06-05.opera-mini.net[crlf]Host: [host][crlf][crlf]GET /bradel HTTP/1.1[crlf]Host:d1r2a1n5962uuc.cloudfront.net [crlf]Backend: crashlyticsreports-pa.googleapis.com[crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf]User-agent:[ua][crlf][crlf]';

export interface SshPayloadConfig {
  raw: string;
  mode: 'SSH - Payload';
  remark: string;
  sshHost: string;
  sshPort: number;
  udpgwPort: number;
  sshUser: string;
  sshPass: string;
  payload: string;
  limit: number;
  isUnlimited: boolean;
  isLocked?: boolean;
  expireDate?: string | null;
  quotaBytes?: number | null;
}

export function generateDeviceId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `XB-${pick(4)}-${pick(4)}`;
}

export function isValidAppId(id: string): boolean {
  return /^(XB|OR|XV)-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(id.trim().toUpperCase());
}

export function buildDefaultSshConfig(): SshPayloadConfig {
  return {
    raw: buildSshUri({
      remark: DEFAULT_SSH_REMARK,
      sshHost: DEFAULT_SSH_HOST,
      sshPort: DEFAULT_SSH_PORT,
      udpgwPort: DEFAULT_UDPGW_PORT,
      sshUser: DEFAULT_SSH_USER,
      sshPass: DEFAULT_SSH_PASS,
      payload: DEFAULT_SSH_PAYLOAD,
    }),
    mode: 'SSH - Payload',
    remark: DEFAULT_SSH_REMARK,
    sshHost: DEFAULT_SSH_HOST,
    sshPort: DEFAULT_SSH_PORT,
    udpgwPort: DEFAULT_UDPGW_PORT,
    sshUser: DEFAULT_SSH_USER,
    sshPass: DEFAULT_SSH_PASS,
    payload: DEFAULT_SSH_PAYLOAD,
    limit: DEFAULT_SSH_LIMIT,
    isUnlimited: true,
    isLocked: false,
    expireDate: addDaysIso(DEFAULT_SSH_DAYS),
    quotaBytes: null,
  };
}

export function buildSshUri(params: {
  remark: string;
  sshHost: string;
  sshPort: number;
  udpgwPort: number;
  sshUser: string;
  sshPass: string;
  payload: string;
}): string {
  const user = encodeURIComponent(params.sshUser.trim());
  const pass = encodeURIComponent(params.sshPass.trim());
  const host = params.sshHost.trim();
  const port = Math.max(1, Math.min(65535, Math.round(params.sshPort || 80)));
  const udpgw = Math.max(1, Math.min(65535, Math.round(params.udpgwPort || 7300)));
  const payload = encodeURIComponent(params.payload.trim());
  const remark = encodeURIComponent((params.remark || DEFAULT_SSH_REMARK).trim());
  return `ssh://${user}:${pass}@${host}:${port}?udpgw=${udpgw}&payload=${payload}#${remark}`;
}

export function formatDarkTunnelString(
  host: string,
  port: number,
  user: string,
  pass: string
): string {
  return `${host.trim()}:${Math.max(1, Math.min(65535, Math.round(port || 80)))}@${user.trim()}:${pass.trim()}`;
}

export function parseDarkTunnelLine(
  line: string
): { sshHost: string; sshPort: number; sshUser: string; sshPass: string } | null {
  const clean = line.trim().replace(/^ssh:\/\//i, '');
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0 || atIdx >= clean.length - 1) return null;
  const left = clean.substring(0, atIdx).trim();
  const right = clean.substring(atIdx + 1).trim();

  const leftColon = left.lastIndexOf(':');
  const rightColon = right.indexOf(':');
  if (leftColon <= 0 || rightColon <= 0) return null;

  const sshHost = left.substring(0, leftColon).trim();
  const sshPort = Number(left.substring(leftColon + 1).trim());
  const sshUser = right.substring(0, rightColon).trim();
  const sshPass = right.substring(rightColon + 1).trim();

  if (
    !sshHost ||
    !Number.isInteger(sshPort) ||
    sshPort < 1 ||
    sshPort > 65535 ||
    !sshUser ||
    !sshPass
  ) {
    return null;
  }

  return { sshHost, sshPort, sshUser, sshPass };
}

export function expandSshPayloadPreview(payload: string, sshHost: string, sshPort: number): string {
  return payload
    .replace(/\[host_port\]/gi, `${sshHost}:${sshPort}`)
    .replace(/\[ssh\]/gi, `${sshHost}:${sshPort}`)
    .replace(/\[host\]/gi, sshHost)
    .replace(/\[port\]/gi, String(sshPort))
    .replace(/\[protocol\]/gi, 'HTTP/1.1')
    .replace(/\[method\]/gi, 'GET')
    .replace(/\[netdata\]/gi, 'GET / HTTP/1.1')
    .replace(/\[raw\]/gi, 'GET / HTTP/1.1')
    .replace(/\[real_raw\]/gi, 'GET / HTTP/1.1')
    .replace(/\[ua\]/gi, 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36')
    .replace(/\[crlf\]/gi, '\r\n')
    .replace(/\[lf\]/gi, '\n')
    .replace(/\[cr\]/gi, '\r');
}

export function parseSshConfigInput(rawInput: string): SshPayloadConfig | null {
  try {
    const trimmed = rawInput.trim();
    if (!trimmed) return null;

    // 1. Encrypted XB TUNNEL / legacy Orange link
    if (
      trimmed.startsWith('xbtunnel://config/') ||
      trimmed.startsWith('orange://config/') ||
      trimmed.startsWith('xv2ray://config/')
    ) {
      const token = trimmed
        .replace('xbtunnel://config/', '')
        .replace('orange://config/', '')
        .replace('xv2ray://config/', '');

      let remark = 'Profil SSH Sécurisé AES-256';
      let sshHost = 'Chiffré & Verrouillé';
      let sshPort = 80;
      let udpgwPort = 7300;
      let sshUser = '••••••';
      let sshPass = '••••••';
      let payload = 'Payload chiffré & verrouillé';
      let isLocked = true;
      let expireDate: string | null = null;
      let quotaBytes: number | null = null;
      let limit = 1;
      let isUnlimited = true;

      try {
        const cleanB64 = token
          .replace(/^XB_/, '')
          .replace(/^ORANGE_/, '');
        const jsonStr = decodeURIComponent(escape(atob(cleanB64)));
        const parsed = JSON.parse(jsonStr);
        isLocked = parsed.locked !== false;
        if (parsed.name || parsed.remark) remark = String(parsed.remark || parsed.name);
        if (!isLocked) {
          if (parsed.sshHost) sshHost = String(parsed.sshHost);
          if (parsed.sshPort) sshPort = Number(parsed.sshPort) || 80;
          if (parsed.udpgwPort) udpgwPort = Number(parsed.udpgwPort) || 7300;
          if (parsed.sshUser) sshUser = String(parsed.sshUser);
          if (parsed.sshPass) sshPass = String(parsed.sshPass);
          if (parsed.payload) payload = String(parsed.payload);
        }
        if (parsed.limit) limit = Number(parsed.limit) || 1;
        if (parsed.expire_date) expireDate = String(parsed.expire_date);
        if (parsed.dataQuotaBytes && Number(parsed.dataQuotaBytes) > 0) {
          quotaBytes = Number(parsed.dataQuotaBytes);
          isUnlimited = false;
        }
      } catch {
        // Mobile AES-256 ciphertext: keep locked placeholders cleanly
      }

      return {
        raw: trimmed,
        mode: 'SSH - Payload',
        remark,
        sshHost,
        sshPort,
        udpgwPort,
        sshUser,
        sshPass,
        payload,
        limit,
        isUnlimited,
        isLocked,
        expireDate,
        quotaBytes,
      };
    }

    // 2. ssh:// URI
    if (trimmed.startsWith('ssh://')) {
      const url = new URL(trimmed);
      const params = url.searchParams;
      const sshHost = url.hostname || DEFAULT_SSH_HOST;
      const sshPort = Number(url.port) || DEFAULT_SSH_PORT;
      const sshUser = url.username ? decodeURIComponent(url.username) : DEFAULT_SSH_USER;
      const sshPass = url.password ? decodeURIComponent(url.password) : DEFAULT_SSH_PASS;
      const udpgwPort = Number(params.get('udpgw')) || DEFAULT_UDPGW_PORT;
      const payload = params.get('payload') ? decodeURIComponent(params.get('payload')!) : DEFAULT_SSH_PAYLOAD;
      const remark = url.hash ? decodeURIComponent(url.hash.slice(1)) : DEFAULT_SSH_REMARK;

      return {
        raw: trimmed,
        mode: 'SSH - Payload',
        remark,
        sshHost,
        sshPort,
        udpgwPort,
        sshUser,
        sshPass,
        payload,
        limit: Number(params.get('limit')) || 1,
        isUnlimited: true,
        isLocked: false,
      };
    }

    // 3. JSON payload
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      const sshHost = String(parsed.sshHost || parsed.host || DEFAULT_SSH_HOST).trim();
      const sshPort = Number(parsed.sshPort || parsed.port || DEFAULT_SSH_PORT);
      const udpgwPort = Number(parsed.udpgwPort || parsed.udpgw || DEFAULT_UDPGW_PORT);
      const sshUser = String(parsed.sshUser || parsed.user || DEFAULT_SSH_USER).trim();
      const sshPass = String(parsed.sshPass || parsed.pass || DEFAULT_SSH_PASS).trim();
      const remark = String(parsed.remark || parsed.name || DEFAULT_SSH_REMARK).trim();
      const payload = String(parsed.payload || DEFAULT_SSH_PAYLOAD).trim();
      const quotaBytes = parsed.quotaBytes ? Number(parsed.quotaBytes) : null;

      return {
        raw: buildSshUri({ remark, sshHost, sshPort, udpgwPort, sshUser, sshPass, payload }),
        mode: 'SSH - Payload',
        remark,
        sshHost,
        sshPort,
        udpgwPort,
        sshUser,
        sshPass,
        payload,
        limit: Number(parsed.limit || 1),
        isUnlimited: !quotaBytes || quotaBytes <= 0,
        isLocked: false,
        expireDate: parsed.expireDate ? String(parsed.expireDate) : null,
        quotaBytes,
      };
    }

    // 4. Dark Tunnel format: host:port@user:pass (with optional payload on subsequent lines)
    const lines = trimmed.split(/\r?\n/);
    const dtParsed = parseDarkTunnelLine(lines[0] || '');
    if (dtParsed) {
      const restPayload = lines.slice(1).join('\n').trim();
      const payload = restPayload || DEFAULT_SSH_PAYLOAD;
      return {
        raw: buildSshUri({
          remark: DEFAULT_SSH_REMARK,
          sshHost: dtParsed.sshHost,
          sshPort: dtParsed.sshPort,
          udpgwPort: DEFAULT_UDPGW_PORT,
          sshUser: dtParsed.sshUser,
          sshPass: dtParsed.sshPass,
          payload,
        }),
        mode: 'SSH - Payload',
        remark: DEFAULT_SSH_REMARK,
        sshHost: dtParsed.sshHost,
        sshPort: dtParsed.sshPort,
        udpgwPort: DEFAULT_UDPGW_PORT,
        sshUser: dtParsed.sshUser,
        sshPass: dtParsed.sshPass,
        payload,
        limit: DEFAULT_SSH_LIMIT,
        isUnlimited: true,
        isLocked: false,
      };
    }

    // 5. Text account block (e.g. User: kcorp5 / Pass: Aerrty31 / Port : 80 / Payload : ...)
    if (/user\s*:/i.test(trimmed) || /sshhost\s*:/i.test(trimmed) || /payload\s*:/i.test(trimmed)) {
      const getField = (regex: RegExp) => {
        const m = trimmed.match(regex);
        return m ? m[1].trim() : '';
      };
      const sshUser = getField(/user\s*:\s*([^\r\n]+)/i) || DEFAULT_SSH_USER;
      const sshPass = getField(/pass(?:word)?\s*:\s*([^\r\n]+)/i) || DEFAULT_SSH_PASS;
      const sshHost = getField(/(?:sshhost|ssh\s*host|host)\s*:\s*([^\r\n]+)/i) || DEFAULT_SSH_HOST;
      const portStr = getField(/port\s*:\s*(\d+)/i);
      const sshPort = portStr ? parseInt(portStr, 10) : DEFAULT_SSH_PORT;
      const udpgwStr = getField(/udpgw\s*:\s*(\d+)/i);
      const udpgwPort = udpgwStr ? parseInt(udpgwStr, 10) : DEFAULT_UDPGW_PORT;
      const remark = getField(/(?:remark|défaut|default)\s*:\s*([^\r\n]+)/i) || DEFAULT_SSH_REMARK;
      const daysStr = getField(/days?\s*:\s*(\d+)/i);
      const limitStr = getField(/limit\s*:\s*(\d+)/i);
      const payloadMatch = trimmed.match(/payload\s*:\s*([\s\S]+)/i);
      const payload = payloadMatch ? payloadMatch[1].trim() : DEFAULT_SSH_PAYLOAD;
      const expireDate = daysStr ? addDaysIso(parseInt(daysStr, 10)) : null;

      return {
        raw: buildSshUri({ remark, sshHost, sshPort, udpgwPort, sshUser, sshPass, payload }),
        mode: 'SSH - Payload',
        remark,
        sshHost,
        sshPort,
        udpgwPort,
        sshUser,
        sshPass,
        payload,
        limit: limitStr ? parseInt(limitStr, 10) : 1,
        isUnlimited: true,
        isLocked: false,
        expireDate,
        quotaBytes: null,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, Math.round(days)));
  return d.toISOString().split('T')[0];
}
