import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  authProvider: string;
  role: string;
  jobTitle: string;
  phone: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

async function upsertFirebaseUser(uid: string, email: string, fullName: string): Promise<AuthenticatedUser> {
  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  if (existingByEmail.length > 0) {
    const found = existingByEmail[0];
    if (found.uid !== uid) {
      const [updated] = await db
        .update(users)
        .set({ uid, updatedAt: new Date() })
        .where(eq(users.id, found.id))
        .returning();
      return {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        fullName: updated.fullName,
        authProvider: updated.authProvider,
        role: updated.role,
        jobTitle: updated.jobTitle,
        phone: updated.phone,
      };
    }
    return {
      id: found.id,
      uid: found.uid,
      email: found.email,
      fullName: found.fullName,
      authProvider: found.authProvider,
      role: found.role,
      jobTitle: found.jobTitle,
      phone: found.phone,
    };
  }

  const [created] = await db
    .insert(users)
    .values({
      uid,
      email: email.toLowerCase(),
      fullName: fullName || email.split('@')[0],
      authProvider: 'google',
      role: 'owner',
      jobTitle: 'Business Owner',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: email.toLowerCase(),
        updatedAt: new Date(),
      },
    })
    .returning();

  return {
    id: created.id,
    uid: created.uid,
    email: created.email,
    fullName: created.fullName,
    authProvider: created.authProvider,
    role: created.role,
    jobTitle: created.jobTitle,
    phone: created.phone,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token.' });
  }

  try {
    // Path 1: Email/password signed session token
    if (token.startsWith('sn_')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      }
      const rows = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      if (rows.length === 0) {
        return res.status(401).json({ error: 'Account not found.' });
      }
      const u = rows[0];
      req.user = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        authProvider: u.authProvider,
        role: u.role,
        jobTitle: u.jobTitle,
        phone: u.phone,
      };
      return next();
    }

    // Path 2: Firebase Google Sign-In ID Token
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@users.salesnova.local`;
    const fullName = (decoded.name as string | undefined) || email.split('@')[0];
    req.user = await upsertFirebaseUser(decoded.uid, email, fullName);
    return next();
  } catch (err) {
    console.error('Authentication verification failed:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};
