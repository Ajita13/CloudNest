export type SkillIconKey =
  | 'none'
  | 'code'
  | 'terminal'
  | 'cpu'
  | 'globe'
  | 'palette'
  | 'braces'
  | 'bar-chart'
  | 'cloud'
  | 'database'
  | 'layers'
  | 'sparkles';

export interface FeatureSkillItem {
  title: string;
  description: string;
  icon: SkillIconKey;
  category?: string;
  price?: string;
  badge?: string;
}

export const SKILL_ICON_OPTIONS: Array<{ value: SkillIconKey; label: string }> = [
  { value: 'none', label: 'No Icon' },
  { value: 'code', label: 'Code' },
  { value: 'terminal', label: 'Terminal / Linux' },
  { value: 'cpu', label: 'Systems / C & Java' },
  { value: 'globe', label: 'Web / HTML' },
  { value: 'palette', label: 'Design / CSS' },
  { value: 'braces', label: 'Script / JS' },
  { value: 'bar-chart', label: 'Analytics / Power BI' },
  { value: 'cloud', label: 'Cloud Computing' },
  { value: 'database', label: 'Data / SQL' },
  { value: 'layers', label: 'Architecture' },
  { value: 'sparkles', label: 'Highlight' },
];

const VALID_SKILL_ICONS = new Set<SkillIconKey>(SKILL_ICON_OPTIONS.map((o) => o.value));

export function normalizeSkillIcon(raw: unknown): SkillIconKey {
  if (typeof raw === 'string' && VALID_SKILL_ICONS.has(raw as SkillIconKey)) {
    return raw as SkillIconKey;
  }
  return 'none';
}

export function normalizeFeatureItems(raw: unknown): FeatureSkillItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => {
    const record = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const category =
      typeof record.category === 'string' && record.category.trim()
        ? record.category.trim()
        : undefined;
    const price =
      typeof record.price === 'string' && record.price.trim() ? record.price.trim() : undefined;
    const badge =
      typeof record.badge === 'string' && record.badge.trim() ? record.badge.trim() : undefined;
    return {
      title: typeof record.title === 'string' ? record.title : '',
      description: typeof record.description === 'string' ? record.description : '',
      icon: normalizeSkillIcon(record.icon),
      ...(category ? { category } : {}),
      ...(price ? { price } : {}),
      ...(badge ? { badge } : {}),
    };
  });
}

export const DEFAULT_TECHNICAL_SKILLS: FeatureSkillItem[] = [
  { title: 'Python', description: '', icon: 'code' },
  { title: 'Java', description: '', icon: 'cpu' },
  { title: 'C', description: '', icon: 'terminal' },
  { title: 'HTML', description: '', icon: 'globe' },
  { title: 'CSS', description: '', icon: 'palette' },
  { title: 'JavaScript', description: '', icon: 'braces' },
  { title: 'Linux', description: '', icon: 'terminal' },
  { title: 'Power BI', description: '', icon: 'bar-chart' },
  { title: 'Cloud Computing', description: '', icon: 'cloud' },
];

const SVG_INNER_BY_ICON: Record<Exclude<SkillIconKey, 'none'>, string> = {
  code: '<polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />',
  terminal: '<polyline points="4 17 10 11 4 5" /><line x1="12" x2="20" y1="19" y2="19" />',
  cpu: '<rect width="16" height="16" x="4" y="4" rx="2" /><rect width="6" height="6" x="9" y="9" rx="1" /><path d="M15 2v2M9 2v2M15 20v2M9 20v2M2 9h2M2 15h2M20 9h2M20 15h2" />',
  globe:
    '<circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" />',
  palette:
    '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z" />',
  braces:
    '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1" /><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" />',
  'bar-chart':
    '<line x1="18" x2="18" y1="20" y2="10" /><line x1="12" x2="12" y1="20" y2="4" /><line x1="6" x2="6" y1="20" y2="14" />',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />',
  database:
    '<ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5" /><path d="M3 12a9 3 0 0 0 18 0" />',
  layers:
    '<polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" />',
  sparkles:
    '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />',
};

/** Renders a self-contained SVG string for exported HTML skill cards, or '' when icon is omitted. */
export function renderSkillIconSvg(icon: SkillIconKey): string {
  if (icon === 'none') return '';
  const inner = SVG_INNER_BY_ICON[icon];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
