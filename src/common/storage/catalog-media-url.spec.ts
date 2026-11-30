import { Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';

import { BrandDto } from '../../brands/dto/brand.dto';
import { CarouselDto } from '../../carousels/dto/carousel.dto';
import { ProductDto } from '../../products/dto/product.dto';
import { CatalogMediaUrl } from './catalog-media-url';

const LEGACY_URL = 'https://legacy.supabase.co/storage/v1/object/public/a.png';

describe('CatalogMediaUrl', () => {
  const getPublicUrl = jest.fn((path: string) => `https://media.test/${path}`);

  beforeEach(() => {
    getPublicUrl.mockClear();
    CatalogMediaUrl.bind({ getPublicUrl });
  });

  afterEach(() => CatalogMediaUrl.unbind());

  describe('resolve', () => {
    it('prefers the stored path over the legacy URL', () => {
      // Act
      const url = CatalogMediaUrl.resolve('brands/1/logo.png', LEGACY_URL);

      // Assert
      expect(url).toBe('https://media.test/brands/1/logo.png');
    });

    it('falls back to the stored URL when there is no path', () => {
      // Act
      const url = CatalogMediaUrl.resolve(null, LEGACY_URL);

      // Assert
      expect(url).toBe(LEGACY_URL);
      expect(getPublicUrl).not.toHaveBeenCalled();
    });

    it('falls back to the stored URL when the storage cannot build one', () => {
      // Arrange
      getPublicUrl.mockImplementationOnce(() => {
        throw new Error('not configured');
      });

      // Act
      const url = CatalogMediaUrl.resolve('brands/1/logo.png', LEGACY_URL);

      // Assert
      expect(url).toBe(LEGACY_URL);
    });

    it('logs a warning once when resolution fails so a misconfiguration is visible', () => {
      // Arrange
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      CatalogMediaUrl.bind({
        getPublicUrl: () => {
          throw new Error('not configured');
        },
      });

      // Act
      CatalogMediaUrl.resolve('a.png', LEGACY_URL);
      CatalogMediaUrl.resolve('b.png', LEGACY_URL);

      // Assert
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain('not configured');
      warn.mockRestore();
    });

    it('keeps the stored URL when no storage is bound', () => {
      // Arrange
      CatalogMediaUrl.unbind();

      // Act
      const url = CatalogMediaUrl.resolve('brands/1/logo.png', LEGACY_URL);

      // Assert
      expect(url).toBe(LEGACY_URL);
    });
  });

  describe('DTO reads', () => {
    it('resolves a brand logo from its path', () => {
      // Act
      const dto = plainToInstance(
        BrandDto,
        { id: 1, name: 'B', logoUrl: LEGACY_URL, logoPath: 'brands/1.png' },
        { excludeExtraneousValues: true },
      );

      // Assert
      expect(dto.logoUrl).toBe('https://media.test/brands/1.png');
      expect(dto).not.toHaveProperty('logoPath');
    });

    it('keeps the legacy brand logo and a null logo when there is no path', () => {
      // Act
      const withUrl = plainToInstance(
        BrandDto,
        { id: 1, name: 'B', logoUrl: LEGACY_URL, logoPath: null },
        { excludeExtraneousValues: true },
      );
      const without = plainToInstance(
        BrandDto,
        { id: 2, name: 'B', logoUrl: null, logoPath: null },
        { excludeExtraneousValues: true },
      );

      // Assert
      expect(withUrl.logoUrl).toBe(LEGACY_URL);
      expect(without.logoUrl).toBeNull();
    });

    it('resolves a carousel image from its path', () => {
      // Act
      const dto = plainToInstance(
        CarouselDto,
        { id: 1, imageUrl: LEGACY_URL, imagePath: 'carousels/1.jpg' },
        { excludeExtraneousValues: true },
      );

      // Assert
      expect(dto.imageUrl).toBe('https://media.test/carousels/1.jpg');
    });

    it('resolves the brand nested in a product', () => {
      // Act
      const dto = plainToInstance(
        ProductDto,
        {
          id: 1,
          brand: {
            id: 1,
            name: 'B',
            logoUrl: LEGACY_URL,
            logoPath: 'brands/1.png',
          },
        },
        { excludeExtraneousValues: true },
      );

      // Assert
      expect(dto.brand?.logoUrl).toBe('https://media.test/brands/1.png');
    });
  });
});
