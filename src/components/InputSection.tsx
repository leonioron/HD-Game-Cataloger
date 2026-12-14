import React, { useState, useRef } from 'react';
import { FolderUp, Upload, CheckCircle2, AlertCircle, FolderOpen, FileText, Loader2 } from 'lucide-react';
import { isDlcFolder, isUpdateFolder } from '../utils/gameParser';

interface InputSectionProps {
  onProcessPaths: (inputs: Array<{ path: string; size?: number }>) => Promise<void> | void;
  isLoading?: boolean;
}

interface ReadProgress {
  active: boolean;
  percent: number;
  filesRead: number;
  foldersRead: number;
  currentFolder: string;
  stage: string;
}

type FileEntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  createReader?: () => {
    readEntries: (success: (entries: FileEntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
};

type DirectoryHandleLike = {
  kind: 'directory';
  name: string;
  entries: () => AsyncIterableIterator<[string, HandleLike]>;
};

type FileHandleLike = {
  kind: 'file';
  name: string;
};

type HandleLike = DirectoryHandleLike | FileHandleLike;

const IGNORED_DIR_NAMES = new Set([
  '$recycle.bin',
  'system volume information',
  'screenshots',
  'capturas de tela',
  'system32',
  'recycler',
]);

const waitFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

const waitMs = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function isCrossOriginIframe(): boolean {
  try {
    if (window.self === window.top) return false;
    // Accessing top.location.href throws SecurityError if cross-origin
    return !window.top?.location?.href;
  } catch {
    return true;
  }
}

function addFolderAncestors(path: string, folderSet: Set<string>) {
  const normalized = path.replace(/\\/g, '/');
  const parts = normalized.split('/').filter(Boolean);
  let current = '';
  for (let i = 0; i < parts.length - 1; i++) {
    current = current ? `${current}/${parts[i]}` : parts[i];
    folderSet.add(current);
  }
}

function isHiddenOrIgnoredDir(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith('.') || IGNORED_DIR_NAMES.has(lower);
}

function isPackageOrArchiveFilename(name: string): boolean {
  return /\.(?:pkg|nsp|xci|nsz|xcz|zip|rar|7z|exfat|r\d{2}|z\d{2})$/i.test(name) ||
    /\.(?:zip|rar|7z)\.\d{3}$/i.test(name);
}

export const InputSection: React.FC<InputSectionProps> = ({ onProcessPaths, isLoading }) => {
  const [dragActive, setDragActive] = useState(false);
  const [lastSummary, setLastSummary] = useState<{ files: number; folders: number } | null>(null);
  const [progress, setProgress] = useState<ReadProgress>({
    active: false,
    percent: 0,
    filesRead: 0,
    foldersRead: 0,
    currentFolder: '',
    stage: '',
  });

  const folderInputRef = useRef<HTMLInputElement>(null);
  const inCrossOriginIframe = isCrossOriginIframe();
  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  // Finalize collected paths: update progress to 96% -> parse -> 100%
  const finalizeCollectedItems = async (
    items: Array<{ path: string; size?: number }>,
    foldersRead: number
  ) => {
    setProgress({
      active: true,
      percent: 96,
      filesRead: items.length,
      foldersRead,
      currentFolder: '',
      stage: 'Organizando e agrupando jogos...',
    });

    await waitFrame();
    await onProcessPaths(items);

    setProgress({
      active: true,
      percent: 100,
      filesRead: items.length,
      foldersRead,
      currentFolder: '',
      stage: 'Leitura concluída!',
    });

    await waitMs(350);
    setProgress(prev => ({ ...prev, active: false }));
    setLastSummary({ files: items.length, folders: foldersRead });
  };

  // FAST PATH 1: Native File System Access API (no browser upload confirmation dialog, live 0-100% progress!)
  const scanDirectoryHandle = async (rootHandle: DirectoryHandleLike) => {
    setLastSummary(null);
    setProgress({
      active: true,
      percent: 1,
      filesRead: 0,
      foldersRead: 1,
      currentFolder: rootHandle.name,
      stage: 'Lendo pastas e arquivos...',
    });
    await waitFrame();

    const collected: Array<{ path: string; size?: number }> = [];
    let foldersRead = 0;
    let completedWeight = 0;
    let lastUiTick = performance.now();

    const pushProgress = async (currentFolder: string, force = false) => {
      const now = performance.now();
      if (!force && now - lastUiTick < 50) return;
      lastUiTick = now;

      const percent = Math.min(95, Math.max(1, Math.round(completedWeight * 95)));
      setProgress({
        active: true,
        percent,
        filesRead: collected.length,
        foldersRead,
        currentFolder,
        stage: 'Lendo pastas e arquivos...',
      });
      await waitFrame();
    };

    const walkHandle = async (
      dirHandle: DirectoryHandleLike,
      currentPath: string,
      weight: number
    ): Promise<void> => {
      foldersRead++;
      await pushProgress(currentPath);

      const directFiles: string[] = [];
      const directDirs: DirectoryHandleLike[] = [];

      try {
        for await (const [name, handle] of dirHandle.entries()) {
          if (handle.kind === 'file') {
            if (!name.startsWith('.')) {
              directFiles.push(name);
            }
          } else if (handle.kind === 'directory') {
            if (!isHiddenOrIgnoredDir(name)) {
              directDirs.push(handle);
            }
          }
        }
      } catch {
        // Ignore unreadable system subfolders
        completedWeight += weight;
        return;
      }

      // Record all direct files (name-only: zero slow disk stat calls!)
      for (const fileName of directFiles) {
        collected.push({ path: `${currentPath}/${fileName}` });
      }

      // Detect PS5 / PS3 folder-format game markers right here to avoid crawling 30,000+ internal asset files!
      const hasEboot = directFiles.some(f => f.toLowerCase() === 'eboot.bin');
      const hasPs3Disc = directFiles.some(f => f.toLowerCase() === 'ps3_disc.sfb');
      const sceSysDir = directDirs.find(d => d.name.toLowerCase() === 'sce_sys');
      const hasSceModule = directDirs.some(d => d.name.toLowerCase() === 'sce_module');
      const hasPs3Game = directDirs.some(d => d.name.toLowerCase() === 'ps3_game');

      if (hasEboot || sceSysDir || hasSceModule || hasPs3Game || hasPs3Disc) {
        // Quick peek inside sce_sys for param.json so PS5 detection is exact
        if (sceSysDir) {
          let foundParamJson = false;
          try {
            for await (const [name] of sceSysDir.entries()) {
              if (name.toLowerCase() === 'param.json') {
                collected.push({ path: `${currentPath}/${sceSysDir.name}/param.json` });
                foundParamJson = true;
                break;
              }
            }
          } catch {
            // ignore
          }
          if (!foundParamJson) {
            collected.push({ path: `${currentPath}/${sceSysDir.name}/param.sfo` });
          }
        }

        if (hasPs3Game) {
          collected.push({ path: `${currentPath}/PS3_GAME/PARAM.SFO` });
        }

        // Still scan dedicated Update / DLC subfolders if present alongside the dump
        const auxDirs = directDirs.filter(d => isUpdateFolder(d.name) || isDlcFolder(d.name));
        if (auxDirs.length > 0) {
          const childWeight = weight / auxDirs.length;
          for (const sub of auxDirs) {
            await walkHandle(sub, `${currentPath}/${sub.name}`, childWeight);
          }
        } else {
          completedWeight += weight;
        }
        await pushProgress(currentPath);
        return;
      }

      // Fast shallow scan for dedicated DLC folders (supports both .pkg DLCs and folder-format DLCs)
      if (isDlcFolder(dirHandle.name)) {
        if (directDirs.length === 0) {
          completedWeight += weight;
          await pushProgress(currentPath);
          return;
        }

        const childWeight = weight / directDirs.length;
        for (const subDir of directDirs) {
          foldersRead++;
          const subPath = `${currentPath}/${subDir.name}`;
          await pushProgress(subPath);

          const subPkgFiles: string[] = [];
          try {
            for await (const [childName, childHandle] of subDir.entries()) {
              if (childHandle.kind === 'file' && !childName.startsWith('.') && isPackageOrArchiveFilename(childName)) {
                subPkgFiles.push(childName);
              }
            }
          } catch {
            // ignore unreadable subfolder
          }

          if (subPkgFiles.length > 0) {
            for (const pkgName of subPkgFiles) {
              collected.push({ path: `${subPath}/${pkgName}` });
            }
          } else {
            // Folder-format DLC: register 1 marker entry so it counts as 1 DLC without crawling internal assets
            collected.push({ path: `${subPath}/dlc_folder.bin` });
          }

          completedWeight += childWeight;
          await pushProgress(subPath);
        }
        return;
      }

      if (directDirs.length === 0) {
        completedWeight += weight;
        await pushProgress(currentPath);
        return;
      }

      // Distribute weight proportionally across immediate child folders
      const childWeight = weight / directDirs.length;
      for (const subDir of directDirs) {
        await walkHandle(subDir, `${currentPath}/${subDir.name}`, childWeight);
      }
    };

    await walkHandle(rootHandle, rootHandle.name, 1);
    await pushProgress(rootHandle.name, true);
    await finalizeCollectedItems(collected, foldersRead);
  };

  // FAST PATH 2: Drag & Drop directory traversal (works even in iframes, zero browser upload dialog!)
  const scanDroppedEntries = async (rootEntries: FileEntryLike[]) => {
    setLastSummary(null);
    setProgress({
      active: true,
      percent: 1,
      filesRead: 0,
      foldersRead: 0,
      currentFolder: rootEntries[0]?.name || '',
      stage: 'Lendo pastas e arquivos...',
    });
    await waitFrame();

    const collected: Array<{ path: string; size?: number }> = [];
    let foldersRead = 0;
    let completedWeight = 0;
    let lastUiTick = performance.now();

    const pushProgress = async (currentFolder: string, force = false) => {
      const now = performance.now();
      if (!force && now - lastUiTick < 50) return;
      lastUiTick = now;

      const percent = Math.min(95, Math.max(1, Math.round(completedWeight * 95)));
      setProgress({
        active: true,
        percent,
        filesRead: collected.length,
        foldersRead,
        currentFolder,
        stage: 'Lendo pastas e arquivos...',
      });
      await waitFrame();
    };

    const readAllEntries = async (dirEntry: FileEntryLike): Promise<FileEntryLike[]> => {
      if (!dirEntry.createReader) return [];
      const reader = dirEntry.createReader();
      const all: FileEntryLike[] = [];

      const readBatch = (): Promise<FileEntryLike[]> =>
        new Promise((resolve) => {
          reader.readEntries(
            (batch) => resolve(batch),
            () => resolve([])
          );
        });

      let batch = await readBatch();
      while (batch.length > 0) {
        all.push(...batch);
        batch = await readBatch();
      }
      return all;
    };

    const walkEntry = async (
      entry: FileEntryLike,
      parentPath: string,
      weight: number
    ): Promise<void> => {
      const currentPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;

      if (entry.isFile) {
        if (!entry.name.startsWith('.')) {
          collected.push({ path: currentPath });
        }
        completedWeight += weight;
        await pushProgress(parentPath || entry.name);
        return;
      }

      if (!entry.isDirectory || isHiddenOrIgnoredDir(entry.name)) {
        completedWeight += weight;
        return;
      }

      foldersRead++;
      await pushProgress(currentPath);

      const children = await readAllEntries(entry);
      const directFiles = children.filter(c => c.isFile && !c.name.startsWith('.'));
      const directDirs = children.filter(c => c.isDirectory && !isHiddenOrIgnoredDir(c.name));

      for (const f of directFiles) {
        collected.push({ path: `${currentPath}/${f.name}` });
      }

      // Smart shortcut for PS5 / PS3 folder-format games
      const hasEboot = directFiles.some(f => f.name.toLowerCase() === 'eboot.bin');
      const hasPs3Disc = directFiles.some(f => f.name.toLowerCase() === 'ps3_disc.sfb');
      const sceSysDir = directDirs.find(d => d.name.toLowerCase() === 'sce_sys');
      const hasSceModule = directDirs.some(d => d.name.toLowerCase() === 'sce_module');
      const hasPs3Game = directDirs.some(d => d.name.toLowerCase() === 'ps3_game');

      if (hasEboot || sceSysDir || hasSceModule || hasPs3Game || hasPs3Disc) {
        if (sceSysDir) {
          const sysChildren = await readAllEntries(sceSysDir);
          const hasParamJson = sysChildren.some(c => c.isFile && c.name.toLowerCase() === 'param.json');
          collected.push({
            path: `${currentPath}/${sceSysDir.name}/${hasParamJson ? 'param.json' : 'param.sfo'}`,
          });
        }

        if (hasPs3Game) {
          collected.push({ path: `${currentPath}/PS3_GAME/PARAM.SFO` });
        }

        const auxDirs = directDirs.filter(d => isUpdateFolder(d.name) || isDlcFolder(d.name));
        if (auxDirs.length > 0) {
          const childWeight = weight / auxDirs.length;
          for (const sub of auxDirs) {
            await walkEntry(sub, currentPath, childWeight);
          }
        } else {
          completedWeight += weight;
        }
        await pushProgress(currentPath);
        return;
      }

      // Fast shallow scan for dedicated DLC folders (supports both .pkg DLCs and folder-format DLCs)
      if (isDlcFolder(entry.name)) {
        if (directDirs.length === 0) {
          completedWeight += weight;
          await pushProgress(currentPath);
          return;
        }

        const childWeight = weight / directDirs.length;
        for (const subDir of directDirs) {
          foldersRead++;
          const subPath = `${currentPath}/${subDir.name}`;
          await pushProgress(subPath);

          const subChildren = await readAllEntries(subDir);
          const subPkgFiles = subChildren.filter(
            c => c.isFile && !c.name.startsWith('.') && isPackageOrArchiveFilename(c.name)
          );

          if (subPkgFiles.length > 0) {
            for (const pkg of subPkgFiles) {
              collected.push({ path: `${subPath}/${pkg.name}` });
            }
          } else {
            // Folder-format DLC: register 1 marker entry so it counts as 1 DLC without crawling internal assets
            collected.push({ path: `${subPath}/dlc_folder.bin` });
          }

          completedWeight += childWeight;
          await pushProgress(subPath);
        }
        return;
      }

      if (directDirs.length === 0) {
        completedWeight += weight;
        await pushProgress(currentPath);
        return;
      }

      const childWeight = weight / directDirs.length;
      for (const subDir of directDirs) {
        await walkEntry(subDir, currentPath, childWeight);
      }
    };

    const rootWeight = 1 / rootEntries.length;
    for (const entry of rootEntries) {
      await walkEntry(entry, '', rootWeight);
    }

    await pushProgress('', true);

    if (collected.length > 0) {
      await finalizeCollectedItems(collected, foldersRead);
    } else {
      setProgress(prev => ({ ...prev, active: false }));
    }
  };

  // FALLBACK PATH: <input type="file" webkitdirectory> (for browsers without showDirectoryPicker or cross-origin iframes)
  const processFileListFallback = async (files: FileList) => {
    const total = files.length;
    if (total === 0) return;

    const items: Array<{ path: string; size?: number }> = new Array(total);
    const seenFolders = new Set<string>();

    setLastSummary(null);
    setProgress({
      active: true,
      percent: 0,
      filesRead: 0,
      foldersRead: 0,
      currentFolder: '',
      stage: 'Processando pastas e arquivos...',
    });

    await waitFrame();

    const chunkSize = Math.max(50, Math.min(1000, Math.ceil(total / 25)));
    for (let start = 0; start < total; start += chunkSize) {
      const end = Math.min(start + chunkSize, total);
      let lastDir = '';
      for (let i = start; i < end; i++) {
        const file = files[i];
        const path = file.webkitRelativePath || file.name;
        items[i] = { path, size: file.size };
        addFolderAncestors(path, seenFolders);
        const slashIdx = path.lastIndexOf('/');
        if (slashIdx > 0) lastDir = path.slice(0, slashIdx);
      }

      setProgress({
        active: true,
        percent: Math.min(92, Math.round((end / total) * 92)),
        filesRead: end,
        foldersRead: seenFolders.size,
        currentFolder: lastDir,
        stage: 'Processando pastas e arquivos...',
      });
      await waitFrame();
    }

    await finalizeCollectedItems(items, seenFolders.size);
  };

  // Main button click: prefer showDirectoryPicker() to avoid Chrome's upload confirmation freeze!
  const handlePickFolderClick = async () => {
    if (supportsDirectoryPicker && !inCrossOriginIframe) {
      try {
        const picker = (window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
        }).showDirectoryPicker;
        const dirHandle = await picker({ mode: 'read' });
        await scanDirectoryHandle(dirHandle);
        return;
      } catch (err: unknown) {
        const errorName = (err as { name?: string })?.name;
        // User clicked Cancel in native picker
        if (errorName === 'AbortError') return;
        // Fallback to classic input if blocked by iframe/browser policy
      }
    }

    folderInputRef.current?.click();
  };

  // Handle classic HTML Folder Picker fallback
  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    await processFileListFallback(files);
    e.target.value = '';
  };

  // Handle Drag & Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const dataTransferItems = e.dataTransfer.items;
    if (dataTransferItems && dataTransferItems.length > 0) {
      const rootEntries: FileEntryLike[] = [];
      for (let i = 0; i < dataTransferItems.length; i++) {
        const item = dataTransferItems[i] as DataTransferItem & {
          webkitGetAsEntry?: () => FileEntryLike | null;
        };
        const entry = item.webkitGetAsEntry?.();
        if (entry) rootEntries.push(entry);
      }

      if (rootEntries.length > 0) {
        await scanDroppedEntries(rootEntries);
        return;
      }
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFileListFallback(e.dataTransfer.files);
    }
  };

  const busy = progress.active || !!isLoading;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden mb-6">
      <div className="p-6">
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 sm:p-10 text-center transition-all ${
            dragActive
              ? 'border-indigo-500 bg-indigo-500/10'
              : 'border-slate-700/70 hover:border-indigo-500/50 bg-slate-950/40'
          }`}
        >
          {/* Hidden Fallback Input for Webkit Directory */}
          <input
            type="file"
            ref={folderInputRef}
            onChange={handleFolderSelect}
            {...({ webkitdirectory: '', directory: '' } as any)}
            multiple
            className="hidden"
          />

          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <FolderUp className="w-8 h-8" />
          </div>

          <h3 className="text-lg font-semibold text-white mb-2">
            Selecione ou arraste a pasta do seu HD Externo
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto mb-6">
            Leitura direta de pastas e arquivos no navegador (PS5, PS4, PS3 e Switch).
          </p>

          <button
            onClick={handlePickFolderClick}
            disabled={busy}
            className="px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 mx-auto cursor-pointer active:scale-95"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{busy ? 'Lendo pasta...' : 'Escolher Pasta do HD'}</span>
          </button>

          <div className="mt-4 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-500">
            <div className="flex items-center justify-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>100% local: nenhum arquivo é enviado para a internet.</span>
            </div>
            {inCrossOriginIframe && (
              <span className="text-[11px] text-slate-400">
                Dica: arraste a pasta diretamente para esta área para acompanhar o progresso em tempo real sem a janela de confirmação do navegador.
              </span>
            )}
          </div>
        </div>

        {/* Visual Progress Bar during live directory reading */}
        {progress.active && (
          <div className="mt-4 p-4 bg-slate-950 border border-indigo-500/30 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-indigo-200 min-w-0">
                <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                <span className="truncate">{progress.stage}</span>
              </div>
              <span className="text-sm font-bold font-mono text-indigo-300 shrink-0">
                {progress.percent}%
              </span>
            </div>

            {/* Progress Track */}
            <div
              className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all duration-150 ease-out"
                style={{ width: `${progress.percent}%` }}
              />
            </div>

            {/* Live Folder Path + Counters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>
                    <strong className="text-slate-200">{progress.foldersRead.toLocaleString('pt-BR')}</strong>{' '}
                    {progress.foldersRead === 1 ? 'pasta' : 'pastas'}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>
                    <strong className="text-slate-200">{progress.filesRead.toLocaleString('pt-BR')}</strong>{' '}
                    {progress.filesRead === 1 ? 'arquivo' : 'arquivos'}
                  </span>
                </span>
              </div>
              {progress.currentFolder && (
                <span className="text-[11px] text-slate-500 truncate max-w-xs sm:max-w-sm" title={progress.currentFolder}>
                  {progress.currentFolder}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Completion summary when finished */}
        {!progress.active && lastSummary !== null && (
          <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-xl text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Leitura concluída: <strong>{lastSummary.folders.toLocaleString('pt-BR')}</strong>{' '}
                {lastSummary.folders === 1 ? 'pasta' : 'pastas'} e{' '}
                <strong>{lastSummary.files.toLocaleString('pt-BR')}</strong>{' '}
                {lastSummary.files === 1 ? 'arquivo lido' : 'arquivos lidos'} (100%).
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
