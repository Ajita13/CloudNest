'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Globe, LayoutTemplate, Rocket, Sparkles, Wand2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import type { UserDoc } from '@/lib/schemas/firestore';

const TOUR_STEPS = [
  {
    badge: 'Step 1 of 3 • Start Fast',
    title: 'Launch from Templates, GitHub, or Scratch',
    description:
      'Pick from 12+ responsive CloudNest templates, import an existing GitHub repository with auto-deploy webhooks, or upload a ZIP bundle.',
    icon: LayoutTemplate,
    accent: 'bg-[#E5142B]',
    tip: 'Try the Templates gallery or New Project wizard anytime from the dashboard.',
  },
  {
    badge: 'Step 2 of 3 • Visual Builder & Code Editor',
    title: 'Design Visually or Edit Code Live',
    description:
      'Drag responsive blocks (Navbar, Hero, Pricing, Gallery, Forms) in the Webflow-style Visual Builder, or switch to the Monaco code editor with live preview.',
    icon: Wand2,
    accent: 'bg-[#0B0B0E]',
    tip: 'Export from the Builder directly into clean, deploy-ready HTML and CSS.',
  },
  {
    badge: 'Step 3 of 3 • Deploy, Custom Domains & Analytics',
    title: 'Go Live in Seconds with Edge Analytics',
    description:
      'Click Deploy to snapshot an immutable version at /s/<slug>, connect a custom domain with SSL, and monitor cookie-free real-time visitor analytics.',
    icon: Globe,
    accent: 'bg-[#E5142B]',
    tip: 'You can replay this tour anytime in Settings → Profile.',
  },
] as const;

export function OnboardingTourModal({ user }: { user: UserDoc }) {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const storageKey = `cloudnest-onboarding-done:${user.uid}`;
    const alreadyDismissed =
      user.onboardingCompleted ||
      (typeof window !== 'undefined' && window.localStorage.getItem(storageKey) === '1');

    if (!alreadyDismissed) {
      const timer = window.setTimeout(() => setOpen(true), 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [user.onboardingCompleted, user.uid]);

  useEffect(() => {
    const handleReplay = () => {
      setStepIndex(0);
      setOpen(true);
    };
    window.addEventListener('cloudnest:open-tour', handleReplay);
    return () => window.removeEventListener('cloudnest:open-tour', handleReplay);
  }, []);

  const completeTour = async (goToProjects = false) => {
    setSaving(true);
    const storageKey = `cloudnest-onboarding-done:${user.uid}`;
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(storageKey, '1');
      }
      await fetch('/api/settings/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ onboardingCompleted: true }),
      });
      await refreshUser();
    } catch {
      // Non-blocking persistence fallback via localStorage
    } finally {
      setSaving(false);
      setOpen(false);
      if (goToProjects) {
        router.push('/dashboard/projects');
      }
    }
  };

  const activeStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const StepIcon = activeStep.icon;
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          void completeTour(false);
        } else {
          setOpen(true);
        }
      }}
    >
      <DialogContent className="max-w-xl overflow-hidden border-border p-0">
        <div className="border-b border-[#2A2A30] bg-[#0B0B0E] px-6 py-4 text-white">
          <div className="flex items-center gap-2 text-xs font-medium text-[#E5142B]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Welcome to CloudNest, {user.name.split(' ')[0]}</span>
          </div>
        </div>

        <div className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={stepIndex}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-[12px] ${activeStep.accent} text-white shadow-sm`}
                >
                  <StepIcon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <Badge variant="outline" className="mb-1">
                    {activeStep.badge}
                  </Badge>
                  <DialogHeader className="text-left">
                    <DialogTitle className="text-xl">{activeStep.title}</DialogTitle>
                  </DialogHeader>
                </div>
              </div>

              <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                {activeStep.description}
              </DialogDescription>

              <div className="rounded-[10px] border border-border bg-background/60 px-4 py-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Pro tip: </span>
                {activeStep.tip}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Progress Dots */}
          <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-5">
            <div
              className="flex items-center gap-1.5"
              role="status"
              aria-label={`Step ${stepIndex + 1} of 3`}
            >
              {TOUR_STEPS.map((step, idx) => (
                <button
                  key={step.badge}
                  type="button"
                  aria-label={`Go to step ${idx + 1}`}
                  onClick={() => setStepIndex(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepIndex
                      ? 'w-7 bg-[#E5142B]'
                      : 'w-2 bg-muted-foreground/30 hover:bg-muted-foreground/60'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {stepIndex > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                >
                  Back
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void completeTour(false)}
                  disabled={saving}
                >
                  Skip tour
                </Button>
              )}

              {!isLastStep ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1))}
                >
                  Next
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  loading={saving}
                  onClick={() => void completeTour(true)}
                >
                  <Rocket className="mr-1.5 h-3.5 w-3.5" />
                  Launch Projects
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
