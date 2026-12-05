import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from './http-exception.filter';

describe('AllExceptionsFilter', () => {
  it('formats HttpException with consistent error envelope and requestId', () => {
    const filter = new AllExceptionsFilter();
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });

    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ id: 'req-12345678', url: '/api/v1/projects' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid payload',
        details: [{ path: 'name', message: 'Required' }],
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: 'VALIDATION_ERROR',
          message: 'Invalid payload',
          requestId: 'req-12345678',
          path: '/api/v1/projects',
        }),
      }),
    );
  });
});
