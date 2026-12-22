import { decryptSSOToken } from 'vaave-sso-sdk';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env configuration
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const token = process.argv[2] || "";
const client_secret = (process.argv[3] || process.env.SSO_CLIENT_SECRET || process.env.SEED || '').trim();

if (!token || !client_secret) {
  console.log('\n======================================================');
  console.log('   VAAVE SSO TOKEN DECRYPTOR');
  console.log('======================================================');
  if (!token) {
    console.log('❌ No token provided!\n');
  } else {
    console.log('❌ No client secret configured! Set SEED / SSO_CLIENT_SECRET in .env or pass it as the 2nd argument.\n');
  }
  console.log('Usage: node src/scripts/decryptSsoToken.js <sso_token> [client_secret]');
  console.log('\nA valid SSO token is a 5-part JWE string (eyJ...) generated');
  console.log('when an alumni authenticates through the SSO login link.');
  console.log('The old placeholder token was not a real JWE token.\n');
  console.log('Steps to get a real token:');
  console.log('  1. Open the SSO link: npm run generate-sso-link');
  console.log('  2. Authenticate as an alumni on alumni.nec.edu.in');
  console.log('  3. Copy the ?token=eyJ... parameter from the callback URL');
  console.log('  4. Run: node src/scripts/decryptSsoToken.js "eyJ..."');
  console.log('======================================================\n');
  process.exit(token ? 1 : 0);
} 

console.log('\n======================================================');
console.log('   VAAVE SSO TOKEN DECRYPTOR');
console.log('======================================================');
console.log(`Input Token   : ${token.slice(0, 24)}... (len=${token.length})`);
console.log(`Client Secret : Configured (len=${client_secret.length})\n`);

(async () => {
  let result = await decryptSSOToken(token, client_secret);

  if (!result.success && typeof token === 'string' && token.includes('%')) {
    console.log('Testing with decodeURIComponent...');
    result = await decryptSSOToken(decodeURIComponent(token), client_secret);
  }

  if (result.success) { 
    console.log('✅ Decryption Successful!');
    console.log('Decrypted Details:', JSON.stringify(result.details, null, 2)); 
  } else { 
    console.error('❌ Decryption Result:', result.message);
    console.log('\nNote: The Vaave SSO server generates a full 5-part Compact JWE token upon authenticating an alumni.');
  }
  console.log('======================================================\n');
})();
