import {
  Body,
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Public } from '../auth/decorators/public.decorator';
import { CreateSessionDto } from './dto/create-session.dto';
import { ConfirmPhotoDto } from './dto/confirm-photo.dto';
import { PresignedUploadDto, PresignedUploadResponseDto } from './dto/presigned-upload.dto';
import {
  ClearSessionsCacheResponseDto,
  GalleryPageResponseDto,
  GalleryResponseDto,
  SessionPreviewResponseDto,
  SessionResponseDto,
} from './dto/session-response.dto';
import { SessionsService } from './sessions.service';
import { Session } from './entities/session.entity';

@Controller('sessions')
@ApiTags('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) { }

  // ── v2 endpoints ──────────────────────────────────────────────────────────────

  @Post('/')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a session (sessionToken + eventToken in body)' })
  @ApiBody({ type: CreateSessionDto })
  @ApiCreatedResponse({ schema: { example: { sessionToken: 'uuid' } } })
  @ApiConflictResponse({ description: 'Session UUID already exists' })
  @ApiNotFoundResponse({ description: 'Event not found' })
  async createSession(
    @Body(new ValidationPipe({ whitelist: true })) dto: CreateSessionDto,
  ): Promise<void> {
    await this.sessionsService.createSession(dto.sessionToken, dto.eventToken);
  }

  @Post('complete')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark a session as complete' })
  @ApiBody({ schema: { example: { sessionToken: 'uuid' } } })
  @ApiOkResponse({ schema: { example: { ok: true } } })
  @ApiNotFoundResponse({ description: 'Session not found' })
  completeSession(
    @Body(new ValidationPipe({ whitelist: true }))
    body: { sessionToken: string },
  ): Promise<{ ok: boolean }> {
    return this.sessionsService.completeSession(body.sessionToken);
  }

  @Get('gallery/:eventToken')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gallery — complete sessions for an event' })
  @ApiParam({ name: 'eventToken', type: String, description: 'Event UUID' })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Opt in to cursor paging; defaults to 16 when cursor is supplied. Range: 1–50.',
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    type: String,
    description: 'Opaque cursor returned by the preceding page.',
  })
  @ApiOkResponse({
    type: GalleryPageResponseDto,
    description: 'Without limit/cursor this keeps the legacy response; either parameter opts into the paged response.',
  })
  @ApiNotFoundResponse({ description: 'Event not found' })
  getGallery(
    @Param('eventToken', new ParseUUIDPipe({ version: '4' })) eventToken: string,
    @Query('limit') limitQuery?: string,
    @Query('cursor') cursor?: string,
  ): Promise<GalleryResponseDto | GalleryPageResponseDto> {
    if (limitQuery !== undefined || cursor !== undefined) {
      const limit = this.parseGalleryPageLimit(limitQuery);
      return this.sessionsService.getGalleryPage(eventToken, limit, cursor);
    }
    return this.sessionsService.getGallery(eventToken);
  }

  @Get(':sessionToken/preview')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get eligible photos for a session card preview (no videos)' })
  @ApiParam({ name: 'sessionToken', type: String, description: 'Session UUID' })
  @ApiOkResponse({ type: SessionPreviewResponseDto })
  @ApiNotFoundResponse({ description: 'Session not found' })
  getSessionPreview(
    @Param('sessionToken', new ParseUUIDPipe({ version: '4' })) sessionToken: string,
  ): Promise<SessionPreviewResponseDto> {
    return this.sessionsService.getSessionPreview(sessionToken);
  }

  @Post('cache/clear')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear the in-memory sessions and galleries cache' })
  @ApiOkResponse({ type: ClearSessionsCacheResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid bearer token' })
  clearCache(): ClearSessionsCacheResponseDto {
    return this.sessionsService.clearCache();
  }

  @Get(':sessionToken')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get session photos (guest view)' })
  @ApiParam({ name: 'sessionToken', type: String, description: 'Session UUID' })
  @ApiOkResponse({ type: SessionResponseDto })
  @ApiNotFoundResponse({ description: 'Session not found' })
  getSession(
    @Param('sessionToken', new ParseUUIDPipe({ version: '4' })) sessionToken: string,
  ): Promise<SessionResponseDto> {
    return this.sessionsService.getSession(sessionToken);
  }

  private parseGalleryPageLimit(value?: string): number {
    if (value === undefined) return 16;
    if (!/^\d+$/.test(value)) {
      throw new BadRequestException('Gallery page limit must be an integer between 1 and 50');
    }
    const limit = Number(value);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('Gallery page limit must be an integer between 1 and 50');
    }
    return limit;
  }

  @Post('photos/presigned')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get presigned URL to upload a photo directly to Supabase' })
  @ApiBody({ type: PresignedUploadDto })
  @ApiOkResponse({ type: PresignedUploadResponseDto })
  @ApiNotFoundResponse({ description: 'Session not found' })
  getPresignedUrl(
    @Body(new ValidationPipe({ whitelist: true })) dto: PresignedUploadDto,
  ): Promise<PresignedUploadResponseDto> {
    return this.sessionsService.getPresignedUploadUrl(dto);
  }

  @Post('photos/confirm')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm photo uploaded to Supabase' })
  @ApiBody({ type: ConfirmPhotoDto })
  @ApiOkResponse({ schema: { example: { ok: true } } })
  confirmPhoto(
    @Body(new ValidationPipe({ whitelist: true })) dto: ConfirmPhotoDto,
  ): Promise<{ ok: boolean }> {
    return this.sessionsService.confirmPhotoV2(dto);
  }

}
