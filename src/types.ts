export type FileCategory = 'base' | 'update' | 'dlc' | 'extra';

export interface GameFile {
  id: string;
  originalPath: string;
  filename: string;
  extension: string;
  folderName: string;
  category: FileCategory;
  version?: string;
  dlcName?: string;
  sizeBytes?: number;
}

export type GameFormatType = 'folder' | 'exfat' | 'pkg' | 'archive' | 'switch' | 'other';

export interface GameGroup {
  id: string;
  title: string;
  folderPath: string;
  baseFiles: GameFile[];
  updateFiles: GameFile[];
  dlcFiles: GameFile[];
  dlcCount: number;
  extraFiles: GameFile[];
  latestVersion?: string;
  totalSizeBytes: number;
  hasBaseGame: boolean;
  platformGuess?: string;
  formatType?: GameFormatType;
  organizationFolder?: string;
}

export interface ScanResult {
  games: GameGroup[];
  totalFiles: number;
  totalSize: number;
  unclassifiedFilesCount: number;
  rawPathsProcessed: number;
  scanDate: string;
}

export interface ParserOptions {
  groupByFolder: boolean;
  ignoreNonGameFiles: boolean;
  detectVersionsInFilenames: boolean;
  customRegex?: string;
}

export type FilterCategory = 'all' | 'with-dlc' | 'with-update' | 'missing-base' | 'base-only';
export type SortOption = 'name-asc' | 'name-desc' | 'dlc-desc' | 'update-desc' | 'size-desc' | 'files-desc';
