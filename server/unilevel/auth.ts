import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response, NextFunction } from 'express';
import type { UnilevelServerConfig } from './config.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type AuthenticatedRole = 'admin' | 'checker' | 'agent' | 'customer';

export interface AuthenticatedActor {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  role: AuthenticatedRole;
  isAdmin: boolean;
  isChecker: boolean;
}

export type TokenVerifierFn = (idToken: string) => Promise<{
  uid: string;
  email: string;
  name?: string;
  emailVerified: boolean;
  roleClaim?: string;
} | null>;

let cachedApiKey: string | null = null;

function getFirebaseWebApiKey(): string | null {
  if (cachedApiKey !== null) return cachedApiKey;
  if (process.env.FIREBASE_WEB_API_KEY?.trim()) {
    cachedApiKey = process.env.FIREBASE_WEB_API_KEY.trim();
    return cachedApiKey;
  }
  try {
    const configPath = path.resolve(__dirname, '..', '..', 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: unknown };
    cachedApiKey = typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;
  } catch {
    cachedApiKey = null;
  }
  return cachedApiKey;
}

/**
 * Default Firebase ID token verifier:
 *  - When FIREBASE_ADMIN_ENABLED is true, uses firebase-admin/auth verifyIdToken().
 *  - Otherwise uses Firebase Identity Toolkit accounts:lookup (requires no IAM / service account key).
 */
export function createFirebaseTokenVerifier(config: UnilevelServerConfig): TokenVerifierFn {
  return async (idToken: string) => {
    if (!idToken || idToken.length > 4096) return null;

    if (config.firebaseAdminEnabled) {
      try {
        const [{ getApps }, { getAuth }] = await Promise.all([
          import('firebase-admin/app'),
          import('firebase-admin/auth'),
        ]);
        if (getApps().length > 0) {
          const decoded = await getAuth().verifyIdToken(idToken, true);
          if (!decoded.uid || !decoded.email) return null;
          return {
            uid: decoded.uid,
            email: decoded.email.toLowerCase(),
            name: typeof decoded.name === 'string' ? decoded.name : undefined,
            emailVerified: decoded.email_verified === true,
            roleClaim: typeof decoded.role === 'string' ? decoded.role : undefined,
          };
        }
      } catch {
        return null;
      }
    }

    const apiKey = getFirebaseWebApiKey();
    if (!apiKey) return null;
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          displayName?: string;
          emailVerified?: boolean;
        }>;
      };
      const u = data.users?.[0];
      if (!u?.localId || !u.email) return null;
      return {
        uid: u.localId,
        email: u.email.toLowerCase(),
        name: u.displayName,
        emailVerified: u.emailVerified === true,
      };
    } catch {
      return null;
    }
  };
}

export function resolveActorRole(
  claims: { uid: string; email: string; name?: string; emailVerified: boolean; roleClaim?: string },
  config: UnilevelServerConfig,
  knownAgentRole?: 'customer' | 'agent' | 'admin'
): AuthenticatedActor {
  const emailLower = claims.email.toLowerCase();
  const isAdmin =
    claims.emailVerified &&
    (config.adminEmails.includes(emailLower) || claims.roleClaim === 'admin' || knownAgentRole === 'admin');
  const isChecker =
    claims.emailVerified && (config.checkerEmails.includes(emailLower) || claims.roleClaim === 'checker');

  let role: AuthenticatedRole = 'customer';
  if (isAdmin) role = 'admin';
  else if (isChecker) role = 'checker';
  else if (knownAgentRole === 'agent' || claims.roleClaim === 'agent') role = 'agent';

  return {
    uid: claims.uid,
    email: emailLower,
    displayName: (claims.name || emailLower.split('@')[0] || 'User').slice(0, 120),
    emailVerified: claims.emailVerified,
    role,
    isAdmin,
    isChecker,
  };
}

export interface AuthedRequest extends Request {
  actor?: AuthenticatedActor;
}

export function createAuthMiddleware(
  config: UnilevelServerConfig,
  verifier: TokenVerifierFn,
  lookupAgentRole: (uid: string) => Promise<'customer' | 'agent' | 'admin' | undefined>
) {
  return async (req: AuthedRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Provide a valid Bearer ID token.' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    const claims = await verifier(idToken);
    if (!claims) {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }
    if (!claims.emailVerified) {
      res.status(403).json({ error: 'Verified email address is required for this endpoint.' });
      return;
    }
    const knownRole = await lookupAgentRole(claims.uid);
    req.actor = resolveActorRole(claims, config, knownRole);
    next();
  };
}

export function requireRole(allowed: AuthenticatedRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const actor = req.actor;
    if (!actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const hasAccess =
      allowed.includes(actor.role) ||
      (allowed.includes('admin') && actor.isAdmin) ||
      (allowed.includes('checker') && actor.isChecker);
    if (!hasAccess) {
      res.status(403).json({ error: 'Forbidden: insufficient privileges for this operation.' });
      return;
    }
    next();
  };
}

export function createOriginGuard(config: UnilevelServerConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    if (!origin) {
      next();
      return;
    }
    if (config.allowedOrigins.length === 0) {
      next();
      return;
    }
    const allowed = config.allowedOrigins.includes(origin);
    if (!allowed) {
      res.status(403).json({ error: 'Origin not permitted by server CORS policy.' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Staging-Mode, X-Idempotency-Key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}
