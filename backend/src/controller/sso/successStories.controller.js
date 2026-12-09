import { decryptSSOToken } from 'vaave-sso-sdk';

/**
 * Handle SSO redirect from Vaave portal
 * Decrypts JWE token with process.env.SEED, extracts alumni email,
 * Base64 encodes it, and redirects to the frontend login page.
 */
export const handleWebinarSSO = async (req, res) => {
  const token = req.query.token || req.query.sso_token || req.body?.token;

  if (!token) {
    return res.status(400).json({
      error: 'Token is required'
    });
  }

  let email;

  try {
    let decoded = token;
    try {
      decoded = decodeURIComponent(token);
    } catch {
      decoded = token;
    }

    const seed = process.env.SEED || process.env.SSO_CLIENT_SECRET;
    if (!seed) {
      console.error('SSO Error: SEED environment variable is not configured');
      return res.status(500).json({
        error: 'SSO configuration error: SEED is missing'
      });
    }

    const decryptResult = await decryptSSOToken(decoded, seed);

    if (!decryptResult || !decryptResult.success || !decryptResult.details) {
      console.error('SSO Token decrypt error:', decryptResult?.message || 'Decryption unsuccessful');
      return res.status(400).json({
        error: 'Invalid Token'
      });
    }

    const { details } = decryptResult;
    email = details.email || details.email_id || details.user_email;

    if (!email) {
      return res.status(400).json({
        error: 'Email not found in SSO token'
      });
    }

    console.log('Decrypted email:', email);

  } catch (err) {
    console.error('SSO Token decrypt error:', err?.message || err);

    return res.status(400).json({
      error: 'Invalid Token'
    });
  }

  const encryptedEmail = Buffer
    .from(email)
    .toString('base64');

  const host = req.get('host') || '';
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  const frontendUrl = isLocal
    ? 'http://localhost:5173'
    : (process.env.FRONTEND_URL && !process.env.FRONTEND_URL.includes('localhost')
        ? process.env.FRONTEND_URL.replace(/\/+$/, '')
        : 'https://alumni-success-stories-frontend.onrender.com');

  return res.redirect(
    302,
    `${frontendUrl}/login?email=${encodeURIComponent(encryptedEmail)}&redirect=/dashboard`
  );
};

export default {
  handleWebinarSSO
};
