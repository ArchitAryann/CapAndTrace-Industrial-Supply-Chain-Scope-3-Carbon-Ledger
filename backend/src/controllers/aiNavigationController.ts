import type { Response } from 'express';
import { ROUTE_KNOWLEDGE_BASE } from '../../../frontend/src/data/chatbotKnowledgeBase.ts';
import {
  toResolvedDestination,
  type ResolvedDestination,
} from '../../../frontend/src/services/chatbotIntentMatcher.ts';
import {
  processAiNavigationTurn,
  type ChatHistoryTurn,
} from '../services/aiNavigationService.ts';
import type { AuthenticatedRequest } from '../services/sessionAuthService.ts';

const MAX_MESSAGE_CHARS = 1000;
const MAX_HISTORY_TURNS = 12;

function sanitizePendingDestination(raw: unknown): ResolvedDestination | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const view = typeof obj.view === 'string' ? obj.view.trim() : '';
  const supplyTab = typeof obj.supplyTab === 'string' ? obj.supplyTab.trim() : undefined;
  if (!view) return null;

  const matched = Object.values(ROUTE_KNOWLEDGE_BASE).find(
    (entry) => entry.view === view && (entry.supplyTab ?? undefined) === supplyTab
  );
  return matched ? toResolvedDestination(matched) : null;
}

export async function handleAiNavigate(req: AuthenticatedRequest, res: Response) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required to use the AI Assistant.' });
  }

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

  if (!rawMessage) {
    return res.status(400).json({ error: 'Please enter a message or navigation request.' });
  }
  if (rawMessage.length > MAX_MESSAGE_CHARS) {
    return res.status(400).json({
      error: `Message must be ${MAX_MESSAGE_CHARS} characters or fewer.`,
    });
  }

  const currentView =
    typeof body.currentView === 'string' && body.currentView.trim()
      ? body.currentView.trim().slice(0, 60)
      : 'business-home';

  const currentSupplyTab =
    typeof body.currentSupplyTab === 'string' && body.currentSupplyTab.trim()
      ? body.currentSupplyTab.trim().slice(0, 40)
      : undefined;

  const history: ChatHistoryTurn[] = [];
  if (Array.isArray(body.history)) {
    for (const item of body.history.slice(-MAX_HISTORY_TURNS)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const role = obj.role === 'assistant' ? 'assistant' : obj.role === 'user' ? 'user' : null;
      const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, MAX_MESSAGE_CHARS) : '';
      if (role && text) {
        history.push({ role, text });
      }
    }
  }

  const pendingDestination = sanitizePendingDestination(body.pendingDestination);

  const result = await processAiNavigationTurn({
    message: rawMessage,
    currentView,
    currentSupplyTab,
    history,
    userRole: req.auth.role,
    userName: req.auth.name,
    organizationId: req.auth.organizationId,
    pendingDestination,
  });

  if (result.error || !result.data) {
    return res.status(result.statusCode).json({
      error: result.error || 'Unable to process AI navigation request.',
      fallbackSuggestions: result.fallbackSuggestions ?? [],
    });
  }

  return res.status(200).json(result.data);
}
