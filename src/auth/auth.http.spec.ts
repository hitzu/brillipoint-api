import {
  Controller,
  Get,
  INestApplication,
  Req,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Logger, LoggerModule } from 'nestjs-pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { App } from 'supertest/types';

import { UserFactory } from '../../test/factories/user/user.factory';
import { AppDataSource as ds } from '../config/database/data-source';
import { getLoggerConfigs } from '../config/logger/logger.config';
import { Token } from '../tokens/entities/token.entity';
import { TokenService } from '../tokens/token.service';
import { USER_ROLE } from '../users/constants/user_role.enum';
import { User } from '../users/entities/user.entity';
import { UserService } from '../users/user.service';
import { AuthController } from './auth.controller';
import { AuthGuard, AuthenticatedRequest } from './auth.guard';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { LoginOutputDto } from './dto/login-output.dto';

@Controller('probe')
class ProbeController {
  @Get('protected')
  protectedRoute(@Req() req: AuthenticatedRequest) {
    return { userId: req.user?.id ?? null };
  }

  @Public()
  @Get('public')
  publicRoute(@Req() req: AuthenticatedRequest) {
    return { userId: req.user?.id ?? null };
  }
}

describe('Auth over HTTP', () => {
  const staffPassword = 'Staff-Secret-123';
  const newUser = {
    role: USER_ROLE.SALES_AGENT,
    firstName: 'New',
    lastName: 'User',
    email: 'new.user@example.com',
    password: 'New-User-Secret-456',
    phone: '5555550100',
  };

  let app: INestApplication<App>;
  let staff: User;
  let logs: string;

  beforeEach(async () => {
    logs = '';
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        logs += chunk.toString();
        done();
      },
    });
    const pinoHttp = {
      ...(getLoggerConfigs().pinoHttp as object),
      level: 'debug',
      stream,
    };
    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({ pinoHttp }),
        JwtModule.register({ secret: process.env.JWT_SECRET }),
      ],
      controllers: [AuthController, ProbeController],
      providers: [
        AuthService,
        UserService,
        TokenService,
        { provide: getRepositoryToken(User), useValue: ds.getRepository(User) },
        {
          provide: getRepositoryToken(Token),
          useValue: ds.getRepository(Token),
        },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useLogger(app.get(Logger));
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
    staff = await new UserFactory(ds).createWithPassword(staffPassword);
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const login = async () => {
    const res = await http()
      .post('/auth/login')
      .send({ email: staff.email, password: staffPassword });
    expect(res.status).toBe(200);
    return (res.body as LoginOutputDto).accessAndRefreshToken;
  };
  const signup = async (body: object) => {
    const { accessToken } = await login();
    return http()
      .post('/auth/signup')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(body);
  };

  it('rejects signup without a session and creates nothing', async () => {
    const res = await http().post('/auth/signup').send(newUser);

    expect(res.status).toBe(401);
    expect(await ds.getRepository(User).count()).toBe(1);
  });

  it('creates the user with a staff session', async () => {
    const res = await signup(newUser);

    expect(res.status).toBe(201);
    expect((res.body as LoginOutputDto).userInfo.email).toBe(newUser.email);
    expect(await ds.getRepository(User).countBy({ email: newUser.email })).toBe(
      1,
    );
  });

  it('keeps login and refresh public', async () => {
    const { refreshToken } = await login();

    const res = await http().post('/auth/refresh').send({ refreshToken });

    expect(res.status).toBe(200);
    expect((res.body as LoginOutputDto).userInfo.id).toBe(staff.id);
  });

  it('accepts an access token as a session', async () => {
    const { accessToken } = await login();

    for (const path of ['/probe/protected', '/probe/public']) {
      const res = await http()
        .get(path)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ userId: staff.id });
    }
  });

  it('rejects a refresh token on a protected route', async () => {
    const { refreshToken } = await login();

    const res = await http()
      .get('/probe/protected')
      .set('Authorization', `Bearer ${refreshToken}`);

    expect(res.status).toBe(401);
  });

  it('does not identify the user of a refresh token on a public route', async () => {
    const { refreshToken } = await login();

    const res = await http()
      .get('/probe/public')
      .set('Authorization', `Bearer ${refreshToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: null });
  });

  it('keeps the password out of the logs when creating a user', async () => {
    const res = await signup(newUser);

    expect(res.status).toBe(201);
    expect(logs).toContain('Creating new user');
    expect(logs).not.toContain(newUser.password);
  });

  it('keeps the password and its hash out of the logs when the insert fails', async () => {
    // PostgreSQL rejects NUL bytes, so the real query fails.
    const res = await signup({ ...newUser, firstName: 'New\u0000' });

    expect(res.status).toBe(500);
    expect(logs).toContain('Error creating new user');
    expect(logs).not.toContain(newUser.password);
    expect(logs).not.toContain('$2b$');
  });
});
