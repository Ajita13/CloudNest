'use client';

import {
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  Layers,
  Rocket,
  Server,
  ShieldCheck,
  Users,
  Wand2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { GeneratedAppVerificationReport } from '@/lib/ai/app-verifier';
import {
  buildApplicationArchitectureFromTitle,
  type ApplicationArchitecture,
} from '@/lib/ai/title-intelligence';
import type { ProjectDoc } from '@/lib/schemas/firestore';

interface ProjectArchitectureSummaryProps {
  project: ProjectDoc;
  onOpenBuilder: () => void;
  onOpenDeployModal: () => void;
}

export function ProjectArchitectureSummary({
  project,
  onOpenBuilder,
  onOpenDeployModal,
}: ProjectArchitectureSummaryProps) {
  const storedArch = (project as { appArchitecture?: ApplicationArchitecture | null })
    .appArchitecture;
  const report = (project as { verificationReport?: GeneratedAppVerificationReport | null })
    .verificationReport;

  const arch =
    storedArch ??
    (project.sourceType === 'ai'
      ? buildApplicationArchitectureFromTitle({
          projectTitle: project.name,
          slugPlaceholder: project.slug,
          optionalPrompt: project.description,
        })
      : null);

  if (!arch) {
    return null;
  }

  return (
    <Card className="border-[#E5142B]/30">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Cpu className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              <CardTitle className="text-lg">
                AI Architecture &amp; Full-Stack Generation Report
              </CardTitle>
              <Badge variant="outline" className="uppercase">
                {arch.domain.replace(/_/g, ' ')} &bull; {arch.complexity}
              </Badge>
            </div>
            <CardDescription>{arch.understanding.projectPurpose}</CardDescription>
          </div>
          {report ? (
            <Badge variant={report.passed ? 'success' : 'warning'} className="gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Self-Check: {report.passedCount}/{report.totalCount} Passed ({report.scorePercent}%)
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2.5">
          <Button type="button" variant="gradient" size="sm" onClick={onOpenBuilder}>
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            Edit &amp; Preview in Builder
          </Button>
          <Button
            type="button"
            variant="glass"
            size="sm"
            disabled={project.status === 'deleting'}
            onClick={onOpenDeployModal}
          >
            <Rocket className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
            Deploy Application
          </Button>
          <Button asChild variant="glass" size="sm">
            <a href={`/api/projects/${project.id}/files/preview`} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Preview Generated Site
            </a>
          </Button>
        </div>

        {/* Modules & Pages */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
              Discovered Application Modules ({arch.modules.length})
            </p>
            <div className="space-y-2">
              {arch.modules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-xl border border-border/60 bg-card/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{mod.name}</span>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {mod.category}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{mod.description}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {/* Roles */}
            <div className="space-y-2 rounded-2xl border border-border/70 bg-background/40 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Users className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
                User Roles ({arch.userRoles.length})
              </p>
              <div className="space-y-1.5 text-xs">
                {arch.userRoles.map((role) => (
                  <div key={role.key} className="rounded-xl border border-border/60 px-3 py-1.5">
                    <span className="font-semibold text-foreground">{role.label}</span>
                    <span className="ml-2 text-[11px] text-muted-foreground">
                      {role.permissions.join(' • ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Generated Pages */}
            <div className="space-y-2 rounded-2xl border border-border/70 bg-background/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Generated Multi-Page Routes ({arch.pages.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {arch.pages.map((pg) => (
                  <Badge key={pg.id} variant="secondary" className="text-xs">
                    {pg.name} (<code>{pg.path}</code>)
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Database & Connected Backend APIs */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Database className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
              Firestore Database Entities
            </p>
            <div className="space-y-1.5 text-xs">
              {arch.databaseSchema.map((entity) => (
                <div key={entity.name} className="rounded-xl border border-border/60 px-3 py-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-foreground">{entity.label}</strong>
                    <code className="text-[10px] text-[#E5142B]">{entity.name}</code>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Fields: {entity.fields.map((f) => f.name).join(', ')} &bull; Seeded:{' '}
                    {entity.seedRecords.length} record(s)
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Server className="h-3.5 w-3.5 text-[#E5142B]" aria-hidden="true" />
              Connected API Endpoints &amp; Integrations
            </p>
            <div className="space-y-1.5 text-[11px]">
              {arch.apiEndpoints.slice(0, 6).map((ep, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/50 px-2.5 py-1"
                >
                  <span className="truncate font-mono text-foreground">
                    <strong className="text-[#E5142B]">{ep.method}</strong> {ep.path}
                  </span>
                </div>
              ))}
              {arch.availableIntegrations.map((integ) => (
                <div
                  key={integ.name}
                  className="flex items-start justify-between gap-2 rounded-lg border border-border/60 bg-card/60 px-2.5 py-1.5"
                >
                  <div>
                    <span className="font-semibold text-foreground">{integ.name}</span>
                    <p className="text-[10px] text-muted-foreground">{integ.details}</p>
                  </div>
                  <Badge
                    variant={integ.status === 'live' ? 'success' : 'warning'}
                    className="shrink-0 text-[10px]"
                  >
                    {integ.status === 'live' ? 'Live' : 'Demo Mode'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Automatic Verification Checks */}
        {report ? (
          <div className="rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Automatic Post-Generation Verification Results
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {report.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="flex items-start gap-2 rounded-xl border border-border/60 bg-card/60 p-2.5 text-[11px]"
                >
                  <CheckCircle2
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${chk.passed ? 'text-emerald-400' : 'text-red-400'}`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-foreground">{chk.name}</p>
                    <p className="text-[10px] text-muted-foreground">{chk.details}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
