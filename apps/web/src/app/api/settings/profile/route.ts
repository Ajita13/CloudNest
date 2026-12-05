import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { updateUserSettingsProfile } from '@/lib/firebase/account';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import {
  accentColorSchema,
  notificationPreferencesSchema,
  themeModeSchema,
} from '@/lib/schemas/firestore';

export const runtime = 'nodejs';

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100).optional(),
  photoURL: z
    .union([z.string().trim().url('Enter a valid URL'), z.literal(''), z.null()])
    .optional(),
  defaultTheme: themeModeSchema.optional(),
  accentColor: accentColorSchema.optional(),
  notifications: notificationPreferencesSchema.optional(),
  onboardingCompleted: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = (await request.json()) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid settings update.';
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  try {
    const updatedUser = await updateUserSettingsProfile(user.uid, {
      name: parsed.data.name,
      photoURL:
        parsed.data.photoURL === undefined
          ? undefined
          : parsed.data.photoURL === '' || parsed.data.photoURL === null
            ? null
            : parsed.data.photoURL,
      defaultTheme: parsed.data.defaultTheme,
      accentColor: parsed.data.accentColor,
      notifications: parsed.data.notifications,
      onboardingCompleted: parsed.data.onboardingCompleted,
    });
    return NextResponse.json({ user: updatedUser });
  } catch (err) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'Unable to update settings.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
