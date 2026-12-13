'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Logo } from '@/components/shared/logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FAQ_ITEMS } from './landing-data';

interface FaqAndFooterProps {
  onGetStarted: () => void;
}

export function FaqAndFooterSection({ onGetStarted }: FaqAndFooterProps) {
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0]!.id);

  return (
    <>
      {/* FAQ Accordion */}
      <section id="faq" className="scroll-mt-20 py-20">
        <div className="container max-w-3xl space-y-8">
          <div className="text-center">
            <Badge variant="default" className="mb-3">
              FAQ
            </Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openId === item.id;
              return (
                <Card key={item.id} className="overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`${item.id}-panel`}
                    onClick={() => setOpenId(isOpen ? '' : item.id)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-foreground transition-colors hover:bg-secondary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-base"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#E5142B]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        id={`${item.id}-panel`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p className="border-t border-border/50 px-6 py-4 text-sm leading-relaxed text-muted-foreground">
                          {item.answer}
                        </p>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16">
        <div className="container">
          <Card variant="gradient" className="relative overflow-hidden p-8 text-center sm:p-14">
            <div className="mx-auto max-w-2xl space-y-5">
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to deploy your first site on CloudNest?
              </h2>
              <p className="text-base text-muted-foreground">
                Reserve your <code className="text-foreground">&lt;slug&gt;.cloudnest.app</code>{' '}
                URL, explore starter templates, and publish in seconds.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button type="button" variant="gradient" size="lg" onClick={onGetStarted}>
                  Get Started Free
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button asChild variant="glass" size="lg">
                  <a href="#templates">Explore Templates</a>
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-background/40 py-12">
        <div className="container grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <Logo size="sm" subtitle="Personal Cloud Website Builder" />
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              Built with Next.js 14 App Router, TypeScript, Tailwind CSS, Framer Motion, and
              Firebase.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="font-display font-semibold text-foreground">Platform</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>
                <a href="#features" className="hover:text-foreground">
                  Features
                </a>
              </li>
              <li>
                <a href="#templates" className="hover:text-foreground">
                  Templates
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-foreground">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-foreground">
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <p className="font-display font-semibold text-foreground">Account</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>
                <Link href="/login" className="hover:text-foreground">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-foreground">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-foreground">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="container mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border/50 pt-6 text-xs text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} CloudNest. All rights reserved.</p>
          <p>Dark-first cloud hosting &bull; Instant SSL</p>
        </div>
      </footer>
    </>
  );
}
