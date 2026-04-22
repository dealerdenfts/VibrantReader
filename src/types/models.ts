export type VolumeId = string; // UUID v4

export interface LibraryItem {
  id: VolumeId;
  seriesId: string;
  type: 'manga' | 'comic' | 'webtoon' | 'ebook';
  title: string;
  volumeNumber: number | null;
  chapterNumber: number | null;
  author: string | null;
  year: number | null;
  sortOrder: number;
  tags: string[];
  coverThumb: Uint8Array | null; // WebP blob pour SQLite
  coverBlob: Blob | null; // Derived from coverThumb for UI rendering (URL.createObjectURL)
  filePath: string; // Relatif au FileSystemDirectoryHandle racine
  progressPage?: number;
  totalPages?: number;
}

export interface PageData {
  id: string;
  index: number;
  bitmap: ImageBitmap | null; // Null during async loading from ArchiveWorker
  width?: number;
  height?: number;
  isSpread: boolean; // Résultat du Smart Spread
}

export interface DatabaseService {
  getSeries(): Promise<any[]>;
  searchVolumes(tags: string[]): Promise<LibraryItem[]>;
  updateProgress(volumeId: VolumeId, pageIndex: number, totalPages?: number): Promise<void>;
}

export interface FileService {
  getRootHandle(requestIfPrompt?: boolean): Promise<FileSystemDirectoryHandle | null | 'needs_permission'>;
  requestRootHandle(): Promise<FileSystemDirectoryHandle>;
  getFileHandle(path: string): Promise<FileSystemFileHandle>;
}
