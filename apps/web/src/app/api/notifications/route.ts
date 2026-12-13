import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  deleteNotifications,
  listUserNotifications,
  markNotificationsRead,
} from '@/lib/firebase/activity';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export const runtime = 'nodejs';

const markReadSchema = z.object({
  notificationId: z.string().trim().min(1).optional(),
});

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const data = await listUserNotifications(user.uid);
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  await markNotificationsRead(user.uid, parsed.data.notificationId);
  const updated = await listUserNotifications(user.uid);
  return NextResponse.json(updated);
}

export async function DELETE(request: NextRequest) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get('id')?.trim() || undefined;
  const deleted = await deleteNotifications(user.uid, id);
  const updated = await listUserNotifications(user.uid);
  return NextResponse.json({ ...updated, deleted });
}
