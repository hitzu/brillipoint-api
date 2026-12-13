import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { TrackActionDto } from './track-action.dto';

const EVENT_TOKEN = 'c1d2e3f4-0000-4000-8000-cabbccddeeff';
const SESSION_ID = 'a1b2c3d4-0000-4000-8000-aabbccddeeff';

describe('TrackActionDto', () => {
  it('should accept session_opened with the direct source', async () => {
    // Arrange
    const dto = plainToInstance(TrackActionDto, {
      action: 'session_opened',
      source: 'direct',
      eventToken: EVENT_TOKEN,
      sessionId: SESSION_ID,
    });

    // Act
    const errors = await validate(dto);

    // Assert
    expect(errors).toHaveLength(0);
  });

  it('should accept gallery_cta_clicked', async () => {
    // Arrange
    const dto = plainToInstance(TrackActionDto, {
      action: 'gallery_cta_clicked',
      surface: 'gallery_overview',
      eventToken: EVENT_TOKEN,
    });

    // Act
    const errors = await validate(dto);

    // Assert
    expect(errors).toHaveLength(0);
  });

  it('should still reject an unknown source', async () => {
    // Arrange
    const dto = plainToInstance(TrackActionDto, {
      action: 'gallery_opened',
      source: 'gallery',
      eventToken: EVENT_TOKEN,
    });

    // Act
    const errors = await validate(dto);

    // Assert
    expect(errors.map((e) => e.property)).toEqual(['source']);
  });
});
