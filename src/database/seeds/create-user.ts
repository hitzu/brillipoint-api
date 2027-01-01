import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';

import { AppDataSource } from '../../config/database/data-source';
import { SignupDto } from '../../users/dto/signup.dto';
import { User } from '../../users/entities/user.entity';
import { UserService } from '../../users/user.service';
import { assertLocalTarget, type LocalTarget } from './production-seed';

/**
 * Creates one staff user directly in the database. Used for the first user of
 * an empty database and for the Bruno e2e run. See docs/staff-users.md.
 */
export function assertCreateUserTarget(
  target: LocalTarget,
  confirmedDatabase?: string,
): void {
  if (target.stage === 'test') {
    throw new Error('NODE_ENV=test drops the schema on connect.');
  }
  if (confirmedDatabase && confirmedDatabase === target.database) {
    return;
  }
  assertLocalTarget(target);
}

export function readTarget(): LocalTarget {
  const stage = process.env.NODE_ENV || 'local';
  const options = AppDataSource.options as PostgresConnectionOptions;
  if (options.url) {
    const url = new URL(options.url);
    return {
      stage,
      host: url.hostname,
      database: decodeURIComponent(url.pathname.slice(1)),
    };
  }
  return {
    stage,
    host: options.host ?? '',
    database: String(options.database),
  };
}

async function readUser(): Promise<SignupDto> {
  const user = plainToInstance(SignupDto, {
    role: process.env.CREATE_USER_ROLE,
    firstName: process.env.CREATE_USER_FIRST_NAME,
    lastName: process.env.CREATE_USER_LAST_NAME,
    email: process.env.CREATE_USER_EMAIL,
    password: process.env.CREATE_USER_PASSWORD,
    phone: process.env.CREATE_USER_PHONE,
  });
  const errors = await validate(user);
  if (errors.length > 0) {
    const fields = errors.map(({ property }) => property).join(', ');
    throw new Error(`Missing or invalid CREATE_USER_* values: ${fields}`);
  }
  return user;
}

async function run(): Promise<void> {
  assertCreateUserTarget(readTarget(), process.env.CREATE_USER_CONFIRM_TARGET);
  const user = await readUser();

  await AppDataSource.initialize();
  try {
    const users = new UserService(AppDataSource.getRepository(User));
    if (await users.findUserByEmail(user.email)) {
      throw new Error('A user with that email already exists.');
    }
    const { id } = await users.createNewUser(user);
    console.log(`User created with id ${id}.`);
  } finally {
    await AppDataSource.destroy();
  }
}

if (require.main === module) {
  run().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`User creation failed: ${message}`);
    process.exitCode = 1;
  });
}
