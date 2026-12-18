const { buildSSORedirectURL } = require('vaave-sso-sdk');

const redirectUrl =
  process.argv[2] ||
  process.env.SSO_REDIRECT_URL ||
  'https://alumni-success-stories-backend.onrender.com/api/auth/sso/callback';

const params = {
  client_id: process.env.SSO_CLIENT_ID || 'pmGbbv39yFwZfOB6',
  redirect_url: redirectUrl,
  server_domain: process.env.SSO_SERVER_DOMAIN || 'alumni.nec.edu.in'
};

const result = buildSSORedirectURL(params);

if (result.success) {
  console.log(result.url);
} else {
  console.error(result.message);
}
