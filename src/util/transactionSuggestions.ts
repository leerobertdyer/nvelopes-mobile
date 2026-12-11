import type { NvelopesTransaction, NvelopesTransactionType } from "../types";

interface AmountSuggestionOptions {
  envelopeId?: string;
  types?: NvelopesTransactionType[];
  /** Only transactions with no linked envelope/payment (e.g. budget-level cash). */
  unlinkedOnly?: boolean;
  defaults?: number[];
  limit?: number;
}

interface NoteSuggestionOptions {
  envelopeId?: string;
  types: NvelopesTransactionType[];
  unlinkedOnly?: boolean;
  limit?: number;
}

function byRecency(transactions: NvelopesTransaction[]): NvelopesTransaction[] {
  return [...transactions].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
}

/** Most frequent keys first; ties go to whichever was used most recently. */
function topKeys<K>(items: { key: K; recentIndex: number }[], limit: number): K[] {
  const counts = new Map<K, { count: number; recentIndex: number }>();
  for (const { key, recentIndex } of items) {
    const existing = counts.get(key);
    if (existing) existing.count++;
    else counts.set(key, { count: 1, recentIndex });
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].recentIndex - b[1].recentIndex)
    .slice(0, limit)
    .map(([key]) => key);
}

export function getAmountSuggestions(transactions: NvelopesTransaction[], options: AmountSuggestionOptions = {}): number[] {
  const { envelopeId, types = ["SPEND"], unlinkedOnly = false, defaults = [5, 10, 20], limit = 3 } = options;

  function topAmounts(list: NvelopesTransaction[]): number[] {
    const sorted = byRecency(
      list.filter((t) => types.includes(t.type) && t.amount !== undefined && t.amount > 0 && (!unlinkedOnly || !t.nvelopeOrPaymentId)),
    );
    return topKeys(
      sorted.map((t, i) => ({ key: Math.round(t.amount! * 100), recentIndex: i })),
      limit,
    ).map((cents) => cents / 100);
  }

  const result: number[] = [];
  const addAll = (amounts: number[]) => {
    for (const a of amounts) if (!result.includes(a) && result.length < limit) result.push(a);
  };

  if (envelopeId) addAll(topAmounts(transactions.filter((t) => t.nvelopeOrPaymentId === envelopeId)));
  addAll(topAmounts(transactions));
  addAll(defaults);
  return result;
}

export function getNoteSuggestions(transactions: NvelopesTransaction[], options: NoteSuggestionOptions): string[] {
  const { envelopeId, types, unlinkedOnly = false, limit = 3 } = options;

  function topNotes(list: NvelopesTransaction[]): string[] {
    const sorted = byRecency(
      list.filter((t) => types.includes(t.type) && t.note?.trim() && (!unlinkedOnly || !t.nvelopeOrPaymentId)),
    );
    const displayByKey = new Map<string, string>();
    const items = sorted.map((t, i) => {
      const key = t.note!.trim().toLowerCase();
      if (!displayByKey.has(key)) displayByKey.set(key, t.note!.trim());
      return { key, recentIndex: i };
    });
    return topKeys(items, limit).map((key) => displayByKey.get(key)!);
  }

  const result: string[] = [];
  const addAll = (notes: string[]) => {
    for (const n of notes) if (!result.some((r) => r.toLowerCase() === n.toLowerCase()) && result.length < limit) result.push(n);
  };

  if (envelopeId) addAll(topNotes(transactions.filter((t) => t.nvelopeOrPaymentId === envelopeId)));
  addAll(topNotes(transactions));
  return result;
}
