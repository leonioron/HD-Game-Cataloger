import React from 'react';
import { Gamepad2 } from 'lucide-react';
import { ScanResult } from '../types';

interface StatsDashboardProps {
  scanResult: ScanResult;
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({ scanResult }) => {
  const { games } = scanResult;

  return (
    <div className="max-w-xs mb-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between hover:border-slate-700 transition-colors shadow-sm">
        <div className="flex items-center justify-between text-indigo-400 mb-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
            Total de Jogos
          </span>
          <Gamepad2 className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <span className="text-4xl font-extrabold text-white tracking-tight">
            {games.length}
          </span>
          <p className="text-xs font-mono text-slate-400 mt-1">
            {games.length === 1 ? '1 jogo encontrado' : `${games.length} jogos encontrados`}
          </p>
        </div>
      </div>
    </div>
  );
};
