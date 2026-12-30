const AVATAR_PALETTE = [
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-sky-600',
  'bg-violet-600',
  'bg-teal-600',
  'bg-orange-600',
];

export function getAvatarColorClass(email?: string | null): string {
  const normalized = (email || 'user').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export async function getGravatarUrl(email?: string | null, size = 160): Promise<string | null> {
  const normalized = email?.trim().toLowerCase();
  if (!normalized || typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `https://www.gravatar.com/avatar/${hex}?s=${size}&d=identicon`;
}
