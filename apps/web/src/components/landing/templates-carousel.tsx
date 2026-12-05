'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ExternalLink, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TEMPLATE_PREVIEWS } from './landing-data';

interface TemplatesCarouselProps {
  onSelectTemplate: () => void;
}

export function TemplatesCarousel({ onSelectTemplate }: TemplatesCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + TEMPLATE_PREVIEWS.length) % TEMPLATE_PREVIEWS.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % TEMPLATE_PREVIEWS.length);
  };

  return (
    <section id="templates" className="scroll-mt-20 py-20">
      <div className="container space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl space-y-2.5">
            <Badge variant="default">Starter Templates</Badge>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Launch faster with curated blueprints
            </h2>
            <p className="text-base text-muted-foreground">
              Every template is responsive, dark/light ready, and editable inside the visual
              builder.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="glass"
              size="icon"
              onClick={goPrev}
              aria-label="Previous template"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="glass"
              size="icon"
              onClick={goNext}
              aria-label="Next template"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {TEMPLATE_PREVIEWS.map((tpl, index) => {
            const isHighlighted = index === activeIndex;
            return (
              <motion.div
                key={tpl.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
              >
                <Card
                  hoverGlow
                  className={`flex h-full flex-col overflow-hidden transition-all ${
                    isHighlighted ? 'border-[#E5142B] ring-1 ring-[#E5142B]/30' : ''
                  }`}
                >
                  {/* Miniature template browser preview */}
                  <div
                    className={`relative h-36 bg-gradient-to-br ${tpl.accentFrom} ${tpl.accentTo} p-4 text-white`}
                  >
                    <div className="flex items-center justify-between text-[11px] opacity-90">
                      <span className="rounded-full bg-black/25 px-2.5 py-0.5 font-medium backdrop-blur-sm">
                        {tpl.category}
                      </span>
                      <span className="font-mono">/s/{tpl.slug}</span>
                    </div>
                    <div className="mt-5 space-y-1.5">
                      <div className="h-2.5 w-2/3 rounded-full bg-white/85" />
                      <div className="h-2 w-1/2 rounded-full bg-white/55" />
                    </div>
                    <div className="mt-4 flex gap-1.5">
                      {tpl.sections.map((section) => (
                        <span
                          key={section}
                          className="rounded-lg bg-black/20 px-2 py-0.5 text-[10px] backdrop-blur-sm"
                        >
                          {section}
                        </span>
                      ))}
                    </div>
                  </div>

                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{tpl.name}</CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {tpl.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="mt-auto pt-3">
                    <Button
                      type="button"
                      variant={isHighlighted ? 'gradient' : 'glass'}
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setActiveIndex(index);
                        onSelectTemplate();
                      }}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      Use Template
                      <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        <div
          className="flex justify-center gap-2"
          role="tablist"
          aria-label="Featured template selector"
        >
          {TEMPLATE_PREVIEWS.map((tpl, index) => (
            <button
              key={tpl.id}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-label={`Highlight ${tpl.name}`}
              onClick={() => setActiveIndex(index)}
              className={`h-2 rounded-full transition-all ${
                index === activeIndex ? 'brand-gradient w-8' : 'w-2 bg-muted-foreground/40'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
