'use client';

import { toast as sonnerToast } from 'sonner';

export interface ToastOptions {
  description?: string;
  duration?: number;
}

/** Unified toast notification helper backed by Sonner. */
export function useToast() {
  return {
    success: (title: string, options?: ToastOptions) => sonnerToast.success(title, options),
    info: (title: string, options?: ToastOptions) => sonnerToast.info(title, options),
    warning: (title: string, options?: ToastOptions) => sonnerToast.warning(title, options),
    error: (title: string, options?: ToastOptions) => sonnerToast.error(title, options),
    dismiss: (id?: string | number) => sonnerToast.dismiss(id),
  };
}

export { sonnerToast as toast };
