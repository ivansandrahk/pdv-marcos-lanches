import crypto from 'node:crypto';
import { createMarcosLanchesTenant } from './marcos-lanches.mjs';

export const TENANT_SLUG = 'marcos-lanches';

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

export function hashPassword(password, salt = crypto.randomBytes(12).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

export function defaultMarcosUsers() {
  const ownerEmail = (process.env.OWNER_EMAIL || 'gerente@marcoslanches.com').trim().toLowerCase();
  const ownerPassword = process.env.OWNER_PASSWORD || 'marcos123';
  const staffEmail = (process.env.STAFF_EMAIL || 'balcao@marcoslanches.com').trim().toLowerCase();
  const staffPassword = process.env.STAFF_PASSWORD || 'balcao123';

  return [
    {
      id: 'usr_marcos_owner',
      name: 'Marcos (Gerente)',
      email: ownerEmail,
      passwordHash: hashPassword(ownerPassword),
      role: 'TENANT_OWNER',
      tenantSlug: TENANT_SLUG
    },
    {
      id: 'usr_marcos_staff',
      name: 'Balcão Marcos Lanches',
      email: staffEmail,
      passwordHash: hashPassword(staffPassword),
      role: 'TENANT_STAFF',
      tenantSlug: TENANT_SLUG
    }
  ];
}

export function createMarcosDatabase() {
  return {
    version: 2,
    createdAt: Date.now(),
    users: defaultMarcosUsers(),
    tenants: [createMarcosLanchesTenant()]
  };
}
