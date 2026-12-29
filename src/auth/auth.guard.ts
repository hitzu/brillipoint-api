import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { TokenService } from '../tokens/token.service';
import { DecodedTokenDto } from '../tokens/dto/decode-token.dto';
import { TOKEN_TYPE } from '../common/types/token-type';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';

export interface AuthenticatedRequest extends Request {
  user: DecodedTokenDto;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly reflector: Reflector,
  ) {}

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  private async authenticate(token: string): Promise<DecodedTokenDto> {
    await this.tokenService.verifyToken(token);
    const user = this.tokenService.decodeToken(token);
    if (user.type !== TOKEN_TYPE.ACCESS) {
      throw new UnauthorizedException();
    }
    return user;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic =
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? false;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (isPublic) {
      const token = this.extractTokenFromHeader(request);
      if (token) {
        try {
          request.user = await this.authenticate(token);
        } catch {
          // Public routes should not fail when the bearer token is missing/invalid.
        }
      }
      return true;
    }

    try {
      const token = this.extractTokenFromHeader(request);
      if (!token) {
        throw new UnauthorizedException();
      }
      request.user = await this.authenticate(token);
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
