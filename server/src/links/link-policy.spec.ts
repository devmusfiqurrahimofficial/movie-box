import { toCloudLink } from './link-policy';

const HOSTS = ['drive.google.com', 'mega.nz'];

describe('toCloudLink', () => {
  it('normalizes and derives host from the URL', () => {
    expect(
      toCloudLink(
        {
          label: ' 1080p ',
          url: 'https://DRIVE.google.com/file/d/x?a=1',
          quality: ' 1080p ',
          size: '',
        },
        HOSTS,
      ),
    ).toEqual({
      label: '1080p',
      url: 'https://drive.google.com/file/d/x?a=1',
      quality: '1080p',
      size: undefined,
      host: 'drive.google.com',
    });
  });

  it.each([
    ['http', 'http://drive.google.com/x', /https/],
    ['javascript', 'javascript:alert(1)', /https/],
    ['data', 'data:text/html,<script>', /https/],
    ['not a URL', 'drive.google.com/x', /valid URL/],
    ['credentials', 'https://user:pw@mega.nz/x', /credentials/],
    ['disallowed host', 'https://evil.example/x', /not allowed/],
    ['subdomain of allowed', 'https://evil.mega.nz/x', /not allowed/],
    ['lookalike suffix', 'https://mega.nz.evil.example/x', /not allowed/],
    ['userinfo trick', 'https://mega.nz@evil.example/x', /credentials/],
    // 1,500 raw chars, but each Cyrillic letter becomes 6 once percent-encoded.
    [
      'too long once encoded',
      `https://mega.nz/${'я'.repeat(1500)}`,
      /too long/,
    ],
  ])('rejects %s', (_name, url, msg) => {
    expect(() => toCloudLink({ label: 'L', url }, HOSTS)).toThrow(msg);
  });
});
