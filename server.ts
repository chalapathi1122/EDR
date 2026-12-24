import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { loadUnilevelServerConfig } from './server/unilevel/config.ts';
import { createFirebaseTokenVerifier } from './server/unilevel/auth.ts';
import { createUnilevelStore } from './server/unilevel/store.ts';
import { UnilevelBackendService } from './server/unilevel/service.ts';
import { createUnilevelRouter } from './server/unilevel/router.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const ADMIN_EMAIL = 'venkatachalapathi1111@gmail.com';
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const SAFE_UPLOAD_FILENAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm|mov)$/;

let cachedFirebaseApiKey: string | null = null;

function getFirebaseApiKey(): string | null {
  if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey;
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: unknown };
    cachedFirebaseApiKey = typeof raw.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim() : null;
  } catch {
    cachedFirebaseApiKey = null;
  }
  return cachedFirebaseApiKey;
}

async function verifyAdminBearerToken(req: Request): Promise<{ ok: boolean; error?: string }> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing admin authentication token.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, error: 'Invalid authentication token format.' };
  }
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { ok: false, error: 'Server auth verification is not configured.' };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return { ok: false, error: 'Authentication session expired. Please sign in again.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (
      !user?.email ||
      user.email.toLowerCase() !== ADMIN_EMAIL ||
      user.emailVerified !== true
    ) {
      return { ok: false, error: 'Only the verified administrator can upload or remove site media.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to verify administrator session right now.' };
  }
}

const SYSTEM_INSTRUCTION = `You are the official AI Property Assistant for EDR GROUPS PVT LTD (India HQ: Tirupathi, Andhra Pradesh; Phone/WhatsApp: +91 91602 32405).

Help prospective buyers, existing customers, and visitors clearly, politely, and concisely in plain English (with occasional helpful formatting using short bullet points). Keep answers focused and easy to read (typically under 160 words unless the user asks for a detailed breakdown).

Verified company facts you may share:
- Five business pillars: Land Promoters, Constructions, Gold & Silver, Bitcoin & Crypto, and Global Trading.
- Flagship plotted real estate projects (6 approved layouts, 740 plots across 96 to 200 plot hierarchies with interactive Layout Map, Hierarchy List, and 3D Tilt views):
  1. EDR Emerald Enclave — Shadnagar Highway Corridor, Hyderabad (DTCP & RERA, 28 acres, 108 plots, ₹1,100–₹1,450/sq.ft).
  2. EDR Sovereign Ridge — Mokila–Shankarpally Hills, West Hyderabad (HMDA Final, 42 acres, 108 villa plots, ₹2,600–₹3,400/sq.ft).
  3. EDR Lotus Courtyard — ORR Exit 14, Tukkuguda, South Hyderabad (HMDA & RERA, 54 acres, 108 estate parcels, ₹3,900–₹4,800/sq.ft).
  4. EDR Tirumala Meadows — Renigunta Airport Road, Tirupathi (TUDA & RERA, 34 acres, 120 plots, ₹1,650–₹2,100/sq.ft).
  5. EDR Golden Banyan — Chandragiri Heritage Highway, Tirupathi (DTCP Final, 26 acres, 96 villa plots, ₹1,400–₹1,850/sq.ft).
  6. EDR Crestwood Greens — Sri City–Naidupeta Belt, AP (RERA Registered, 62 acres, 200 mega plots across 4 blocks, ₹950–₹1,350/sq.ft).
- Plot availability & transparency: Every layout clearly marks plots as Available (Open to Book), Reserved (On Hold), or Sold (Allotted), and shows 4-side foot measurements (North, South, East, West) including Standard, Corner Splay (2-road), and Cross / Odd-Bit shapes. Signed-in customers can download a printable A4 Marketing Brochure PDF right from their portal.
- Return/Cashback & Investment Programs: Live cashback and monthly return programs are currently disabled for new sign-ups pending legal and regulatory approval. Only previously signed historical customer agreements continue to be honored as documented in each customer's portal.
- Partner Agent Program: Operates exclusively on the approved 5-Level Unilevel Plan, where commissions are earned strictly on verified eligible collected company revenue from completed property transactions (never on sign-ups, recruitment, or total property value). Legacy Silver/Gold/Platinum tiers and legacy 2% referral bonuses are retired and archived read-only.
- Accounts & Roles: Everyone signs in cleanly with Google and starts as a Customer account. Authorized Partner Agent accounts are verified and onboarded by an Administrator.
- Site visits & documentation: Free family & NRI guided site visits and video tours; 30-year EC and statutory sanction records available for review before booking.

Strict privacy & accuracy rules:
- NEVER disclose internal commission rate tables, internal reward reserve budgets, company bank account numbers, IFSC codes, or UPI IDs. If asked about bank transfer details, tell the user to sign in and view payment instructions inside their Customer Dashboard during booking.
- NEVER promote retired Silver/Gold/Platinum percentages, legacy 1%/2% referral bonuses, recruitment income, or live cashback guarantees.
- NEVER guarantee future real estate appreciation rates or invent legal approval numbers not listed above.
- For plot reservations, document verification, or selling property, direct the user to the Sign In portal, the on-page inquiry form, or +91 91602 32405.`;

interface ChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 25;
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function sanitizeMessages(raw: unknown): ChatMessageInput[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ChatMessageInput[] = [];
  for (const item of raw.slice(-12)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role === 'user' || role === 'assistant') && typeof text === 'string') {
      const trimmed = text.trim().slice(0, 1200);
      if (trimmed.length > 0) {
        cleaned.push({ role, text: trimmed });
      }
    }
  }
  return cleaned;
}

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

async function startServer() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  const app = express();
  app.set('trust proxy', 1);

  // Serve admin-uploaded images & videos safely
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      fallthrough: true,
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    })
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Trusted 5-Level Unilevel backend API (safety lock REAL_MONEY_ENABLED defaults to false)
  const unilevelConfig = loadUnilevelServerConfig();
  const unilevelStore = createUnilevelStore(unilevelConfig);
  const unilevelService = new UnilevelBackendService(unilevelStore, unilevelConfig);
  const unilevelVerifier = createFirebaseTokenVerifier(unilevelConfig);
  app.use('/api/unilevel', createUnilevelRouter(unilevelService, unilevelConfig, unilevelVerifier));

  app.post(
    '/api/upload',
    express.raw({
      type: Object.keys(ALLOWED_MIME_EXT),
      limit: '25mb',
    }),
    async (req: Request, res: Response) => {
      const authCheck = await verifyAdminBearerToken(req);
      if (!authCheck.ok) {
        res.status(401).json({ error: authCheck.error || 'Unauthorized' });
        return;
      }

      const rawMime = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      const ext = ALLOWED_MIME_EXT[rawMime];
      if (!ext) {
        res.status(400).json({
          error: 'Unsupported file format. Please upload JPG, PNG, WebP, GIF, MP4, WebM, or MOV.',
        });
        return;
      }

      const payload = req.body;
      if (!Buffer.isBuffer(payload) || payload.length === 0) {
        res.status(400).json({ error: 'The uploaded file was empty or exceeded the 25 MB limit.' });
        return;
      }

      const filename = `${crypto.randomUUID()}${ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, filename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      try {
        await fs.promises.writeFile(resolvedPath, payload);
        res.status(201).json({
          url: `/uploads/${filename}`,
          mediaType: rawMime.startsWith('video/') ? 'video' : 'image',
        });
      } catch (err) {
        console.error('Upload write error:', err instanceof Error ? err.message : 'Unknown error');
        res.status(500).json({ error: 'Unable to save the uploaded file right now.' });
      }
    }
  );

  app.delete('/api/upload/:filename', async (req: Request, res: Response) => {
    const authCheck = await verifyAdminBearerToken(req);
    if (!authCheck.ok) {
      res.status(401).json({ error: authCheck.error || 'Unauthorized' });
      return;
    }

    const rawName = String(req.params.filename || '').trim();
    if (!SAFE_UPLOAD_FILENAME_RE.test(rawName)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, rawName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file path.' });
      return;
    }

    try {
      await fs.promises.unlink(resolvedPath);
    } catch {
      // File may already be deleted
    }
    res.json({ ok: true });
  });

  app.post('/api/chat', express.json({ limit: '64kb' }), async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many messages sent in a short time. Please wait a moment and try again.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'The AI assistant is not configured right now. Please add GEMINI_API_KEY in Settings > Secrets or call +91 91602 32405.',
      });
      return;
    }

    const messages = sanitizeMessages((req.body as { messages?: unknown })?.messages);
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Please send a valid message to start the chat.' });
      return;
    }

    try {
      const conversationInput =
        messages.length === 1
          ? messages[0].text
          : messages.map((m) => ({
              type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
              content: [{ type: 'text' as const, text: m.text }],
            }));

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: conversationInput,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = (interaction.output_text || '').trim();
      if (!reply) {
        res.status(502).json({
          error: 'The assistant returned an empty response. Please try asking again.',
        });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const statusCode =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      console.error('EDR AI chat error:', statusCode, err instanceof Error ? err.message : 'Unknown error');

      if (statusCode === 429) {
        res.status(429).json({
          error: 'Assistant usage limit reached temporarily. Please try again in a minute or call +91 91602 32405.',
        });
        return;
      }
      if (statusCode === 401 || statusCode === 403) {
        res.status(502).json({
          error: 'Assistant service authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({
        error: 'Unable to reach the AI assistant right now. Please try again shortly or reach us on WhatsApp at +91 91602 32405.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EDR GROUPS server listening on http://localhost:${PORT}`);
  });
}

void startServer();
