import { assertCreateUserTarget } from './create-user';

describe('assertCreateUserTarget', () => {
  const remote = {
    stage: 'local',
    host: 'db.example.com',
    database: 'postgres',
  };

  it('accepts a local database', () => {
    expect(() =>
      assertCreateUserTarget({
        stage: 'local',
        host: 'localhost',
        database: 'bookandsign_dev',
      }),
    ).not.toThrow();
  });

  it('refuses the test stage, which drops the schema on connect', () => {
    expect(() =>
      assertCreateUserTarget({
        stage: 'test',
        host: 'localhost',
        database: 'bookandsign_test',
      }),
    ).toThrow('NODE_ENV=test');
  });

  it.each([undefined, '', 'another_database'])(
    'refuses a remote database when the confirmation is %p',
    (confirmation) => {
      expect(() => assertCreateUserTarget(remote, confirmation)).toThrow(
        'loopback',
      );
    },
  );

  it('accepts a remote database confirmed by name', () => {
    expect(() => assertCreateUserTarget(remote, 'postgres')).not.toThrow();
  });
});
