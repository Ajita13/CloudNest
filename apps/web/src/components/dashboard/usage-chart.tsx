'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { UsagePoint } from '@/lib/firebase/dashboard';

interface UsageChartProps {
  data: UsagePoint[];
  totalVisits: number;
}

export function UsageChart({ data, totalVisits }: UsageChartProps) {
  return (
    <Card className="col-span-full">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#E5142B]" aria-hidden="true" />
            7-Day Traffic &amp; Usage
          </CardTitle>
          <CardDescription>
            Daily visits aggregated from Firestore <code>analytics</code> rollups.
          </CardDescription>
        </div>
        <Badge variant="default">{totalVisits.toLocaleString()} visits (7d)</Badge>
      </CardHeader>

      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="cloudnestVisitsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E5142B" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#E5142B" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(136,136,136,0.18)" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#888888' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: '#888888' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#101014',
                  borderColor: '#2A2A30',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#FFFFFF',
                }}
              />
              <Area
                type="monotone"
                dataKey="visits"
                name="Visits"
                stroke="#E5142B"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#cloudnestVisitsFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
