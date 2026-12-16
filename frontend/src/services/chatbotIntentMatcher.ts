import type { Role } from '../types/domain.ts';
import {
  AMBIGUITY_RULES,
  CHATBOT_THRESHOLDS,
  DEFAULT_SUGGESTED_PROMPTS,
  FAQ_KNOWLEDGE_BASE,
  PHRASE_SYNONYMS,
  ROUTE_KNOWLEDGE_BASE,
  TOKEN_SYNONYMS,
  getContextualSuggestionsForPage,
  type AppRouteView,
  type FaqKnowledgeEntry,
  type NavigationIntentId,
  type RouteKnowledgeEntry,
  type SupplyTab,
} from '../data/chatbotKnowledgeBase.ts';

export type AssistantResponseSource =
  | 'local-navigation'
  | 'local-faq'
  | 'local-guidance'
  | 'gemini';

export interface ResolvedDestination {
  view: AppRouteView;
  supplyTab?: SupplyTab;
  label: string;
  section: string;
  breadcrumb: string;
  routePath: string;
}

export interface LocalMatchInput {
  message: string;
  currentView: string;
  currentSupplyTab?: string;
  userRole: Role;
  userName?: string;
  pendingDestination?: ResolvedDestination | null;
}

export interface LocalMatchResult {
  matched: boolean;
  confidence: number;
  source: Exclude<AssistantResponseSource, 'gemini'>;
  intent: NavigationIntentId;
  shouldNavigate: boolean;
  needsClarification: boolean;
  reply: string;
  destination: ResolvedDestination | null;
  /** Clickable breadcrumb path shown even when the user only asked where/how (no auto-redirect). */
  breadcrumbDestination: ResolvedDestination | null;
  /** If the bot asks "Would you like me to open it?", stores that destination for a "yes" reply. */
  pendingDestination: ResolvedDestination | null;
  followUpSuggestions: string[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'with',
  'is',
  'are',
  'am',
  'be',
  'was',
  'were',
  'been',
  'my',
  'me',
  'i',
  'we',
  'our',
  'us',
  'you',
  'your',
  'it',
  'this',
  'that',
  'these',
  'those',
  'please',
  'pls',
  'hey',
  'hi',
  'hello',
  'could',
  'would',
  'should',
  'can',
  'will',
  'do',
  'does',
  'did',
  'and',
  'or',
  'but',
  'about',
  'some',
  'any',
  'all',
  'right',
  'now',
  'just',
  'want',
  'need',
  'like',
  'page',
  'section',
  'tab',
  'screen',
  'there',
  'here',
]);

const EXPLICIT_NAV_REGEX =
  /\b(open|go to|take me|bring me|navigate|redirect|switch to|jump to|head to|visit|launch|show|view|display|check|track|see|pull up|let me see|let me view|i have|i want to (upload|import|edit|update|view|check|see|track|open|manage|add|record|download|export|generate|submit|verify)|i need to (upload|import|edit|update|view|check|see|track|open|manage|add|record|download|export|generate|submit|verify)|edit my|update my|upload an|upload a|upload my|import my|download my|export my)\b/;

const LOCATION_QUERY_REGEX =
  /\b(where can i|where do i|where is|where are|where to|how do i find|how can i find|how do i get to|how do i access|which page|which section|which menu|locate)\b/;

const CONCEPTUAL_FAQ_REGEX =
  /^\s*((can|could|would)\s+you\s+(please\s+)?|please\s+)?(what is|what s|whats|what are|what does|what do|what can|explain|define|describe|meaning of|tell me about|tell me what|why is|why are|why do|can i|does capandtrace|do you|how do i|how can i|how are|how is|how does|how to|difference between|what file formats|what formats)\b/;

const AFFIRMATIVE_REGEX =
  /^\s*(yes|yeah|yep|yup|sure|ok|okay|please|please do|yes please|go ahead|open it|take me there|do it|sounds good|definitely|of course|y)\s*[.!]?\s*$/i;

const NEGATIVE_REGEX =
  /^\s*(no|nope|nah|no thanks|not now|never mind|nevermind|cancel|stay here)\s*[.!]?\s*$/i;

const GREETING_REGEX =
  /^\s*(hi|hello|hey|good morning|good afternoon|good evening|greetings|howdy|yo|hiya)(\s+(there|assistant|bot|capandtrace))?\s*[.!]?\s*$/i;

const THANKS_REGEX =
  /^\s*(thanks|thank you|thx|ty|appreciate it|great thanks|awesome thanks|cheers)(\s+(so much|a lot|very much))?\s*[.!]?\s*$/i;

const BYE_REGEX = /^\s*(bye|goodbye|see you|see ya|later|exit|done)\s*[.!]?\s*$/i;

const HELP_REGEX = /^\s*(help|menu|options|commands|what can you do|who are you)\s*[?!.]?\s*$/i;

export function toResolvedDestination(entry: RouteKnowledgeEntry): ResolvedDestination {
  return {
    view: entry.view,
    supplyTab: entry.supplyTab,
    label: entry.pageName,
    section: entry.parentMenu,
    breadcrumb: entry.breadcrumb,
    routePath: entry.routePath,
  };
}

export function isRolePermittedForRoute(
  entry: RouteKnowledgeEntry,
  role: Role
): { permitted: boolean; reason?: string } {
  if (entry.allowedRoles && !entry.allowedRoles.includes(role)) {
    return {
      permitted: false,
      reason: `The ${entry.pageName} (${entry.breadcrumb}) is restricted to ${entry.allowedRoles.join(', ')} accounts. Your current role is "${role}".`,
    };
  }
  if (entry.disallowedRoles && entry.disallowedRoles.includes(role)) {
    return {
      permitted: false,
      reason: `The ${entry.pageName} is not available for "${role}" accounts. As a supplier, you can submit component activity data in the Supplier Activity Portal or track deliveries in the Supply Ledger.`,
    };
  }
  return { permitted: true };
}

/**
 * Normalizes punctuation, casing, and multi-word domain synonyms.
 */
export function normalizeChatbotQuery(raw: string): string {
  let text = raw
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/[-_/.,?!:;()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [variant, canonical] of PHRASE_SYNONYMS) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\b${escaped}\\b`, 'g'), canonical);
  }

  return text.replace(/\s+/g, ' ').trim();
}

function tokenize(normalized: string, keepStopWords = false): string[] {
  if (!normalized) return [];
  const raw = normalized.split(' ').filter(Boolean);
  if (keepStopWords) return raw;
  return raw.filter((t) => !STOP_WORDS.has(t));
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 3) return 4;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function tokensMatch(queryTok: string, targetTok: string): number {
  if (queryTok === targetTok) return 1.0;

  // Synonym check
  const qSyns = TOKEN_SYNONYMS[queryTok];
  if (qSyns && qSyns.includes(targetTok)) return 0.9;
  const tSyns = TOKEN_SYNONYMS[targetTok];
  if (tSyns && tSyns.includes(queryTok)) return 0.9;

  // Simple plural stem check
  if (queryTok.length >= 4 && targetTok.length >= 4) {
    if (queryTok + 's' === targetTok || targetTok + 's' === queryTok) return 0.95;
    if (queryTok.endsWith('ies') && queryTok.slice(0, -3) + 'y' === targetTok) return 0.95;
    if (targetTok.endsWith('ies') && targetTok.slice(0, -3) + 'y' === queryTok) return 0.95;
  }

  // Fuzzy match for longer tokens (handles minor typos like "delivries", "emisions", "electricty")
  const maxLen = Math.max(queryTok.length, targetTok.length);
  if (maxLen >= 5 && queryTok[0] === targetTok[0]) {
    const dist = levenshteinDistance(queryTok, targetTok);
    const maxAllowed = Math.max(1, Math.floor(maxLen * CHATBOT_THRESHOLDS.maxFuzzyEditRatio));
    if (dist <= maxAllowed) {
      return 0.82 - dist * 0.08;
    }
  }

  return 0;
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(haystack);
}

function scoreCandidate(
  normalizedQuery: string,
  queryTokens: string[],
  phrases: string[],
  keywords: string[],
  specificity: number
): number {
  let bestPhraseScore = 0;

  for (const rawPhrase of phrases) {
    const phrase = normalizeChatbotQuery(rawPhrase);
    if (!phrase) continue;

    if (normalizedQuery === phrase) {
      bestPhraseScore = Math.max(bestPhraseScore, 0.98);
      continue;
    }

    if (containsWholePhrase(normalizedQuery, phrase)) {
      const pTokens = tokenize(phrase);
      const coverage = Math.min(1, pTokens.length / Math.max(1, queryTokens.length));
      // Strong match when an exact domain phrase appears inside a longer request
      const phraseLenBonus = Math.min(0.14, pTokens.length * 0.04);
      const score = Math.min(0.96, 0.72 + coverage * 0.14 + phraseLenBonus);
      bestPhraseScore = Math.max(bestPhraseScore, score);
      continue;
    }

    const pTokens = tokenize(phrase);
    if (pTokens.length === 0 || queryTokens.length === 0) continue;

    let matchedSum = 0;
    for (const pt of pTokens) {
      let bestTok = 0;
      for (const qt of queryTokens) {
        const s = tokensMatch(qt, pt);
        if (s > bestTok) bestTok = s;
      }
      matchedSum += bestTok;
    }
    const recall = matchedSum / pTokens.length;
    const precision = Math.min(1, matchedSum / queryTokens.length);
    if (recall >= 0.7) {
      const f1 = (2 * precision * recall) / Math.max(0.001, precision + recall);
      const tokenScore = 0.45 * recall + 0.4 * f1;
      bestPhraseScore = Math.max(bestPhraseScore, tokenScore);
    }
  }

  // Keyword bag overlap score
  let keywordScore = 0;
  if (keywords.length > 0 && queryTokens.length > 0) {
    let hitWeight = 0;
    let exactHits = 0;
    for (const qt of queryTokens) {
      let best = 0;
      for (const kw of keywords) {
        const s = tokensMatch(qt, kw);
        if (s > best) best = s;
      }
      if (best > 0) {
        hitWeight += best;
        if (best >= 0.9) exactHits += 1;
      }
    }
    const queryCoverage = hitWeight / queryTokens.length;
    if (exactHits >= 2 || (queryTokens.length === 1 && hitWeight >= 0.9)) {
      keywordScore = Math.min(0.84, 0.42 + queryCoverage * 0.36 + Math.min(0.12, exactHits * 0.04));
    } else if (hitWeight >= 0.9 && queryTokens.length <= 2) {
      keywordScore = 0.52;
    }
  }

  const base = Math.max(bestPhraseScore, keywordScore);
  if (base <= 0) return 0;

  // Apply gentle specificity weighting so specific child pages outrank broad parent pages
  const specificityBoost = (specificity - 1.0) * 0.06;
  return Math.max(0, Math.min(0.99, base + specificityBoost));
}

function buildNoMatch(): LocalMatchResult {
  return {
    matched: false,
    confidence: 0,
    source: 'local-guidance',
    intent: 'NONE',
    shouldNavigate: false,
    needsClarification: false,
    reply: '',
    destination: null,
    breadcrumbDestination: null,
    pendingDestination: null,
    followUpSuggestions: [],
  };
}

function checkRouteMatch(
  normalized: string,
  queryTokens: string[]
): Array<{ entry: RouteKnowledgeEntry; score: number }> {
  const scored: Array<{ entry: RouteKnowledgeEntry; score: number }> = [];
  for (const entry of Object.values(ROUTE_KNOWLEDGE_BASE)) {
    const score = scoreCandidate(
      normalized,
      queryTokens,
      entry.phrases,
      entry.keywords,
      entry.specificity
    );
    if (score > 0.25) {
      scored.push({ entry, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || b.entry.specificity - a.entry.specificity);
  return scored;
}

function checkFaqMatch(
  normalized: string,
  queryTokens: string[]
): Array<{ entry: FaqKnowledgeEntry; score: number }> {
  const scored: Array<{ entry: FaqKnowledgeEntry; score: number }> = [];
  for (const entry of FAQ_KNOWLEDGE_BASE) {
    let score = scoreCandidate(
      normalized,
      queryTokens,
      entry.phrases,
      entry.keywords,
      entry.specificity
    );
    // Keep "Scope 1, 2, and 3" separate from single-scope questions
    if (entry.id === 'faq-scopes-1-2-3') {
      const has1 = /\b1\b/.test(normalized);
      const has2 = /\b2\b/.test(normalized);
      const has3 = /\b3\b/.test(normalized);
      const count = Number(has1) + Number(has2) + Number(has3);
      if (count >= 2 && /\bscope\b/.test(normalized)) {
        score = Math.max(score, 0.96);
      } else if (count === 1) {
        score *= 0.65;
      }
    }
    if (score > 0.25) {
      scored.push({ entry, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || b.entry.specificity - a.entry.specificity);
  return scored;
}

function buildRouteResponse(
  entry: RouteKnowledgeEntry,
  confidence: number,
  input: LocalMatchInput,
  mode: 'navigate' | 'locate'
): LocalMatchResult {
  const roleCheck = isRolePermittedForRoute(entry, input.userRole);
  if (!roleCheck.permitted) {
    return {
      matched: true,
      confidence,
      source: 'local-navigation',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: roleCheck.reason || 'You do not have permission to access that section.',
      destination: null,
      breadcrumbDestination: null,
      pendingDestination: null,
      followUpSuggestions:
        input.userRole === 'supplier'
          ? ['Open Supplier Activity Portal', 'Track incoming deliveries', 'View my business profile']
          : ['View my carbon emissions', 'View my product ledger', 'View my business profile'],
    };
  }

  const dest = toResolvedDestination(entry);
  const alreadyHere =
    input.currentView === entry.view &&
    (!entry.supplyTab || input.currentSupplyTab === entry.supplyTab);

  const nextSuggestions = getContextualSuggestionsForPage(
    entry.view,
    entry.supplyTab,
    input.userRole
  ).slice(0, 3);

  if (alreadyHere) {
    return {
      matched: true,
      confidence,
      source: 'local-navigation',
      intent: entry.intent,
      shouldNavigate: false,
      needsClarification: false,
      reply: `You are already on ${entry.pageName}.\n\nNavigation path:\n${entry.breadcrumb}\n\n${entry.description}`,
      destination: dest,
      breadcrumbDestination: dest,
      pendingDestination: null,
      followUpSuggestions: nextSuggestions,
    };
  }

  if (mode === 'locate') {
    return {
      matched: true,
      confidence,
      source: 'local-navigation',
      intent: entry.intent,
      shouldNavigate: false,
      needsClarification: false,
      reply: `You can find ${entry.pageName} here:\n\n${entry.breadcrumb}\n\n${entry.description} Would you like me to open it?`,
      destination: null,
      breadcrumbDestination: dest,
      pendingDestination: dest,
      followUpSuggestions: [`Open ${entry.pageName}`, ...nextSuggestions.slice(0, 2)],
    };
  }

  return {
    matched: true,
    confidence,
    source: 'local-navigation',
    intent: entry.intent,
    shouldNavigate: true,
    needsClarification: false,
    reply: `You can access ${entry.pageName} through:\n\n${entry.breadcrumb}\n\nI'll take you there now!`,
    destination: dest,
    breadcrumbDestination: dest,
    pendingDestination: null,
    followUpSuggestions: nextSuggestions,
  };
}

/**
 * Primary local hybrid matcher:
 * 1. Pending confirmation ("yes" / "no" after "Would you like me to open it?")
 * 2. Greetings, thanks, goodbye, quick help
 * 3. Explicit ambiguity rules
 * 4. Navigation intent vs. Local FAQ knowledge base (with specificity & role checks)
 * 5. Returns matched: false when Gemini fallback should handle the turn.
 */
export function matchLocalChatbotResponse(input: LocalMatchInput): LocalMatchResult {
  const raw = input.message.trim();
  if (!raw) return buildNoMatch();

  // 1. Handle confirmation of a previously offered destination
  if (input.pendingDestination) {
    if (AFFIRMATIVE_REGEX.test(raw)) {
      const targetEntry = Object.values(ROUTE_KNOWLEDGE_BASE).find(
        (r) =>
          r.view === input.pendingDestination!.view &&
          (r.supplyTab ?? undefined) === (input.pendingDestination!.supplyTab ?? undefined)
      );
      if (targetEntry) {
        return buildRouteResponse(targetEntry, 0.99, input, 'navigate');
      }
    }
    if (NEGATIVE_REGEX.test(raw)) {
      return {
        matched: true,
        confidence: 0.95,
        source: 'local-guidance',
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: false,
        reply: 'No problem — we will stay right here. Let me know if you want to check anything else.',
        destination: null,
        breadcrumbDestination: null,
        pendingDestination: null,
        followUpSuggestions: getContextualSuggestionsForPage(
          input.currentView,
          input.currentSupplyTab,
          input.userRole
        ).slice(0, 3),
      };
    }
  }

  // 2. Greetings, thanks, farewells, general help
  if (GREETING_REGEX.test(raw)) {
    const firstName = input.userName?.trim().split(/\s+/)[0];
    return {
      matched: true,
      confidence: 0.99,
      source: 'local-guidance',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: `Hello${firstName ? `, ${firstName}` : ''}! How can I help you navigate CapAndTrace today? You can ask me to open any section or explain platform features.`,
      destination: null,
      breadcrumbDestination: null,
      pendingDestination: null,
      followUpSuggestions: getContextualSuggestionsForPage(
        input.currentView,
        input.currentSupplyTab,
        input.userRole
      ).slice(0, 4),
    };
  }

  if (THANKS_REGEX.test(raw)) {
    return {
      matched: true,
      confidence: 0.99,
      source: 'local-guidance',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: "You're welcome! Let me know if there's another page you'd like to visit or a question I can answer.",
      destination: null,
      breadcrumbDestination: null,
      pendingDestination: null,
      followUpSuggestions: DEFAULT_SUGGESTED_PROMPTS.slice(0, 3),
    };
  }

  if (BYE_REGEX.test(raw)) {
    return {
      matched: true,
      confidence: 0.99,
      source: 'local-guidance',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: 'Goodbye! Feel free to open this assistant anytime from the bottom-right corner.',
      destination: null,
      breadcrumbDestination: null,
      pendingDestination: null,
      followUpSuggestions: [],
    };
  }

  if (HELP_REGEX.test(raw)) {
    return {
      matched: true,
      confidence: 0.98,
      source: 'local-guidance',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply:
        'I can help you quickly jump to any section in CapAndTrace (such as Carbon Overview, Upload Bills, Sensors & IoT, Product Records, Incoming/Outgoing Deliveries, or Business Profile), show where features live in the menu, and answer common questions about Scope 1–3 emissions and the supply chain ledger.',
      destination: null,
      breadcrumbDestination: null,
      pendingDestination: null,
      followUpSuggestions: DEFAULT_SUGGESTED_PROMPTS.slice(0, 4),
    };
  }

  // 3. Normalize & detect query style
  const rawLower = raw.toLowerCase().replace(/['’`]/g, ' ').replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const normalized = normalizeChatbotQuery(raw);
  const queryTokens = tokenize(normalized);

  if (queryTokens.length === 0) return buildNoMatch();

  // Check explicit ambiguity rules first (before guessing a route)
  for (const rule of AMBIGUITY_RULES) {
    const triggered = rule.triggers.some(
      (t) => normalized === t || containsWholePhrase(normalized, t) || containsWholePhrase(rawLower, t)
    );
    if (!triggered) continue;
    const hasDisambiguator = rule.excludeIfContains.some(
      (tok) => containsWholePhrase(normalized, tok) || containsWholePhrase(rawLower, tok)
    );
    if (!hasDisambiguator) {
      return {
        matched: true,
        confidence: 0.9,
        source: 'local-guidance',
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: true,
        reply: rule.reply,
        destination: null,
        breadcrumbDestination: null,
        pendingDestination: null,
        followUpSuggestions: rule.suggestions,
      };
    }
  }

  const isExplicitNav = EXPLICIT_NAV_REGEX.test(rawLower);
  const isLocationQuery = LOCATION_QUERY_REGEX.test(rawLower);
  const isConceptualFaq = CONCEPTUAL_FAQ_REGEX.test(rawLower);

  // Special handling for contextual "Where are my materials coming from?" vs "Where do my raw materials come from?"
  const asksMaterialOrigin =
    /\braw materials\b/.test(normalized) && /\b(coming from|come from|source|sources)\b/.test(normalized);
  if (asksMaterialOrigin) {
    const targetIntent: Exclude<NavigationIntentId, 'NONE'> = /\bcoming from\b/.test(normalized)
      ? 'NAVIGATE_INCOMING_DELIVERIES'
      : 'NAVIGATE_SUPPLIER_RECORDS';
    const entry = ROUTE_KNOWLEDGE_BASE[targetIntent];
    const mode = /\b(i want to see|show|open|take me|track)\b/.test(rawLower) ? 'navigate' : 'locate';
    return buildRouteResponse(entry, 0.93, input, mode);
  }

  const routeCandidates = checkRouteMatch(normalized, queryTokens);
  const faqCandidates = checkFaqMatch(normalized, queryTokens);

  const topRoute = routeCandidates[0];
  const secondRoute = routeCandidates[1];
  const topFaq = faqCandidates[0];

  // Very long multi-clause conversational prompts (> 14 words) are better handled by Gemini unless
  // an exact FAQ or strong navigation intent matches.
  const isLongComplexPrompt = queryTokens.length > 10;

  // 4. Prioritize FAQ when the user explicitly asks a conceptual / how-to question ("what is", "how do i", "why is")
  if (
    isConceptualFaq &&
    !isLocationQuery &&
    topFaq &&
    topFaq.score >= (isLongComplexPrompt ? 0.82 : CHATBOT_THRESHOLDS.faqConfidence)
  ) {
    let relatedDest: ResolvedDestination | null = null;
    if (topFaq.entry.relatedIntent) {
      const rel = ROUTE_KNOWLEDGE_BASE[topFaq.entry.relatedIntent];
      if (rel && isRolePermittedForRoute(rel, input.userRole).permitted) {
        relatedDest = toResolvedDestination(rel);
      }
    }
    return {
      matched: true,
      confidence: topFaq.score,
      source: 'local-faq',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: topFaq.entry.answer,
      destination: null,
      breadcrumbDestination: relatedDest,
      pendingDestination: null,
      followUpSuggestions: topFaq.entry.followUpSuggestions,
    };
  }

  // 5. Evaluate Navigation Intent (explicit action, location query, or concise page name)
  if (topRoute && topRoute.score >= (isLongComplexPrompt ? 0.84 : CHATBOT_THRESHOLDS.navigationConfidence)) {
    // Check if top two routes are nearly tied and genuinely distinct
    if (
      secondRoute &&
      secondRoute.score >= CHATBOT_THRESHOLDS.navigationConfidence &&
      topRoute.score < 0.86 &&
      topRoute.score - secondRoute.score < CHATBOT_THRESHOLDS.ambiguityMargin &&
      !isExplicitNav
    ) {
      return {
        matched: true,
        confidence: topRoute.score,
        source: 'local-guidance',
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: true,
        reply: `Did you mean ${topRoute.entry.pageName} (${topRoute.entry.breadcrumb}) or ${secondRoute.entry.pageName} (${secondRoute.entry.breadcrumb})?`,
        destination: null,
        breadcrumbDestination: null,
        pendingDestination: null,
        followUpSuggestions: [
          `Open ${topRoute.entry.pageName}`,
          `Open ${secondRoute.entry.pageName}`,
        ],
      };
    }

    // If a conceptual FAQ explicitly applies (e.g., "Can you tell me about..."), never hijack into navigation
    const hasMeaningCue = /\b(meaning|definition|explained|mean|tell me about)\b/.test(rawLower);
    if ((hasMeaningCue || isConceptualFaq) && !isLocationQuery && topFaq && topFaq.score >= 0.45) {
      const rel = topFaq.entry.relatedIntent ? ROUTE_KNOWLEDGE_BASE[topFaq.entry.relatedIntent] : undefined;
      const relatedDest =
        rel && isRolePermittedForRoute(rel, input.userRole).permitted ? toResolvedDestination(rel) : null;
      return {
        matched: true,
        confidence: topFaq.score,
        source: 'local-faq',
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: false,
        reply: topFaq.entry.answer,
        destination: null,
        breadcrumbDestination: relatedDest,
        pendingDestination: null,
        followUpSuggestions: topFaq.entry.followUpSuggestions,
      };
    }

    // Location queries like "Where can I upload my electricity bill?" or "Where can I find my product ledger?"
    // display the breadcrumb and offer to open it (unless user combined with an explicit "take me" / "open").
    const mode: 'navigate' | 'locate' =
      isLocationQuery && !/\b(open|take me|go to|navigate|bring me|show me|i want to see)\b/.test(rawLower)
        ? 'locate'
        : isExplicitNav || queryTokens.length <= 4
          ? 'navigate'
          : 'locate';

    // If an explicit FAQ strongly beats a weak route match, prefer FAQ
    if (
      !isLocationQuery &&
      !isExplicitNav &&
      topFaq &&
      topFaq.score >= topRoute.score + 0.05 &&
      topFaq.score >= CHATBOT_THRESHOLDS.faqConfidence
    ) {
      const rel = topFaq.entry.relatedIntent ? ROUTE_KNOWLEDGE_BASE[topFaq.entry.relatedIntent] : undefined;
      const relatedDest =
        rel && isRolePermittedForRoute(rel, input.userRole).permitted ? toResolvedDestination(rel) : null;
      return {
        matched: true,
        confidence: topFaq.score,
        source: 'local-faq',
        intent: 'NONE',
        shouldNavigate: false,
        needsClarification: false,
        reply: topFaq.entry.answer,
        destination: null,
        breadcrumbDestination: relatedDest,
        pendingDestination: null,
        followUpSuggestions: topFaq.entry.followUpSuggestions,
      };
    }

    return buildRouteResponse(topRoute.entry, topRoute.score, input, mode);
  }

  // 6. Fallback check against Local FAQ for queries without leading question words (e.g., "emission factors")
  if (topFaq && topFaq.score >= (isLongComplexPrompt ? 0.85 : CHATBOT_THRESHOLDS.faqConfidence)) {
    const rel = topFaq.entry.relatedIntent ? ROUTE_KNOWLEDGE_BASE[topFaq.entry.relatedIntent] : undefined;
    const relatedDest =
      rel && isRolePermittedForRoute(rel, input.userRole).permitted ? toResolvedDestination(rel) : null;
    return {
      matched: true,
      confidence: topFaq.score,
      source: 'local-faq',
      intent: 'NONE',
      shouldNavigate: false,
      needsClarification: false,
      reply: topFaq.entry.answer,
      destination: null,
      breadcrumbDestination: relatedDest,
      pendingDestination: null,
      followUpSuggestions: topFaq.entry.followUpSuggestions,
    };
  }

  // 7. No reliable local match -> escalate to Level 3 (Gemini API)
  return buildNoMatch();
}
