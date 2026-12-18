export const PREFIX = 'claudelive-';

export function cleanName(n: string | null | undefined): string {
  return String(n ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 24);
}

export function colorFor(s: string): string {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 80% 68%)`;
}
