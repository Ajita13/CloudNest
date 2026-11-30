import { describe, expect, it } from 'vitest';
import { StatusPill } from './status-pill.js';

describe('@cloudnest/ui', () => {
  it('exports StatusPill component', () => {
    expect(typeof StatusPill).toBe('function');
  });
});
