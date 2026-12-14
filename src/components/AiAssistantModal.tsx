import React, { useState } from 'react';
import { X, Sparkles, Loader2, Copy, Check } from 'lucide-react';
import { GameGroup } from '../types';

interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  games: GameGroup[];
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  isOpen,
  onClose,
  games,
}) => {
  const [promptType, setPromptType] = useState<'summary' | 'clean'>('summary');
  const [loading, setLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleRunAi = async () => {
    setLoading(true);
    setError(null);
    setAiResult(null);

    try {
      const response = await fetch('/api/ai/organize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawFiles: games.map(g => ({
            jogo: g.title,
            updateAtual: g.latestVersion || 'Nenhum',
            dlcsContagem: g.dlcFiles.length,
            temJogoBase: g.hasBaseGame,
            arquivos: [...g.baseFiles, ...g.updateFiles, ...g.dlcFiles].map(f => f.filename),
          })),
          promptType,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao comunicar com a IA');
      }

      setAiResult(data.result);
    } catch (err: any) {
      setError(err.message || 'Falha ao processar análise da IA.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!aiResult) return;
    await navigator.clipboard.writeText(aiResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative">
        
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 rounded-xl">
            <Sparkles className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Análise Inteligente com IA Gemini</h3>
            <p className="text-xs text-slate-400">Gere diagnósticos, dicas de organização e resumos para sua coleção de HD</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setPromptType('summary')}
              className={`flex-1 p-3 text-xs font-semibold rounded-xl border transition-all ${
                promptType === 'summary'
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              📊 Relatório Diagnóstico da Coleção
            </button>

            <button
              onClick={() => setPromptType('clean')}
              className={`flex-1 p-3 text-xs font-semibold rounded-xl border transition-all ${
                promptType === 'clean'
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              🧹 Limpeza e Padronização de Nomes
            </button>
          </div>

          <button
            onClick={handleRunAi}
            disabled={loading || games.length === 0}
            className="w-full py-3 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Analisando coleção de jogos com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Gerar Análise com IA</span>
              </>
            )}
          </button>

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl text-xs">
              {error}
            </div>
          )}

          {aiResult && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Resultado da IA:</span>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado!' : 'Copiar Resultado'}</span>
                </button>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-slate-200 max-h-60 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                {aiResult}
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
