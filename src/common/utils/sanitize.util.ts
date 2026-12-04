/**
 * Strips null bytes and dangerous script/HTML control characters from user input
 * while preserving normal punctuation and Unicode characters.
 */
export function sanitizeText(value: string): string {
  return value
    .replace(/\0/g, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/[<>]/g, '')
    .trim();
}

export function slugifyWorkspaceName(value: string): string {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'institution-workspace';
}

/**
 * Normalizes Indian mobile input into a clean 10-digit string when formatted
 * with spaces, hyphens, or leading +91 / 91 / 0 prefixes.
 */
export function normalizeIndianPhone(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim().replace(/[\s()-]/g, '');
  if (/^\+91[6-9]\d{9}$/.test(trimmed)) {
    return trimmed.slice(3);
  }
  if (/^91[6-9]\d{9}$/.test(trimmed)) {
    return trimmed.slice(2);
  }
  if (/^0[6-9]\d{9}$/.test(trimmed)) {
    return trimmed.slice(1);
  }
  return trimmed;
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(date: Date): string {
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toISOString().slice(0, 10);
}
