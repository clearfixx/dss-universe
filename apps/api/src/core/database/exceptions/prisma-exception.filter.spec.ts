import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaExceptionFilter } from './prisma-exception.filter';

describe('PrismaExceptionFilter', () => {
  const failure = new Prisma.PrismaClientKnownRequestError('boom', {
    code: 'P2022',
    clientVersion: 'test',
  });

  it('writes the HTTP response for HTTP requests', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      getType: () => 'http',
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    };
    new PrismaExceptionFilter().catch(failure, host as never);
    expect(status).toHaveBeenCalled();
    expect(json).toHaveBeenCalled();
  });

  it('rethrows a mapped HttpException for GraphQL requests', () => {
    const host = { getType: () => 'graphql', switchToHttp: jest.fn() };
    expect(() =>
      new PrismaExceptionFilter().catch(failure, host as never),
    ).toThrow(HttpException);
    expect(host.switchToHttp).not.toHaveBeenCalled();
  });
});
