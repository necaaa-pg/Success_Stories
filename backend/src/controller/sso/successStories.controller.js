import { decryptSSOToken } from 'vaave-sso-sdk';

const DEFAULT_SSO_SEED = '1xGzQKCekHbGLjAWqsB7vFzMJNpi+LjHscIMfeCpl5g=';

function resolveFrontendUrl(req) {
  const host = req.get('host') || '';
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  if (isLocal) {
    return 'http://localhost:5173';
  }
  const envFrontend = process.env.FRONTEND_URL;
  if (envFrontend && !envFrontend.includes('localhost')) {
    return envFrontend.replace(/\/+$/, '');
  }
  return 'https://alumni-success-stories-frontend.onrender.com';
}

function resolveRedirectPath(req) {
  const raw = req.query?.redirect || req.body?.redirect;
  if (typeof raw === 'string' && raw.startsWith('/') && raw !== '/login') {
    return raw;
  }
  return '/dashboard';
}

function expectsJsonResponse(req) {
  if (req.query?.format === 'json') return true;
  const accept = req.headers?.accept || '';
  return accept.includes('application/json') && !accept.includes('text/html');
}

/**
 * Handle SSO redirect from Vaave portal
 * Decrypts JWE token with SEED/SSO_CLIENT_SECRET, extracts alumni email,
 * Base64 encodes it, and redirects to the frontend login page (which logs in and redirects to /dashboard).
 */
export const handleWebinarSSO = async (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  const targetPath = resolveRedirectPath(req);
  const errorParam = req.query?.error_description || req.query?.error;

  if (errorParam) {
    const errorMsg = String(errorParam);
    if (expectsJsonResponse(req)) {
      return res.status(400).json({ error: errorMsg });
    }
    return res.redirect(302, `${frontendUrl}/login?error=${encodeURIComponent(errorMsg)}`);
  }

  const token = req.query.token || req.query.sso_token || req.body?.token;

  if (!token) {
    if (req.query?.email) {
      return res.redirect(
        302,
        `${frontendUrl}/login?email=${encodeURIComponent(String(req.query.email))}&redirect=${encodeURIComponent(targetPath)}`
      );
    }
    if (expectsJsonResponse(req)) {
      return res.status(400).json({
        error: 'Token is required'
      });
    }
    return res.redirect(302, `${frontendUrl}${targetPath}`);
  }

  let email;

  try {
    let decoded = String(token);
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      decoded = String(token);
    }

    const seed = process.env.SEED || process.env.SSO_CLIENT_SECRET || DEFAULT_SSO_SEED;

    let decryptResult = await decryptSSOToken(decoded, seed);
    if ((!decryptResult || !decryptResult.success) && decoded !== String(token)) {
      decryptResult = await decryptSSOToken(String(token), seed);
    }

    if (!decryptResult || !decryptResult.success || !decryptResult.details) {
      console.error('SSO Token decrypt error:', decryptResult?.message || 'Decryption unsuccessful');
      if (expectsJsonResponse(req)) {
        return res.status(400).json({ error: 'Invalid Token' });
      }
      return res.redirect(302, `${frontendUrl}/login?error=${encodeURIComponent('Invalid or expired SSO token. Please sign in again.')}`);
    }

    const { details } = decryptResult;
    email = details.email || details.email_id || details.user_email || details.sub;

    if (!email) {
      if (expectsJsonResponse(req)) {
        return res.status(400).json({ error: 'Email not found in SSO token' });
      }
      return res.redirect(302, `${frontendUrl}/login?error=${encodeURIComponent('Email not found in SSO token.')}`);
    }

    console.log('Decrypted email:', email);
  } catch (err) {
    console.error('SSO Token decrypt error:', err?.message || err);
    if (expectsJsonResponse(req)) {
      return res.status(400).json({ error: 'Invalid Token' });
    }
    return res.redirect(302, `${frontendUrl}/login?error=${encodeURIComponent('Invalid or expired SSO token. Please sign in again.')}`);
  }

  const encryptedEmail = Buffer
    .from(email)
    .toString('base64');

  const redirectLocation = `${frontendUrl}/login?email=${encodeURIComponent(encryptedEmail)}&redirect=${encodeURIComponent(targetPath)}`;

  if (expectsJsonResponse(req)) {
    return res.json({
      success: true,
      redirectUrl: redirectLocation
    });
  }

  return res.redirect(302, redirectLocation);
};

export const redirectToDashboard = (req, res) => {
  const frontendUrl = resolveFrontendUrl(req);
  const targetPath = resolveRedirectPath(req);
  return res.redirect(302, `${frontendUrl}${targetPath}`);
};

export default {
  handleWebinarSSO,
  redirectToDashboard
};
