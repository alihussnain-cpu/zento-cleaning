import { randomBytes, scryptSync } from 'node:crypto';

const [email, ...extra] = process.argv.slice(2);
if (!email || !/^\S+@\S+\.\S+$/.test(email) || extra.length) {
  console.error('Usage: node scripts/super-admin.mjs admin@example.com');
  process.exit(1);
}
const password = randomBytes(24).toString('base64url');
const salt = randomBytes(16).toString('hex');
console.log('Save this generated password securely:', password);
console.log('Add these settings to apps-api/.env and restart the API:');
console.log('SUPER_ADMIN_EMAIL=' + email.toLowerCase());
console.log('SUPER_ADMIN_PASSWORD_HASH=' + salt + ':' + scryptSync(password,salt,64).toString('hex'));
