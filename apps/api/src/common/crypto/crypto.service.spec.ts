import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

describe('CryptoService', () => {
  it('encrypts and decrypts GitHub access tokens with AES-256-GCM', () => {
    const mockConfig = {
      getOrThrow: () => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    } as unknown as ConfigService;

    const crypto = new CryptoService(mockConfig);
    const token = 'gho_secret_token_12345';
    const encrypted = crypto.encrypt(token);

    expect(encrypted).not.toContain(token);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(crypto.decrypt(encrypted)).toBe(token);
  });
});
