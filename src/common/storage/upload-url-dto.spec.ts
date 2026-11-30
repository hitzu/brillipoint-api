import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PrepProfileUploadUrlDto } from '../../contracts/preparation-profile/dto/prep-profile-upload-url.dto';
import { PaymentReceiptUploadUrlDto } from '../../payments/dto/payment-receipt-upload-url.dto';
import { ThemeAssetUploadUrlDto } from '../../theme-assets/dto/theme-asset-upload-url.dto';

describe('signed upload response DTOs without a provider token', () => {
  const cases = [
    [
      'ThemeAssetUploadUrlDto',
      ThemeAssetUploadUrlDto,
      {
        bucket: 'b',
        path: 'p',
        signedUrl: 'https://s',
        publicUrl: 'https://p',
      },
    ],
    [
      'PrepProfileUploadUrlDto',
      PrepProfileUploadUrlDto,
      {
        contractId: 1,
        bucket: 'b',
        path: 'p',
        signedUrl: 'https://s',
        publicUrl: 'https://p',
      },
    ],
    [
      'PaymentReceiptUploadUrlDto',
      PaymentReceiptUploadUrlDto,
      { path: 'p', signedUrl: 'https://s' },
    ],
  ] as const;

  it.each(cases)('%s is valid and omits token when absent', (_, Dto, raw) => {
    // Act
    const dto = plainToInstance(Dto, raw, { excludeExtraneousValues: true });

    // Assert
    expect(validateSync(dto as object)).toEqual([]);
    expect(JSON.parse(JSON.stringify(dto))).not.toHaveProperty('token');
  });

  it.each(cases)('%s keeps a provided token', (_, Dto, raw) => {
    // Act
    const dto = plainToInstance(
      Dto,
      { ...raw, token: 'upload-token' },
      { excludeExtraneousValues: true },
    );

    // Assert
    expect((dto as { token?: string }).token).toBe('upload-token');
  });
});
