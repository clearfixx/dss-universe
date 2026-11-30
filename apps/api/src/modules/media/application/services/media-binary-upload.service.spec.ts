/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Media
 * 📄 File: apps/api/src/modules/media/application/services/media-binary-upload.service.spec.ts
 *
 * 🎯 Purpose:
 * Verifies secure Media binary intake, queueing, and compensation behavior.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';

import type { QueueRegistryService } from '@api/core/queue';
import type { StorageService } from '@api/core/storage';

import { MediaStorageProvider } from '../../domain/enums/media-storage-provider.enum';
import { MediaUploadStatus } from '../../domain/enums/media-upload-status.enum';
import type { MediaUploadSession } from '../../domain/types/media-upload-session.type';
import type { MediaRepository } from '../../domain/repositories/media.repository.interface';
import { MediaBinaryUploadService } from './media-binary-upload.service';
import type { MediaMimeInspectionService } from './media-mime-inspection.service';
import { MediaUploadPolicyService } from './media-upload-policy.service';
import type { MediaUploadSessionService } from './media-upload-session.service';

const CONTENT = Buffer.from('DSS upload payload');
const CHECKSUM = createHash('sha256').update(CONTENT).digest('hex');
const SESSION: MediaUploadSession = {
  id: 'session-1',
  ownerId: 'owner-1',
  policyKey: 'attachment',
  status: MediaUploadStatus.INITIATED,
  storageProvider: MediaStorageProvider.LOCAL,
  bucket: 'media',
  temporaryKey: 'temporary/owner-1/upload-1',
  originalFilename: 'readme.txt',
  declaredMimeType: 'text/plain',
  declaredSize: CONTENT.length,
  checksum: CHECKSUM,
  metadata: null,
  expiresAt: new Date('2026-07-18T12:15:00.000Z'),
  completedAt: null,
  createdAt: new Date('2026-07-18T12:00:00.000Z'),
  updatedAt: new Date('2026-07-18T12:00:00.000Z'),
};

describe('MediaBinaryUploadService', () => {
  const sessions = {
    findOwned: jest.fn(),
    claimUpload: jest.fn(),
    updateStatus: jest.fn(),
  };
  const mimeInspection = { inspect: jest.fn() };
  const storage = { saveObject: jest.fn(), deleteObject: jest.fn() };
  const queueAdd = jest.fn();
  const queueRemove = jest.fn();
  const queues = {
    mediaProcessing: { add: queueAdd, remove: queueRemove },
  };
  const media = { create: jest.fn(), update: jest.fn() };
  const service = new MediaBinaryUploadService(
    sessions as unknown as MediaUploadSessionService,
    new MediaUploadPolicyService(),
    mimeInspection as unknown as MediaMimeInspectionService,
    storage as unknown as StorageService,
    queues as unknown as QueueRegistryService,
    media as unknown as MediaRepository,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    sessions.findOwned.mockResolvedValue(SESSION);
    sessions.claimUpload.mockResolvedValue(undefined);
    sessions.updateStatus.mockImplementation(
      (_id: string, status: MediaUploadStatus) =>
        Promise.resolve({ ...SESSION, status }),
    );
    mimeInspection.inspect.mockReturnValue('text/plain');
    storage.saveObject.mockResolvedValue({
      path: SESSION.temporaryKey,
      url: `/uploads/${SESSION.temporaryKey}`,
    });
    storage.deleteObject.mockResolvedValue(undefined);
    queueAdd.mockResolvedValue({ id: SESSION.id });
    queueRemove.mockResolvedValue(1);
    media.create.mockResolvedValue(undefined);
    media.update.mockResolvedValue(undefined);
  });

  it('stores inspected content and queues a typed processing job', async () => {
    await expect(
      service.accept(
        'owner-1',
        SESSION.id,
        {
          buffer: CONTENT,
          size: CONTENT.length,
          mimetype: 'application/octet-stream',
          originalname: SESSION.originalFilename,
        },
        new Date('2026-07-18T12:05:00.000Z'),
      ),
    ).resolves.toMatchObject({ status: MediaUploadStatus.COMPLETED });

    expect(storage.saveObject).toHaveBeenCalledWith(
      {
        storageProvider: SESSION.storageProvider,
        bucket: SESSION.bucket,
        storageKey: SESSION.temporaryKey,
      },
      CONTENT,
      'text/plain',
    );
    expect(queueAdd).toHaveBeenCalledWith(
      'process-media-upload.v1',
      expect.objectContaining({
        uploadSessionId: SESSION.id,
        mimeType: 'text/plain',
        checksum: CHECKSUM,
        scanRequired: true,
      }),
      expect.objectContaining({ jobId: SESSION.id, attempts: 3 }),
    );
    expect(media.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: 'owner-1',
        status: 'PROCESSING',
        kind: 'DOCUMENT',
        mimeType: 'text/plain',
      }),
    );
  });

  it('keeps an attached image as a document with a separate preview', async () => {
    sessions.findOwned.mockResolvedValue({
      ...SESSION,
      originalFilename: 'photo.jpg',
      declaredMimeType: 'image/jpeg',
    });
    mimeInspection.inspect.mockReturnValue('image/jpeg');

    await service.accept(
      'owner-1',
      SESSION.id,
      {
        buffer: CONTENT,
        size: CONTENT.length,
        mimetype: 'image/jpeg',
        originalname: 'photo.jpg',
      },
      new Date('2026-07-18T12:05:00.000Z'),
    );

    expect(queueAdd).toHaveBeenCalledWith(
      'process-media-upload.v1',
      expect.objectContaining({
        processingKind: 'PASSTHROUGH',
        destinationKey: expect.stringMatching(/original.jpg$/) as string,
        variants: [expect.objectContaining({ name: 'content-640' })],
      }),
      expect.anything(),
    );
    expect(media.create).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'DOCUMENT', mimeType: 'image/jpeg' }),
    );
  });

  it('rejects a payload whose actual size differs from the declaration', async () => {
    await expect(
      service.accept(
        'owner-1',
        SESSION.id,
        {
          buffer: CONTENT,
          size: CONTENT.length - 1,
          mimetype: 'text/plain',
          originalname: SESSION.originalFilename,
        },
        new Date('2026-07-18T12:05:00.000Z'),
      ),
    ).rejects.toThrow(BadRequestException);

    expect(sessions.claimUpload).not.toHaveBeenCalled();
    expect(storage.saveObject).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it('deletes temporary content and marks the session failed if queueing fails', async () => {
    queueAdd.mockRejectedValue(new Error('Redis unavailable'));

    await expect(
      service.accept(
        'owner-1',
        SESSION.id,
        {
          buffer: CONTENT,
          size: CONTENT.length,
          mimetype: 'text/plain',
          originalname: SESSION.originalFilename,
        },
        new Date('2026-07-18T12:05:00.000Z'),
      ),
    ).rejects.toThrow('Redis unavailable');

    expect(storage.deleteObject).toHaveBeenCalledWith({
      storageProvider: SESSION.storageProvider,
      bucket: SESSION.bucket,
      storageKey: SESSION.temporaryKey,
    });
    expect(sessions.updateStatus).toHaveBeenLastCalledWith(
      SESSION.id,
      MediaUploadStatus.FAILED,
    );
    expect(media.update).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ status: 'FAILED' }),
    );
  });

  it('leaves the winning intake untouched when its own claim conflicts', async () => {
    const conflict = new ConflictException('Synthetic competing claim');
    sessions.claimUpload.mockRejectedValue(conflict);

    await expect(
      service.accept(
        'owner-1',
        SESSION.id,
        {
          buffer: CONTENT,
          size: CONTENT.length,
          mimetype: 'text/plain',
          originalname: SESSION.originalFilename,
        },
        new Date('2026-07-18T12:05:00.000Z'),
      ),
    ).rejects.toBe(conflict);

    expect(storage.saveObject).not.toHaveBeenCalled();
    expect(storage.deleteObject).not.toHaveBeenCalled();
    expect(queueAdd).not.toHaveBeenCalled();
    expect(queueRemove).not.toHaveBeenCalled();
    expect(media.create).not.toHaveBeenCalled();
    expect(media.update).not.toHaveBeenCalled();
    expect(sessions.updateStatus).not.toHaveBeenCalled();
  });

  it('removes the queued job if final session persistence fails', async () => {
    sessions.updateStatus
      .mockRejectedValueOnce(new Error('Database unavailable'))
      .mockResolvedValueOnce({
        ...SESSION,
        status: MediaUploadStatus.FAILED,
      });

    await expect(
      service.accept(
        'owner-1',
        SESSION.id,
        {
          buffer: CONTENT,
          size: CONTENT.length,
          mimetype: 'text/plain',
          originalname: SESSION.originalFilename,
        },
        new Date('2026-07-18T12:05:00.000Z'),
      ),
    ).rejects.toThrow('Database unavailable');

    expect(queueRemove).toHaveBeenCalledWith(SESSION.id);
    expect(storage.deleteObject).toHaveBeenCalledWith({
      storageProvider: SESSION.storageProvider,
      bucket: SESSION.bucket,
      storageKey: SESSION.temporaryKey,
    });
  });
});
