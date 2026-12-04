import { PrismaPublicProfileReader } from './prisma-public-profile.reader';

type FindManyArgs = {
  where: unknown;
  select?: unknown;
  orderBy?: unknown;
  skip?: number;
  take?: number;
};
type Row = { id: string; username: string; displayName: string | null };

function transaction(
  rows: Row[] = [{ id: 'u1', username: 'ana', displayName: 'Ана' }],
) {
  const findMany = jest
    .fn<Promise<Row[]>, [FindManyArgs]>()
    .mockResolvedValue(rows);
  const count = jest
    .fn<Promise<number>, [{ where: unknown }]>()
    .mockResolvedValue(rows.length);
  return { user: { findMany, count }, findMany, count };
}

function firstArgs(mock: { mock: { calls: unknown[][] } }): FindManyArgs {
  return mock.mock.calls[0][0] as FindManyArgs;
}

describe('PrismaPublicProfileReader author search', () => {
  it('searches ACTIVE members by username or display name, case-insensitively, with the minimal projection', async () => {
    const tx = transaction();
    const result = await new PrismaPublicProfileReader().searchActiveHandles(
      tx as never,
      { term: '  ana ', skip: 0, take: 10 },
    );
    const args = firstArgs(tx.findMany);
    expect(args.where).toEqual({
      status: 'ACTIVE',
      OR: [
        { username: { contains: 'ana', mode: 'insensitive' } },
        { displayName: { contains: 'ana', mode: 'insensitive' } },
      ],
    });
    expect(args.select).toEqual({
      id: true,
      username: true,
      displayName: true,
    });
    expect(args.orderBy).toEqual([{ username: 'asc' }, { id: 'asc' }]);
    expect(result).toEqual({
      items: [{ id: 'u1', username: 'ana', displayName: 'Ана' }],
      total: 1,
    });
  });

  it('lists all active members when the term is empty and applies the page window', async () => {
    const tx = transaction();
    await new PrismaPublicProfileReader().searchActiveHandles(tx as never, {
      term: '   ',
      skip: 10,
      take: 10,
    });
    expect(firstArgs(tx.findMany).where).toEqual({ status: 'ACTIVE' });
    expect(firstArgs(tx.findMany)).toMatchObject({ skip: 10, take: 10 });
  });

  it('returns the named authors of listed ids whatever their status', async () => {
    const tx = transaction();
    await new PrismaPublicProfileReader().handlesByIds(tx as never, [
      'u1',
      'u1',
    ]);
    expect(firstArgs(tx.findMany).where).toEqual({ id: { in: ['u1'] } });
  });
});

describe('PrismaPublicProfileReader literal search', () => {
  it('escapes LIKE wildcards so % and _ match literally', async () => {
    const backslash = String.fromCharCode(92);
    const tx = transaction([]);
    await new PrismaPublicProfileReader().searchActiveHandles(tx as never, {
      term: '100%_a' + backslash + 'b',
      skip: 0,
      take: 5,
    });
    const where = firstArgs(tx.findMany).where as {
      OR: { username: { contains: string } }[];
    };
    const expected =
      '100' + backslash + '%' + backslash + '_a' + backslash + backslash + 'b';
    expect(where.OR[0].username.contains).toBe(expected);
  });
});
