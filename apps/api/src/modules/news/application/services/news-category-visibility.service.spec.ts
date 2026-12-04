/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Policy Tests
 * 📄 File: apps/api/src/modules/news/application/services/news-category-visibility.service.spec.ts
 *
 * 🎯 Purpose:
 * Pins the News category viewer policy: guests, audience members, non-members,
 * administrators, and assignment rules for editors.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { NewsCategoryVisibilityService } from './news-category-visibility.service';

const open = {
  id: 'open',
  isActive: true,
  accessMode: 'PUBLIC',
  audienceKeys: [],
  allowedPostTypes: ['STANDARD'],
};
const staff = {
  id: 'staff',
  isActive: true,
  accessMode: 'RESTRICTED',
  audienceKeys: ['role:moderator'],
  allowedPostTypes: ['STANDARD', 'TEXT'],
};
const off = { ...open, id: 'off', isActive: false };

function harness(categories = [open, off, staff]) {
  const news = {
    categoryVisibilityFacts: jest.fn().mockResolvedValue(categories),
  };
  const access = { audience: jest.fn().mockResolvedValue({ groups: [] }) };
  const subjects = {
    getAccessProfileByUserId: jest
      .fn()
      .mockResolvedValue({ permissions: [], roles: [] }),
  };
  const service = new NewsCategoryVisibilityService(
    news as never,
    access as never,
    subjects,
  );
  return { service, news, access, subjects };
}

describe('NewsCategoryVisibilityService', () => {
  it('hides switched-off and restricted categories from guests', async () => {
    const h = harness();
    await expect(h.service.hiddenCategoryIds()).resolves.toEqual([
      'off',
      'staff',
    ]);
    expect(h.access.audience).not.toHaveBeenCalled();
  });

  it('shows a restricted category to an audience member', async () => {
    const h = harness();
    h.access.audience.mockResolvedValue({ groups: ['role:moderator'] });
    await expect(h.service.hiddenCategoryIds('viewer')).resolves.toEqual([
      'off',
    ]);
  });

  it('shows everything to an administrator but not to a permission holder', async () => {
    const admin = harness();
    admin.subjects.getAccessProfileByUserId.mockResolvedValue({
      permissions: [],
      roles: ['Admin'],
    });
    await expect(admin.service.hiddenCategoryIds('admin')).resolves.toEqual([]);

    const editor = harness();
    editor.subjects.getAccessProfileByUserId.mockResolvedValue({
      permissions: ['news.taxonomy.manage'],
      roles: ['editor'],
    });
    await expect(editor.service.hiddenCategoryIds('editor')).resolves.toEqual([
      'off',
      'staff',
    ]);
  });

  it('skips viewer lookups when every category is open', async () => {
    const h = harness([open]);
    await expect(h.service.hiddenCategoryIds('viewer')).resolves.toEqual([]);
    expect(h.subjects.getAccessProfileByUserId).not.toHaveBeenCalled();
  });

  it('lets an editor assign a category visible to them and accepting the post type', async () => {
    const h = harness();
    h.access.audience.mockResolvedValue({ groups: ['role:moderator'] });
    await expect(
      h.service.assertAssignable('staff', 'TEXT', 'editor'),
    ).resolves.toBeUndefined();
  });

  it('refuses a restricted category outside the editor audience', async () => {
    const h = harness();
    await expect(
      h.service.assertAssignable('staff', 'STANDARD', 'editor'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a switched-off or unknown category as unavailable', async () => {
    const h = harness();
    await expect(
      h.service.assertAssignable('off', 'STANDARD', 'editor'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      h.service.assertAssignable('missing', 'STANDARD', 'editor'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a post type the category does not accept', async () => {
    const h = harness();
    await expect(
      h.service.assertAssignable('open', 'VIDEO', 'editor'),
    ).rejects.toThrow('News category does not accept this post type.');
  });
});
