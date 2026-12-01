import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { GoogleGenAI, Type, type GenerateContentResponse } from '@google/genai';
import {
  SYMBOL_SPECS,
  TIMEFRAME_SECONDS,
  buildDemoQuotes,
  createDemoEconomicCalendar,
  createInitialDemoTrades,
  generateDemoCandles,
} from './src/server/marketEngine.ts';
import type {
  AIAnalysisResult,
  AIProviderId,
  CandlePoint,
  IntegrationStatus,
  SymbolCode,
  Timeframe,
  TradeRecord,
} from './src/types/trading.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral HMAC signing key if SESSION_SECRET is not provided
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface WorkspaceSession {
  userId: string;
  email: string;
  displayName: string;
  mode: 'demo-readonly' | 'authenticated';
  issuedAt: number;
}

// In-memory state (keeps all broker credentials and API keys strictly on backend)
const runtimeState = {
  trades: createInitialDemoTrades(),
  calendar: createDemoEconomicCalendar(),
  mt5Config: {
    connected: false,
    bridgeUrl: '',
    apiToken: '',
    accountId: 'Demo-510924',
    serverName: 'Demo-Server (Read-Only)',
    lastVerifiedAt: null as string | null,
    error: null as string | null,
  },
  aiConfig: {
    activeProvider: 'gemini' as AIProviderId,
    activeModel: 'gemini-4-hydrogen',
    groqApiKey: process.env.GROQ_API_KEY || '',
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
    ollamaUrl: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
  },
  marketConfig: {
    tradingViewWidgetEnabled: false,
  },
  claimedPasscodeHash: null as { salt: string; hash: string } | null,
};

function signToken(payload: WorkspaceSession): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): WorkspaceSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as WorkspaceSession;
    if (!parsed.userId || !parsed.issuedAt) return null;
    if (Date.now() - parsed.issuedAt > 1000 * 60 * 60 * 24) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashPasscode(passcode: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasscode(passcode: string, stored: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(passcode, stored.salt, 64);
  const target = Buffer.from(stored.hash, 'hex');
  return derived.length === target.length && crypto.timingSafeEqual(derived, target);
}

function validateExternalUrl(rawUrl: string, allowLocalhost: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  // Always block cloud metadata and link-local addresses
  if (host === '169.254.169.254' || host.startsWith('169.254.') || host === 'metadata.google.internal') {
    throw new Error('Link-local and metadata endpoints are blocked.');
  }
  if (!allowLocalhost) {
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      throw new Error('Private network addresses are not permitted for remote bridge connections.');
    }
  }
  return parsed;
}

function isValidSymbol(value: unknown): value is SymbolCode {
  return typeof value === 'string' && value in SYMBOL_SPECS;
}

function isValidTimeframe(value: unknown): value is Timeframe {
  return typeof value === 'string' && value in TIMEFRAME_SECONDS;
}

function computeTechnicalSummary(candles: CandlePoint[]) {
  if (candles.length < 20) {
    return {
      latestClose: candles[candles.length - 1]?.close ?? 0,
      ema20: 0,
      ema50: 0,
      rsi14: 50,
      recentHigh: 0,
      recentLow: 0,
      atr14: 0,
    };
  }
  const closes = candles.map((c) => c.close);
  const calcEma = (values: number[], period: number) => {
    const k = 2 / (period + 1);
    let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
    }
    return ema;
  };
  const ema20 = calcEma(closes, 20);
  const ema50 = closes.length >= 50 ? calcEma(closes, 50) : ema20;

  let gains = 0;
  let losses = 0;
  const rsiStart = Math.max(1, closes.length - 14);
  for (let i = rsiStart; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  const rsi14 = losses === 0 ? 100 : 100 - 100 / (1 + rs);

  const recentSlice = candles.slice(-30);
  const recentHigh = Math.max(...recentSlice.map((c) => c.high));
  const recentLow = Math.min(...recentSlice.map((c) => c.low));

  let trSum = 0;
  for (let i = Math.max(1, candles.length - 14); i < candles.length; i++) {
    const cur = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(cur.high - cur.low, Math.abs(cur.high - prevClose), Math.abs(cur.low - prevClose));
    trSum += tr;
  }
  const atr14 = trSum / 14;

  return {
    latestClose: closes[closes.length - 1],
    ema20,
    ema50,
    rsi14,
    recentHigh,
    recentLow,
    atr14,
  };
}

function getIntegrationStatus(): IntegrationStatus {
  return {
    mt5: {
      connected: runtimeState.mt5Config.connected,
      mode: runtimeState.mt5Config.connected ? 'bridge' : 'demo',
      accountId: runtimeState.mt5Config.accountId,
      serverName: runtimeState.mt5Config.serverName,
      lastVerifiedAt: runtimeState.mt5Config.lastVerifiedAt,
      error: runtimeState.mt5Config.error,
    },
    ai: {
      activeProvider: runtimeState.aiConfig.activeProvider,
      activeModel: runtimeState.aiConfig.activeModel,
      geminiServerConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
      groqConfigured: Boolean(runtimeState.aiConfig.groqApiKey),
      openrouterConfigured: Boolean(runtimeState.aiConfig.openrouterApiKey),
      ollamaConfigured: Boolean(runtimeState.aiConfig.ollamaUrl),
      ollamaUrl: runtimeState.aiConfig.ollamaUrl,
    },
    marketData: {
      sourceLabel: runtimeState.mt5Config.connected ? 'MT5 Bridge Live' : 'Demo Feed (Simulated)',
      isDemo: !runtimeState.mt5Config.connected,
      tradingViewWidgetEnabled: runtimeState.marketConfig.tradingViewWidgetEnabled,
    },
  };
}

function requireWorkspaceAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Workspace session token required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired workspace session.' });
    return;
  }
  (req as Request & { workspaceSession?: WorkspaceSession }).workspaceSession = session;
  next();
}

async function runGeminiAnalysis(prompt: string, model: string): Promise<Record<string, unknown>> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error('Gemini API key is not configured in server secrets (Settings > Secrets).'),
      { statusCode: 400 }
    );
  }
  const allowedModels = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  const safeModel = allowedModels.has(model) ? model : 'gemini-4-hydrogen';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: safeModel,
    contents: prompt,
    config: {
      systemInstruction:
        'You are an institutional quantitative market analyst inside TradeSpace AI. Ground every observation strictly in the OHLC metrics, technical indicators, and journal records supplied. Never invent historical fills, never state guaranteed trading signals, and never fabricate accuracy percentages. Be concise, precise, and structured.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          trend: { type: Type.STRING, description: 'Concise market trend label and bias.' },
          structure: { type: Type.STRING, description: 'Price action structure (HH/HL, LH/LL, range).' },
          momentum: { type: Type.STRING, description: 'Momentum assessment citing RSI and candle displacement.' },
          volatility: { type: Type.STRING, description: 'Volatility regime citing ATR relative to price.' },
          supportLevels: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '2 to 3 key numeric support levels grounded in the supplied price range.',
          },
          resistanceLevels: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
            description: '2 to 3 key numeric resistance levels grounded in the supplied price range.',
          },
          bullishScenario: { type: Type.STRING, description: 'Conditional bullish thesis with invalidation level.' },
          bearishScenario: { type: Type.STRING, description: 'Conditional bearish thesis with invalidation level.' },
          riskFactors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 3 concrete risk factors or macro catalysts.',
          },
          conclusion: {
            type: Type.STRING,
            description: 'Objective analytical summary (2-3 sentences) without trade guarantees.',
          },
        },
        required: [
          'trend',
          'structure',
          'momentum',
          'volatility',
          'supportLevels',
          'resistanceLevels',
          'bullishScenario',
          'bearishScenario',
          'riskFactors',
          'conclusion',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw Object.assign(new Error('Gemini returned an empty response.'), { statusCode: 502 });
  }
  return JSON.parse(rawText) as Record<string, unknown>;
}

async function runOpenAICompatibleAnalysis(
  endpoint: string,
  apiKey: string | null,
  model: string,
  prompt: string,
  extraHeaders?: Record<string, string>
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extraHeaders ?? {}),
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content:
            'You are an institutional market analyst. Return ONLY valid JSON with keys: trend (string), structure (string), momentum (string), volatility (string), supportLevels (number[]), resistanceLevels (number[]), bullishScenario (string), bearishScenario (string), riskFactors (string[]), conclusion (string). Ground every number strictly in the supplied market data. Never fabricate accuracy percentages or guaranteed signals.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(
      new Error(`Provider request failed (${res.status}): ${errText.slice(0, 220) || res.statusText}`),
      { statusCode: 502 }
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    message?: { content?: string };
  };
  const content = data.choices?.[0]?.message?.content ?? data.message?.content ?? '';
  if (!content) {
    throw Object.assign(new Error('AI provider returned an empty completion.'), { statusCode: 502 });
  }

  const cleaned = content.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Auth routes
  app.get('/api/auth/session', (req, res) => {
    const authHeader = req.headers.authorization;
    const hasCustomPasscode = Boolean(
      (process.env.WORKSPACE_PASSCODE && process.env.WORKSPACE_PASSCODE.trim()) ||
        runtimeState.claimedPasscodeHash
    );
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const verified = verifyToken(authHeader.slice(7).trim());
      if (verified) {
        res.json({ authenticated: true, session: verified, hasCustomPasscode });
        return;
      }
    }
    res.json({ authenticated: false, session: null, hasCustomPasscode });
  });

  app.post('/api/auth/session', (_req, res) => {
    const session: WorkspaceSession = {
      userId: 'trader-demo-01',
      email: 'desk@tradespace.local',
      displayName: 'Quantitative Desk',
      mode: 'demo-readonly',
      issuedAt: Date.now(),
    };
    const token = signToken(session);
    res.json({ token, session });
  });

  app.post('/api/auth/claim-password', (req, res) => {
    const { passcode } = req.body as { passcode?: unknown };
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    if (process.env.WORKSPACE_PASSCODE && process.env.WORKSPACE_PASSCODE.trim()) {
      res.status(409).json({ error: 'Workspace passcode is already managed via environment secrets.' });
      return;
    }
    if (runtimeState.claimedPasscodeHash) {
      res.status(409).json({ error: 'Workspace passcode has already been claimed.' });
      return;
    }
    runtimeState.claimedPasscodeHash = hashPasscode(passcode.trim());
    const session: WorkspaceSession = {
      userId: 'trader-owner-01',
      email: 'owner@tradespace.local',
      displayName: 'Primary Trader',
      mode: 'authenticated',
      issuedAt: Date.now(),
    };
    res.json({ token: signToken(session), session });
  });

  app.post('/api/auth/login', (req, res) => {
    const { passcode, email } = req.body as { passcode?: unknown; email?: unknown };
    const envPasscode = process.env.WORKSPACE_PASSCODE?.trim();

    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    let valid = false;
    if (envPasscode) {
      const a = Buffer.from(passcode.trim());
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (runtimeState.claimedPasscodeHash) {
      valid = verifyPasscode(passcode.trim(), runtimeState.claimedPasscodeHash);
    } else {
      res.status(400).json({ error: 'No workspace passcode configured yet. Set one first or continue in Demo mode.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid workspace passcode.' });
      return;
    }

    const session: WorkspaceSession = {
      userId: 'trader-owner-01',
      email: typeof email === 'string' && email.includes('@') ? email.trim() : 'owner@tradespace.local',
      displayName: 'Primary Trader',
      mode: 'authenticated',
      issuedAt: Date.now(),
    };
    res.json({ token: signToken(session), session });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // Market data endpoints
  app.get('/api/market/quotes', requireWorkspaceAuth, (_req, res) => {
    const quotes = buildDemoQuotes();
    res.json({
      quotes,
      isDemo: !runtimeState.mt5Config.connected,
      source: runtimeState.mt5Config.connected ? 'MT5 Bridge' : 'Demo Feed',
    });
  });

  app.get('/api/market/ohlc', requireWorkspaceAuth, async (req, res) => {
    const symbolParam = req.query.symbol;
    const timeframeParam = req.query.timeframe;
    const symbol: SymbolCode = isValidSymbol(symbolParam) ? symbolParam : 'XAUUSD';
    const timeframe: Timeframe = isValidTimeframe(timeframeParam) ? timeframeParam : '1H';

    if (runtimeState.mt5Config.connected && runtimeState.mt5Config.bridgeUrl) {
      try {
        const target = new URL('/ohlc', runtimeState.mt5Config.bridgeUrl);
        target.searchParams.set('symbol', symbol);
        target.searchParams.set('timeframe', timeframe);
        const bridgeRes = await fetch(target.toString(), {
          headers: runtimeState.mt5Config.apiToken
            ? { Authorization: `Bearer ${runtimeState.mt5Config.apiToken}` }
            : {},
          signal: AbortSignal.timeout(4000),
        });
        if (bridgeRes.ok) {
          const bridgeJson = (await bridgeRes.json()) as { candles?: CandlePoint[] };
          if (Array.isArray(bridgeJson.candles) && bridgeJson.candles.length > 0) {
            res.json({
              symbol,
              timeframe,
              candles: bridgeJson.candles,
              source: 'MT5 Bridge',
              isDemo: false,
            });
            return;
          }
        }
      } catch {
        // Mark bridge error cleanly and fall back explicitly labeled as demo
        runtimeState.mt5Config.connected = false;
        runtimeState.mt5Config.error = 'MT5 Bridge unreachable during OHLC poll.';
      }
    }

    const candles = generateDemoCandles(symbol, timeframe, 220);
    res.json({
      symbol,
      timeframe,
      candles,
      source: 'Demo Feed',
      isDemo: true,
    });
  });

  // Trading Journal endpoints
  app.get('/api/journal', requireWorkspaceAuth, (_req, res) => {
    res.json({
      trades: runtimeState.trades,
      isDemo: !runtimeState.mt5Config.connected,
    });
  });

  app.post('/api/journal', requireWorkspaceAuth, (req, res) => {
    const body = req.body as Partial<TradeRecord>;
    if (!isValidSymbol(body.symbol)) {
      res.status(400).json({ error: 'Valid symbol is required.' });
      return;
    }
    const side = body.side === 'SELL' ? 'SELL' : 'BUY';
    const lotSize = typeof body.lotSize === 'number' && body.lotSize > 0 ? Number(body.lotSize.toFixed(2)) : 0.1;
    const entryPrice = typeof body.entryPrice === 'number' && body.entryPrice > 0 ? body.entryPrice : SYMBOL_SPECS[body.symbol].basePrice;
    const exitPrice = typeof body.exitPrice === 'number' && body.exitPrice > 0 ? body.exitPrice : null;
    const stopLoss = typeof body.stopLoss === 'number' ? body.stopLoss : entryPrice * (side === 'BUY' ? 0.995 : 1.005);
    const takeProfit = typeof body.takeProfit === 'number' ? body.takeProfit : entryPrice * (side === 'BUY' ? 1.01 : 0.99);
    const netPnl = typeof body.netPnl === 'number' ? Number(body.netPnl.toFixed(2)) : 0;
    const nowIso = new Date().toISOString();

    const newTrade: TradeRecord = {
      id: `tr-${Date.now()}`,
      ticketId: `MT5-${Math.floor(905000 + Math.random() * 9000)}`,
      account: typeof body.account === 'string' && body.account.trim() ? body.account.trim() : 'Demo Main · #510924',
      symbol: body.symbol,
      side,
      lotSize,
      entryPrice,
      exitPrice,
      stopLoss,
      takeProfit,
      openTime: nowIso,
      closeTime: exitPrice !== null ? nowIso : null,
      netPnl,
      commission: Number((-lotSize * 7).toFixed(2)),
      swap: 0,
      status: exitPrice !== null ? 'Closed' : 'Open',
      setupTag: typeof body.setupTag === 'string' && body.setupTag.trim() ? body.setupTag.trim() : 'Manual Journal Entry',
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
      rMultiple: typeof body.rMultiple === 'number' ? Number(body.rMultiple.toFixed(2)) : 0,
      isDemo: true,
    };
    runtimeState.trades = [newTrade, ...runtimeState.trades];
    res.status(201).json({ trade: newTrade });
  });

  app.patch('/api/journal/:id', requireWorkspaceAuth, (req, res) => {
    const id = req.params.id;
    const idx = runtimeState.trades.findIndex((t) => t.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Trade record not found.' });
      return;
    }
    const { notes, setupTag } = req.body as { notes?: unknown; setupTag?: unknown };
    const current = runtimeState.trades[idx];
    const updated: TradeRecord = {
      ...current,
      notes: typeof notes === 'string' ? notes.slice(0, 1000) : current.notes,
      setupTag: typeof setupTag === 'string' && setupTag.trim() ? setupTag.trim().slice(0, 64) : current.setupTag,
    };
    runtimeState.trades[idx] = updated;
    res.json({ trade: updated });
  });

  // Economic calendar
  app.get('/api/calendar', requireWorkspaceAuth, (_req, res) => {
    res.json({ events: runtimeState.calendar, isDemo: true });
  });

  // Integration status & configuration (secrets never echoed back)
  app.get('/api/integrations/status', requireWorkspaceAuth, (_req, res) => {
    res.json(getIntegrationStatus());
  });

  app.post('/api/integrations/mt5/test', requireWorkspaceAuth, async (req, res) => {
    const { bridgeUrl, apiToken, accountId, serverName } = req.body as {
      bridgeUrl?: unknown;
      apiToken?: unknown;
      accountId?: unknown;
      serverName?: unknown;
    };

    if (typeof bridgeUrl !== 'string' || !bridgeUrl.trim()) {
      res.status(400).json({ error: 'MT5 Bridge URL is required to verify live connection.' });
      return;
    }

    let validated: URL;
    try {
      validated = validateExternalUrl(bridgeUrl, false);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid bridge URL.' });
      return;
    }

    try {
      const healthUrl = new URL('/health', validated);
      const bridgeRes = await fetch(healthUrl.toString(), {
        headers: typeof apiToken === 'string' && apiToken.trim() ? { Authorization: `Bearer ${apiToken.trim()}` } : {},
        signal: AbortSignal.timeout(4500),
      });

      if (!bridgeRes.ok) {
        runtimeState.mt5Config.connected = false;
        runtimeState.mt5Config.error = `Bridge returned HTTP ${bridgeRes.status}`;
        res.status(502).json({
          error: `MT5 Bridge verification failed (HTTP ${bridgeRes.status}). Workspace remains on Demo Feed.`,
          status: getIntegrationStatus(),
        });
        return;
      }

      runtimeState.mt5Config = {
        connected: true,
        bridgeUrl: validated.origin,
        apiToken: typeof apiToken === 'string' ? apiToken.trim() : '',
        accountId: typeof accountId === 'string' && accountId.trim() ? accountId.trim() : 'MT5-Live',
        serverName: typeof serverName === 'string' && serverName.trim() ? serverName.trim() : validated.host,
        lastVerifiedAt: new Date().toISOString(),
        error: null,
      };
      res.json({ ok: true, status: getIntegrationStatus() });
    } catch (err) {
      runtimeState.mt5Config.connected = false;
      runtimeState.mt5Config.error = err instanceof Error ? err.message : 'Connection failed';
      res.status(502).json({
        error: `Could not reach MT5 Bridge (${runtimeState.mt5Config.error}). Workspace remains on Demo Feed.`,
        status: getIntegrationStatus(),
      });
    }
  });

  app.post('/api/integrations/mt5/disconnect', requireWorkspaceAuth, (_req, res) => {
    runtimeState.mt5Config = {
      connected: false,
      bridgeUrl: '',
      apiToken: '',
      accountId: 'Demo-510924',
      serverName: 'Demo-Server (Read-Only)',
      lastVerifiedAt: null,
      error: null,
    };
    res.json({ status: getIntegrationStatus() });
  });

  app.post('/api/integrations/ai/config', requireWorkspaceAuth, (req, res) => {
    const { activeProvider, activeModel, groqApiKey, openrouterApiKey, ollamaUrl } = req.body as {
      activeProvider?: unknown;
      activeModel?: unknown;
      groqApiKey?: unknown;
      openrouterApiKey?: unknown;
      ollamaUrl?: unknown;
    };

    const validProviders: AIProviderId[] = ['gemini', 'groq', 'openrouter', 'ollama'];
    if (typeof activeProvider === 'string' && validProviders.includes(activeProvider as AIProviderId)) {
      runtimeState.aiConfig.activeProvider = activeProvider as AIProviderId;
    }
    if (typeof activeModel === 'string' && activeModel.trim()) {
      runtimeState.aiConfig.activeModel = activeModel.trim().slice(0, 80);
    }
    if (typeof groqApiKey === 'string' && groqApiKey.trim()) {
      runtimeState.aiConfig.groqApiKey = groqApiKey.trim();
    }
    if (typeof openrouterApiKey === 'string' && openrouterApiKey.trim()) {
      runtimeState.aiConfig.openrouterApiKey = openrouterApiKey.trim();
    }
    if (typeof ollamaUrl === 'string' && ollamaUrl.trim()) {
      try {
        const parsed = validateExternalUrl(ollamaUrl, true);
        runtimeState.aiConfig.ollamaUrl = parsed.origin;
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Ollama URL.' });
        return;
      }
    }

    res.json({ status: getIntegrationStatus() });
  });

  app.post('/api/integrations/market/config', requireWorkspaceAuth, (req, res) => {
    const { tradingViewWidgetEnabled } = req.body as { tradingViewWidgetEnabled?: unknown };
    if (typeof tradingViewWidgetEnabled === 'boolean') {
      runtimeState.marketConfig.tradingViewWidgetEnabled = tradingViewWidgetEnabled;
    }
    res.json({ status: getIntegrationStatus() });
  });

  // AI Market Analyst endpoint
  app.post('/api/ai/analyze', requireWorkspaceAuth, async (req, res) => {
    const {
      symbol,
      timeframe,
      mode,
      customQuestion,
      provider,
      model,
      focusedTradeId,
    } = req.body as {
      symbol?: unknown;
      timeframe?: unknown;
      mode?: unknown;
      customQuestion?: unknown;
      provider?: unknown;
      model?: unknown;
      focusedTradeId?: unknown;
    };

    const safeSymbol: SymbolCode = isValidSymbol(symbol) ? symbol : 'XAUUSD';
    const safeTimeframe: Timeframe = isValidTimeframe(timeframe) ? timeframe : '1H';
    const validModes = new Set(['chart', 'trend', 'trades', 'conclusion', 'custom']);
    const safeMode = typeof mode === 'string' && validModes.has(mode)
      ? (mode as AIAnalysisResult['mode'])
      : 'chart';

    const selectedProvider: AIProviderId =
      provider === 'groq' || provider === 'openrouter' || provider === 'ollama' || provider === 'gemini'
        ? provider
        : runtimeState.aiConfig.activeProvider;
    const selectedModel =
      typeof model === 'string' && model.trim() ? model.trim() : runtimeState.aiConfig.activeModel;

    const candles = generateDemoCandles(safeSymbol, safeTimeframe, 120);
    const stats = computeTechnicalSummary(candles);
    const recentCandles = candles.slice(-16).map((c) => ({
      t: new Date(c.time * 1000).toISOString().slice(11, 16),
      o: c.open,
      h: c.high,
      l: c.low,
      c: c.close,
    }));

    const relevantTrades = runtimeState.trades
      .filter((t) => (focusedTradeId ? t.id === focusedTradeId : t.symbol === safeSymbol || safeMode === 'trades'))
      .slice(0, 8)
      .map((t) => ({
        ticket: t.ticketId,
        symbol: t.symbol,
        side: t.side,
        lot: t.lotSize,
        entry: t.entryPrice,
        exit: t.exitPrice,
        sl: t.stopLoss,
        tp: t.takeProfit,
        pnl: t.netPnl,
        r: t.rMultiple,
        setup: t.setupTag,
        status: t.status,
      }));

    const upcomingHighImpact = runtimeState.calendar
      .filter((e) => e.impact === 'High')
      .slice(0, 4)
      .map((e) => `${e.currency} ${e.title} (${e.time.slice(0, 16)})`);

    const dataBasis = `${safeSymbol} ${safeTimeframe} (${runtimeState.mt5Config.connected ? 'MT5 Bridge' : 'Demo Feed'}) · ${candles.length} bars · ${relevantTrades.length} trades`;

    const prompt = [
      `Task mode: ${safeMode.toUpperCase()}`,
      `Instrument: ${safeSymbol} (${SYMBOL_SPECS[safeSymbol].name}) on ${safeTimeframe} timeframe.`,
      `Data source: ${runtimeState.mt5Config.connected ? 'MT5 Bridge' : 'Simulated Demo Feed'}.`,
      `Computed metrics:`,
      `- Latest close: ${stats.latestClose}`,
      `- EMA(20): ${stats.ema20.toFixed(SYMBOL_SPECS[safeSymbol].decimals)}`,
      `- EMA(50): ${stats.ema50.toFixed(SYMBOL_SPECS[safeSymbol].decimals)}`,
      `- RSI(14): ${stats.rsi14.toFixed(1)}`,
      `- 30-bar High/Low: ${stats.recentHigh} / ${stats.recentLow}`,
      `- ATR(14): ${stats.atr14.toFixed(SYMBOL_SPECS[safeSymbol].decimals)}`,
      `Last 16 OHLC bars: ${JSON.stringify(recentCandles)}`,
      `Journal trades context: ${JSON.stringify(relevantTrades)}`,
      `Upcoming high-impact macro events: ${upcomingHighImpact.join('; ')}`,
      typeof customQuestion === 'string' && customQuestion.trim()
        ? `User question: ${customQuestion.trim().slice(0, 500)}`
        : '',
      'Provide strictly grounded technical & journal evaluation without guaranteed signals or fabricated prediction percentages.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      let parsed: Record<string, unknown>;
      if (selectedProvider === 'gemini') {
        parsed = await runGeminiAnalysis(prompt, selectedModel);
      } else if (selectedProvider === 'groq') {
        if (!runtimeState.aiConfig.groqApiKey) {
          res.status(400).json({ error: 'Groq API key is not configured in API Integrations.' });
          return;
        }
        parsed = await runOpenAICompatibleAnalysis(
          'https://api.groq.com/openai/v1/chat/completions',
          runtimeState.aiConfig.groqApiKey,
          selectedModel || 'llama-3.3-70b-versatile',
          prompt
        );
      } else if (selectedProvider === 'openrouter') {
        if (!runtimeState.aiConfig.openrouterApiKey) {
          res.status(400).json({ error: 'OpenRouter API key is not configured in API Integrations.' });
          return;
        }
        parsed = await runOpenAICompatibleAnalysis(
          'https://openrouter.ai/api/v1/chat/completions',
          runtimeState.aiConfig.openrouterApiKey,
          selectedModel || 'meta-llama/llama-3.3-70b-instruct:free',
          prompt,
          { 'X-Title': 'TradeSpace AI' }
        );
      } else {
        const ollamaEndpoint = new URL('/v1/chat/completions', runtimeState.aiConfig.ollamaUrl).toString();
        parsed = await runOpenAICompatibleAnalysis(
          ollamaEndpoint,
          null,
          selectedModel || 'llama3.1',
          prompt
        );
      }

      const toNumArray = (val: unknown): number[] =>
        Array.isArray(val) ? val.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 4) : [];
      const toStrArray = (val: unknown): string[] =>
        Array.isArray(val) ? val.filter((s): s is string => typeof s === 'string').slice(0, 4) : [];

      const result: AIAnalysisResult = {
        id: `ai-${Date.now()}`,
        mode: safeMode,
        symbol: safeSymbol,
        timeframe: safeTimeframe,
        provider: selectedProvider,
        model: selectedModel,
        trend: typeof parsed.trend === 'string' ? parsed.trend : 'Neutral / Range-Bound',
        structure: typeof parsed.structure === 'string' ? parsed.structure : 'Consolidating near mid-range',
        momentum: typeof parsed.momentum === 'string' ? parsed.momentum : `RSI(14) at ${stats.rsi14.toFixed(1)}`,
        volatility: typeof parsed.volatility === 'string' ? parsed.volatility : `ATR(14) ${stats.atr14.toFixed(2)}`,
        supportLevels: toNumArray(parsed.supportLevels),
        resistanceLevels: toNumArray(parsed.resistanceLevels),
        bullishScenario: typeof parsed.bullishScenario === 'string' ? parsed.bullishScenario : '',
        bearishScenario: typeof parsed.bearishScenario === 'string' ? parsed.bearishScenario : '',
        riskFactors: toStrArray(parsed.riskFactors),
        conclusion: typeof parsed.conclusion === 'string' ? parsed.conclusion : '',
        timestamp: new Date().toISOString(),
        dataBasis,
      };

      res.json({ analysis: result });
    } catch (err) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message = err instanceof Error ? err.message : 'AI analysis failed.';
      res.status(statusCode).json({ error: message });
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TradeSpace AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TradeSpace AI server:', err);
  process.exit(1);
});
