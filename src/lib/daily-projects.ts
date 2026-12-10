import { slugify } from './slugify';

/** How many projects are featured in the homepage hero each day. */
export const DAILY_HIGHLIGHT_COUNT = 3;

/**
 * Day boundary for the featured trio. Everyone sees the same three projects
 * on a given Irish calendar day, regardless of where they are browsing from.
 */
export const DAILY_HIGHLIGHT_TIMEZONE = 'Europe/Dublin';

export interface HighlightOwner {
  name: string;
  slug: string;
}

export interface HighlightProject {
  id: string;
  title: string;
  description: string;
  category: string;
  categorySlug: string;
  owners: HighlightOwner[];
  status: boolean;
  link: string;
  repo: string | null;
  foundingYear: number | null;
}

export interface ProjectHighlightInput {
  id: string;
  data: {
    title: string;
    description: string;
    category: string;
    owner: string[];
    status: boolean;
    link: string;
    repo?: string;
    foundingYear?: number;
  };
}

export function toHighlightProject(project: ProjectHighlightInput): HighlightProject {
  return {
    id: project.id,
    title: project.data.title,
    description: project.data.description,
    category: project.data.category,
    categorySlug: slugify(project.data.category),
    owners: project.data.owner.map((name) => ({ name, slug: slugify(name) })),
    status: project.data.status,
    link: project.data.link,
    repo: project.data.repo ?? null,
    foundingYear: project.data.foundingYear ?? null,
  };
}

/** `YYYY-MM-DD` in the highlight timezone. Stable for the whole calendar day. */
export function calendarDateKey(date: Date, timeZone = DAILY_HIGHLIGHT_TIMEZONE): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
  } catch {
    // Workers or older runtimes without this timezone fall back to UTC.
  }
  return date.toISOString().slice(0, 10);
}

export function formatHighlightDate(date: Date, timeZone = DAILY_HIGHLIGHT_TIMEZONE): string {
  try {
    return new Intl.DateTimeFormat('en-IE', {
      timeZone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return calendarDateKey(date, timeZone);
  }
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick a stable random subset for a calendar day.
 * The same date and the same project ids always return the same projects,
 * so a static build still rotates daily in the browser without a redeploy.
 */
export function pickDailyItems<T extends { id: string }>(
  items: readonly T[],
  count = DAILY_HIGHLIGHT_COUNT,
  date: Date = new Date(),
  timeZone = DAILY_HIGHLIGHT_TIMEZONE,
): T[] {
  if (count <= 0 || items.length === 0) return [];

  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const take = Math.min(count, sorted.length);
  const random = mulberry32(hashString(`${timeZone}:${calendarDateKey(date, timeZone)}`));

  for (let i = sorted.length - 1; i >= sorted.length - take; i--) {
    const j = Math.floor(random() * (i + 1));
    const current = sorted[i];
    sorted[i] = sorted[j];
    sorted[j] = current;
  }

  return sorted.slice(sorted.length - take);
}
