import { buildSSORedirectURL } from 'vaave-sso-sdk';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from backend or root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const serverDomain = process.env.SSO_SERVER_DOMAIN || 'alumni.nec.edu.in';
const clientId = process.argv[3] || process.env.SSO_CLIENT_ID || 'pmGbbv39yFwZfOB6';
const customRedirect = process.argv[2];

const defaultRedirectUrl = 'https://alumni-success-stories-backend.onrender.com/api/auth/sso/callback';

const targets = customRedirect ? [
  { name: 'Custom Redirect', url: customRedirect }
] : [
  {
    name: 'Alumni Project Render Backend /api/auth/sso/callback (Recommended)',
    url: 'https://alumni-success-stories-backend.onrender.com/api/auth/sso/callback'
  },
  {
    name: 'Alumni Project Render Backend /api/dashboard/sso',
    url: 'https://alumni-success-stories-backend.onrender.com/api/dashboard/sso'
  },
  {
    name: 'Alumni Project Render Backend /sso (Legacy)',
    url: 'https://alumni-success-stories-backend.onrender.com/sso'
  },
  {
    name: 'Alumni Project Render Frontend Login Direct',
    url: 'https://alumni-success-stories-frontend.onrender.com/login'
  },
  {
    name: 'NEC Alumni Subdomain Portal Callback (/alumnimain/api/nec/sso/newsite)',
    url: 'https://necalumni.nec.edu.in/alumnimain/api/nec/sso/newsite'
  },
  {
    name: 'NEC Alumni Portal Callback (/alumnimain/api/nec/sso/newsite)',
    url: 'https://alumni.nec.edu.in/alumnimain/api/nec/sso/newsite'
  },
  {
    name: 'Localhost Backend Dev (/alumnimain/api/nec/sso)',
    url: 'https://localhost:5000/alumnimain/api/nec/sso'
  },
  {
    name: 'Localhost Backend Dev (/sso)',
    url: 'http://localhost:5000/sso'
  },
  {
    name: 'Localhost Frontend Dev (/login)',
    url: 'http://localhost:5173/login'
  }
];

console.log('\n======================================================');
console.log('   NEC ALUMNI SUCCESS STORIES - VAAVE SSO LINK');
console.log('======================================================');
console.log(`SSO Server Domain : ${serverDomain}`);
console.log(`Client ID         : ${clientId}`);
const secretConfigured = Boolean((process.env.SSO_CLIENT_SECRET || process.env.SEED || '').trim());
console.log(`Client Secret     : ${secretConfigured ? 'Configured via environment' : 'MISSING (set SEED or SSO_CLIENT_SECRET in .env)'}\n`);

// Primary SSO URL for the Alumni project
const primaryResult = buildSSORedirectURL({
  server_domain: serverDomain,
  client_id: clientId,
  redirect_url: defaultRedirectUrl
});

console.log('>>> OFFICIAL ALUMNI PROJECT SSO LINK:');
console.log(`    Callback Target : ${defaultRedirectUrl}`);
console.log(`    SSO Login Link  : ${primaryResult.url}\n`);

console.log('------------------------------------------------------');
console.log('All Target Options:');
console.log('------------------------------------------------------');

targets.forEach((target, index) => {
  const result = buildSSORedirectURL({
    server_domain: serverDomain,
    client_id: clientId,
    redirect_url: target.url
  });

  const base64Part = Buffer.from(target.url).toString('base64');

  console.log(`[${index + 1}] ${target.name}`);
  console.log(`    Target Destination : ${target.url}`);
  console.log(`    Base64 Encoding    : ${base64Part}`);
  console.log(`    Generated SSO Link : ${result.url}\n`);
});

console.log('======================================================');
console.log('Usage: node src/scripts/generateSsoLink.js <optional_redirect_url> <optional_client_id>');
console.log('======================================================\n');
