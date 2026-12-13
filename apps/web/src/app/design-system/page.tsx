'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  Copy,
  FolderPlus,
  Globe,
  Layers,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { EmptyState } from '@/components/shared/empty-state';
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
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { Input } from '@/components/ui/input';
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';

const brandSwatches = [
  { name: 'Black Chrome', token: '--chrome', hex: '#0B0B0E', className: 'bg-[#0B0B0E]' },
  { name: 'Primary Red', token: '--primary', hex: '#E5142B', className: 'bg-[#E5142B]' },
  { name: 'Red Hover', token: '--primary-hover', hex: '#C20F23', className: 'bg-[#C20F23]' },
  {
    name: 'Canvas Light',
    token: '--background',
    hex: '#F6F6F7',
    className: 'bg-[#F6F6F7] border border-[#EEEEEE]',
  },
  {
    name: 'Brand Gradient',
    token: '.brand-gradient',
    hex: '#E5142B → #C20F23',
    className: 'brand-gradient',
  },
];

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div id={id} className="scroll-mt-24 space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#E5142B]">{eyebrow}</p>
      <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

export default function DesignSystemPage() {
  const toast = useToast();
  const [slugInput, setSlugInput] = useState('aurora-studio');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSiteName, setModalSiteName] = useState('Portfolio v2');

  return (
    <div className="cloudnest-backdrop min-h-screen">
      <header className="glass-panel sticky top-0 z-40 border-x-0 border-t-0">
        <div className="container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Logo size="sm" subtitle="Design System" />
            <nav aria-label="Design system sections" className="hidden items-center gap-1 md:flex">
              {[
                ['Tokens', '#tokens'],
                ['Buttons & Badges', '#controls'],
                ['Inputs & Cards', '#surfaces'],
                ['Overlays & Tabs', '#overlays'],
                ['States', '#states'],
              ].map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Home
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="container space-y-16 py-12">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-4"
        >
          <Badge variant="gradient">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            CloudNest UI Kit v1
          </Badge>
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
            CloudNest <span className="brand-gradient-text">Design System</span>
          </h1>
          <p className="max-w-2xl text-base text-muted-foreground">
            Interactive reference of CloudNest&apos;s crisp white and black surfaces, primary red
            accents, 14px cards, soft shadows, and accessible UI primitives.
          </p>
        </motion.section>

        {/* 1. Brand Tokens & Logo */}
        <section aria-labelledby="tokens" className="space-y-6">
          <SectionHeading
            id="tokens"
            eyebrow="01 • Brand Identity"
            title="Logo, Colors, Typography & Glows"
            description="Custom Cloud + Nest SVG emblem, color tokens, and typography pairing."
          />

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1" hoverGlow>
              <CardHeader>
                <CardTitle>Brand Logo</CardTitle>
                <CardDescription>Cloud + nest emblem across scales.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <Logo size="lg" subtitle="Cloud Website Builder" />
                <div className="flex flex-wrap items-center gap-4 border-t border-border/60 pt-4">
                  <Logo size="md" showText={false} />
                  <Logo size="sm" />
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2" hoverGlow>
              <CardHeader>
                <CardTitle>Color & Gradient Tokens</CardTitle>
                <CardDescription>
                  Primary red #E5142B paired with pure black chrome and white cards.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-5">
                {brandSwatches.map((swatch) => (
                  <div
                    key={swatch.name}
                    className="rounded-[12px] border border-border bg-background/60 p-2.5"
                  >
                    <div
                      className={`h-14 w-full rounded-[10px] shadow-inner ${swatch.className}`}
                    />
                    <p className="mt-2.5 text-xs font-semibold text-foreground">{swatch.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{swatch.hex}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Typography Scale</CardTitle>
                <CardDescription>Inter bold headings paired with clean Inter UI.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="font-display text-3xl font-bold tracking-tight">
                  Display Heading — 30px
                </p>
                <p className="font-display text-xl font-semibold">Section Title — 20px</p>
                <p className="text-sm text-muted-foreground">
                  Body Copy (Inter) — Clean, legible cloud infrastructure UI copy with crisp
                  contrast.
                </p>
                <p className="font-mono text-xs text-[#E5142B]">
                  https://aurora-studio.cloudnest.app
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Elevation & Glow Utilities</CardTitle>
                <CardDescription>
                  Crisp borders paired with soft card elevation and red focus glows.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                <div className="glass-card rounded-[14px] p-4 text-center shadow-glow-sm">
                  <p className="text-xs font-medium">shadow-glow-sm</p>
                </div>
                <div className="glass-card rounded-[14px] p-4 text-center shadow-glow">
                  <p className="text-xs font-medium">shadow-glow</p>
                </div>
                <div className="glass-card rounded-[14px] p-4 text-center shadow-card">
                  <p className="text-xs font-medium">shadow-card</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 2. Buttons & Badges */}
        <section aria-labelledby="controls" className="space-y-6">
          <SectionHeading
            id="controls"
            eyebrow="02 • Actions & Status"
            title="Buttons & Badges"
            description="Gradient primary actions, glass buttons, loading states, and status pills."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons</CardTitle>
                <CardDescription>All interactive variants and sizes.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="gradient">
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                    Deploy Site
                  </Button>
                  <Button variant="default">Primary</Button>
                  <Button variant="glass">Glass</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="destructive">Delete</Button>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 border-t border-border/60 pt-4">
                  <Button size="sm" variant="gradient">
                    Small
                  </Button>
                  <Button size="default" variant="glass">
                    Default
                  </Button>
                  <Button size="lg" variant="gradient">
                    Large CTA
                  </Button>
                  <Button size="default" variant="secondary" loading>
                    Deploying...
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Badges</CardTitle>
                <CardDescription>Semantic deployment and domain status indicators.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2.5">
                <Badge variant="gradient">Pro Cloud</Badge>
                <Badge variant="default">Preview</Badge>
                <Badge variant="success">Live</Badge>
                <Badge variant="warning">Building</Badge>
                <Badge variant="destructive">Failed</Badge>
                <Badge variant="secondary">Draft</Badge>
                <Badge variant="outline">v1.4.2</Badge>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 3. Inputs & Cards */}
        <section aria-labelledby="surfaces" className="space-y-6">
          <SectionHeading
            id="surfaces"
            eyebrow="03 • Inputs & Surfaces"
            title="Inputs & Glass Cards"
            description="Accessible labeled inputs with icons/validation and glassmorphic surface variants."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Inputs</CardTitle>
                <CardDescription>
                  Supports labels, leading icons, hints, and error states.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  label="Project Subdomain"
                  leftIcon={<Globe className="h-4 w-4" />}
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  hint={`Live URL: https://${slugInput || 'your-site'}.cloudnest.app`}
                />
                <Input
                  label="Search Projects"
                  leftIcon={<Search className="h-4 w-4" />}
                  placeholder="Filter by name, slug, or template..."
                />
                <Input
                  label="Custom Domain"
                  defaultValue="invalid host!"
                  error="Enter a valid domain name such as app.example.com"
                />
              </CardContent>
            </Card>

            <div className="grid gap-4">
              <Card variant="glass" hoverGlow>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Glass Card (Hover Glow)</CardTitle>
                    <Badge variant="success">Live</Badge>
                  </div>
                  <CardDescription>
                    Translucent backdrop blur with subtle border glow.
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-between text-xs text-muted-foreground">
                  <span>/s/aurora-studio</span>
                  <span>Updated 2m ago</span>
                </CardFooter>
              </Card>

              <Card variant="gradient" hoverGlow>
                <CardHeader>
                  <CardTitle>Gradient Highlight Card</CardTitle>
                  <CardDescription>
                    Used for featured templates, active deployments, and upgrade callouts.
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>

        {/* 4. Overlays, Tabs, Tooltip & Toast */}
        <section aria-labelledby="overlays" className="space-y-6">
          <SectionHeading
            id="overlays"
            eyebrow="04 • Interactive Primitives"
            title="Modal, Dropdown, Tabs, Tooltip & Toast"
            description="Keyboard-navigable Radix overlays and Sonner toast feedback."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Tabs</CardTitle>
                <CardDescription>Pill-styled tabs for project workspaces.</CardDescription>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="overview">
                  <TabsList>
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="deployments">Deployments</TabsTrigger>
                    <TabsTrigger value="domains">Domains</TabsTrigger>
                  </TabsList>
                  <TabsContent value="overview">
                    <div className="rounded-2xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
                      Active deployment <strong className="text-foreground">v12</strong> serving via
                      Firebase Storage.
                    </div>
                  </TabsContent>
                  <TabsContent value="deployments">
                    <div className="rounded-2xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
                      3 recent builds • Average build time{' '}
                      <strong className="text-foreground">1.8s</strong>.
                    </div>
                  </TabsContent>
                  <TabsContent value="domains">
                    <div className="rounded-2xl border border-border/70 bg-background/40 p-4 text-sm text-muted-foreground">
                      <code className="text-foreground">aurora-studio.cloudnest.app</code> verified
                      with SSL.
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Modal, Dropdown, Tooltip & Toasts</CardTitle>
                <CardDescription>
                  Try each interactive overlay and notification trigger.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Modal open={modalOpen} onOpenChange={setModalOpen}>
                    <ModalTrigger asChild>
                      <Button variant="gradient">Open Modal</Button>
                    </ModalTrigger>
                    <ModalContent>
                      <ModalHeader>
                        <ModalTitle>Create New CloudNest Site</ModalTitle>
                        <ModalDescription>
                          Choose a project name to reserve your instant cloud URL.
                        </ModalDescription>
                      </ModalHeader>
                      <Input
                        label="Site Name"
                        value={modalSiteName}
                        onChange={(e) => setModalSiteName(e.target.value)}
                      />
                      <ModalFooter>
                        <ModalClose asChild>
                          <Button variant="ghost">Cancel</Button>
                        </ModalClose>
                        <Button
                          variant="gradient"
                          onClick={() => {
                            toast.success(`Preview created for "${modalSiteName}"`);
                            setModalOpen(false);
                          }}
                        >
                          Confirm
                        </Button>
                      </ModalFooter>
                    </ModalContent>
                  </Modal>

                  <Dropdown>
                    <DropdownTrigger asChild>
                      <Button variant="glass">
                        Project Actions
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownTrigger>
                    <DropdownContent align="start">
                      <DropdownItem onSelect={() => toast.info('Copied site URL to clipboard')}>
                        <Copy className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                        Copy Live URL
                      </DropdownItem>
                      <DropdownItem onSelect={() => toast.info('Opening project settings')}>
                        <Settings className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
                        Site Settings
                      </DropdownItem>
                      <DropdownSeparator />
                      <DropdownItem
                        className="text-[#E5142B] focus:text-[#C20F23]"
                        onSelect={() => toast.warning('Delete confirmation would appear here')}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Delete Project
                      </DropdownItem>
                    </DropdownContent>
                  </Dropdown>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" size="icon" aria-label="Deployment notifications">
                        <Bell className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Instant build notifications enabled</TooltipContent>
                  </Tooltip>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toast.success('Site published to /s/aurora-studio')}
                  >
                    Success Toast
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toast.info('Syncing GitHub repository archive...')}
                  >
                    Info Toast
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toast.warning('Custom domain DNS propagation pending')}
                  >
                    Warning Toast
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toast.error('Build failed: missing index.html')}
                  >
                    Error Toast
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 5. Skeleton & EmptyState */}
        <section aria-labelledby="states" className="space-y-6 pb-8">
          <SectionHeading
            id="states"
            eyebrow="05 • Loading & Empty States"
            title="Skeleton & EmptyState"
            description="Every asynchronous view ships with dedicated loading, error, and empty states."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Skeleton Loader</CardTitle>
                <CardDescription>Displayed while Firestore queries hydrate.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-12 w-12 rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                </div>
                <Skeleton className="h-24 w-full" />
              </CardContent>
            </Card>

            <EmptyState
              icon={FolderPlus}
              title="No websites deployed yet"
              description="Start from a curated template, open the visual builder, or drop a static ZIP bundle to publish in seconds."
              action={
                <Button
                  variant="gradient"
                  onClick={() =>
                    toast.info('Head to /dashboard/projects to create your first site.')
                  }
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Create First Site
                </Button>
              }
            />
          </div>
        </section>
      </main>
    </div>
  );
}
