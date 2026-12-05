'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Globe, Loader2, Lock, Rocket, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface HeroSectionProps {
  onGetStarted: () => void;
}

const deployStages = [
  { label: 'Bundling visual blocks', progress: 34 },
  { label: 'Uploading assets to Firebase Storage', progress: 72 },
  { label: 'Provisioning SSL & routing slug', progress: 92 },
  { label: 'Live on cloudnest.app', progress: 100 },
];

export function HeroSection({ onGetStarted }: HeroSectionProps) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStageIndex((prev) => (prev + 1) % deployStages.length);
    }, 2200);
    return () => clearInterval(interval);
  }, []);

  const currentStage = deployStages[stageIndex] ?? deployStages[0]!;
  const isLive = stageIndex === deployStages.length - 1;

  return (
    <section className="relative overflow-hidden pb-20 pt-14 sm:pt-20">
      {/* Ambient gradient blobs */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 24, 0], y: [0, -18, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-32 top-8 h-96 w-96 rounded-full bg-[#E5142B]/15 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, -26, 0], y: [0, 22, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-28 top-24 h-[26rem] w-[26rem] rounded-full bg-[#0B0B0E]/10 blur-3xl dark:bg-[#E5142B]/10"
      />

      <div className="container relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mx-auto max-w-4xl text-center"
        >
          <Badge
            variant="outline"
            className="mb-6 rounded-full border-[#EEEEEE] bg-card px-4 py-1.5 text-xs shadow-card dark:border-[#2A2A30]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            <span>Personal Cloud Website Builder &amp; Instant Deployment</span>
          </Badge>

          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            <span className="brand-gradient-text">Build. Deploy.</span>{' '}
            <span className="text-foreground">Own your cloud.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Sign in with Google, design visually or import any ZIP or GitHub repo, and publish in
            seconds to <code className="text-foreground">https://&lt;slug&gt;.cloudnest.app</code>{' '}
            with built-in SSL, rollbacks, and analytics.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Button type="button" variant="gradient" size="lg" onClick={onGetStarted}>
              Start Building Free
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button asChild variant="glass" size="lg">
              <a href="#templates">Explore Templates</a>
            </Button>
          </div>
        </motion.div>

        {/* Animated Browser Mockup */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.12 }}
          className="mx-auto mt-14 max-w-5xl"
        >
          <div className="glass-panel relative overflow-hidden rounded-[14px] border border-border bg-card shadow-card">
            {/* Browser chrome */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#0B0B0E] px-4 py-3 text-white">
              <div className="flex items-center gap-2" aria-hidden="true">
                <span className="h-3 w-3 rounded-full bg-[#E5142B]" />
                <span className="h-3 w-3 rounded-full bg-[#888888]/60" />
                <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
              </div>

              <div className="flex min-w-[220px] flex-1 items-center justify-center sm:max-w-md">
                <div className="flex w-full items-center gap-2 rounded-[10px] border border-[#2A2A30] bg-[#08080A] px-3 py-1.5 text-xs text-[#888888]">
                  <Lock className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span className="truncate font-mono text-white">
                    https://aurora-studio.cloudnest.app
                  </span>
                </div>
              </div>

              <Badge variant={isLive ? 'success' : 'warning'} className="shrink-0">
                {isLive ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{isLive ? 'Deployed v12' : 'Deploying...'}</span>
              </Badge>
            </div>

            {/* Deployment progress bar */}
            <div className="border-b border-border bg-background/60 px-5 py-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <Rocket className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                  {currentStage.label}
                </span>
                <span className="font-mono text-muted-foreground">{currentStage.progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <motion.div
                  className="brand-gradient h-full rounded-full"
                  initial={{ width: '0%' }}
                  animate={{ width: `${currentStage.progress}%` }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                />
              </div>
            </div>

            {/* Simulated live website preview inside browser */}
            <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#E5142B]/30 bg-[#E5142B]/10 px-3 py-1 text-xs font-medium text-[#E5142B]">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Site Preview • /s/aurora-studio
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  Aurora Design Studio
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Interactive product portfolio assembled with CloudNest visual blocks, hosted on
                  Firebase Storage with zero cold starts.
                </p>
                <div className="grid grid-cols-3 gap-3 pt-2">
                  {[
                    ['Build Time', '1.4s'],
                    ['Bundle Size', '142 KB'],
                    ['Edge SSL', 'Active'],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-[10px] border border-border bg-background/70 p-3"
                    >
                      <p className="text-[11px] text-muted-foreground">{label}</p>
                      <p className="mt-1 font-display text-sm font-semibold text-foreground">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-[14px] border border-border bg-background/70 p-5 lg:col-span-5">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Deployment Pipeline
                  </p>
                  {deployStages.map((stage, idx) => {
                    const done = idx < stageIndex || isLive;
                    const active = idx === stageIndex && !isLive;
                    return (
                      <div
                        key={stage.label}
                        className="flex items-center justify-between rounded-[10px] border border-border bg-card px-3 py-2 text-xs"
                      >
                        <span
                          className={done || active ? 'text-foreground' : 'text-muted-foreground'}
                        >
                          {stage.label}
                        </span>
                        <span
                          className={
                            done
                              ? 'font-medium text-emerald-500'
                              : active
                                ? 'font-medium text-[#E5142B]'
                                : 'text-muted-foreground'
                          }
                        >
                          {done ? 'Done' : active ? 'Running' : 'Queued'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
