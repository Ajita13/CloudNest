'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Quote } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { PRICING_TIERS, TESTIMONIALS } from './landing-data';

interface PricingAndSocialProps {
  onSelectPlan: (planName: string) => void;
}

export function PricingAndSocialSection({ onSelectPlan }: PricingAndSocialProps) {
  const [yearly, setYearly] = useState(true);

  return (
    <>
      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 py-20">
        <div className="container space-y-12">
          <div className="mx-auto max-w-2xl space-y-4 text-center">
            <Badge variant="default">Simple Pricing</Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Start free, scale when your traffic does
            </h2>
            <p className="text-base text-muted-foreground">
              Transparent personal cloud plans with instant URLs and zero surprise overages.
            </p>

            <div className="inline-flex items-center gap-2 rounded-2xl border border-border glass-card p-1.5">
              <button
                type="button"
                onClick={() => setYearly(false)}
                className={`rounded-xl px-4 py-1.5 text-xs font-medium transition-all ${
                  !yearly
                    ? 'brand-gradient text-white shadow-glow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setYearly(true)}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-medium transition-all ${
                  yearly
                    ? 'brand-gradient text-white shadow-glow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Yearly
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                  Save 25%
                </span>
              </button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {PRICING_TIERS.map((tier, index) => {
              const price = yearly ? tier.yearlyPrice : tier.monthlyPrice;
              return (
                <motion.div
                  key={tier.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: index * 0.06 }}
                >
                  <Card
                    variant={tier.popular ? 'gradient' : 'glass'}
                    hoverGlow
                    className={`flex h-full flex-col ${
                      tier.popular ? 'border-[#E5142B] ring-1 ring-[#E5142B]/30' : ''
                    }`}
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-xl">{tier.name}</CardTitle>
                        {tier.popular ? <Badge variant="gradient">Most Popular</Badge> : null}
                      </div>
                      <CardDescription>{tier.description}</CardDescription>
                      <div className="pt-4">
                        <span className="font-display text-4xl font-extrabold text-foreground">
                          ${price}
                        </span>
                        <span className="ml-1.5 text-sm text-muted-foreground">/ month</span>
                      </div>
                    </CardHeader>

                    <CardContent className="flex-1">
                      <ul className="space-y-2.5 text-sm">
                        {tier.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5 text-muted-foreground">
                            <Check
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#E5142B]"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>

                    <CardFooter>
                      <Button
                        type="button"
                        variant={tier.popular ? 'gradient' : 'glass'}
                        className="w-full"
                        onClick={() => onSelectPlan(tier.name)}
                      >
                        {tier.ctaLabel}
                      </Button>
                    </CardFooter>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section aria-label="Creator testimonials" className="py-20">
        <div className="container space-y-10">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="default" className="mb-3">
              Loved by Builders
            </Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Shipped by designers &amp; engineers worldwide
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {TESTIMONIALS.map((item, index) => (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: index * 0.05 }}
              >
                <Card hoverGlow className="flex h-full flex-col justify-between p-6">
                  <div>
                    <Quote className="mb-4 h-5 w-5 text-[#E5142B]" aria-hidden="true" />
                    <p className="text-sm leading-relaxed text-foreground/90">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-6 flex items-center gap-3 border-t border-border/60 pt-4">
                    <div className="brand-gradient flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white">
                      {item.initials}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.role} • {item.company}
                      </p>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
