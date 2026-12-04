import { BadRequestException, ConflictException } from '@nestjs/common';

import type { NewsTaxonomyRepository } from '../../domain/repositories/news-taxonomy.repository.interface';
import { NewsTaxonomyService } from './news-taxonomy.service';

describe('NewsTaxonomyService', () => {
  let repository: jest.Mocked<NewsTaxonomyRepository>;
  let service: NewsTaxonomyService;
  let createCategory: jest.Mock;

  const visibility = { hiddenCategoryIds: jest.fn().mockResolvedValue([]) };
  beforeEach(() => {
    createCategory = jest.fn();
    repository = {
      createCategory,
      createTag: jest.fn(),
      createFieldDefinition: jest.fn(),
      categoryExists: jest.fn().mockResolvedValue(true),
      updateCategory: jest.fn(),
      findCategory: jest.fn(),
      findCategoryBySlug: jest.fn().mockResolvedValue(null),
      listAudienceOptions: jest.fn(),
      articleSummary: jest.fn(),
      listManagedCategories: jest.fn().mockResolvedValue([]),
      categoryParent: jest.fn().mockResolvedValue({ parentId: null }),
      hasChildren: jest.fn().mockResolvedValue(false),
      scopeFieldKeyExists: jest.fn().mockResolvedValue(false),
      listActiveCategories: jest.fn().mockResolvedValue([]),
      articleTaxonomy: jest.fn().mockResolvedValue({
        categoryId: null,
        tagNames: [],
      }),
    };
    visibility.hiddenCategoryIds.mockResolvedValue([]);
    service = new NewsTaxonomyService(repository, visibility as never);
  });

  it('normalizes hierarchical category metadata', async () => {
    createCategory.mockImplementation((input) =>
      Promise.resolve({
        ...input,
        id: 'category-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );
    await service.createCategory({
      actorId: 'admin-1',
      parentId: 'parent-1',
      name: ' Development ',
      slug: 'Development',
      description: ' Developer news ',
      icon: ' code ',
      sortOrder: 10,
      isActive: true,
      allowedPostTypes: ['STANDARD', 'TEXT'],
      allowComments: true,
      allowRating: true,
      allowIndexing: true,
      bannerMediaId: null,
      accessMode: 'PUBLIC',
      audienceKeys: [],
      searchable: true,
      seoTitle: null,
      seoDescription: null,
      seoKeywords: null,
      ogTitle: null,
      ogDescription: null,
      ogImageMediaId: null,
    });
    expect(createCategory).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Development',
        slug: 'development',
        description: 'Developer news',
      }),
    );
  });

  it('requires choices for select fields', async () => {
    await expect(
      service.createFieldDefinition({
        actorId: 'admin-1',
        categoryId: null,
        postType: 'STANDARD',
        key: 'difficulty',
        label: 'Difficulty',
        type: 'SELECT',
        required: false,
        showInShort: true,
        showInFull: true,
        includeInSearch: true,
        filterable: true,
        options: [],
        isActive: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects duplicate keys inside the same field scope', async () => {
    repository.scopeFieldKeyExists.mockResolvedValue(true);
    await expect(
      service.createFieldDefinition({
        actorId: 'admin-1',
        categoryId: null,
        postType: 'VIDEO',
        key: 'source_url',
        label: 'Source URL',
        type: 'URL',
        required: true,
        showInShort: false,
        showInFull: true,
        includeInSearch: false,
        filterable: false,
        options: null,
        isActive: true,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('rejects an icon that is not a Lucide kebab-case name', async () => {
    await expect(
      service.createCategory({
        actorId: 'admin-1',
        parentId: null,
        name: 'Development',
        slug: 'development',
        description: null,
        icon: 'Newspaper',
        bannerMediaId: null,
        sortOrder: 0,
        isActive: true,
        accessMode: 'PUBLIC',
        audienceKeys: [],
        allowedPostTypes: ['STANDARD'],
        allowComments: true,
        allowRating: true,
        allowIndexing: true,
        searchable: true,
        seoTitle: null,
        seoDescription: null,
        seoKeywords: null,
        ogTitle: null,
        ogDescription: null,
        ogImageMediaId: null,
      }),
    ).rejects.toThrow('Lucide icon name');
  });

  it('returns no public meta for a hidden category', async () => {
    visibility.hiddenCategoryIds.mockResolvedValue(['c1']);
    repository.findCategoryBySlug.mockResolvedValue({
      id: 'c1',
      parentId: null,
      slug: 'secret',
      name: 'Secret',
      description: null,
      icon: null,
      bannerMediaId: null,
      sortOrder: 0,
      isActive: false,
      accessMode: 'PUBLIC',
      audienceKeys: [],
      allowedPostTypes: ['STANDARD'],
      allowComments: true,
      allowRating: true,
      allowIndexing: true,
      searchable: true,
      seoTitle: 'Hidden',
      seoDescription: null,
      seoKeywords: null,
      ogTitle: null,
      ogDescription: null,
      ogImageMediaId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await expect(service.publicCategoryMeta('secret')).resolves.toBeNull();
  });
});
