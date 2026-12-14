import React, { useState, useMemo } from 'react';
import { Search, ChevronDown, ChevronUp, AlertTriangle, Layers, FileCode, CheckCircle, PackageCheck, Disc, ShieldAlert } from 'lucide-react';
import { GameGroup, FilterCategory, SortOption } from '../types';
import { formatFileSize } from '../utils/gameParser';

interface DetailedGameGridProps {
  games: GameGroup[];
}

export const DetailedGameGrid: React.FC<DetailedGameGridProps> = ({ games }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<FilterCategory>('all');
  const [sortOption, setSortOption] = useState<SortOption>('name-asc');
  const [expandedGames, setExpandedGames] = useState<Record<string, boolean>>({});

  // Toggle card expansion
  const toggleExpand = (id: string) => {
    setExpandedGames(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Expand all / collapse all
  const handleToggleExpandAll = (expand: boolean) => {
    const newState: Record<string, boolean> = {};
    games.forEach(g => {
      newState[g.id] = expand;
    });
    setExpandedGames(newState);
  };

  // Filter & Sort logic
  const filteredAndSortedGames = useMemo(() => {
    return games
      .filter(game => {
        // Search Filter
        const query = searchQuery.toLowerCase().trim();
        const matchesQuery =
          !query ||
          game.title.toLowerCase().includes(query) ||
          game.folderPath.toLowerCase().includes(query) ||
          game.baseFiles.some(f => f.filename.toLowerCase().includes(query)) ||
          game.dlcFiles.some(f => f.filename.toLowerCase().includes(query));

        if (!matchesQuery) return false;

        // Category Filter
        if (filterCategory === 'with-dlc') return game.dlcFiles.length > 0;
        if (filterCategory === 'with-update') return game.updateFiles.length > 0;
        if (filterCategory === 'missing-base') return !game.hasBaseGame;
        if (filterCategory === 'base-only') return game.hasBaseGame && game.dlcFiles.length === 0 && game.updateFiles.length === 0;

        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'name-asc') return a.title.localeCompare(b.title, 'pt-BR');
        if (sortOption === 'name-desc') return b.title.localeCompare(a.title, 'pt-BR');
        if (sortOption === 'dlc-desc') return b.dlcFiles.length - a.dlcFiles.length;
        if (sortOption === 'update-desc') return b.updateFiles.length - a.updateFiles.length;
        if (sortOption === 'size-desc') return b.totalSizeBytes - a.totalSizeBytes;
        if (sortOption === 'files-desc') {
          const countA = a.baseFiles.length + a.updateFiles.length + a.dlcFiles.length;
          const countB = b.baseFiles.length + b.updateFiles.length + b.dlcFiles.length;
          return countB - countA;
        }
        return 0;
      });
  }, [games, searchQuery, filterCategory, sortOption]);

  // Counts for filter pills
  const counts = useMemo(() => {
    return {
      all: games.length,
      withDlc: games.filter(g => g.dlcFiles.length > 0).length,
      withUpdate: games.filter(g => g.updateFiles.length > 0).length,
      missingBase: games.filter(g => !g.hasBaseGame).length,
      baseOnly: games.filter(g => g.hasBaseGame && g.dlcFiles.length === 0 && g.updateFiles.length === 0).length,
    };
  }, [games]);

  if (games.length === 0) return null;

  return (
    <div className="space-y-6">
      
      {/* Search and Filters Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
        
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Search Box */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar jogo ou arquivo..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-slate-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-300"
              >
                Limpar
              </button>
            )}
          </div>

          {/* Sort Selector & Expand controls */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
            
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 whitespace-nowrap">Ordenar por:</span>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="bg-slate-950 border border-slate-800 text-xs text-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="name-asc">Nome (A-Z)</option>
                <option value="name-desc">Nome (Z-A)</option>
                <option value="dlc-desc">Mais DLCs</option>
                <option value="update-desc">Mais Updates</option>
                <option value="size-desc">Maior Tamanho</option>
                <option value="files-desc">Mais Arquivos</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handleToggleExpandAll(true)}
                className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white bg-slate-950 border border-slate-800 rounded-lg cursor-pointer"
              >
                Expandir Todos
              </button>
              <button
                onClick={() => handleToggleExpandAll(false)}
                className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white bg-slate-950 border border-slate-800 rounded-lg cursor-pointer"
              >
                Recolher
              </button>
            </div>

          </div>

        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
              filterCategory === 'all'
                ? 'bg-indigo-600 text-white shadow'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Todos ({counts.all})
          </button>

          <button
            onClick={() => setFilterCategory('with-dlc')}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
              filterCategory === 'with-dlc'
                ? 'bg-purple-600 text-white shadow'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Com DLCs ({counts.withDlc})
          </button>

          <button
            onClick={() => setFilterCategory('with-update')}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
              filterCategory === 'with-update'
                ? 'bg-blue-600 text-white shadow'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Com Updates ({counts.withUpdate})
          </button>

          {counts.missingBase > 0 && (
            <button
              onClick={() => setFilterCategory('missing-base')}
              className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
                filterCategory === 'missing-base'
                  ? 'bg-rose-600 text-white shadow'
                  : 'bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/30'
              }`}
            >
              ⚠️ Sem Jogo Base ({counts.missingBase})
            </button>
          )}

          <button
            onClick={() => setFilterCategory('base-only')}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-all cursor-pointer ${
              filterCategory === 'base-only'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Apenas Jogo Base ({counts.baseOnly})
          </button>
        </div>

      </div>

      {/* Cards List */}
      <div className="grid grid-cols-1 gap-4">
        {filteredAndSortedGames.map((game, index) => {
          const isExpanded = !!expandedGames[game.id];
          const allGameFiles = [...game.baseFiles, ...game.updateFiles, ...game.dlcFiles, ...game.extraFiles];

          return (
            <div
              key={game.id}
              className={`bg-slate-900 border rounded-2xl overflow-hidden transition-all ${
                !game.hasBaseGame
                  ? 'border-rose-500/40 hover:border-rose-500/70'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              
              {/* Card Header */}
              <div
                onClick={() => toggleExpand(game.id)}
                className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 cursor-pointer hover:bg-slate-850 transition-colors"
              >
                
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-slate-300 shrink-0 text-sm">
                    {index + 1}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white group-hover:text-indigo-300">
                        {game.title}
                      </h3>

                      <span className="px-2 py-0.5 text-[11px] font-medium bg-slate-800 text-slate-300 border border-slate-700 rounded-md">
                        {game.platformGuess}
                      </span>

                      {!game.hasBaseGame && (
                        <span className="px-2 py-0.5 text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-md flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> Sem Jogo Base
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400 mt-1 font-mono truncate max-w-xl">
                      Pasta: {game.folderPath || game.title}
                    </p>
                  </div>
                </div>

                {/* Status Badges */}
                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
                  
                  {/* Latest Update Badge */}
                  <div className="px-2.5 py-1 bg-blue-500/10 border border-blue-500/20 text-blue-300 rounded-lg text-xs font-medium flex items-center gap-1.5">
                    <Disc className="w-3.5 h-3.5 text-blue-400" />
                    <span>
                      {game.latestVersion ? `Update ${game.latestVersion}` : 'Sem update'}
                    </span>
                  </div>

                  {/* DLC Badge */}
                  <div className="px-2.5 py-1 bg-purple-500/10 border border-purple-500/20 text-purple-300 rounded-lg text-xs font-medium flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-purple-400" />
                    <span>
                      {game.dlcFiles.length === 1 ? '1 DLC' : `${game.dlcFiles.length} DLCs`}
                    </span>
                  </div>

                  {/* Size & Files Count */}
                  {game.totalSizeBytes > 0 && (
                    <span className="text-xs text-slate-400 font-mono">
                      {formatFileSize(game.totalSizeBytes)}
                    </span>
                  )}

                  <button className="p-1 text-slate-400 hover:text-white rounded-lg bg-slate-800/80">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                </div>

              </div>

              {/* Collapsible File List Body */}
              {isExpanded && (
                <div className="border-t border-slate-800 bg-slate-950/80 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <span>Arquivos da Pasta ({allGameFiles.length}):</span>
                    <span>Classificação</span>
                  </div>

                  <div className="space-y-2">
                    {allGameFiles.map((file) => {
                      let badgeClass = 'bg-slate-800 text-slate-300 border-slate-700';
                      let badgeLabel = 'Outro';

                      if (file.category === 'base') {
                        badgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
                        badgeLabel = 'Jogo Base';
                      } else if (file.category === 'update') {
                        badgeClass = 'bg-blue-500/20 text-blue-300 border-blue-500/30';
                        badgeLabel = file.version ? `Update ${file.version}` : 'Update';
                      } else if (file.category === 'dlc') {
                        badgeClass = 'bg-purple-500/20 text-purple-300 border-purple-500/30';
                        badgeLabel = 'DLC';
                      }

                      return (
                        <div
                          key={file.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900 border border-slate-800/80 hover:border-slate-700 text-xs"
                        >
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileCode className="w-4 h-4 text-slate-500 shrink-0" />
                            <span className="font-mono text-slate-200 truncate">{file.filename}</span>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                            {file.sizeBytes ? (
                              <span className="text-[11px] text-slate-400 font-mono">
                                {formatFileSize(file.sizeBytes)}
                              </span>
                            ) : null}

                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeClass}`}>
                              {badgeLabel}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          );
        })}
      </div>

      {filteredAndSortedGames.length === 0 && (
        <div className="text-center py-12 bg-slate-900/50 border border-slate-800 rounded-2xl">
          <p className="text-slate-400 text-sm">Nenhum jogo encontrado para os filtros selecionados.</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setFilterCategory('all');
            }}
            className="mt-3 text-xs text-indigo-400 hover:underline cursor-pointer"
          >
            Limpar Filtros
          </button>
        </div>
      )}

    </div>
  );
};
