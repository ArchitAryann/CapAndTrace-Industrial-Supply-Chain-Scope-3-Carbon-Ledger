import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ENV } from '../config/env.ts';

export interface ExplainAnomalyInput {
  flag: {
    title: string;
    severity: string;
    explanation: string;
  };
  componentName?: string;
  industry?: string;
  stage?: string;
  reportedCo2eKg?: number;
  benchmarkRange?: string;
}

export async function explainAnomalyWithGemini(
  input: ExplainAnomalyInput
): Promise<{ available: boolean; explanation?: string; reason?: string }> {
  const apiKey = ENV.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      available: false,
      reason: 'GEMINI_API_KEY not configured in environment.',
    };
  }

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
    `Industry: ${input.industry ?? 'Manufacturing'}`,
    `Component: ${input.componentName ?? 'Supply Chain Component'}`,
    `Life-Cycle Stage: ${input.stage ?? 'Production'}`,
    `Flag Title: ${input.flag.title}`,
    `Severity: ${input.flag.severity}`,
    `System Message: ${input.flag.explanation}`,
    `Reported Emissions: ${input.reportedCo2eKg ?? 'N/A'} kg CO2e`,
    `Benchmark Context: ${input.benchmarkRange ?? 'N/A'}`,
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

  return {
    available: true,
    explanation: response.text ?? 'Unable to generate explanation.',
  };
}
