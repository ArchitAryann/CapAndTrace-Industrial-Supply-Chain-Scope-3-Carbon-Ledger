import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ALL_VALID_INTENTS,
  DEFAULT_SUGGESTED_PROMPTS,
  ROUTE_KNOWLEDGE_BASE,
  type NavigationIntentId,
} from '../../../frontend/src/data/chatbotKnowledgeBase.ts';
import {
  isRolePermittedForRoute,
  matchLocalChatbotResponse,
  normalizeChatbotQuery,
  toResolvedDestination,
  type AssistantResponseSource,
  type ResolvedDestination,
} from '../../../frontend/src/services/chatbotIntentMatcher.ts';
import type { Role } from '../../../frontend/src/types/domain.ts';
import { ENV } from '../config/env.ts';

export type { NavigationIntentId };

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantNavigationRequest {
  message: string;
  currentView: string;
  currentSupplyTab?: string;
  history: ChatHistoryTurn[];
  userRole: Role;
  userName: string;
  organizationId: string;
  pendingDestination?: ResolvedDestination | null;
}

export interface AssistantNavigationResult {
  intent: NavigationIntentId;
  shouldNavigate: boolean;
  needsClarification: boolean;
  reply: string;
  destination: ResolvedDestination | null;
  breadcrumbDestination: ResolvedDestination | null;
  pendingDestination: ResolvedDestination | null;
  followUpSuggestions: string[];
  source: AssistantResponseSource;
  usedGemini: boolean;
  cached: boolean;
  confidence?: number;
}

interface CacheEntry {
  expiresAt: number;
  value: AssistantNavigationResult;
}

const GEMINI_CACHE_MAX_ENTRIES = 200;
const GEMINI_CACHE_TTL_MS = 15 * 60 * 1000;
const geminiResponseCache = new Map<string, CacheEntry>();

function buildCacheKey(input: AssistantNavigationRequest): string {
  const norm = normalizeChatbotQuery(input.message);
  return `${input.userRole}|${input.currentView}|${input.currentSupplyTab ?? ''}|${norm}`;
}

function readGeminiCache(key: string): AssistantNavigationResult | null {
  const entry = geminiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    geminiResponseCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeGeminiCache(key: string, value: AssistantNavigationResult): void {
  if (geminiResponseCache.size >= GEMINI_CACHE_MAX_ENTRIES) {
    const oldestKey = geminiResponseCache.keys().next().value;
    if (oldestKey) geminiResponseCache.delete(oldestKey);
  }
  geminiResponseCache.set(key, {
    expiresAt: Date.now() + GEMINI_CACHE_TTL_MS,
    value,
  });
}

function describeCurrentPage(currentView: string, currentSupplyTab?: string): string {
  if (currentView === 'supply-chain-ledger') {
    const match = Object.values(ROUTE_KNOWLEDGE_BASE).find(
      (spec) => spec.view === 'supply-chain-ledger' && spec.supplyTab === currentSupplyTab
    );
    if (match) {
      return `${match.pageName} (${match.breadcrumb}): ${match.description}`;
    }
    const fallback = ROUTE_KNOWLEDGE_BASE.NAVIGATE_PRODUCT_LEDGER;
    return `${fallback.pageName} (${fallback.breadcrumb}): ${fallback.description}`;
  }
  const match = Object.values(ROUTE_KNOWLEDGE_BASE).find((spec) => spec.view === currentView);
  if (match) {
    return `${match.pageName} (${match.breadcrumb}): ${match.description}`;
  }
  return 'Dashboard Home: Workspace overview with Carbon Emissions and Supply Ledger entry points.';
}

function buildSystemInstruction(input: AssistantNavigationRequest): string {
  const catalogLines = Object.values(ROUTE_KNOWLEDGE_BASE)
    .map(
      (s) =>
        `- ${s.intent} -> "${s.pageName}" | Path: ${s.breadcrumb}${s.allowedRoles ? ` [Roles: ${s.allowedRoles.join(', ')} only]` : ''}${s.disallowedRoles ? ` [Not for: ${s.disallowedRoles.join(', ')}]` : ''}: ${s.description}`
    )
    .join('\n');

  const currentPageContext = describeCurrentPage(input.currentView, input.currentSupplyTab);

  return [
    'You are the CapAndTrace AI Assistant embedded inside the CapAndTrace Industrial Supply Chain & Scope 3 Carbon Ledger platform.',
    `Authenticated User: ${input.userName} (Role: ${input.userRole})`,
    `Current Page Context: ${currentPageContext}`,
    '',
    'AVAILABLE NAVIGATION INTENTS & REAL BREADCRUMB PATHS:',
    catalogLines,
    '- NONE -> Stay on the current page (use for Q&A, contextual explanations of the current page, ambiguous requests requiring clarification, or unauthorized requests).',
    '',
    'INTENT ROUTING RULES:',
    '1. If the user explicitly asks to go to, open, view, show, track, monitor, check, or upload something corresponding to one of the pages above, select that exact intent and set shouldNavigate=true and needsClarification=false.',
    '2. If the user only asks WHERE a page or feature is located, select that intent, set shouldNavigate=false, clearly include the exact breadcrumb path in your reply, and ask if they would like you to open it.',
    '3. Whenever confirming navigation, include the exact breadcrumb path from the list above so the user knows where to find it.',
    '4. For general questions, contextual explanations, or follow-ups that do not request a redirect, set intent="NONE", shouldNavigate=false, needsClarification=false, and give a concise, accurate answer grounded in CapAndTrace features.',
    '5. If a request is genuinely ambiguous between two distinct pages, set intent="NONE", shouldNavigate=false, needsClarification=true, and ask a brief 1–2 sentence clarifying question.',
    `6. Respect the user's role (${input.userRole}). Never confirm navigation to Admin Console unless role is "admin", and never confirm Review & Validation or QR Product Passport for "supplier".`,
    '7. Keep responses concise (1–4 sentences), warm, and practical. Provide 2–3 short followUpSuggestions (under 7 words each). Never invent URLs, fake live metrics, HTML, or markdown code blocks.',
  ].join('\n');
}

function isTransientGeminiError(message: string): boolean {
  return /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|500|INTERNAL|ECONNRESET|ETIMEDOUT/i.test(message);
}

async function generateNavigationWithRetry(
  ai: GoogleGenAI,
  contents: string,
  systemInstruction: string,
  schema: Record<string, unknown>
) {
  const attempts: Array<{ model: string; useLowThinking: boolean; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 650 },
    { model: 'gemini-3.5-flash-lite', useLowThinking: false, delayMs: 1200 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        contents,
        config: {
          systemInstruction,
          ...(attempt.useLowThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      });
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!isTransientGeminiError(msg)) {
        throw err;
      }
    }
  }
  throw lastError;
}

export async function processAiNavigationTurn(
  input: AssistantNavigationRequest
): Promise<{
  statusCode: number;
  data?: AssistantNavigationResult;
  error?: string;
  fallbackSuggestions?: string[];
}> {
  // Level 1 & Level 2: Always run the deterministic local knowledge base & rule-based matcher first.
  const localMatch = matchLocalChatbotResponse({
    message: input.message,
    currentView: input.currentView,
    currentSupplyTab: input.currentSupplyTab,
    userRole: input.userRole,
    userName: input.userName,
    pendingDestination: input.pendingDestination ?? null,
  });

  if (localMatch.matched) {
    return {
      statusCode: 200,
      data: {
        intent: localMatch.intent,
        shouldNavigate: localMatch.shouldNavigate,
        needsClarification: localMatch.needsClarification,
        reply: localMatch.reply,
        destination: localMatch.destination,
        breadcrumbDestination: localMatch.breadcrumbDestination,
        pendingDestination: localMatch.pendingDestination,
        followUpSuggestions: localMatch.followUpSuggestions,
        source: localMatch.source,
        usedGemini: false,
        cached: false,
        confidence: Number(localMatch.confidence.toFixed(2)),
      },
    };
  }

  // Check bounded in-memory cache for standalone (no-history) Gemini fallback questions.
  const canCache = input.history.length === 0 && !input.pendingDestination;
  const cacheKey = canCache ? buildCacheKey(input) : '';
  if (canCache) {
    const cached = readGeminiCache(cacheKey);
    if (cached) {
      return {
        statusCode: 200,
        data: {
          ...cached,
          usedGemini: false,
          cached: true,
        },
      };
    }
  }

  // Level 3: Gemini API fallback (only reached when no reliable local match or cache hit exists).
  const apiKey = (process.env.GEMINI_API_KEY ?? ENV.GEMINI_API_KEY ?? '').trim();
  const offlineFallbackPrompts =
    input.userRole === 'supplier'
      ? [
          'View my carbon emissions',
          'Open Supplier Activity Portal',
          'Track incoming deliveries',
          'View my business profile',
        ]
      : DEFAULT_SUGGESTED_PROMPTS.slice(0, 4);

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      statusCode: 503,
      error:
        "I couldn't match that question in the built-in CapAndTrace guide, and Gemini AI fallback is currently unavailable because GEMINI_API_KEY is not configured in Settings > Secrets. You can still use built-in navigation commands and FAQs below.",
      fallbackSuggestions: offlineFallbackPrompts,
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

  const conversationTranscript = [
    ...input.history.map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`),
    `User: ${input.message}`,
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      intent: {
        type: Type.STRING,
        enum: ALL_VALID_INTENTS,
        description: 'Exact destination intent enum from the allowed list, or NONE.',
      },
      shouldNavigate: {
        type: Type.BOOLEAN,
        description: 'True only when the app should automatically redirect right now.',
      },
      needsClarification: {
        type: Type.BOOLEAN,
        description: 'True if the user request is ambiguous and needs clarification.',
      },
      reply: {
        type: Type.STRING,
        description: 'Natural, concise assistant response shown to the user.',
      },
      followUpSuggestions: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2 to 3 short follow-up prompt suggestions.',
      },
    },
    required: ['intent', 'shouldNavigate', 'needsClarification', 'reply', 'followUpSuggestions'],
  };

  try {
    const response = await generateNavigationWithRetry(
      ai,
      conversationTranscript,
      buildSystemInstruction(input),
      responseSchema
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return {
        statusCode: 502,
        error:
          'Gemini returned an empty response. Please try again, or choose one of the built-in shortcuts below.',
        fallbackSuggestions: offlineFallbackPrompts,
      };
    }

    let parsed: {
      intent?: string;
      shouldNavigate?: boolean;
      needsClarification?: boolean;
      reply?: string;
      followUpSuggestions?: unknown;
    };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        statusCode: 502,
        error:
          'Unable to read the structured response from Gemini. Please rephrase your question or use a navigation shortcut below.',
        fallbackSuggestions: offlineFallbackPrompts,
      };
    }

    const candidateIntent = parsed.intent as NavigationIntentId | undefined;
    const validIntent: NavigationIntentId =
      candidateIntent && ALL_VALID_INTENTS.includes(candidateIntent) ? candidateIntent : 'NONE';

    let finalReply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'How can I help you navigate CapAndTrace today?';

    const followUpSuggestions = Array.isArray(parsed.followUpSuggestions)
      ? parsed.followUpSuggestions
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 60))
          .slice(0, 3)
      : [];

    if (validIntent === 'NONE') {
      const result: AssistantNavigationResult = {
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: Boolean(parsed.needsClarification),
        reply: finalReply,
        destination: null,
        breadcrumbDestination: null,
        pendingDestination: null,
        followUpSuggestions,
        source: 'gemini',
        usedGemini: true,
        cached: false,
      };
      if (canCache) writeGeminiCache(cacheKey, result);
      return { statusCode: 200, data: result };
    }

    const spec = ROUTE_KNOWLEDGE_BASE[validIntent];
    if (!spec) {
      return {
        statusCode: 200,
        data: {
          intent: 'NONE',
          shouldNavigate: false,
          needsClarification: false,
          reply: finalReply,
          destination: null,
          breadcrumbDestination: null,
          pendingDestination: null,
          followUpSuggestions,
          source: 'gemini',
          usedGemini: true,
          cached: false,
        },
      };
    }

    const roleCheck = isRolePermittedForRoute(spec, input.userRole);
    if (!roleCheck.permitted) {
      const deniedResult: AssistantNavigationResult = {
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: false,
        reply: roleCheck.reason || 'You do not have permission to access that section.',
        destination: null,
        breadcrumbDestination: null,
        pendingDestination: null,
        followUpSuggestions: offlineFallbackPrompts.slice(0, 3),
        source: 'gemini',
        usedGemini: true,
        cached: false,
      };
      if (canCache) writeGeminiCache(cacheKey, deniedResult);
      return { statusCode: 200, data: deniedResult };
    }

    const dest = toResolvedDestination(spec);
    const alreadyOnTarget =
      input.currentView === spec.view &&
      (!spec.supplyTab || input.currentSupplyTab === spec.supplyTab);

    if (!parsed.shouldNavigate) {
      // Gemini answered a "where is" or contextual question with a relevant route breadcrumb
      const locateResult: AssistantNavigationResult = {
        intent: spec.intent,
        shouldNavigate: false,
        needsClarification: Boolean(parsed.needsClarification),
        reply: finalReply,
        destination: null,
        breadcrumbDestination: dest,
        pendingDestination: alreadyOnTarget ? null : dest,
        followUpSuggestions,
        source: 'gemini',
        usedGemini: true,
        cached: false,
      };
      if (canCache) writeGeminiCache(cacheKey, locateResult);
      return { statusCode: 200, data: locateResult };
    }

    if (alreadyOnTarget) {
      finalReply = `You are already on ${spec.pageName} (${spec.breadcrumb}). Let me know if you'd like help using any features or metrics here.`;
    } else if (!finalReply.includes(spec.breadcrumb)) {
      finalReply = `${finalReply}\n\nNavigation path:\n${spec.breadcrumb}`;
    }

    const navResult: AssistantNavigationResult = {
      intent: spec.intent,
      shouldNavigate: !alreadyOnTarget,
      needsClarification: false,
      reply: finalReply,
      destination: dest,
      breadcrumbDestination: dest,
      pendingDestination: null,
      followUpSuggestions,
      source: 'gemini',
      usedGemini: true,
      cached: false,
    };
    if (canCache) writeGeminiCache(cacheKey, navResult);
    return { statusCode: 200, data: navResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
      return {
        statusCode: 502,
        error:
          'Gemini AI could not authenticate with the configured API key. Please verify GEMINI_API_KEY in Settings > Secrets. Built-in navigation and FAQs remain available below.',
        fallbackSuggestions: offlineFallbackPrompts,
      };
    }
    if (/429|RESOURCE_EXHAUSTED/i.test(message)) {
      return {
        statusCode: 429,
        error:
          'Gemini AI quota is temporarily reached. Please retry in a moment, or continue using the built-in navigation shortcuts below.',
        fallbackSuggestions: offlineFallbackPrompts,
      };
    }
    if (/503|UNAVAILABLE/i.test(message)) {
      return {
        statusCode: 503,
        error:
          'Gemini AI is temporarily busy due to high demand. Please retry in a moment, or continue navigating with the built-in shortcuts below.',
        fallbackSuggestions: offlineFallbackPrompts,
      };
    }
    return {
      statusCode: 502,
      error: `Gemini AI fallback is temporarily unavailable (${message}). You can still use built-in navigation commands and FAQs below.`,
      fallbackSuggestions: offlineFallbackPrompts,
    };
  }
}
