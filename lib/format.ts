const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** 1234.5 -> "R$ 1.234,50" */
export function formatBRL(valor: number | null | undefined): string {
  if (valor == null || Number.isNaN(valor)) return "—";
  return brl.format(valor);
}

/** "2026-08-27" -> "27/08/2026" */
export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

// o servidor (Vercel) roda em UTC; datas e horas são sempre as do Brasil
const FUSO = "America/Sao_Paulo";

/** Data de hoje no Brasil (YYYY-MM-DD). */
export function hojeISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date());
}

/** Meio-dia de hoje no Brasil, para contas de mês/ano. */
export function hojeData(): Date {
  return new Date(`${hojeISO()}T12:00:00`);
}

/** timestamp ISO -> "30/11/2026, 18:05" no horário do Brasil */
export function formatDateTimeBR(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
