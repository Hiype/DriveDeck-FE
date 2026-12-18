import dotenv from 'dotenv';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';
import { cert, getApp, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  AuthenticatorTransport,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';

if (process.env.ENV_FILE) {
  dotenv.config({ path: process.env.ENV_FILE });
} else {
  dotenv.config();
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const firebaseProjectId = (() => {
  const envProjectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  if (envProjectId && envProjectId !== 'remixed-project-id') {
    return envProjectId;
  }
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  } catch {
    // Ignore missing config in isolated tests
  }
  return '';
})();

function parseServiceAccount(): ServiceAccount | null {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  try {
    const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    return JSON.parse(decoded) as ServiceAccount;
  } catch {
    console.warn('Warning: FIREBASE_SERVICE_ACCOUNT_JSON is set but could not be parsed.');
    return null;
  }
}

const adminApp = (() => {
  if (getApps().length > 0) return getApp();
  const serviceAccount = parseServiceAccount();
  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      ...(firebaseProjectId ? { projectId: firebaseProjectId } : {}),
    });
  }
  return firebaseProjectId ? initializeApp({ projectId: firebaseProjectId }) : null;
})();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface WebAuthnChallengeRecord {
  challenge: string;
  uid: string | null;
  rpID: string;
  expectedOrigins: string[];
  expiresAt: number;
}

const webAuthnChallenges = new Map<string, WebAuthnChallengeRecord>();
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function cleanupExpiredChallenges() {
  const now = Date.now();
  for (const [id, entry] of webAuthnChallenges.entries()) {
    if (entry.expiresAt <= now) {
      webAuthnChallenges.delete(id);
    }
  }
}

function resolveWebAuthnContext(req: Request): { rpID: string; expectedOrigins: string[]; expectedTopOrigins: string[] } {
  const rawHost = String(req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
  const inferredHost = rawHost.split(':')[0].toLowerCase().replace(/[^a-z0-9.-]/g, '') || 'localhost';
  const rpID = (process.env.WEBAUTHN_RP_ID || '').trim().toLowerCase() || inferredHost;
  const protoHeader = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim().toLowerCase();
  const proto = protoHeader === 'https' ? 'https' : 'http';

  const origins = new Set<string>([`${proto}://${rawHost}`, `http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
  if (process.env.APP_URL) {
    try {
      const appUrl = new URL(process.env.APP_URL);
      origins.add(appUrl.origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  if (process.env.WEBAUTHN_ORIGINS) {
    for (const candidate of process.env.WEBAUTHN_ORIGINS.split(',')) {
      const trimmed = candidate.trim();
      if (trimmed) {
        try {
          origins.add(new URL(trimmed).origin);
        } catch {
          // Ignore malformed WEBAUTHN_ORIGINS entry
        }
      }
    }
  }

  return {
    rpID,
    expectedOrigins: Array.from(origins),
    expectedTopOrigins: ['https://aistudio.google.com', ...Array.from(origins)],
  };
}

async function verifyFirebaseBearer(req: Request): Promise<{ uid: string; email?: string; email_verified?: boolean } | null> {
  if (!adminApp) return null;
  const authHeader = req.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1].trim());
    return {
      uid: decoded.uid,
      email: decoded.email,
      email_verified: decoded.email_verified,
    };
  } catch {
    return null;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(value, 'base64url');
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) as Uint8Array<ArrayBuffer>;
}

const CAR_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    extractionSucceeded: {
      type: 'boolean',
      description: 'True if real vehicle listing details were found; false if blocked, captcha, or no car data.',
    },
    title: { type: 'string', description: 'Concise vehicle title, e.g. 2022 Porsche Taycan Cross Turismo 4S' },
    make: { type: 'string', description: 'Manufacturer / brand name, e.g. Porsche' },
    model: { type: 'string', description: 'Model name, e.g. Taycan Cross Turismo' },
    year: { type: 'integer', description: 'Model year between 1900 and 2035' },
    price: { type: 'number', description: 'Numeric asking price without currency symbol, or 0 if unknown' },
    currency: { type: 'string', description: '3-letter currency code or symbol such as EUR, USD, GBP' },
    engineType: {
      type: 'string',
      enum: ['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other'],
      description: 'Normalized fuel / powertrain category',
    },
    transmission: {
      type: 'string',
      enum: ['Automatic', 'Manual'],
      description: 'Normalized gearbox type',
    },
    mileageKm: { type: 'integer', description: 'Odometer mileage converted to kilometers as an integer' },
    color: { type: 'string', description: 'Exterior color, e.g. Forest Green Metallic' },
    fuelConsumption: {
      type: 'string',
      description: 'Fuel economy or electric consumption/range, e.g. 6.8 L/100km or 450 km WLTP',
    },
    description: { type: 'string', description: 'Clean summary of the seller description and condition' },
    images: {
      type: 'array',
      items: { type: 'string' },
      description: 'Array of high-resolution vehicle photo URLs from the listing',
    },
    categorizedFeatures: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            description: 'Feature category such as Performance, Safety, Comfort & Tech, Exterior, Interior',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            description: 'Specific features in this category',
          },
        },
        required: ['category', 'items'],
      },
      description: 'Vehicle equipment and features grouped into clean categories',
    },
  },
  required: [
    'extractionSucceeded',
    'title',
    'make',
    'model',
    'year',
    'price',
    'currency',
    'engineType',
    'transmission',
    'mileageKm',
    'color',
    'fuelConsumption',
    'description',
    'images',
    'categorizedFeatures',
  ],
};

function isSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeUrl(candidate: string, base: URL): string | null {
  try {
    if (!candidate || candidate.startsWith('data:') || candidate.startsWith('blob:')) return null;
    const resolved = new URL(candidate.trim(), base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    const lower = resolved.href.toLowerCase();
    if (
      lower.includes('favicon') ||
      lower.includes('logo') ||
      lower.includes('sprite') ||
      lower.includes('avatar') ||
      lower.includes('pixel') ||
      lower.includes('1x1') ||
      lower.includes('.svg') ||
      lower.includes('doubleclick') ||
      lower.includes('analytics')
    ) {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

function extractHtmlSignals(html: string, baseUrl: URL) {
  const $ = cheerio.load(html);
  const images = new Set<string>();

  const addImg = (raw?: string | null) => {
    if (!raw) return;
    const norm = normalizeUrl(raw, baseUrl);
    if (norm) images.add(norm);
  };

  $('meta[property="og:image"], meta[name="twitter:image"], meta[property="og:image:url"]').each((_, el) => {
    addImg($(el).attr('content'));
  });

  const jsonLdBlocks: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (raw) {
      jsonLdBlocks.push(raw.slice(0, 8000));
      try {
        const parsed = JSON.parse(raw);
        const scan = (node: unknown) => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            node.forEach(scan);
            return;
          }
          const rec = node as Record<string, unknown>;
          if (typeof rec.image === 'string') addImg(rec.image);
          if (Array.isArray(rec.image)) {
            rec.image.forEach((img) => {
              if (typeof img === 'string') addImg(img);
              else if (img && typeof img === 'object' && typeof (img as Record<string, unknown>).url === 'string') {
                addImg((img as Record<string, unknown>).url as string);
              }
            });
          }
          Object.values(rec).forEach((v) => {
            if (typeof v === 'object') scan(v);
          });
        };
        scan(parsed);
      } catch {
        // Ignore malformed JSON-LD
      }
    }
  });

  $('img, source').each((_, el) => {
    const attrs = ['src', 'data-src', 'data-lazy', 'data-original', 'data-url'];
    for (const attr of attrs) {
      addImg($(el).attr(attr));
    }
    const srcset = $(el).attr('srcset') || $(el).attr('data-srcset');
    if (srcset) {
      const parts = srcset.split(',').map((s) => s.trim().split(/\s+/)[0]);
      if (parts.length > 0) addImg(parts[parts.length - 1]);
    }
  });

  // Also scan embedded JSON image URLs common in modern SPA car marketplaces
  const urlMatches = html.match(/https?:\/\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?/gi) ?? [];
  for (const m of urlMatches.slice(0, 60)) {
    addImg(m);
  }

  $('script, style, noscript, svg, iframe').remove();
  const titleText = $('title').text().trim();
  const metaDesc = $('meta[name="description"], meta[property="og:description"]').first().attr('content') || '';
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 22000);

  return {
    titleText,
    metaDesc,
    jsonLd: jsonLdBlocks.join('\n').slice(0, 10000),
    bodyText,
    candidateImages: Array.from(images).slice(0, 20),
  };
}

function sanitizeExtractedPayload(raw: Record<string, unknown>, sourceUrl: string, fallbackImages: string[]) {
  const validEngines = new Set(['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other']);
  const validTrans = new Set(['Automatic', 'Manual']);

  const rawImages = Array.isArray(raw.images)
    ? raw.images.filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
    : [];
  const mergedImages = Array.from(new Set([...rawImages, ...fallbackImages])).slice(0, 20);

  const rawCats = Array.isArray(raw.categorizedFeatures) ? raw.categorizedFeatures : [];
  const categorizedFeatures = rawCats
    .filter((c): c is { category: string; items: string[] } => Boolean(c && typeof c === 'object'))
    .slice(0, 15)
    .map((c) => ({
      category: String(c.category || 'Features').slice(0, 48),
      items: Array.isArray(c.items)
        ? c.items.map((item) => String(item).trim()).filter(Boolean).slice(0, 20)
        : [],
    }))
    .filter((c) => c.items.length > 0);

  const yearNum = Number(raw.year);
  const priceNum = Number(raw.price);
  const mileageNum = Number(raw.mileageKm);

  return {
    extractionSucceeded: Boolean(raw.extractionSucceeded),
    title: String(raw.title || 'Vehicle Listing').trim().slice(0, 180),
    make: String(raw.make || '').trim().slice(0, 80),
    model: String(raw.model || '').trim().slice(0, 80),
    year: Number.isFinite(yearNum) && yearNum >= 1900 && yearNum <= 2035 ? Math.round(yearNum) : 2022,
    price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
    currency: String(raw.currency || 'EUR').trim().slice(0, 12) || 'EUR',
    engineType: validEngines.has(String(raw.engineType)) ? String(raw.engineType) : 'Other',
    transmission: validTrans.has(String(raw.transmission)) ? String(raw.transmission) : 'Automatic',
    mileageKm: Number.isFinite(mileageNum) && mileageNum >= 0 ? Math.round(mileageNum) : 0,
    color: String(raw.color || 'Unspecified').trim().slice(0, 60) || 'Unspecified',
    fuelConsumption: String(raw.fuelConsumption || 'Not listed').trim().slice(0, 80) || 'Not listed',
    description: String(raw.description || '').trim().slice(0, 5000),
    images: mergedImages,
    categorizedFeatures,
    sourceUrl: sourceUrl.slice(0, 2000),
  };
}

function parseJsonSafe(text?: string): Record<string, unknown> | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      env: process.env.NODE_ENV || 'development',
      firebaseConfigured: Boolean(firebaseProjectId),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/passkeys/register/options', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearer(req);
    if (!caller || caller.email_verified !== true) {
      res.status(401).json({ error: 'Verified authentication is required to register a passkey.' });
      return;
    }

    cleanupExpiredChallenges();
    const { rpID, expectedOrigins } = resolveWebAuthnContext(req);
    const excludeIds = Array.isArray(req.body?.excludeCredentialIds)
      ? req.body.excludeCredentialIds
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 256)
          .slice(0, 20)
      : [];
    if (excludeIds.length >= 1) {
      res.status(400).json({ error: 'Only one passkey can be registered per account.' });
      return;
    }
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 120)
        : caller.email || 'DriveDeck Driver';

    const options = await generateRegistrationOptions({
      rpName: 'DriveDeck',
      rpID,
      userName: caller.email || caller.uid,
      userDisplayName: displayName,
      userID: Buffer.from(caller.uid, 'utf8'),
      attestationType: 'none',
      excludeCredentials: excludeIds.map((id: string) => ({ id })),
      supportedAlgorithmIDs: [-7, -8, -257],
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'preferred',
      },
    });

    const challengeId = crypto.randomUUID();
    webAuthnChallenges.set(challengeId, {
      challenge: options.challenge,
      uid: caller.uid,
      rpID,
      expectedOrigins,
      expiresAt: Date.now() + CHALLENGE_TTL_MS,
    });

    res.json({ challengeId, options });
  });

  app.post('/api/passkeys/register/verify', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearer(req);
    if (!caller || caller.email_verified !== true) {
      res.status(401).json({ error: 'Verified authentication is required to register a passkey.' });
      return;
    }

    cleanupExpiredChallenges();
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const response = req.body?.response as RegistrationResponseJSON | undefined;
    const challengeRecord = webAuthnChallenges.get(challengeId);
    webAuthnChallenges.delete(challengeId);

    if (!challengeRecord || challengeRecord.uid !== caller.uid || challengeRecord.expiresAt <= Date.now()) {
      res.status(400).json({ error: 'Passkey registration challenge expired. Please try again.' });
      return;
    }
    if (!response || typeof response !== 'object') {
      res.status(400).json({ error: 'Missing passkey registration payload.' });
      return;
    }

    const { expectedTopOrigins } = resolveWebAuthnContext(req);

    try {
      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challengeRecord.challenge,
        expectedOrigin: challengeRecord.expectedOrigins,
        expectedTopOrigin: expectedTopOrigins,
        expectedRPID: challengeRecord.rpID,
        requireUserVerification: false,
      });

      if (!verification.verified || !verification.registrationInfo) {
        res.status(400).json({ error: 'Passkey verification failed.' });
        return;
      }

      const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
      res.json({
        ok: true,
        passkey: {
          credentialId: credential.id,
          publicKey: toBase64Url(credential.publicKey),
          counter: credential.counter,
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
          transports: Array.isArray(credential.transports) ? credential.transports : [],
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to verify passkey registration.',
      });
    }
  });

  app.post('/api/passkeys/auth/options', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearer(req);
    cleanupExpiredChallenges();
    const { rpID, expectedOrigins } = resolveWebAuthnContext(req);

    const allowIds = Array.isArray(req.body?.allowCredentialIds)
      ? req.body.allowCredentialIds
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 256)
          .slice(0, 20)
      : [];

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: allowIds.length > 0 ? allowIds.map((id: string) => ({ id })) : undefined,
      userVerification: 'preferred',
    });

    const challengeId = crypto.randomUUID();
    webAuthnChallenges.set(challengeId, {
      challenge: options.challenge,
      uid: caller?.uid ?? null,
      rpID,
      expectedOrigins,
      expiresAt: Date.now() + CHALLENGE_TTL_MS,
    });

    res.json({ challengeId, options });
  });

  app.post('/api/passkeys/auth/verify', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseBearer(req);
    if (!caller || caller.email_verified !== true) {
      res.status(401).json({ error: 'Verified session required to complete passkey unlock.' });
      return;
    }

    cleanupExpiredChallenges();
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const response = req.body?.response as AuthenticationResponseJSON | undefined;
    const storedCredential = req.body?.credential as
      | { id?: unknown; publicKey?: unknown; counter?: unknown; transports?: unknown }
      | undefined;

    const challengeRecord = webAuthnChallenges.get(challengeId);
    webAuthnChallenges.delete(challengeId);

    if (
      !challengeRecord ||
      challengeRecord.expiresAt <= Date.now() ||
      (challengeRecord.uid && challengeRecord.uid !== caller.uid)
    ) {
      res.status(400).json({ error: 'Passkey verification challenge expired. Please try again.' });
      return;
    }

    if (
      !response ||
      !storedCredential ||
      typeof storedCredential.id !== 'string' ||
      typeof storedCredential.publicKey !== 'string' ||
      typeof storedCredential.counter !== 'number'
    ) {
      res.status(400).json({ error: 'Invalid passkey assertion payload.' });
      return;
    }

    const { expectedTopOrigins } = resolveWebAuthnContext(req);

    try {
      const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challengeRecord.challenge,
        expectedOrigin: challengeRecord.expectedOrigins,
        expectedTopOrigin: expectedTopOrigins,
        expectedRPID: challengeRecord.rpID,
        requireUserVerification: false,
        credential: {
          id: storedCredential.id,
          publicKey: fromBase64Url(storedCredential.publicKey),
          counter: Math.max(0, Math.round(storedCredential.counter)),
          transports: Array.isArray(storedCredential.transports)
            ? (storedCredential.transports as AuthenticatorTransport[])
            : undefined,
        },
      });

      if (!verification.verified) {
        res.status(400).json({ error: 'Passkey signature verification failed.' });
        return;
      }

      res.json({
        ok: true,
        authenticationInfo: {
          credentialId: verification.authenticationInfo.credentialID,
          newCounter: verification.authenticationInfo.newCounter,
          backedUp: verification.authenticationInfo.credentialBackedUp,
        },
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to verify passkey assertion.',
      });
    }
  });

  app.post('/api/scrape-listing', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const parsedUrl = isSafeExternalUrl(rawUrl);
    if (!parsedUrl) {
      res.status(400).json({ error: 'Please provide a valid public http(s) car listing URL.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    let htmlSignals: ReturnType<typeof extractHtmlSignals> | null = null;
    let htmlBlocked = false;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(parsedUrl.href, {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      clearTimeout(timer);

      if (response.ok) {
        const html = await response.text();
        const looksLikeBotWall =
          html.length < 1200 ||
          /cf-browser-verification|captcha|access denied|enable javascript and cookies/i.test(html.slice(0, 4000));
        if (!looksLikeBotWall) {
          htmlSignals = extractHtmlSignals(html, parsedUrl);
        } else {
          htmlBlocked = true;
        }
      } else {
        htmlBlocked = true;
      }
    } catch {
      htmlBlocked = true;
    }

    // Stage 1: Parse directly fetched HTML with Gemini
    if (htmlSignals && !htmlBlocked && htmlSignals.bodyText.length > 150) {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          system_instruction:
            'You extract structured vehicle advertisement data from scraped webpage text, JSON-LD, and candidate image URLs. ' +
            'Convert miles to kilometers (1 mile = 1.60934 km) if mileage is in miles. ' +
            'Group vehicle features logically (e.g., Performance, Safety, Comfort & Tech, Exterior, Interior). ' +
            'If the text is a captcha, block page, or not a vehicle listing, set extractionSucceeded to false.',
          input:
            `Listing URL: ${parsedUrl.href}\n` +
            `Page Title: ${htmlSignals.titleText}\n` +
            `Meta Description: ${htmlSignals.metaDesc}\n` +
            `JSON-LD:\n${htmlSignals.jsonLd}\n\n` +
            `Candidate Images:\n${htmlSignals.candidateImages.join('\n')}\n\n` +
            `Page Text:\n${htmlSignals.bodyText}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: CAR_EXTRACTION_SCHEMA,
          },
        });

        const parsed = parseJsonSafe(interaction.output_text);
        if (parsed && parsed.extractionSucceeded) {
          const clean = sanitizeExtractedPayload(parsed, parsedUrl.href, htmlSignals.candidateImages);
          if (clean.title && (clean.price > 0 || clean.make || clean.images.length > 0)) {
            res.json({
              ok: true,
              needsScreenshot: false,
              listing: { ...clean, extractionMethod: 'html' },
            });
            return;
          }
        }
      } catch (err) {
        console.error('Stage 1 Gemini extraction error:', err);
      }
    }

    // Stage 2: Gemini Fallback using url_context + google_search grounding
    try {
      const groundingInteraction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        tools: [{ type: 'url_context' }, { type: 'google_search' }],
        system_instruction:
          'Inspect the provided car listing URL and search for its public vehicle listing details. ' +
          'Extract accurate price, year, mileage in km, engineType, transmission, color, fuelConsumption, description, image URLs, and categorized features. ' +
          'If the page cannot be read or details cannot be verified, set extractionSucceeded to false.',
        input:
          `Extract all vehicle listing details from this car ad URL: ${parsedUrl.href}\n` +
          (htmlSignals?.candidateImages?.length
            ? `Known candidate image URLs:\n${htmlSignals.candidateImages.join('\n')}`
            : ''),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CAR_EXTRACTION_SCHEMA,
        },
      });

      const parsed = parseJsonSafe(groundingInteraction.output_text);
      if (parsed && parsed.extractionSucceeded) {
        const clean = sanitizeExtractedPayload(parsed, parsedUrl.href, htmlSignals?.candidateImages ?? []);
        if (clean.title && (clean.make || clean.price > 0)) {
          res.json({
            ok: true,
            needsScreenshot: false,
            listing: { ...clean, extractionMethod: 'gemini-grounding' },
          });
          return;
        }
      }
    } catch (err) {
      console.error('Stage 2 Gemini grounding fallback error:', err);
    }

    // Stage 3: Prompt user for screenshots as alternative
    res.status(200).json({
      ok: false,
      needsScreenshot: true,
      message:
        'This listing site blocked automated access. Upload 1 to 4 screenshots of the ad so Gemini can read the specs and photos directly.',
      partialImages: htmlSignals?.candidateImages ?? [],
    });
  });

  app.post('/api/scrape-screenshots', async (req: Request, res: Response) => {
    const screenshots = Array.isArray(req.body?.screenshots) ? req.body.screenshots : [];
    const sourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : '';

    if (screenshots.length === 0 || screenshots.length > 4) {
      res.status(400).json({ error: 'Please upload between 1 and 4 screenshots.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    try {
      const imageBlocks = screenshots
        .filter(
          (s: unknown): s is { data: string; mimeType: string } =>
            Boolean(s && typeof s === 'object' && typeof (s as Record<string, unknown>).data === 'string')
        )
        .map((s: { data: string; mimeType: string }) => ({
          type: 'image' as const,
          mime_type: s.mimeType || 'image/jpeg',
          data: s.data,
        }));

      if (imageBlocks.length === 0) {
        res.status(400).json({ error: 'Invalid screenshot payload.' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You read car advertisement screenshots and extract complete structured vehicle specifications. ' +
          'Convert miles to kilometers if mileage is shown in miles. ' +
          'Group all visible equipment/options into categorizedFeatures. ' +
          'If no vehicle listing details are visible, set extractionSucceeded to false.',
        input: [
          ...imageBlocks,
          {
            type: 'text',
            text: `Extract the car listing details from these screenshots.${sourceUrl ? ` Original listing URL: ${sourceUrl}` : ''}`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CAR_EXTRACTION_SCHEMA,
        },
      });

      const parsed = parseJsonSafe(interaction.output_text);
      if (!parsed || !parsed.extractionSucceeded) {
        res.status(422).json({
          error: 'Could not read car specifications from those screenshots. Try clearer captures showing price and specs.',
        });
        return;
      }

      const clean = sanitizeExtractedPayload(parsed, sourceUrl, []);
      res.json({
        ok: true,
        listing: { ...clean, extractionMethod: 'screenshot' },
      });
    } catch (err) {
      console.error('Screenshot extraction error:', err);
      res.status(500).json({ error: 'Failed to analyze screenshots with Gemini.' });
    }
  });

  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.all('/api/*', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`DriveDeck server running on http://0.0.0.0:${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
