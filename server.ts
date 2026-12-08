import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Optional Gemini API proxy for "Explain this flag" on anomaly records.
  // If GEMINI_API_KEY is absent, responds gracefully with { available: false }
  // so the frontend renders its built-in deterministic engineering guidance.
  app.post('/api/explain-anomaly', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.json({
        available: false,
        reason: 'GEMINI_API_KEY not configured in environment.',
      });
    }

    const { flag, componentName, industry, stage, reportedCo2eKg, benchmarkRange } = req.body ?? {};
    if (!flag || !flag.title) {
      return res.status(400).json({ error: 'Missing anomaly flag details.' });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        'You are a Scope 3 carbon accounting verification specialist.',
        'Explain this automated anomaly flag in plain, non-accusatory language (2-3 sentences) and provide 3 concise next verification steps for the manufacturer and supplier.',
        'Never accuse the supplier of fraud; frame everything as data verification and evidence review.',
        '',
        `Industry: ${industry ?? 'Manufacturing'}`,
        `Component: ${componentName ?? 'Supply Chain Component'}`,
        `Life-Cycle Stage: ${stage ?? 'Production'}`,
        `Flag Title: ${flag.title}`,
        `Severity: ${flag.severity}`,
        `System Message: ${flag.explanation}`,
        `Reported Emissions: ${reportedCo2eKg ?? 'N/A'} kg CO2e`,
        `Benchmark Context: ${benchmarkRange ?? 'N/A'}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Be concise, neutral, and practical. Output plain text with a brief explanation paragraph followed by 3 numbered verification steps.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      return res.json({
        available: true,
        explanation: response.text ?? 'Unable to generate explanation.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini request failed';
      return res.status(500).json({
        available: false,
        error: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CapAndTrace server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
