import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, adminInvitations, auditLogs } from '../db/schema.ts';
import {
  MCP_SERVICE_DISPLAY_NAME,
  MCP_SERVICE_UID,
  getConfiguredServiceToken,
  matchesServiceToken,
} from './service-token.ts';

export type AdminRole = 'super_admin' | 'admin' | 'editor' | 'visitor';

/**
 * Machine-to-machine service identity (used by the MCP server).
 * The token comparison itself lives in `./service-token.ts`.
 */
const SERVICE_ROLES: AdminRole[] = ['super_admin', 'admin', 'editor', 'visitor'];

function configuredServiceRole(): AdminRole {
  const raw = (process.env.MCP_SERVICE_ROLE || 'admin').trim().toLowerCase();
  return (SERVICE_ROLES.includes(raw as AdminRole) ? raw : 'admin') as AdminRole;
}

function configuredServiceEmail(): string {
  return (process.env.MCP_SERVICE_EMAIL || 'mcp@gehadhagag.com').trim().toLowerCase();
}

async function resolveServiceTokenUser(): Promise<AuthenticatedUser> {
  const role = configuredServiceRole();
  const email = configuredServiceEmail();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'gehad-auth:' + MCP_SERVICE_UID}))`);
    const [current] = await tx.select().from(users).where(eq(users.uid, MCP_SERVICE_UID)).limit(1);

    if (current) {
      if (
        current.role === role &&
        current.isActive &&
        current.email === email &&
        current.displayName === MCP_SERVICE_DISPLAY_NAME
      ) {
        return current as AuthenticatedUser;
      }
      const [updated] = await tx
        .update(users)
        .set({ role, email, displayName: MCP_SERVICE_DISPLAY_NAME, isActive: true, updatedAt: new Date() })
        .where(eq(users.uid, MCP_SERVICE_UID))
        .returning();
      return updated as AuthenticatedUser;
    }

    const [created] = await tx
      .insert(users)
      .values({
        uid: MCP_SERVICE_UID,
        email,
        displayName: MCP_SERVICE_DISPLAY_NAME,
        role,
        isActive: true,
        invitedBy: 'system_bootstrap',
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUid: MCP_SERVICE_UID,
      actorEmail: email,
      action: 'إنشاء حساب خدمة آلي (MCP)',
      entityType: 'user',
      entityId: String(created.id),
      details: `تم إنشاء حساب خدمة MCP بصلاحية: ${role}`,
    });

    return created as AuthenticatedUser;
  });
}

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: AdminRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: AuthenticatedUser;
}

export async function syncAuthenticatedUser(
  decoded: DecodedIdToken
): Promise<AuthenticatedUser> {
  try {
    const email = (decoded.email || '').trim().toLowerCase();
    const displayName = decoded.name || email.split('@')[0] || 'مستخدم';
    const ownerEmail = (process.env.INITIAL_SUPER_ADMIN_EMAIL || '')
      .replace(/['"]/g, '').trim().toLowerCase();
    const verified = decoded.email_verified === true;

    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'gehad-auth:' + decoded.uid}))`);
      const [current] = await tx.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
      if (current && !current.isActive) return current as AuthenticatedUser;

      let assignedRole = (current?.role || 'visitor') as AdminRole;
      let invitedBy = current?.invitedBy ?? null;
      if (assignedRole === 'visitor' && email && verified) {
        if (ownerEmail && email === ownerEmail) {
          const [owner] = await tx.select({ id: users.id }).from(users)
            .where(eq(users.role, 'super_admin')).limit(1);
          if (!owner) {
            assignedRole = 'super_admin';
            invitedBy = 'system_bootstrap';
          }
        }
        if (assignedRole === 'visitor') {
          const [invitation] = await tx.delete(adminInvitations)
            .where(eq(adminInvitations.email, email)).returning();
          if (invitation) {
            assignedRole = (invitation.role || 'editor') as AdminRole;
            invitedBy = invitation.invitedByEmail || 'super_admin';
          }
        }
      }

      if (current && assignedRole === current.role && (!verified || email === current.email)) {
        return current as AuthenticatedUser;
      }

      const identity = { email: verified && email ? email : current?.email || `${decoded.uid}@user.local`,
        displayName, role: assignedRole, invitedBy };
      const [saved] = current
        ? await tx.update(users).set({ ...identity, updatedAt: new Date() })
          .where(eq(users.uid, decoded.uid)).returning()
        : await tx.insert(users).values({ uid: decoded.uid, ...identity }).returning();

      if (assignedRole !== 'visitor' && assignedRole !== current?.role) {
        await tx.insert(auditLogs).values({
          actorUid: decoded.uid,
          actorEmail: identity.email,
          action: 'تفعيل حساب إداري',
          entityType: 'user',
          entityId: String(saved.id),
          details: `تم تسجيل الحساب بصلاحية: ${assignedRole}`,
        });
      }
      return saved as AuthenticatedUser;
    });
  } catch (error) {
    console.error('Failed to sync authenticated user:', error);
    throw new Error('تعذر التحقق من بيانات الحساب في قاعدة البيانات.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'غير مصرح: يرجى تسجيل الدخول أولاً.' });
  }

  const token = authHeader.slice('Bearer '.length);

  // Service-token path (MCP). Only taken when the token matches exactly;
  // anything else continues to the unchanged Firebase flow below.
  const serviceToken = getConfiguredServiceToken();
  if (serviceToken && matchesServiceToken(token, serviceToken)) {
    try {
      const dbUser = await resolveServiceTokenUser();
      if (!dbUser.isActive) {
        return res.status(403).json({ error: 'تم إيقاف هذا الحساب من قبل الإدارة.' });
      }
      req.dbUser = dbUser;
      return next();
    } catch (error) {
      console.error('Failed to resolve MCP service user:', error);
      return res.status(500).json({ error: 'تعذر التحقق من حساب الخدمة الآلي.' });
    }
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    const dbUser = await syncAuthenticatedUser(decodedToken);
    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'تم إيقاف هذا الحساب من قبل الإدارة.' });
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'جلسة الدخول غير صالحة أو منتهية الصلاحية.' });
  }
};

export const requireRoles = (allowedRoles: AdminRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول للوصول إلى لوحة التحكم.' });
    }
    if (!allowedRoles.includes(req.dbUser.role)) {
      return res.status(403).json({
        error: 'ليس لديك الصلاحية الكافية لتنفيذ هذا الإجراء.',
      });
    }
    next();
  };
};
