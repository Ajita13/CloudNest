'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, Terminal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { HOW_IT_WORKS_STEPS, TERMINAL_LINES } from './landing-data';

export function WorkflowAndTerminalSection() {
  const [visibleLines, setVisibleLines] = useState(1);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    setVisibleLines(1);
    const interval = setInterval(() => {
      setVisibleLines((prev) => {
        if (prev >= TERMINAL_LINES.length) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 650);

    return () => clearInterval(interval);
  }, [runId]);

  return (
    <section id="how-it-works" className="scroll-mt-20 py-20">
      <div className="container grid items-center gap-10 lg:grid-cols-12">
        {/* 3-Step Timeline */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4 }}
          className="space-y-8 lg:col-span-6"
        >
          <div className="space-y-3">
            <Badge variant="default">How It Works</Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              From idea to live URL in three steps
            </h2>
            <p className="text-base text-muted-foreground">
              Zero server config, zero CI boilerplate. CloudNest handles bundling, Storage hosting,
              and DNS routing automatically.
            </p>
          </div>

          <ol className="relative space-y-6 border-l border-[#E5142B]/35 pl-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <li key={item.step} className="relative">
                <span
                  aria-hidden="true"
                  className="brand-gradient absolute -left-[37px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-glow-sm"
                >
                  {item.step}
                </span>
                <h3 className="font-display text-lg font-semibold text-foreground">{item.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                <p className="mt-1.5 font-mono text-xs text-[#E5142B]">{item.detail}</p>
              </li>
            ))}
          </ol>
        </motion.div>

        {/* Live Deployment Terminal Animation */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4 }}
          className="lg:col-span-6"
        >
          <Card className="overflow-hidden border-[#2A2A30] bg-[#101014] text-white shadow-card">
            <div className="flex items-center justify-between border-b border-[#2A2A30] bg-[#0B0B0E] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Terminal className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                <span>cloudnest-deploy.log</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-[#888888] hover:bg-white/10 hover:text-white"
                onClick={() => setRunId((prev) => prev + 1)}
                aria-label="Replay deployment terminal animation"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Replay
              </Button>
            </div>

            <div
              className="min-h-[250px] space-y-2.5 bg-[#08080A] p-5 font-mono text-xs sm:text-sm"
              aria-live="polite"
            >
              {TERMINAL_LINES.slice(0, visibleLines).map((line, index) => (
                <motion.p
                  key={`${runId}-${index}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className={
                    line.tone === 'command'
                      ? 'font-semibold text-white'
                      : line.tone === 'success'
                        ? 'text-emerald-400'
                        : line.tone === 'info'
                          ? 'text-[#E5142B]'
                          : line.tone === 'highlight'
                            ? 'pt-2 font-semibold text-white'
                            : 'text-[#888888]'
                  }
                >
                  {line.text}
                </motion.p>
              ))}
              {visibleLines < TERMINAL_LINES.length ? (
                <span
                  aria-hidden="true"
                  className="inline-block h-4 w-2 animate-pulse rounded-sm bg-[#E5142B]"
                />
              ) : null}
            </div>
          </Card>
        </motion.div>
      </div>
    </section>
  );
}
