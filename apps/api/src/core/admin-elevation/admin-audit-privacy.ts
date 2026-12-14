/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-audit-privacy.ts
 *
 * Purpose: Privacy of administrative audit records (LOC-04E closure).
 * • IPv4 is kept to its /24 network; IPv6 to its /48 network;
 * • the User-Agent is replaced by normalized browser, OS and device type, so the
 *   raw string (which can carry identifiers) is never stored.
 * Applies only to administrative audit records written by the elevation service.
 * Other audit journals keep their own policy and are not touched here.
 */

import { isIP } from 'net';

/** Masks an IP to its network: IPv4 /24, IPv6 /48. Returns null when invalid. */
export function maskIpAddress(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  // An IPv4-mapped IPv6 address (::ffff:a.b.c.d) is the IPv4 host: mask it as IPv4.
  const mapped = trimmed.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  const candidate = mapped ? mapped[1] : trimmed;
  const version = isIP(candidate);
  if (version === 4) {
    const octets = candidate.split('.').map((part) => Number(part));
    return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  }
  if (version === 6) {
    const groups = expandIpv6(candidate);
    if (!groups) return null;
    const prefix = groups.slice(0, 3).map((group) => group.toString(16));
    return `${prefix.join(':')}::/48`;
  }
  return null;
}

/** Expands an IPv6 address to eight 16-bit groups, handling "::" and IPv4 tails. */
function expandIpv6(address: string): number[] | null {
  let text = address.split('%')[0];
  const v4Tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Tail) {
    const [a, b, c, d] = v4Tail[1].split('.').map(Number);
    text =
      text.slice(0, text.length - v4Tail[1].length) +
      `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 && head.length !== 8) return null;
  if (halves.length === 2 && missing < 1) return null;
  const groups = [
    ...head,
    ...Array<string>(halves.length === 2 ? missing : 0).fill('0'),
    ...tail,
  ].map((group) => parseInt(group, 16));
  if (
    groups.length !== 8 ||
    groups.some((g) => Number.isNaN(g) || g < 0 || g > 0xffff)
  ) {
    return null;
  }
  return groups;
}

/**
 * Reduces a User-Agent to "browser major · OS version · device type". Unknown
 * parts become "unknown"; the raw string is never returned.
 */
export function summarizeUserAgent(value: string | undefined): string | null {
  if (!value) return null;
  const ua = value.slice(0, 1024);
  const browser = browserOf(ua);
  const os = osOf(ua);
  const device = deviceOf(ua);
  return `${browser} · ${os} · ${device}`;
}

function browserOf(ua: string): string {
  const rules: Array<[RegExp, string]> = [
    [/Edg(?:e|A|iOS)?\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/(?:Chrome|CriOS)\/(\d+)/, 'Chrome'],
    [/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'],
    [/Version\/(\d+).*Safari/, 'Safari'],
  ];
  for (const [pattern, name] of rules) {
    const match = ua.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return 'unknown browser';
}

function osOf(ua: string): string {
  const windows = ua.match(/Windows NT (\d+\.\d+)/);
  if (windows) {
    const map: Record<string, string> = {
      '10.0': '10/11',
      '6.3': '8.1',
      '6.1': '7',
    };
    return `Windows ${map[windows[1]] ?? windows[1]}`;
  }
  const ios = ua.match(/(?:iPhone|iPad).*OS (\d+)/);
  if (ios) return `iOS ${ios[1]}`;
  const android = ua.match(/Android (\d+)/);
  if (android) return `Android ${android[1]}`;
  if (/Mac OS X/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'unknown OS';
}

function deviceOf(ua: string): string {
  if (/bot|crawler|spider|preview/i.test(ua)) return 'bot';
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobile|iPhone|Android/i.test(ua)) return 'mobile';
  return 'desktop';
}
