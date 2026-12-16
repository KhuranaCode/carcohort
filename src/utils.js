export function fmtINR(n) {
  if (n == null || Number.isNaN(n)) return '-';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} crore`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} lakh`;
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}

// The offer dates in this app are Indian calendar dates ("valid till 16 Dec"
// means through the end of that day in India), and every city in the catalogue is
// Indian. toISOString() is UTC, so between midnight and 05:30 IST it still returns
// yesterday: an offer that ran out at midnight kept showing as live and reservable.
export function todayInIST(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function daysLeft(deadline, now = new Date()) {
  const end = new Date(deadline + 'T23:59:59');
  const ms = end.getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86400000));
}

export function fmtDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}
