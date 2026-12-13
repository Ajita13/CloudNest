import 'server-only';

import { randomUUID } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  activityLogDocSchema,
  notificationDocSchema,
  type ActivityLogDoc,
  type NotificationDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationDoc['type'];
  title: string;
  message: string;
  href?: string | null;
}

export interface CreateActivityInput {
  userId: string;
  action: string;
  resourceType: ActivityLogDoc['resourceType'];
  resourceName: string;
  details?: string;
}

/**
 * Persists a user notification into Firestore while respecting opt-out notification settings.
 * Never throws so callers (like deploy pipelines) are never interrupted by logging.
 */
export async function recordNotification(input: CreateNotificationInput): Promise<void> {
  try {
    const db = getAdminDb();
    if (!db) return;

    const userSnap = await db.collection('users').doc(input.userId).get();
    if (userSnap.exists) {
      const prefs = (userSnap.data() as Partial<UserDoc> | undefined)?.notifications;
      if (prefs) {
        if (input.type === 'deploy_live' && prefs.deploySuccess === false) return;
        if (input.type === 'deploy_failed' && prefs.deployFailed === false) return;
        if (input.type === 'domain_verified' && prefs.domainVerified === false) return;
      }
    }

    const id = randomUUID();
    const doc = notificationDocSchema.parse({
      id,
      userId: input.userId,
      type: input.type,
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 300),
      href: input.href ?? null,
      read: false,
      createdAt: new Date().toISOString(),
    });

    await db.collection('notifications').doc(id).set(doc);
  } catch {
    // Non-blocking notification persistence
  }
}

/** Lists recent notifications for the authenticated user. */
export async function listUserNotifications(
  uid: string,
  limit = 25,
): Promise<{ notifications: NotificationDoc[]; unreadCount: number }> {
  const db = getAdminDb();
  if (!db) {
    return { notifications: [], unreadCount: 0 };
  }

  const snap = await db.collection('notifications').where('userId', '==', uid).get();
  const notifications = snap.docs
    .map((doc) => doc.data() as NotificationDoc)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const unreadCount = notifications.filter((n) => !n.read).length;
  return {
    notifications: notifications.slice(0, limit),
    unreadCount,
  };
}

/** Marks a single notification or all user notifications as read. */
export async function markNotificationsRead(uid: string, notificationId?: string): Promise<void> {
  const db = getAdminDb();
  if (!db) return;

  if (notificationId) {
    const ref = db.collection('notifications').doc(notificationId);
    const snap = await ref.get();
    if (!snap.exists) return;
    const data = snap.data() as Partial<NotificationDoc>;
    if (data.userId !== uid) return;
    await ref.set({ read: true }, { merge: true });
    return;
  }

  const snap = await db.collection('notifications').where('userId', '==', uid).get();
  const unreadDocs = snap.docs.filter((doc) => !(doc.data() as Partial<NotificationDoc>).read);
  for (let i = 0; i < unreadDocs.length; i += 450) {
    const batch = db.batch();
    for (const doc of unreadDocs.slice(i, i + 450)) {
      batch.set(doc.ref, { read: true }, { merge: true });
    }
    await batch.commit();
  }
}

/** Deletes a single notification or all already-read notifications for a user. */
export async function deleteNotifications(uid: string, notificationId?: string): Promise<number> {
  const db = getAdminDb();
  if (!db) return 0;

  if (notificationId) {
    const ref = db.collection('notifications').doc(notificationId);
    const snap = await ref.get();
    if (!snap.exists) return 0;
    const data = snap.data() as Partial<NotificationDoc>;
    if (data.userId !== uid) return 0;
    await ref.delete();
    return 1;
  }

  const snap = await db.collection('notifications').where('userId', '==', uid).get();
  const readDocs = snap.docs.filter((doc) =>
    Boolean((doc.data() as Partial<NotificationDoc>).read),
  );
  for (let i = 0; i < readDocs.length; i += 450) {
    const batch = db.batch();
    for (const doc of readDocs.slice(i, i + 450)) {
      batch.delete(doc.ref);
    }
    await batch.commit();
  }
  return readDocs.length;
}

/** Records an entry in the user's activity audit trail without interrupting callers. */
export async function recordActivity(input: CreateActivityInput): Promise<void> {
  try {
    const db = getAdminDb();
    if (!db) return;

    const id = randomUUID();
    const doc = activityLogDocSchema.parse({
      id,
      userId: input.userId,
      action: input.action.slice(0, 80),
      resourceType: input.resourceType,
      resourceName: input.resourceName.slice(0, 120),
      details: (input.details ?? '').slice(0, 300),
      createdAt: new Date().toISOString(),
    });

    await db.collection('activity_logs').doc(id).set(doc);
  } catch {
    // Non-blocking activity log persistence
  }
}

/** Lists recent audit activity entries for a user. */
export async function listUserActivity(uid: string, limit = 30): Promise<ActivityLogDoc[]> {
  const db = getAdminDb();
  if (!db) return [];

  const snap = await db.collection('activity_logs').where('userId', '==', uid).get();
  return snap.docs
    .map((doc) => doc.data() as ActivityLogDoc)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
