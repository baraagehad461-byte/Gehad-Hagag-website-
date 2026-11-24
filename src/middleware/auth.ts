import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, adminInvitations, auditLogs } from '../db/schema.ts';

export type AdminRole = 'super_admin' | 'admin' | 'editor' | 'visitor';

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

  const token = authHeader.split('Bearer ')[1];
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
