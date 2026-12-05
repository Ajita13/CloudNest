import { NextResponse } from 'next/server';
import {
  analyzeFailedDeploymentWithGemini,
  DEFAULT_GEMINI_MODEL,
} from '@/lib/ai/gemini-deploy-assistant';
import { getServerEnv } from '@/lib/env';
import { getDeploymentForOwner } from '@/lib/firebase/deployments';
import { getProjectWorkspace, ProjectRepositoryError } from '@/lib/firebase/projects';
import { getAuthenticatedUser } from '@/lib/firebase/session';
import { buildRateLimitHeaders, checkRateLimit } from '@/lib/security/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_request: Request, context: { params: { id: string } }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const env = getServerEnv();
  if (!env.GEMINI_API_KEY) {
    return NextResponse.json(
      {
        error:
          'AI Deployment Assistant is unavailable because GEMINI_API_KEY is not configured on the server. Add a free Google AI Studio key in .env.local or Vercel Environment Variables.',
      },
      { status: 503 },
    );
  }

  const aiLimit = checkRateLimit(`ai_assist:${user.uid}`, {
    limit: 10,
    windowMs: 60 * 60 * 1000, // 10 diagnoses per user per hour
  });
  const limitHeaders = buildRateLimitHeaders(aiLimit);
  if (!aiLimit.allowed) {
    return NextResponse.json(
      {
        error: 'AI Assistant hourly limit reached (10 analyses/hour). Please try again shortly.',
      },
      { status: 429, headers: limitHeaders },
    );
  }

  try {
    const deployment = await getDeploymentForOwner(context.params.id, user.uid);
    if (deployment.status !== 'failed') {
      return NextResponse.json(
        { error: 'AI Diagnosis is only available for failed deployments.' },
        { status: 400, headers: limitHeaders },
      );
    }

    const workspace = await getProjectWorkspace(deployment.projectId, user.uid);

    const { model, diagnosis } = await analyzeFailedDeploymentWithGemini({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
      projectName: deployment.projectName,
      framework: workspace.project.framework,
      sourceType: workspace.project.sourceType,
      errorMessage: deployment.errorMessage,
      logs: deployment.logs,
    });

    return NextResponse.json({ model, diagnosis }, { headers: limitHeaders });
  } catch (err: unknown) {
    if (err instanceof ProjectRepositoryError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status, headers: limitHeaders },
      );
    }
    const message = err instanceof Error ? err.message : 'AI Deployment Assistant failed.';
    return NextResponse.json({ error: message }, { status: 502, headers: limitHeaders });
  }
}
