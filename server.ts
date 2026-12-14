import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// AI Assisted Catalog Cleanup / Summary Endpoint using Gemini API
app.post('/api/ai/organize', async (req, res) => {
  try {
    const { rawFiles, promptType } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(400).json({ error: 'Chave de API Gemini não configurada no servidor.' });
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const promptText = promptType === 'summary'
      ? `Abaixo está uma lista de jogos e arquivos extraídos de um HD externo. Faça uma análise amigável em português explicando quantos jogos únicos foram encontrados, quais jogos possuem mais DLCs ou updates, e dê dicas de organização.\n\nLista de Arquivos:\n${JSON.stringify(rawFiles, null, 2)}`
      : `Você é um especialista em jogos de videogame e roms. Analise esta lista de nomes de arquivos/caminhos brutos de jogos de HD externo e retorne em formato JSON quais são os nomes oficiais limpos dos jogos, versões de updates e DLCs identificadas.\n\nLista de Arquivos:\n${JSON.stringify(rawFiles, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: promptText,
    });

    res.json({ result: response.text });
  } catch (error: any) {
    console.error('Erro na API Gemini:', error);
    res.status(500).json({ error: error.message || 'Falha ao processar requisição de IA.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando na porta ${PORT}`);
  });
}

startServer();
