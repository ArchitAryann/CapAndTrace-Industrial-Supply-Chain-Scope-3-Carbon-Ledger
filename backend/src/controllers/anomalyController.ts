import type { Request, Response } from 'express';
import { explainAnomalyWithGemini } from '../services/geminiService.ts';

export async function handleExplainAnomaly(req: Request, res: Response) {
  const { flag, componentName, industry, stage, reportedCo2eKg, benchmarkRange } = req.body ?? {};
  if (!flag || !flag.title) {
    return res.status(400).json({ error: 'Missing anomaly flag details.' });
  }

  try {
    const result = await explainAnomalyWithGemini({
      flag,
      componentName,
      industry,
      stage,
      reportedCo2eKg,
      benchmarkRange,
    });

    if (!result.available) {
      return res.json({
        available: false,
        reason: result.reason ?? 'GEMINI_API_KEY not configured in environment.',
      });
    }

    return res.json({
      available: true,
      explanation: result.explanation,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    return res.status(500).json({
      available: false,
      error: message,
    });
  }
}
