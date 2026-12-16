import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Maximize2,
  Minus,
  Navigation,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { useApp, type NavView, type SupplyModuleTab } from '../context/AppContext';
import { getContextualSuggestionsForPage } from '../data/chatbotKnowledgeBase';

function getCurrentPageTitle(activeView: NavView, supplyLedgerTab: SupplyModuleTab): string {
  switch (activeView) {
    case 'business-home':
      return 'Dashboard Home';
    case 'dashboard':
      return 'Carbon Overview';
    case 'factory-overview':
      return 'Factory Facilities';
    case 'bill-upload':
      return 'Upload Bills';
    case 'sensor-monitoring':
      return 'Sensors & IoT';
    case 'production-analysis':
      return 'Production Analysis';
    case 'products':
      return 'BOM Emissions';
    case 'review':
      return 'Review & Validation';
    case 'factory-anomalies':
      return 'Factory Anomalies';
    case 'scenarios':
      return 'Emission Scenarios';
    case 'factory-reports':
      return 'Carbon Reports';
    case 'supplier':
      return 'Supplier Activity Portal';
    case 'supply-chain-ledger': {
      const labels: Record<SupplyModuleTab, string> = {
        ledger: 'Ledger Overview',
        inventory: 'Product Records',
        procurement: 'Supplier Records',
        incoming: 'Incoming Deliveries',
        outgoing: 'Outgoing Deliveries',
      };
      return labels[supplyLedgerTab];
    }
    case 'ledger':
      return 'Product Traceability';
    case 'reports':
      return 'QR Product Passport';
    case 'business-profile':
      return 'Business Profile';
    case 'admin':
      return 'Admin Console';
    case 'architecture':
      return 'System Architecture';
    default:
      return 'CapAndTrace';
  }
}

export const CapAndTraceAssistant: React.FC = () => {
  const {
    currentUser,
    activeView,
    supplyLedgerTab,
    assistantOpen,
    assistantMinimized,
    assistantMessages,
    assistantLoading,
    setAssistantOpen,
    setAssistantMinimized,
    sendAssistantMessage,
    navigateToAssistantDestination,
    resetAssistantChat,
  } = useApp();

  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentPageLabel = useMemo(
    () => getCurrentPageTitle(activeView, supplyLedgerTab),
    [activeView, supplyLedgerTab]
  );

  const contextualPrompts = useMemo(
    () =>
      getContextualSuggestionsForPage(
        activeView,
        activeView === 'supply-chain-ledger' ? supplyLedgerTab : undefined,
        currentUser?.role
      ),
    [activeView, supplyLedgerTab, currentUser?.role]
  );

  useEffect(() => {
    if (assistantOpen && !assistantMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [assistantMessages, assistantLoading, assistantOpen, assistantMinimized]);

  useEffect(() => {
    if (assistantOpen && !assistantMinimized) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [assistantOpen, assistantMinimized]);

  // Restricted strictly to authenticated users
  if (!currentUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = inputValue.trim();
    if (!msg || assistantLoading) return;
    setInputValue('');
    await sendAssistantMessage(msg);
  };

  const handleSuggestionClick = async (prompt: string) => {
    if (assistantLoading) return;
    await sendAssistantMessage(prompt);
  };

  const handleRetryLast = async () => {
    const lastUser = [...assistantMessages].reverse().find((m) => m.role === 'user');
    if (lastUser && !assistantLoading) {
      await sendAssistantMessage(lastUser.text);
    }
  };

  const isInitialState =
    assistantMessages.length === 1 && assistantMessages[0].id === 'assistant-welcome';

  // Closed state: Floating bottom-right launcher button
  if (!assistantOpen) {
    return (
      <div className="no-print fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={() => {
            setAssistantOpen(true);
            setAssistantMinimized(false);
          }}
          aria-label="Open CapAndTrace AI Assistant"
          className="group inline-flex items-center gap-2.5 h-12 px-4 rounded-2xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white shadow-lg border border-slate-700/60 dark:border-emerald-400/40 transition-all duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <span className="w-7 h-7 rounded-lg bg-emerald-500/20 dark:bg-white/15 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-emerald-400 dark:text-white" />
          </span>
          <span className="text-sm font-semibold whitespace-nowrap">AI Assistant</span>
        </button>
      </div>
    );
  }

  // Minimized state: Compact floating bar retaining active session & history
  if (assistantMinimized) {
    return (
      <div className="no-print fixed bottom-5 right-5 z-50 w-72 max-w-[calc(100vw-2rem)]">
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg transition-all duration-200 motion-reduce:transition-none">
          <button
            type="button"
            onClick={() => setAssistantMinimized(false)}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
          >
            <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                CapAndTrace AI Assistant
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {assistantLoading ? 'Processing request…' : 'Click to resume chat'}
              </p>
            </div>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setAssistantMinimized(false)}
              aria-label="Expand AI Assistant"
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAssistantOpen(false);
                setAssistantMinimized(false);
              }}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Expanded floating chat panel
  return (
    <section
      aria-label="CapAndTrace AI Navigation Assistant"
      className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[420px] h-[min(640px,calc(100vh-5.5rem))] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden transition-all duration-200 ease-out motion-reduce:transition-none"
    >
      {/* Header */}
      <header className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight truncate">
              CapAndTrace AI Assistant
            </h2>
            <p className="text-[11px] text-slate-300 truncate flex items-center gap-1">
              <Compass className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>{currentPageLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={resetAssistantChat}
            title="Start new conversation"
            aria-label="Reset conversation"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAssistantMinimized(true)}
            title="Minimize assistant"
            aria-label="Minimize AI Assistant"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAssistantOpen(false);
              setAssistantMinimized(false);
            }}
            title="Close assistant"
            aria-label="Close AI Assistant"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/60">
        {assistantMessages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isLatestAssistant = !isUser && idx === assistantMessages.length - 1;
          const isWelcome = msg.id === 'assistant-welcome';

          // On the initial welcome message, show page-specific prompts when viewing a specific section,
          // otherwise show the 7 default prompts.
          const renderedSuggestions =
            isWelcome && isInitialState && activeView !== 'business-home'
              ? contextualPrompts
              : msg.suggestions;

          const breadcrumbTarget = msg.breadcrumbDestination ?? msg.navigatedTo ?? null;
          const alreadyNavigated = Boolean(msg.navigatedTo);
          const breadcrumbLabel =
            breadcrumbTarget?.breadcrumb ||
            (breadcrumbTarget ? `${breadcrumbTarget.section} → ${breadcrumbTarget.label}` : '');

          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[90%] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  isUser
                    ? 'bg-emerald-600 text-white rounded-2xl rounded-br-sm'
                    : msg.isError
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800 rounded-2xl rounded-bl-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-2xl rounded-bl-sm'
                }`}
              >
                {msg.isError && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 mb-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Gemini AI Unavailable</span>
                  </div>
                )}

                <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                {/* Clickable Navigation Breadcrumb / Confirmation */}
                {breadcrumbTarget && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => navigateToAssistantDestination(breadcrumbTarget)}
                      className="w-full flex items-center justify-between gap-2 text-left text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors group"
                    >
                      <span className="flex items-start gap-1.5 min-w-0">
                        {alreadyNavigated ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        ) : (
                          <Navigation className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        )}
                        <span className="leading-snug break-words">
                          {alreadyNavigated ? `Opened: ${breadcrumbLabel}` : `Open: ${breadcrumbLabel}`}
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                )}

                {msg.isError && (
                  <button
                    type="button"
                    onClick={() => void handleRetryLast()}
                    disabled={assistantLoading}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
              </div>

              {/* Suggested prompts beneath the latest assistant turn */}
              {isLatestAssistant &&
                renderedSuggestions &&
                renderedSuggestions.length > 0 &&
                !assistantLoading && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 max-w-[96%]">
                    {renderedSuggestions.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void handleSuggestionClick(prompt)}
                        className="text-left px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
            </div>
          );
        })}

        {/* Typing Indicator (only visible during Level 3 Gemini fallback requests) */}
        {assistantLoading && (
          <div className="flex items-start">
            <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <div className="flex items-center gap-1" aria-label="AI Assistant is thinking">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce [animation-delay:-0.24s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce [animation-delay:-0.12s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce" />
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Thinking with Gemini…
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Live Context-Aware Page Strip when user is mid-conversation and browsing pages */}
      {(() => {
        if (isInitialState || assistantLoading) return null;
        const latestMsg = assistantMessages[assistantMessages.length - 1];
        const latestSet = new Set(
          (latestMsg?.role === 'assistant' ? latestMsg.suggestions ?? [] : []).map((s) =>
            s.trim().toLowerCase()
          )
        );
        const remaining = contextualPrompts.filter((p) => !latestSet.has(p.trim().toLowerCase()));
        if (remaining.length === 0) return null;
        return (
          <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shrink-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              More for {currentPageLabel}
            </p>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {remaining.slice(0, 4).map((prompt) => (
                <button
                  key={`${activeView}-${supplyLedgerTab}-${prompt}`}
                  type="button"
                  onClick={() => void handleSuggestionClick(prompt)}
                  className="shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={assistantLoading}
          maxLength={1000}
          placeholder="Ask a question or where to go…"
          aria-label="Ask CapAndTrace AI Assistant"
          className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={assistantLoading || !inputValue.trim()}
          aria-label="Send message"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </section>
  );
};
