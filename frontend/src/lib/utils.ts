export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "0s";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString("en-IN");
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
  });
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", timeZone: "Asia/Kolkata",
  });
}

export function pct(n: number | null | undefined): string {
  if (n == null) return "—";
  return `${n.toFixed(1)}%`;
}

export function connectRateColor(rate: number): string {
  if (rate >= 40) return "text-green-600";
  if (rate >= 20) return "text-amber-600";
  return "text-red-500";
}


export function maskPhone(phone: string | null | undefined): string {
  if (phone === null || phone === undefined || phone === "") return "—";
  const s = String(phone);
  if (s.length <= 6) return s.slice(0, 2) + "*".repeat(s.length - 3) + s.slice(-1);
  return s.slice(0, 4) + "*".repeat(s.length - 5) + s.slice(-1);
}
