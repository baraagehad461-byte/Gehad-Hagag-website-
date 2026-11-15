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

    const configuredOwnerEmail = (process.env.INITIAL_SUPER_ADMIN_EMAIL || '')
      .replace(/['"]/g, '')
      .trim()
      .toLowerCase();

    // Check if there are any super_admin users in the system yet
    const superAdminCountResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'super_admin'));

    const hasSuperAdmin = (superAdminCountResult[0]?.count ?? 0) > 0;
    const isConfiguredOwner = Boolean(configuredOwnerEmail && email === configuredOwnerEmail);

    // Check if user already exists
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      const current = existing[0];
      const shouldPromoteOwner =
        current.role === 'visitor' && (isConfiguredOwner || (!hasSuperAdmin && !configuredOwnerEmail));

      if (shouldPromoteOwner || (email && current.email !== email)) {
        const nextRole: AdminRole = shouldPromoteOwner
          ? 'super_admin'
          : (current.role as AdminRole);
        const updated = await db
          .update(users)
          .set({
            email: email || current.email,
            displayName,
            role: nextRole,
            updatedAt: new Date(),
          })
          .where(eq(users.uid, decoded.uid))
          .returning();

        if (shouldPromoteOwner) {
          await db.insert(auditLogs).values({
            actorUid: current.uid,
            actorEmail: email || current.email,
            action: 'ترقية حساب المالك إلى مدير عام (Super Admin)',
            entityType: 'user',
            entityId: String(current.id),
            details: 'تم تفعيل حساب المدير العام الوحيد للمنصة.',
          });
        }
        return updated[0] as AuthenticatedUser;
      }
      return current as AuthenticatedUser;
    }

    let assignedRole: AdminRole = 'visitor';
    let invitedBy: string | null = null;

    // Only grant super_admin if:
    // 1) Email matches INITIAL_SUPER_ADMIN_EMAIL, OR
    // 2) INITIAL_SUPER_ADMIN_EMAIL is not set AND no super_admin exists yet in the database
    if (isConfiguredOwner || (!hasSuperAdmin && !configuredOwnerEmail)) {
      assignedRole = 'super_admin';
      invitedBy = 'system_bootstrap';
    } else if (email) {
      // Otherwise check if this email was explicitly invited by the Super Admin from the dashboard
      const invitation = await db
        .select()
        .from(adminInvitations)
        .where(eq(adminInvitations.email, email))
        .limit(1);

      if (invitation.length > 0) {
        assignedRole = (invitation[0].role as AdminRole) || 'editor';
        invitedBy = invitation[0].invitedByEmail || 'super_admin';
        await db.delete(adminInvitations).where(eq(adminInvitations.id, invitation[0].id));
      }
    }

    const upserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@user.local`,
        displayName,
        role: assignedRole,
        isActive: true,
        invitedBy,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${decoded.uid}@user.local`,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();

    const createdUser = upserted[0] as AuthenticatedUser;

    if (assignedRole !== 'visitor') {
      await db.insert(auditLogs).values({
        actorUid: createdUser.uid,
        actorEmail: createdUser.email,
        action: 'تفعيل حساب إداري',
        entityType: 'user',
        entityId: String(createdUser.id),
        details: `تم تسجيل الحساب بصلاحية: ${assignedRole}`,
      });
    }

    return createdUser;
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
