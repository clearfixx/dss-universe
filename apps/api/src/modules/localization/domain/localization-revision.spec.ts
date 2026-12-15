import {
  staleConflict,
  assertRevision,
  revisionOf,
} from './localization-revision';

const current = { id: 'row-1', revision: 3 };

describe('localization revision classification (LOC-04F)', () => {
  it('classifies a stale version of the same row as STALE_VERSION with both versions', () => {
    const error = staleConflict(current, { version: 2, generationId: 'row-1' });
    expect(error.code).toBe('CONFLICT');
    expect(error.details).toEqual({
      reason: 'STALE_VERSION',
      expectedVersion: 2,
      currentVersion: 3,
      currentGenerationId: 'row-1',
    });
  });

  it('classifies a token from an earlier generation as GENERATION_CHANGED', () => {
    const error = staleConflict(current, {
      version: 3,
      generationId: 'row-old',
    });
    expect(error.details?.reason).toBe('GENERATION_CHANGED');
  });

  it('classifies a token for an absent record as RECORD_DELETED', () => {
    const error = staleConflict(null, { version: 1, generationId: 'row-1' });
    expect(error.details).toMatchObject({
      reason: 'RECORD_DELETED',
      currentVersion: null,
    });
  });

  it('classifies a create-only write over an existing record as ALREADY_EXISTS', () => {
    const error = staleConflict(current, null);
    expect(error.details).toMatchObject({
      reason: 'ALREADY_EXISTS',
      currentGenerationId: 'row-1',
    });
  });

  it('accepts a matching token and refuses a mismatched one before any write', () => {
    expect(() =>
      assertRevision(current, { version: 3, generationId: 'row-1' }),
    ).not.toThrow();
    expect(() =>
      assertRevision(current, { version: 2, generationId: 'row-1' }),
    ).toThrow();
    expect(() =>
      assertRevision(current, { version: 3, generationId: 'other' }),
    ).toThrow();
  });

  it('extracts the id and revision of a row for the checks', () => {
    expect(
      revisionOf({ id: 'a', revision: 7, name: 'ignored' } as {
        id: string;
        revision: number;
      }),
    ).toEqual({
      id: 'a',
      revision: 7,
    });
  });
});
