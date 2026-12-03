import { editorialActionsFor } from './news-editorial-actions.rules';

const none = {
  isAuthor: false,
  canManageAny: false,
  canReview: false,
  canPublish: false,
};

describe('editorialActionsFor', () => {
  it('lets the author save and submit a draft', () => {
    expect(editorialActionsFor('DRAFT', { ...none, isAuthor: true })).toEqual([
      'SAVE',
      'SUBMIT',
    ]);
  });

  it('gives a stranger no draft actions', () => {
    expect(editorialActionsFor('DRAFT', none)).toEqual([]);
  });

  it('lets an editor with News rights act on any draft', () => {
    expect(
      editorialActionsFor('CHANGES_REQUESTED', { ...none, canManageAny: true }),
    ).toEqual(['SAVE', 'SUBMIT']);
  });

  it('offers review decisions only to reviewers', () => {
    expect(
      editorialActionsFor('IN_REVIEW', { ...none, canReview: true }),
    ).toEqual(['REQUEST_CHANGES', 'APPROVE']);
    expect(
      editorialActionsFor('IN_REVIEW', { ...none, canPublish: true }),
    ).toEqual([]);
  });

  it('offers publishing and scheduling after approval, to publishers only', () => {
    expect(
      editorialActionsFor('APPROVED', { ...none, canPublish: true }),
    ).toEqual(['PUBLISH', 'SCHEDULE']);
    expect(
      editorialActionsFor('APPROVED', { ...none, canReview: true }),
    ).toEqual([]);
  });

  it('lets a publisher cancel a schedule, and leaves published news without actions', () => {
    expect(
      editorialActionsFor('SCHEDULED', { ...none, canPublish: true }),
    ).toEqual(['CANCEL_SCHEDULE']);
    expect(
      editorialActionsFor('PUBLISHED', { ...none, canPublish: true }),
    ).toEqual([]);
  });
});
