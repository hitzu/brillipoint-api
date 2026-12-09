import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';

import { Contract } from '../entities/contract.entity';
import { PrepProfileUploadUrlDto } from './dto/prep-profile-upload-url.dto';
import { assertPrepProfileQuestionId } from './prep-profile.validation';
import { StoragePort } from '../../common/storage/storage.port';
import {
  TATTOO_DESIGNS_QUESTION_ID,
  hasTattooDesignsTrigger,
  isTattooDesignsClosed,
  resolveEventDate,
} from './tattoo-designs.policy';

function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length <= 10) {
    return digits;
  }
  return digits.slice(-10);
}

function phonesMatch(a: string | null, b: string): boolean {
  if (!a) {
    return false;
  }
  const left = normalizePhone(a);
  const right = normalizePhone(b);
  return left.length > 0 && left === right;
}

@Injectable()
export class PrepProfileUploadsService {
  constructor(
    @InjectRepository(Contract)
    private readonly contractsRepository: Repository<Contract>,
    private readonly storageService: StoragePort,
  ) {}

  /** Preparation files are personal: they live in the private bucket only. */
  async createSignedReadUrl(input: {
    path: string;
    expiresIn: number;
  }): Promise<string> {
    return this.storageService.createSignedReadUrl({
      ...input,
      bucket: this.storageService.privateBucket,
    });
  }

  async createSignedUploadUrl(input: {
    token: string;
    phone: string;
    questionId: string;
    fileName: string;
    mime: string;
  }): Promise<PrepProfileUploadUrlDto> {
    const question = assertPrepProfileQuestionId(input.questionId);
    const objectQuestionsThatAcceptAssets = new Set<string>([
      'dress',
      'accessories',
    ]);
    const acceptsAssets =
      question.type === 'asset' ||
      question.type === 'asset_array' ||
      (question.type === 'object' &&
        objectQuestionsThatAcceptAssets.has(question.id));

    if (!acceptsAssets) {
      throw new UnprocessableEntityException(
        `Question ${input.questionId} does not accept assets`,
      );
    }

    const isTattooDesigns = question.id === TATTOO_DESIGNS_QUESTION_ID;
    const contract = await this.contractsRepository.findOne({
      where: { token: input.token },
      select: { id: true, clientPhone: true },
      ...(isTattooDesigns
        ? {
            relations: {
              bookings: true,
              items: {
                package: { packageProducts: { product: true } },
              },
              extras: { extra: { extraProducts: { product: true } } },
            },
          }
        : {}),
    });
    if (!contract || !phonesMatch(contract.clientPhone ?? null, input.phone)) {
      throw new NotFoundException('Contract not found');
    }

    if (isTattooDesigns) {
      if (!hasTattooDesignsTrigger(contract.items, contract.extras)) {
        throw new UnprocessableEntityException(
          'Contract does not include tattoo designs',
        );
      }
      const eventDate = resolveEventDate(contract.bookings);
      if (eventDate != null && isTattooDesignsClosed(eventDate, new Date())) {
        throw new ConflictException(
          `Question is locked: ${TATTOO_DESIGNS_QUESTION_ID}`,
        );
      }
      if (!input.mime.startsWith('image/')) {
        throw new UnprocessableEntityException(
          'Tattoo designs must be images',
        );
      }
    }

    const name = this.storageService.sanitizeFileName(input.fileName);
    const path = `${contract.id}/${input.questionId}/${randomUUID()}_${name}`;

    const bucket = this.storageService.privateBucket;
    const { signedUrl, token } =
      await this.storageService.createSignedUploadUrl(path, bucket);

    return plainToInstance(
      PrepProfileUploadUrlDto,
      {
        contractId: contract.id,
        bucket,
        path,
        signedUrl,
        token,
      },
      { excludeExtraneousValues: true },
    );
  }
}
