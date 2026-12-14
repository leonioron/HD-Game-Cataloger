import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { InputSection } from './components/InputSection';
import { SummaryOutputView } from './components/SummaryOutputView';
import { StatsDashboard } from './components/StatsDashboard';
import { parseGamePaths } from './utils/gameParser';
import { ScanResult } from './types';
import { SAMPLE_DIRECTORY_LIST } from './data/sampleData';

export default function App() {
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Auto load sample data initially
  useEffect(() => {
    const initialResult = parseGamePaths(SAMPLE_DIRECTORY_LIST);
    setScanResult(initialResult);
  }, []);

  const handleProcessPaths = (inputs: Array<{ path: string; size?: number }>): Promise<void> => {
    setIsLoading(true);
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        const result = parseGamePaths(inputs);
        setScanResult(result);
        setIsLoading(false);
        resolve();
      });
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500 selection:text-white flex flex-col">
      {/* Top Header */}
      <Header />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Input Control (Folder Picker + Progress Bar) */}
        <InputSection onProcessPaths={handleProcessPaths} isLoading={isLoading} />

        {/* Scan Results */}
        {scanResult && scanResult.games.length > 0 && (
          <div className="space-y-6 animate-fade-in">
            {/* Single Stats Counter Card */}
            <StatsDashboard scanResult={scanResult} />

            {/* Formatted Text Output & Copy Action */}
            <SummaryOutputView
              games={scanResult.games}
              totalFiles={scanResult.totalFiles}
            />
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-5 text-center text-xs text-slate-500 bg-slate-950">
        <p className="flex items-center justify-center gap-2">
          <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
          <span>HD Game Cataloger v1.2.0 • PS5, PS4, PS3 e Switch</span>
        </p>
      </footer>
    </div>
  );
}
