export function formatINR(amount: number | undefined | null): string {
  const val = Number(amount || 0);
  return '₹' + val.toLocaleString('en-IN');
}

export function formatDate(dateStr: string | undefined | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function validatePhone(phone: string): boolean {
  if (!phone.trim()) return true;
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function statusColor(status: string | undefined | null): string {
  const s = (status || '').toLowerCase();
  if (['completed', 'paid', 'completed client', 'sent', 'delivered'].includes(s))
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
  if (['in progress', 'active client', 'today', 'medium', 'partially paid', 'link_opened'].includes(s))
    return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800';
  if (['overdue', 'high', 'cancelled', 'lost', 'failed'].includes(s))
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
  if (['pending', 'unpaid', 'follow-up required', 'waiting for client', 'on hold', 'not_interested'].includes(s))
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
  if (['new lead', 'interested', 'proposal sent', 'meeting scheduled', 'upcoming', 'personally contacted'].includes(s))
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800';
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export const PROJECT_STATUSES = [
  'Not Started',
  'Planning',
  'In Progress',
  'Under Review',
  'Waiting for Client',
  'On Hold',
  'Completed',
  'Cancelled',
];

export const CLIENT_SOURCES = [
  'Website',
  'Referral',
  'Social Media',
  'Personal Visit',
  'WhatsApp',
  'Cold Call',
  'Other',
];
