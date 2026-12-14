import { maskIpAddress, summarizeUserAgent } from './admin-audit-privacy';

describe('admin audit privacy (LOC-04E closure)', () => {
  it('keeps only the IPv4 /24 network', () => {
    expect(maskIpAddress('203.0.113.77')).toBe('203.0.113.0/24');
    expect(maskIpAddress('10.1.2.3')).toBe('10.1.2.0/24');
  });

  it('keeps only the IPv6 /48 network, handling compressed and mapped forms', () => {
    expect(maskIpAddress('2001:db8:abcd:12::1')).toBe('2001:db8:abcd::/48');
    expect(maskIpAddress('2001:0db8:0000:0000:0000:0000:0000:0001')).toBe(
      '2001:db8:0::/48',
    );
    expect(maskIpAddress('::ffff:203.0.113.77')).toBe('203.0.113.0/24');
  });

  it('returns null for absent or invalid addresses and never echoes them', () => {
    expect(maskIpAddress(undefined)).toBeNull();
    expect(maskIpAddress('not-an-ip')).toBeNull();
    expect(maskIpAddress('203.0.113')).toBeNull();
  });

  it('replaces the User-Agent with browser, OS and device type', () => {
    const chromeWindows =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    expect(summarizeUserAgent(chromeWindows)).toBe(
      'Chrome 120 · Windows 10/11 · desktop',
    );
    const safariIphone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
    expect(summarizeUserAgent(safariIphone)).toBe(
      'Safari 17 · iOS 17 · mobile',
    );
    expect(
      summarizeUserAgent('Googlebot/2.1 (+http://www.google.com/bot.html)'),
    ).toBe('unknown browser · unknown OS · bot');
  });

  it('never returns the raw User-Agent string or stored secrets', () => {
    const raw = 'Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0 token=abc123';
    const summary = summarizeUserAgent(raw) ?? '';
    expect(summary).not.toContain('token=abc123');
    expect(summary).toBe('Firefox 121 · Linux · desktop');
    expect(summarizeUserAgent(undefined)).toBeNull();
  });
});
