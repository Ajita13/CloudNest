import { NextResponse, type NextRequest } from 'next/server';

export class InvalidJsonBodyError extends Error {
  readonly status = 400;

  constructor(message = 'Invalid JSON payload.') {
    super(message);
    this.name = 'InvalidJsonBodyError';
  }
}

/** Parses JSON safely and throws a 400-tagged error when request body is malformed. */
export async function parseJsonBody(request: Request | NextRequest): Promise<unknown> {
  try {
    return (await request.json()) as unknown;
  } catch {
    throw new InvalidJsonBodyError();
  }
}

/** Converts malformed JSON parse errors directly into HTTP 400 JSON responses. */
export function invalidJsonResponse(message = 'Invalid JSON payload.') {
  return NextResponse.json({ error: message }, { status: 400 });
}
