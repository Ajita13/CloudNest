'use client';

import { motion } from 'framer-motion';
import { BarChart3, GitBranch, Globe, ShieldCheck, Wand2, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LANDING_FEATURES, TECH_STACK_LOGOS, type FeatureItem } from './landing-data';

const iconMap: Record<FeatureItem['iconName'], React.ComponentType<{ className?: string }>> = {
  wand: Wand2,
  zap: Zap,
  github: GitBranch,
  globe: Globe,
  barChart: BarChart3,
  shield: ShieldCheck,
};

export function TechAndFeaturesSection() {
  return (
    <>
      {/* Tech Stack / Logos Strip */}
      <section
        aria-label="Powered by modern cloud stack"
        className="border-y border-border/50 bg-background/35 py-8"
      >
        <div className="container">
          <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Built on a modern, zero-maintenance cloud stack
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:gap-5">
            {TECH_STACK_LOGOS.map((tech) => (
              <span
                key={tech}
                className="glass-card rounded-full px-4 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 6-Card Features Grid */}
      <section id="features" className="scroll-mt-20 py-20">
        <div className="container space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
            className="mx-auto max-w-2xl text-center"
          >
            <Badge variant="default" className="mb-4">
              Capabilities
            </Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Everything required to launch and scale
            </h2>
            <p className="mt-3 text-base text-muted-foreground">
              From visual blocks to raw ZIP uploads and custom domain SSL—engineered for speed and
              strict ownership.
            </p>
          </motion.div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_FEATURES.map((feature, index) => {
              const Icon = iconMap[feature.iconName];
              return (
                <motion.div
                  key={feature.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: index * 0.05 }}
                >
                  <Card hoverGlow className="h-full">
                    <CardHeader>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="brand-gradient-subtle flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#E5142B]/25 text-[#E5142B]">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <Badge variant="outline">{feature.tag}</Badge>
                      </div>
                      <CardTitle>{feature.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <CardDescription className="leading-relaxed">
                        {feature.description}
                      </CardDescription>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
