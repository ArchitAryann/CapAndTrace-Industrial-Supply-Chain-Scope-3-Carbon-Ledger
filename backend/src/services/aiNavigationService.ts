import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ENV } from '../config/env.ts';
import type { Role } from '../../../frontend/src/types/domain.ts';

export type NavigationIntentId =
  | 'NAVIGATE_CARBON_DASHBOARD'
  | 'NAVIGATE_FACTORY_OVERVIEW'
  | 'NAVIGATE_BILL_UPLOAD'
  | 'NAVIGATE_SENSOR_MONITORING'
  | 'NAVIGATE_PRODUCTION_ANALYSIS'
  | 'NAVIGATE_BOM_EMISSIONS'
  | 'NAVIGATE_REVIEW_VALIDATION'
  | 'NAVIGATE_FACTORY_ANOMALIES'
  | 'NAVIGATE_EMISSION_SCENARIOS'
  | 'NAVIGATE_CARBON_REPORTS'
  | 'NAVIGATE_SUPPLIER_PORTAL'
  | 'NAVIGATE_PRODUCT_LEDGER'
  | 'NAVIGATE_SUPPLIER_RECORDS'
  | 'NAVIGATE_INCOMING_DELIVERIES'
  | 'NAVIGATE_OUTGOING_DELIVERIES'
  | 'NAVIGATE_SUPPLY_LEDGER_OVERVIEW'
  | 'NAVIGATE_PRODUCT_TRACEABILITY'
  | 'NAVIGATE_QR_PASSPORT'
  | 'NAVIGATE_BUSINESS_PROFILE'
  | 'NAVIGATE_BUSINESS_HOME'
  | 'NAVIGATE_ADMIN_CONSOLE'
  | 'NAVIGATE_SYSTEM_ARCHITECTURE'
  | 'NONE';

export type AppRouteView =
  | 'business-home'
  | 'dashboard'
  | 'factory-overview'
  | 'bill-upload'
  | 'sensor-monitoring'
  | 'production-analysis'
  | 'factory-anomalies'
  | 'factory-reports'
  | 'supply-chain-ledger'
  | 'products'
  | 'supplier'
  | 'review'
  | 'scenarios'
  | 'ledger'
  | 'reports'
  | 'business-profile'
  | 'admin'
  | 'architecture';

export type SupplyTab = 'inventory' | 'procurement' | 'incoming' | 'outgoing' | 'ledger';

export interface RouteDestinationSpec {
  intent: Exclude<NavigationIntentId, 'NONE'>;
  view: AppRouteView;
  supplyTab?: SupplyTab;
  label: string;
  section: string;
  summary: string;
  allowedRoles?: Role[];
  disallowedRoles?: Role[];
}

export const INTENT_ROUTE_MAP: Record<Exclude<NavigationIntentId, 'NONE'>, RouteDestinationSpec> = {
  NAVIGATE_CARBON_DASHBOARD: {
    intent: 'NAVIGATE_CARBON_DASHBOARD',
    view: 'dashboard',
    label: 'Carbon Emissions Dashboard',
    section: 'Carbon Emissions',
    summary:
      'Main carbon monitoring overview displaying total CO2e, Scope 1, Scope 2, and Scope 3 breakdowns, product-wise carbon footprints, supplier emissions, transportation emissions, and historical monthly trends.',
  },
  NAVIGATE_FACTORY_OVERVIEW: {
    intent: 'NAVIGATE_FACTORY_OVERVIEW',
    view: 'factory-overview',
    label: 'Factory Emission Overview',
    section: 'Carbon Emissions',
    summary:
      'Plant-level energy and emission summary across facilities, departments, machines, and utility/sensor measurements.',
  },
  NAVIGATE_BILL_UPLOAD: {
    intent: 'NAVIGATE_BILL_UPLOAD',
    view: 'bill-upload',
    label: 'Bill Upload & Emission Calculation',
    section: 'Carbon Emissions',
    summary:
      'Upload electricity, diesel, petrol, natural gas, LPG, or water bills/invoices (PDF, image, CSV/XLSX) for automated extraction, verification, and Scope 1/2 emission calculation.',
  },
  NAVIGATE_SENSOR_MONITORING: {
    intent: 'NAVIGATE_SENSOR_MONITORING',
    view: 'sensor-monitoring',
    label: 'Sensor & IoT Data Monitoring',
    section: 'Carbon Emissions',
    summary:
      'Import CSV/XLSX/JSON machine and smart-meter readings or configure REST/MQTT IoT streams for automated telemetry-based emission calculations.',
  },
  NAVIGATE_PRODUCTION_ANALYSIS: {
    intent: 'NAVIGATE_PRODUCTION_ANALYSIS',
    view: 'production-analysis',
    label: 'Production-wise Emission Analysis',
    section: 'Carbon Emissions',
    summary:
      'Analyze carbon intensity per production stage, machine, department, and manufactured batch volume.',
  },
  NAVIGATE_BOM_EMISSIONS: {
    intent: 'NAVIGATE_BOM_EMISSIONS',
    view: 'products',
    label: 'BOM Emissions',
    section: 'Carbon Emissions',
    summary:
      'Manage products, production batches, and multi-tier Bill of Materials (BOM) component trees with recursive Scope 3 emission roll-ups.',
  },
  NAVIGATE_REVIEW_VALIDATION: {
    intent: 'NAVIGATE_REVIEW_VALIDATION',
    view: 'review',
    label: 'Review & Validation',
    section: 'Carbon Emissions',
    summary:
      'Review supplier activity submissions, inspect anomaly flags, evaluate data-quality scores (0–100), request supporting evidence, and approve or lock records.',
    disallowedRoles: ['supplier'],
  },
  NAVIGATE_FACTORY_ANOMALIES: {
    intent: 'NAVIGATE_FACTORY_ANOMALIES',
    view: 'factory-anomalies',
    label: 'Anomaly Detection',
    section: 'Carbon Emissions',
    summary:
      'Investigate and resolve factory utility bill, sensor spike, and idle machine emission anomalies.',
  },
  NAVIGATE_EMISSION_SCENARIOS: {
    intent: 'NAVIGATE_EMISSION_SCENARIOS',
    view: 'scenarios',
    label: 'Emission Scenarios',
    section: 'Carbon Emissions',
    summary:
      'Simulate decarbonization what-if scenarios such as switching emission factors, greener freight modes, or low-carbon suppliers.',
  },
  NAVIGATE_CARBON_REPORTS: {
    intent: 'NAVIGATE_CARBON_REPORTS',
    view: 'factory-reports',
    label: 'Carbon Reports',
    section: 'Carbon Emissions',
    summary:
      'Generate and download Scope 1, 2, and 3 factory emission reports in PDF, XLSX, or CSV format.',
  },
  NAVIGATE_SUPPLIER_PORTAL: {
    intent: 'NAVIGATE_SUPPLIER_PORTAL',
    view: 'supplier',
    label: 'Supplier Data Portal',
    section: 'Carbon Emissions',
    summary:
      'Submit component-level primary activity data, attach evidence files, and submit correction revisions for assigned BOM components.',
  },
  NAVIGATE_PRODUCT_LEDGER: {
    intent: 'NAVIGATE_PRODUCT_LEDGER',
    view: 'supply-chain-ledger',
    supplyTab: 'inventory',
    label: 'Product Ledger',
    section: 'Supply Ledger',
    summary:
      'View and record manufactured products, batch stock availability, warehouse locations, and product inventory records in the Supply Chain Ledger.',
  },
  NAVIGATE_SUPPLIER_RECORDS: {
    intent: 'NAVIGATE_SUPPLIER_RECORDS',
    view: 'supply-chain-ledger',
    supplyTab: 'procurement',
    label: 'Supplier & Raw Material Records',
    section: 'Supply Ledger',
    summary:
      'Inspect raw material procurement lots, supplier origins, import source details, purchase order references, and BOM allocations.',
  },
  NAVIGATE_INCOMING_DELIVERIES: {
    intent: 'NAVIGATE_INCOMING_DELIVERIES',
    view: 'supply-chain-ledger',
    supplyTab: 'incoming',
    label: 'Incoming Deliveries',
    section: 'Supply Ledger',
    summary:
      'Track inbound raw material and sub-assembly shipments arriving from suppliers, including transport mode, distance, and estimated freight CO2e.',
  },
  NAVIGATE_OUTGOING_DELIVERIES: {
    intent: 'NAVIGATE_OUTGOING_DELIVERIES',
    view: 'supply-chain-ledger',
    supplyTab: 'outgoing',
    label: 'Outgoing Deliveries',
    section: 'Supply Ledger',
    summary:
      'Track finished product dispatches sent to customers, delivery destinations, carrier tracking references, and outbound logistics emissions.',
  },
  NAVIGATE_SUPPLY_LEDGER_OVERVIEW: {
    intent: 'NAVIGATE_SUPPLY_LEDGER_OVERVIEW',
    view: 'supply-chain-ledger',
    supplyTab: 'ledger',
    label: 'Supply Ledger Overview',
    section: 'Supply Ledger',
    summary:
      'Unified Supply Chain Ledger timeline showing procurement, inventory updates, incoming shipments, and outgoing dispatches.',
  },
  NAVIGATE_PRODUCT_TRACEABILITY: {
    intent: 'NAVIGATE_PRODUCT_TRACEABILITY',
    view: 'ledger',
    label: 'Product Traceability (SHA-256 Ledger)',
    section: 'Supply Ledger',
    summary:
      'Inspect the append-only SHA-256 hash-chained audit ledger, verify cryptographic integrity across every event, and review complete product history.',
  },
  NAVIGATE_QR_PASSPORT: {
    intent: 'NAVIGATE_QR_PASSPORT',
    view: 'reports',
    label: 'QR Product Passport',
    section: 'Supply Ledger',
    summary:
      'Generate and preview public QR Digital Product Passports and verified batch summary reports without exposing confidential supplier pricing.',
    disallowedRoles: ['supplier'],
  },
  NAVIGATE_BUSINESS_PROFILE: {
    intent: 'NAVIGATE_BUSINESS_PROFILE',
    view: 'business-profile',
    label: 'Business Profile',
    section: 'Account',
    summary:
      'View and edit registered company information, logo, address, read-only account details, operational counts, and Scope 1/2/3 summary.',
  },
  NAVIGATE_BUSINESS_HOME: {
    intent: 'NAVIGATE_BUSINESS_HOME',
    view: 'business-home',
    label: 'Dashboard Home',
    section: 'Home',
    summary:
      'Business workspace overview combining Carbon Emissions and Supply Chain Ledger entry points, KPIs, and operational alerts.',
  },
  NAVIGATE_ADMIN_CONSOLE: {
    intent: 'NAVIGATE_ADMIN_CONSOLE',
    view: 'admin',
    label: 'Admin Console',
    section: 'Settings',
    summary:
      'Manage versioned emission factors, industry templates, anomaly thresholds, and organization onboarding (Admin role only).',
    allowedRoles: ['admin'],
  },
  NAVIGATE_SYSTEM_ARCHITECTURE: {
    intent: 'NAVIGATE_SYSTEM_ARCHITECTURE',
    view: 'architecture',
    label: 'System Architecture',
    section: 'Settings',
    summary:
      'Inspect the CapAndTrace calculation formulas, SHA-256 ledger design, and multi-tier architecture documentation.',
  },
};

const ALL_VALID_INTENTS: NavigationIntentId[] = [
  ...(Object.keys(INTENT_ROUTE_MAP) as Array<Exclude<NavigationIntentId, 'NONE'>>),
  'NONE',
];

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
}

export interface AssistantNavigationDestination {
  view: AppRouteView;
  supplyTab?: SupplyTab;
  label: string;
  section: string;
}

export interface AssistantNavigationResult {
  intent: NavigationIntentId;
  shouldNavigate: boolean;
  needsClarification: boolean;
  reply: string;
  destination: AssistantNavigationDestination | null;
  followUpSuggestions: string[];
}

function describeCurrentPage(currentView: string, currentSupplyTab?: string): string {
  if (currentView === 'supply-chain-ledger') {
    const match = Object.values(INTENT_ROUTE_MAP).find(
      (spec) => spec.view === 'supply-chain-ledger' && spec.supplyTab === currentSupplyTab
    );
    if (match) {
      return `${match.label} (${match.section}): ${match.summary}`;
    }
    return `${INTENT_ROUTE_MAP.NAVIGATE_PRODUCT_LEDGER.label}: ${INTENT_ROUTE_MAP.NAVIGATE_PRODUCT_LEDGER.summary}`;
  }
  const match = Object.values(INTENT_ROUTE_MAP).find((spec) => spec.view === currentView);
  if (match) {
    return `${match.label} (${match.section}): ${match.summary}`;
  }
  return 'Dashboard Home: Workspace overview with Carbon Emissions and Supply Ledger entry points.';
}

function isRolePermitted(spec: RouteDestinationSpec, role: Role): { permitted: boolean; reason?: string } {
  if (spec.allowedRoles && !spec.allowedRoles.includes(role)) {
    return {
      permitted: false,
      reason: `The ${spec.label} is restricted to ${spec.allowedRoles.join(', ')} accounts. Your current role is "${role}".`,
    };
  }
  if (spec.disallowedRoles && spec.disallowedRoles.includes(role)) {
    return {
      permitted: false,
      reason: `The ${spec.label} is not available for "${role}" accounts. As a supplier, you can submit and revise component activity data in the Supplier Data Portal or check your deliveries in the Supply Ledger.`,
    };
  }
  return { permitted: true };
}

function buildSystemInstruction(input: AssistantNavigationRequest): string {
  const catalogLines = Object.values(INTENT_ROUTE_MAP)
    .map(
      (s) =>
        `- ${s.intent} -> "${s.label}" (${s.section})${s.allowedRoles ? ` [Roles: ${s.allowedRoles.join(', ')} only]` : ''}${s.disallowedRoles ? ` [Not for: ${s.disallowedRoles.join(', ')}]` : ''}: ${s.summary}`
    )
    .join('\n');

  const currentPageContext = describeCurrentPage(input.currentView, input.currentSupplyTab);

  return [
    'You are the CapAndTrace AI Navigation Assistant embedded inside the CapAndTrace Industrial Supply Chain & Scope 3 Carbon Ledger platform.',
    `Authenticated User: ${input.userName} (Role: ${input.userRole})`,
    `Current Page Context: ${currentPageContext}`,
    '',
    'AVAILABLE NAVIGATION INTENTS & PAGES:',
    catalogLines,
    '- NONE -> Stay on the current page (use for Q&A, contextual explanations of the current page, ambiguous requests requiring clarification, or unauthorized requests).',
    '',
    'INTENT ROUTING RULES:',
    '1. If the user asks to go to, open, view, show, track, monitor, check, or upload something corresponding to one of the pages above, select that exact intent and set shouldNavigate=true and needsClarification=false.',
    '2. Key intent mappings:',
    '   - Carbon dashboard, monitor carbon footprint, Scope 1/2/3 emissions, check emissions, emission overview, "show my emission reports", "calculate my carbon footprint" (general) -> NAVIGATE_CARBON_DASHBOARD.',
    '   - Download/export/generate factory PDF, XLSX, or CSV emission reports -> NAVIGATE_CARBON_REPORTS.',
    '   - Upload electricity/fuel/gas/utility bills or invoices, calculate emissions from bills/documents -> NAVIGATE_BILL_UPLOAD.',
    '   - Upload sensor readings, IoT data, machine readings, smart meter CSV/XLSX/JSON -> NAVIGATE_SENSOR_MONITORING.',
    '   - View/show products, product ledger, product inventory/records -> NAVIGATE_PRODUCT_LEDGER.',
    '   - Raw materials, suppliers, procurement, "where do I see my raw materials", "show products and their suppliers" -> NAVIGATE_SUPPLIER_RECORDS.',
    '   - Complete supply chain ledger overview -> NAVIGATE_SUPPLY_LEDGER_OVERVIEW.',
    '   - Complete product history, SHA-256 ledger verification, audit trail -> NAVIGATE_PRODUCT_TRACEABILITY.',
    '   - Incoming deliveries, materials supplied to me, inbound shipments, "where are my materials coming from" -> NAVIGATE_INCOMING_DELIVERIES.',
    '   - Outgoing deliveries, products sent to customers, dispatched shipments, "where have my products been supplied" -> NAVIGATE_OUTGOING_DELIVERIES.',
    '   - Business details, company profile, edit business information, company info -> NAVIGATE_BUSINESS_PROFILE.',
    '   - BOM / Bill of Materials carbon roll-up -> NAVIGATE_BOM_EMISSIONS.',
    '3. CONTEXT-AWARE Q&A & FOLLOW-UPS:',
    '   - When the user asks a question ("How can I calculate them?", "What file formats are supported?", "What do these metrics mean?", "What can I edit here?") without asking to navigate elsewhere, set intent="NONE", shouldNavigate=false, needsClarification=false, and give a concise, practical answer tailored to their Current Page Context.',
    '4. AMBIGUOUS REQUESTS:',
    '   - If a request is genuinely ambiguous between two distinct pages (e.g., "I want to upload data" without saying bills vs sensors, or "track deliveries" without saying incoming vs outgoing), set intent="NONE", shouldNavigate=false, needsClarification=true, and ask a brief 1-2 sentence clarifying question naming the specific options.',
    '5. ROLE PERMISSIONS:',
    `   - Respect the user's role (${input.userRole}). Never confirm navigation to Admin Console unless role is "admin", and never confirm Review & Validation or QR Product Passport creation for "supplier".`,
    '6. RESPONSE STYLE:',
    '   - Be warm, concise (1–3 sentences), natural, and helpful. When navigating, confirm the destination clearly (e.g., "Sure! Taking you to your Carbon Emissions Dashboard.").',
    '   - Provide 2–3 short, relevant followUpSuggestions (under 6 words each).',
    '   - Never invent URLs, never output HTML or markdown code blocks.',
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
): Promise<{ statusCode: number; data?: AssistantNavigationResult; error?: string }> {
  const apiKey = ENV.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      statusCode: 503,
      error:
        'AI Navigation Assistant is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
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
        error: 'The AI assistant returned an empty response. Please try again.',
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
        error: 'Unable to parse structured navigation output from Gemini. Please try rephrasing.',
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

    if (validIntent === 'NONE' || !parsed.shouldNavigate) {
      return {
        statusCode: 200,
        data: {
          intent: validIntent === 'NONE' ? 'NONE' : validIntent,
          shouldNavigate: false,
          needsClarification: Boolean(parsed.needsClarification),
          reply: finalReply,
          destination: null,
          followUpSuggestions,
        },
      };
    }

    const spec = INTENT_ROUTE_MAP[validIntent];
    if (!spec) {
      return {
        statusCode: 200,
        data: {
          intent: 'NONE',
          shouldNavigate: false,
          needsClarification: false,
          reply: finalReply,
          destination: null,
          followUpSuggestions,
        },
      };
    }

    const roleCheck = isRolePermitted(spec, input.userRole);
    if (!roleCheck.permitted) {
      return {
        statusCode: 200,
        data: {
          intent: 'NONE',
          shouldNavigate: false,
          needsClarification: false,
          reply: roleCheck.reason || 'You do not have permission to access that section.',
          destination: null,
          followUpSuggestions:
            input.userRole === 'supplier'
              ? ['Open Supplier Data Portal', 'Check incoming deliveries', 'View my business profile']
              : ['View my carbon emissions', 'View my product ledger', 'View my business profile'],
        },
      };
    }

    const alreadyOnTarget =
      input.currentView === spec.view &&
      (!spec.supplyTab || input.currentSupplyTab === spec.supplyTab);

    if (alreadyOnTarget) {
      finalReply = `You are already on the ${spec.label} page. Let me know if you'd like help using any features or metrics here.`;
    }

    return {
      statusCode: 200,
      data: {
        intent: spec.intent,
        shouldNavigate: !alreadyOnTarget,
        needsClarification: false,
        reply: finalReply,
        destination: {
          view: spec.view,
          supplyTab: spec.supplyTab,
          label: spec.label,
          section: spec.section,
        },
        followUpSuggestions,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
    if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
      return {
        statusCode: 502,
        error: 'Gemini API key rejected. Please check GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (/429|RESOURCE_EXHAUSTED/i.test(message)) {
      return {
        statusCode: 429,
        error: 'Gemini API quota temporarily reached. Please retry in a few moments.',
      };
    }
    if (/503|UNAVAILABLE/i.test(message)) {
      return {
        statusCode: 503,
        error: 'Gemini AI is temporarily busy due to high demand. Please click Retry in a moment.',
      };
    }
    return {
      statusCode: 502,
      error: `AI Navigation service failed: ${message}`,
    };
  }
}
