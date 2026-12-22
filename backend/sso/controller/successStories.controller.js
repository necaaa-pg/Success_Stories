import jwt from 'jsonwebtoken';
import { buildSSORedirectURL, decryptSSOToken } from 'vaave-sso-sdk';
import { JWT_SECRET } from '../../src/middleware/auth.js';
import { findOrCreateSsoUser, formatSafeUser } from '../../src/utils/userFormatter.js';

const DEFAULT_PROD_FRONTEND_URL = 'https://alumni-success-stories-frontend.onrender.com';
const DEFAULT_PROD_CALLBACK_URL = 'https://alumni-success-stories-backend.onrender.com/api/auth/sso/callback';
const DEFAULT_SSO_SERVER_DOMAIN = 'alumni.nec.edu.in';
const DEFAULT_SSO_CLIENT_ID = 'pmGbbv39yFwZfOB6';

export function getSsoSeed() {
  return (process.env.SEED || process.env.SSO_CLIENT_SECRET || '').trim();
}

function getRequestHost(req) {
  const forwardedHost = req.headers?.['x-forwarded-host'];
  if (typeof forwardedHost === 'string' && forwardedHost.trim()) {
    return forwardedHost.split(',')[0].trim();
  }
  return req.get?.('host') || '';
}

function getRequestProtocol(req, isLocal) {
  const forwardedProto = req.headers?.['x-forwarded-proto'];
  if (typeof forwardedProto === 'string' && forwardedProto.trim()) {
    return forwardedProto.split(',')[0].trim();
  }
  return req.protocol || (isLocal ? 'http' : 'https');
}

export function resolveFrontendUrl(req) {
  const host = getRequestHost(req);
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  if (isLocal) {
    return 'http://localhost:5173';
  }
  const envFrontend = (process.env.FRONTEND_URL || '').trim();
  if (envFrontend && !envFrontend.includes('localhost') && !envFrontend.includes('127.0.0.1')) {
    return envFrontend.replace(/\/+$/, '');
  }
  return DEFAULT_PROD_FRONTEND_URL;
}

export function resolveSsoCallbackUrl(req) {
  const host = getRequestHost(req);
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  const protocol = getRequestProtocol(req, isLocal);

  if (req.query?.redirect_url) {
    return String(req.query.redirect_url);
  }
  if (isLocal) {
    return `${protocol}://${host}/api/auth/sso/callback`;
  }
  return (process.env.SSO_REDIRECT_URL || DEFAULT_PROD_CALLBACK_URL).trim();
}

export function resolveRedirectPath(req) {
  const raw = req.query?.redirect || req.body?.redirect;
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) {
    const pathname = raw.split(/[?#]/)[0];
    if (pathname !== '/login' && pathname !== '/register') {
      return raw;
    }
  }
  return '/dashboard';
}

function expectsJsonResponse(req) {
  if (req.query?.format === 'json') return true;
  const accept = req.headers?.accept || '';
  return accept.includes('application/json') && !accept.includes('text/html');
}

export function getSsoConfig(req) {
  const serverDomain = (process.env.SSO_SERVER_DOMAIN || DEFAULT_SSO_SERVER_DOMAIN).trim();
  const clientId = (process.env.SSO_CLIENT_ID || DEFAULT_SSO_CLIENT_ID).trim();
  const redirectUrl = resolveSsoCallbackUrl(req);
  const frontendUrl = resolveFrontendUrl(req);
  const seedConfigured = Boolean(getSsoSeed());

  return {
    serverDomain,
    clientId,
    redirectUrl,
    frontendUrl,
    seedConfigured
  };
}

export function buildSsoUrlForRequest(req) {
  const { serverDomain, clientId, redirectUrl, frontendUrl, seedConfigured } = getSsoConfig(req);
  const result = buildSSORedirectURL({
    server_domain: serverDomain,
    client_id: clientId,
    redirect_url: redirectUrl
  });

  return {
    ...result,
    serverDomain,
    clientId,
    redirectUrl,
    frontendUrl,
    seedConfigured
  };
}

/**
 * Unified Vaave SSO callback handler for Alumni Success Stories.
 * Strictly decrypts the Compact JWE token using SEED / SSO_CLIENT_SECRET,
 * finds or creates the alumni account, mints a signed JWT, and redirects
 * directly to the frontend login handoff -> /dashboard.
 */
export const handleSuccessStoriesSSO = async (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  const targetPath = resolveRedirectPath(req);
  const errorParam = req.query?.error_description || req.query?.error;

  const respondError = (status, jsonError, redirectMessage = jsonError) => {
    if (expectsJsonResponse(req)) {
      return res.status(status).json({ success: false, error: jsonError });
    }
    return res.redirect(302, `${frontendUrl}/login?error=${encodeURIComponent(redirectMessage)}`);
  };

  if (errorParam) {
    return respondError(400, String(errorParam));
  }

  const token = req.query?.token || req.query?.sso_token || req.body?.token;
  if (!token) {
    return respondError(400, 'Token is required', 'SSO login cancelled or missing token.');
  }

  const seed = getSsoSeed();
  if (!seed) {
    console.error('SSO Error: Neither SEED nor SSO_CLIENT_SECRET is configured in environment variables.');
    return respondError(
      503,
      'SSO is not configured on the server.',
      'SSO is not configured on the server (missing SEED / SSO_CLIENT_SECRET).'
    );
  }

  let email = null;
  let alumniName = null;

  try {
    const rawToken = String(token).trim();
    let decodedToken = rawToken;
    if (rawToken.includes('%')) {
      try {
        decodedToken = decodeURIComponent(rawToken);
      } catch {
        decodedToken = rawToken;
      }
    }

    let decryptResult = await decryptSSOToken(decodedToken, seed);
    if ((!decryptResult || !decryptResult.success) && decodedToken !== rawToken) {
      decryptResult = await decryptSSOToken(rawToken, seed);
    }

    if (!decryptResult || !decryptResult.success || !decryptResult.details) {
      console.error('SSO Token decryption error:', decryptResult?.message || 'Decryption unsuccessful');
      return respondError(
        400,
        'Invalid or expired SSO token.',
        'Invalid or expired SSO token. Please sign in again.'
      );
    }

    const { details } = decryptResult;
    email = details.email || details.email_id || details.user_email || details.sub;
    alumniName = details.name || details.full_name || details.first_name || '';

    if (!email || !String(email).includes('@')) {
      return respondError(400, 'Valid email not found in SSO token.');
    }

    email = String(email).toLowerCase().trim();
    console.log('SSO authenticated alumni:', email);
  } catch (err) {
    console.error('SSO Token decryption exception:', err?.message || err);
    return respondError(
      400,
      'Invalid or expired SSO token.',
      'Invalid or expired SSO token. Please sign in again.'
    );
  }

  try {
    const { user, error: userError } = await findOrCreateSsoUser({
      email,
      name: alumniName
    });

    if (userError || !user) {
      return respondError(403, userError || 'Unable to authenticate alumni account.');
    }

    const safeUser = await formatSafeUser(user);
    const appToken = jwt.sign(
      { id: safeUser.id, role: safeUser.role, email: safeUser.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const redirectLocation = `${frontendUrl}/login?token=${encodeURIComponent(appToken)}&redirect=${encodeURIComponent(targetPath)}`;

    if (expectsJsonResponse(req)) {
      return res.json({
        success: true,
        message: 'Alumni authenticated successfully',
        token: appToken,
        user: safeUser,
        dashboardUrl: `${frontendUrl}${targetPath}`,
        redirectUrl: redirectLocation
      });
    }

    return res.redirect(302, redirectLocation);
  } catch (err) {
    console.error('SSO session creation error:', err);
    return respondError(500, 'Server error', 'Server error during SSO sign-in.');
  }
};

export const handleWebinarSSO = handleSuccessStoriesSSO;

export const redirectToDashboard = (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  const targetPath = resolveRedirectPath(req);
  return res.redirect(302, `${frontendUrl}${targetPath}`);
};

export default {
  handleSuccessStoriesSSO,
  handleWebinarSSO,
  redirectToDashboard,
  buildSsoUrlForRequest,
  getSsoConfig,
  getSsoSeed,
  resolveFrontendUrl,
  resolveSsoCallbackUrl
};
