// v138: which old copies go. Kept: the last 30 days and the first copy of every month.
export const NAME_RX = /^GID-backup-(\d{4}-\d\d)-(\d\d)-\d{4}\.gidbak$/;
export function tooOld(names, today) {
  const from = new Date(new Date(today + "T00:00:00Z").getTime() - 30 * 864e5).toISOString().slice(0, 10), first = {};
  const ours = names.filter((n) => NAME_RX.test(n)).sort();
  for (const n of ours) { const m = NAME_RX.exec(n)[1]; if (!first[m]) first[m] = n; }
  return ours.filter((n) => n.slice(11, 21) < from && first[n.slice(11, 18)] !== n);
}
