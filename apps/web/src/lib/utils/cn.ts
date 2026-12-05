import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merges Tailwind utility classes while resolving conflicting variants. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
