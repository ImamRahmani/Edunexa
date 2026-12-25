import { redactSensitiveData } from './json-logger.service';

describe('json-logger.service redactSensitiveData', () => {
  it('menyembunyikan sandi, hash, token, cookie, dan secret secara rekursif', () => {
    const input = {
      email: 'admin@edunexa.local',
      password: 'SuperSecretPassword!',
      passwordHash: '$2b$10$hashvalue',
      nested: {
        accessToken: 'jwt-access',
        refresh_token: 'jwt-refresh',
        authorization: 'Bearer xyz',
        cookie: 'sid=123',
        jwtSecret: 'abc',
        safeField: 'hello',
      },
    };

    expect(redactSensitiveData(input)).toEqual({
      email: 'admin@edunexa.local',
      password: '[REDACTED]',
      passwordHash: '[REDACTED]',
      nested: {
        accessToken: '[REDACTED]',
        refresh_token: '[REDACTED]',
        authorization: '[REDACTED]',
        cookie: '[REDACTED]',
        jwtSecret: '[REDACTED]',
        safeField: 'hello',
      },
    });
  });
});
