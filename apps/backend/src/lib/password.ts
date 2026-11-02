import bcrypt from 'bcryptjs';

const ROUNDS = 10;

/** Hash a plain password for storage. Never store the plain value. */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

/** Compare a login attempt with the stored hash. */
export async function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plain, passwordHash);
}
