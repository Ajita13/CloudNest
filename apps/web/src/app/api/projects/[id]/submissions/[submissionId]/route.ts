import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  deleteProjectFormSubmission,
  FormSubmissionError,
  updateProjectFormSubmissionStatus,
} from '@/lib/firebase/forms';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { InvalidJsonBodyError, parseJsonBody } from '@/lib/http/request-json';

export const dynamic = 'force-dynamic';

const patchSubmissionSchema = z.object({
  status: z.enum(['pending_review', 'reviewed', 'archived']),
});

export async function PATCH(
  request: Request,
  context: { params: { id: string; submissionId: string } },
) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = patchSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid submission status.' },
        { status: 400 },
      );
    }

    const submission = await updateProjectFormSubmissionStatus(
      user.uid,
      context.params.id,
      context.params.submissionId,
      parsed.data.status,
    );
    return NextResponse.json({ submission });
  } catch (err: unknown) {
    if (err instanceof InvalidJsonBodyError || err instanceof FormSubmissionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to update submission.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: { id: string; submissionId: string } },
) {
  const user = await getAuthenticatedUser('full');
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await deleteProjectFormSubmission(user.uid, context.params.id, context.params.submissionId);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof FormSubmissionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Failed to delete submission.' }, { status: 500 });
  }
}
