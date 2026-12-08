import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';

import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedRequest } from '../auth/auth.guard';
import { TOKEN_TYPE } from '../common/types/token-type';
import type { DecodedTokenDto } from '../tokens/dto/decode-token.dto';
import { TokenService } from '../tokens/token.service';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';

describe('SessionsController', () => {
  let controller: SessionsController;
  let authGuard: AuthGuard;
  let clearCacheMock: jest.MockedFunction<SessionsService['clearCache']>;
  let getGalleryMock: jest.MockedFunction<SessionsService['getGallery']>;
  let getGalleryPageMock: jest.MockedFunction<SessionsService['getGalleryPage']>;
  let getSessionPreviewMock: jest.MockedFunction<SessionsService['getSessionPreview']>;
  let verifyTokenMock: jest.MockedFunction<TokenService['verifyToken']>;
  let decodeTokenMock: jest.MockedFunction<TokenService['decodeToken']>;

  beforeEach(async () => {
    clearCacheMock = jest.fn();
    getGalleryMock = jest.fn();
    getGalleryPageMock = jest.fn();
    getSessionPreviewMock = jest.fn();
    verifyTokenMock = jest.fn();
    decodeTokenMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SessionsController],
      providers: [
        {
          provide: SessionsService,
          useValue: {
            clearCache: clearCacheMock,
            getGallery: getGalleryMock,
            getGalleryPage: getGalleryPageMock,
            getSessionPreview: getSessionPreviewMock,
          } satisfies Pick<SessionsService, 'clearCache' | 'getGallery' | 'getGalleryPage' | 'getSessionPreview'>,
        },
        {
          provide: TokenService,
          useValue: {
            verifyToken: verifyTokenMock,
            decodeToken: decodeTokenMock,
          } satisfies Pick<TokenService, 'verifyToken' | 'decodeToken'>,
        },
        {
          provide: AuthGuard,
          useClass: AuthGuard,
        },
        {
          provide: APP_GUARD,
          useExisting: AuthGuard,
        },
      ],
    }).compile();

    controller = module.get<SessionsController>(SessionsController);
    authGuard = module.get<AuthGuard>(AuthGuard);
  });

  it('should reject cache clearing requests without a bearer token', async () => {
    const request = {
      headers: {},
    } as AuthenticatedRequest;
    const context = createHttpExecutionContext(request, controller.clearCache);

    await expect(authGuard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should allow authenticated requests to clear the sessions cache', async () => {
    const decodedToken: DecodedTokenDto = {
      sub: 1,
      email: 'ops@example.com',
      type: TOKEN_TYPE.ACCESS,
      exp: Math.floor(Date.now() / 1000) + 3600,
      id: 1,
    };
    const request = {
      headers: {
        authorization: 'Bearer valid-token',
      },
    } as AuthenticatedRequest;
    const context = createHttpExecutionContext(request, controller.clearCache);

    verifyTokenMock.mockResolvedValue(undefined);
    decodeTokenMock.mockReturnValue(decodedToken);
    clearCacheMock.mockReturnValue({
      ok: true,
      cleared: {
        sessions: 2,
        galleries: 1,
      },
    });

    await expect(authGuard.canActivate(context)).resolves.toBe(true);
    expect(controller.clearCache()).toEqual({
      ok: true,
      cleared: {
        sessions: 2,
        galleries: 1,
      },
    });
    expect(verifyTokenMock).toHaveBeenCalledWith('valid-token');
    expect(clearCacheMock).toHaveBeenCalledTimes(1);
    expect(request.user).toEqual(decodedToken);
  });

  it('should preserve the legacy gallery service call when neither paging parameter is present', async () => {
    getGalleryMock.mockResolvedValue({ event: {} as never, sessions: [] });

    await controller.getGallery('6f01177a-d7ef-4342-a6e1-618da5230a06');

    expect(getGalleryMock).toHaveBeenCalledWith('6f01177a-d7ef-4342-a6e1-618da5230a06');
    expect(getGalleryPageMock).not.toHaveBeenCalled();
  });

  it('should opt into 16-item paging for cursor-only requests and reject out-of-range limits', async () => {
    getGalleryPageMock.mockResolvedValue({ event: {} as never, sessions: [], hasMore: false, nextCursor: null });

    await controller.getGallery('6f01177a-d7ef-4342-a6e1-618da5230a06', undefined, 'opaque');

    expect(getGalleryPageMock).toHaveBeenCalledWith(
      '6f01177a-d7ef-4342-a6e1-618da5230a06',
      16,
      'opaque',
    );
    expect(() => controller.getGallery('6f01177a-d7ef-4342-a6e1-618da5230a06', '51'))
      .toThrow('Gallery page limit must be an integer between 1 and 50');
  });

  it('should route preview requests to the photos-only service method', async () => {
    getSessionPreviewMock.mockResolvedValue({ photos: [] });

    await controller.getSessionPreview('9abfe43e-30d9-4614-a0b2-c4ef6ed3a76f');

    expect(getSessionPreviewMock).toHaveBeenCalledWith('9abfe43e-30d9-4614-a0b2-c4ef6ed3a76f');
  });
});

function createHttpExecutionContext(
  request: AuthenticatedRequest,
  handler: SessionsController['clearCache'],
): ExecutionContext {
  return {
    getHandler: jest.fn(() => handler),
    getClass: jest.fn(() => SessionsController),
    switchToHttp: jest.fn(() => ({
      getRequest: () => request,
    })),
  } as unknown as ExecutionContext;
}
