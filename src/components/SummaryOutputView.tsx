import React, { useState, useMemo } from 'react';
import { Copy, Check, ListOrdered, FolderKanban, Tag } from 'lucide-react';
import { GameGroup } from '../types';
import { generateSimpleFormattedList } from '../utils/gameParser';

interface SummaryOutputViewProps {
  games: GameGroup[];
  totalFiles: number;
}

export const SummaryOutputView: React.FC<SummaryOutputViewProps> = ({
  games,
  totalFiles,
}) => {
  const [copied, setCopied] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedOrgFolder, setSelectedOrgFolder] = useState<string>('all');
  const [groupByOrgFolder, setGroupByOrgFolder] = useState<boolean>(false);
  const [showFormat, setShowFormat] = useState<boolean>(false);

  // Distinct detected platforms
  const platforms = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of games) {
      const p = g.platformGuess || 'Geral';
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => {
      const order = ['PS5', 'PS4', 'PlayStation (PS4/PS5)', 'Nintendo Switch', 'PS3'];
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a[0].localeCompare(b[0], 'pt-BR');
    });
  }, [games]);

  // Distinct detected organizational folders (e.g. Testados, Nao Testados)
  const orgFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of games) {
      if (g.organizationFolder) {
        counts.set(g.organizationFolder, (counts.get(g.organizationFolder) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [games]);

  // Keep selected filters valid when new scan data loads
  const activePlatform =
    selectedPlatform === 'all' || platforms.some(([p]) => p === selectedPlatform)
      ? selectedPlatform
      : 'all';

  const activeOrgFolder =
    selectedOrgFolder === 'all' || orgFolders.some(([f]) => f === selectedOrgFolder)
      ? selectedOrgFolder
      : 'all';

  const filteredGames = useMemo(() => {
    return games.filter(g => {
      if (activePlatform !== 'all' && (g.platformGuess || 'Geral') !== activePlatform) {
        return false;
      }
      if (activeOrgFolder !== 'all' && g.organizationFolder !== activeOrgFolder) {
        return false;
      }
      return true;
    });
  }, [games, activePlatform, activeOrgFolder]);

  const formattedText = useMemo(
    () =>
      generateSimpleFormattedList(filteredGames, {
        groupByOrgFolder: groupByOrgFolder && activeOrgFolder === 'all',
        showFormat,
      }),
    [filteredGames, groupByOrgFolder, activeOrgFolder, showFormat]
  );

  // Copy to clipboard
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  };

  if (games.length === 0) return null;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden mb-6 print:border-none print:shadow-none">
      {/* Top Action Toolbar */}
      <div className="p-4 sm:p-5 bg-slate-950/80 border-b border-slate-800 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 rounded-xl flex items-center justify-center shrink-0">
              <ListOrdered className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Lista Consolidada</span>
                <span className="px-2 py-0.5 text-xs bg-indigo-500/20 text-indigo-300 rounded-md border border-indigo-500/30 font-mono font-semibold">
                  {filteredGames.length} {filteredGames.length === 1 ? 'Jogo' : 'Jogos'}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Formatação limpa e padronizada pronta para cópia
              </p>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {orgFolders.length > 0 && activeOrgFolder === 'all' && (
              <button
                onClick={() => setGroupByOrgFolder(prev => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl transition-all border cursor-pointer ${
                  groupByOrgFolder
                    ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Agrupar por pasta</span>
              </button>
            )}

            <button
              onClick={() => setShowFormat(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl transition-all border cursor-pointer ${
                showFormat
                  ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Mostrar formato</span>
            </button>

            <button
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition-all border cursor-pointer ${
                copied
                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-900/30'
                  : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400/30 text-white shadow-lg shadow-indigo-900/20 active:scale-95'
              }`}
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copiado!' : 'Copiar Lista'}</span>
            </button>
          </div>
        </div>

        {/* Platform & Organizational Folder Filters */}
        {(platforms.length > 1 || orgFolders.length > 0) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
            {/* Platform Filter */}
            {platforms.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                  Plataforma:
                </span>
                <button
                  onClick={() => setSelectedPlatform('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    activePlatform === 'all'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  Todas ({games.length})
                </button>
                {platforms.map(([platform, count]) => (
                  <button
                    key={platform}
                    onClick={() => setSelectedPlatform(platform)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      activePlatform === platform
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {platform} ({count})
                  </button>
                ))}
              </div>
            )}

            {/* Organizational Folder Filter */}
            {orgFolders.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                  Pasta:
                </span>
                <button
                  onClick={() => setSelectedOrgFolder('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    activeOrgFolder === 'all'
                      ? 'bg-slate-700 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  Todas
                </button>
                {orgFolders.map(([folder, count]) => (
                  <button
                    key={folder}
                    onClick={() => setSelectedOrgFolder(folder)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      activeOrgFolder === folder
                        ? 'bg-slate-700 text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {folder} ({count})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Text Output Container */}
      <div className="p-5 sm:p-6">
        <div className="relative group">
          <pre className="w-full bg-slate-950 border border-slate-800 rounded-xl p-5 font-mono text-xs sm:text-sm text-indigo-300 overflow-x-auto whitespace-pre-wrap leading-relaxed selection:bg-indigo-500/30 selection:text-white">
            {formattedText}
          </pre>

          <button
            onClick={handleCopy}
            className="absolute top-3 right-3 opacity-90 group-hover:opacity-100 transition-opacity px-3 py-1.5 text-xs font-semibold bg-slate-900/90 hover:bg-indigo-600 border border-slate-700 text-white rounded-lg shadow-md flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado!' : 'Copiar'}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Mostrando {filteredGames.length} {filteredGames.length === 1 ? 'jogo' : 'jogos'} agrupados a partir de {totalFiles} arquivos.
          </span>
          <span className="text-slate-400">Clique em <strong>Copiar Lista</strong> para colar onde desejar.</span>
        </div>
      </div>
    </div>
  );
};
