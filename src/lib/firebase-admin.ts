import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

function loadFirebaseProjectId(): string | undefined {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string };
      return parsed.projectId;
    }
  } catch {
    // Ignore missing or unreadable local config; email/password auth still works
  }
  return undefined;
}

const projectId = loadFirebaseProjectId();

let resolvedAdminAuth: Auth | null = null;
try {
  if (!getApps().length) {
    initializeApp(projectId ? { projectId } : undefined);
  }
  resolvedAdminAuth = getAuth();
} catch {
  resolvedAdminAuth = null;
}

export const adminAuth = {
  async verifyIdToken(token: string) {
    if (!resolvedAdminAuth) {
      throw new Error('Firebase Admin is not configured in this environment.');
    }
    return resolvedAdminAuth.verifyIdToken(token);
  },
};
