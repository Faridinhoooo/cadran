// Conformité eBay : notifications de suppression de compte (« Marketplace Account Deletion »), condition d'activation
// des clés de production. Protocole : https://developer.ebay.com/marketplace-account-deletion
//  - validation de l'adresse : GET ?challenge_code=… → { "challengeResponse": SHA-256 hexadécimal de
//    challenge_code + jeton de vérification + adresse exacte enregistrée chez eBay } (dans cet ordre) ;
//  - notification : POST, accusé de réception 200 à 204 (sinon eBay la renvoie).
// PICKJUST ne conserve aucun identifiant de compte eBay (ni pseudonyme, ni identifiant d'utilisateur) : les prix d'annonces
// sont relevés sans le nom du vendeur et la base est reconstruite chaque jour depuis l'API. Une notification n'appelle
// donc aucune suppression : sa signature est vérifiée, puis elle est acquittée sans être traitée ni journalisée.
import { createHash, createVerify } from "node:crypto";

/** Jeton de vérification : 32 à 80 caractères, lettres, chiffres, « _ » et « - » seulement (règle eBay). */
export const VERIFICATION_TOKEN_RE = /^[A-Za-z0-9_-]{32,80}$/;

export function challengeResponse(challengeCode: string, verificationToken: string, endpoint: string): string {
  return createHash("sha256").update(challengeCode).update(verificationToken).update(endpoint).digest("hex");
}

/** Adresse publique en HTTPS, sans localhost ni adresse interne (règle eBay). */
export function validEndpoint(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(u.hostname);
  } catch {
    return false;
  }
}

/** Configuration (variables EBAY_VERIFICATION_TOKEN et EBAY_DELETION_ENDPOINT) ; null si absente ou invalide. */
export function deletionConfig(env: Record<string, string | undefined> = process.env): { token: string; endpoint: string } | null {
  const token = env.EBAY_VERIFICATION_TOKEN?.trim() ?? "";
  const endpoint = env.EBAY_DELETION_ENDPOINT?.trim() ?? "";
  return VERIFICATION_TOKEN_RE.test(token) && validEndpoint(endpoint) ? { token, endpoint } : null;
}

/** Réponse à la validation d'adresse (GET) : statut HTTP et corps JSON. */
export function challengeReply(url: string, env: Record<string, string | undefined> = process.env): { status: number; body: Record<string, string> } {
  const cfg = deletionConfig(env);
  if (!cfg) return { status: 503, body: { error: "non configuré" } };
  const code = new URL(url).searchParams.get("challenge_code");
  if (!code) return { status: 400, body: { error: "challenge_code manquant" } };
  return { status: 200, body: { challengeResponse: challengeResponse(code, cfg.token, cfg.endpoint) } };
}

// ───────────── Signature des notifications (en-tête X-EBAY-SIGNATURE) ─────────────
// En-tête = JSON encodé en base64 : { alg: "ECDSA", kid, signature (base64), digest: "SHA1" }. La clé publique se lit
// par son identifiant (kid) dans l'API Notification d'eBay, avec un jeton d'application (identifiants de production).
// Décision : une signature absente, illisible ou fausse est refusée (412) ; si la clé ne peut pas être obtenue
// (identifiants pas encore actifs, API injoignable), la notification est acquittée sans être traitée : PICKJUST n'agit
// jamais sur son contenu, et un refus répété serait compté par eBay comme un défaut de conformité.

export interface SignatureHeader { alg: string; kid: string; signature: string; digest: string }

export function parseSignatureHeader(value: string | null): SignatureHeader | null {
  if (!value) return null;
  try {
    const h = JSON.parse(Buffer.from(value, "base64").toString("utf8")) as Partial<SignatureHeader>;
    return h.kid && h.signature && h.alg ? { alg: h.alg, kid: h.kid, signature: h.signature, digest: h.digest ?? "SHA1" } : null;
  } catch {
    return null;
  }
}

/** Clé renvoyée par eBay (« -----BEGIN PUBLIC KEY-----MFkw…-----END PUBLIC KEY----- », sans retours à la ligne) → PEM. */
export function pemFromEbayKey(key: string): string {
  const body = key.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s+/g, "");
  return `-----BEGIN PUBLIC KEY-----\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END PUBLIC KEY-----\n`;
}

/** Signature ECDSA du corps brut (et, comme le kit officiel d'eBay, du JSON re-sérialisé). */
export function verifyNotification(body: string, h: SignatureHeader, pem: string): boolean {
  if (h.alg.toUpperCase() !== "ECDSA") return false;
  const algo = h.digest.toLowerCase().replace("-", "");
  const check = (data: string) => { try { return createVerify(algo).update(data).verify(pem, h.signature, "base64"); } catch { return false; } };
  if (check(body)) return true;
  try { return check(JSON.stringify(JSON.parse(body))); } catch { return false; }
}

const keyCache = new Map<string, { pem: string; until: number }>();

/** Clé publique d'eBay pour un identifiant (cache d'une heure) ; null si elle ne peut pas être obtenue. */
export async function ebayPublicKey(kid: string, env: Record<string, string | undefined> = process.env): Promise<string | null> {
  const hit = keyCache.get(kid);
  if (hit && hit.until > Date.now()) return hit.pem;
  const id = env.EBAY_CLIENT_ID?.trim(), secret = env.EBAY_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  try {
    const t = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
    });
    if (!t.ok) return null;
    const { access_token } = (await t.json()) as { access_token: string };
    const r = await fetch(`https://api.ebay.com/commerce/notification/v1/public_key/${encodeURIComponent(kid)}`, {
      headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return null;
    const { key } = (await r.json()) as { key?: string };
    if (!key) return null;
    const pem = pemFromEbayKey(key);
    keyCache.set(kid, { pem, until: Date.now() + 3600_000 });
    return pem;
  } catch {
    return null;
  }
}

/** Statut HTTP à renvoyer pour une notification (204 acquittée, 412 signature refusée). Le contenu n'est jamais traité. */
export async function notificationStatus(body: string, header: string | null, getKey: (kid: string) => Promise<string | null> = (k) => ebayPublicKey(k)): Promise<number> {
  const h = parseSignatureHeader(header);
  if (!h) return 412;
  const pem = await getKey(h.kid);
  if (!pem) return 204; // vérification impossible pour l'instant : acquittée, rien n'est traité
  return verifyNotification(body, h, pem) ? 204 : 412;
}
