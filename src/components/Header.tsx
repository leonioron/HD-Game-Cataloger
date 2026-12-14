import React from 'react';
import { HardDrive } from 'lucide-react';

export const Header: React.FC = () => {
  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 text-white sticky top-0 z-30 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
              <HardDrive className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                  HD Game Cataloger
                  <span className="text-indigo-400 font-mono text-xs px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 rounded-md">v1.2.0</span>
                </h1>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Listador automático de jogos de PS5, PS4, PS3 e Switch em pastas do HD externo
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};


