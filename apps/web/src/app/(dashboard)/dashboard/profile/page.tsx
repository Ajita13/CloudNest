import Image from 'next/image';
import Link from 'next/link';
import { Mail, Settings, Shield, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getAuthenticatedUser } from '@/lib/firebase/session';

export default async function DashboardProfilePage() {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Profile</h1>
          <p className="text-sm text-muted-foreground">
            Details stored in your Firestore <code>users/{user.uid}</code> document.
          </p>
        </div>
        <Button asChild variant="glass" size="sm">
          <Link href="/dashboard/settings">
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Settings
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            {user.photoURL ? (
              <Image
                src={user.photoURL}
                alt={user.name}
                width={56}
                height={56}
                unoptimized
                className="h-14 w-14 rounded-[14px] object-cover ring-2 ring-[#E5142B]/40"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-[14px] text-lg font-bold text-white">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <CardTitle>{user.name}</CardTitle>
              <CardDescription className="flex items-center gap-1.5 pt-1">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                {user.email}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between rounded-[10px] border border-border bg-background/60 px-4 py-2.5">
            <span className="flex items-center gap-2 text-muted-foreground">
              <UserCheck className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              User UID
            </span>
            <code className="font-mono text-xs text-foreground">{user.uid}</code>
          </div>
          <div className="flex items-center justify-between rounded-[10px] border border-border bg-background/60 px-4 py-2.5">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Shield className="h-4 w-4 text-[#E5142B]" aria-hidden="true" />
              Plan Tier
            </span>
            <Badge variant="default" className="capitalize">
              {user.plan}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-[10px] border border-border bg-background/60 px-4 py-2.5">
            <span className="text-muted-foreground">Account Created</span>
            <span className="font-mono text-xs text-foreground">
              {new Date(user.createdAt).toLocaleString()}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
