import type { MediaStorageProvider } from '../enums/media-storage-provider.enum';

export type ReferencedDelivery = {
  storageProvider: MediaStorageProvider;
  bucket: string;
  storageKey: string;
  size: number;
  mimeType: string;
  checksum: string;
  /** The author's file name, for the original of a non-image file. */
  downloadName: string | null;
};
