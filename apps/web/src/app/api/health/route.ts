import { NextResponse } from 'next/server';
import {
  getClientEnv,
  getServerEnv,
  isFirebaseAdminConfigured,
  isFirebaseClientConfigured,
} from '@/lib/env';

export const dynamic = 'force-dynamic';

/** Runtime health endpoint verifying env validation and Firebase readiness without exposing secrets. */
export async function GET() {
  const clientEnv = getClientEnv();
  const serverEnv = getServerEnv();

  return NextResponse.json({
    status: 'ok',
    service: 'cloudnest-web',
    environment: serverEnv.NODE_ENV,
    rootDomain: clientEnv.NEXT_PUBLIC_ROOT_DOMAIN,
    firebase: {
      clientConfigured: isFirebaseClientConfigured(clientEnv),
      adminConfigured: isFirebaseAdminConfigured(serverEnv),
    },
    timestamp: new Date().toISOString(),
  });
}
