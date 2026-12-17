import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { format, isToday, isYesterday, startOfDay, subDays } from "date-fns";
import { NvelopesTransaction } from "../../types";
import TinyTransaction from "./TinyTransaction";
import Btn from "../Buttons/Btn";
import Input from "../Input";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { getTransactionActorLabel } from "../../util/util";

interface ITransactions {
  transactions: NvelopesTransaction[];
  onClose?: () => void;
  /** When true, renders as a bordered card without an inner ScrollView (parent scrolls). */
  embedded?: boolean;
}

function normalize(text: string): string {
  return text.toLowerCase().trim().replace(/\s+/g, " ");
}

/** True if every character of needle appears in haystack in order (fuzzy fallback). */
function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) i++;
    if (i === needle.length) return true;
  }
  return needle.length === 0;
}

const PAGE_SIZE = 30;

type CategoryFilter = "ALL" | "ENVELOPES" | "PAYMENTS" | "CASH" | "OTHER";
type RangeFilter = "ALL" | "WEEK" | "MONTH";

const PAYMENT_TYPES = new Set(["PAID", "EXTRA", "SNOWBALL", "PAID_OFF"]);

/** Centered day heading above a group of same-day rows: "Today", "Yesterday", or "MMM d, yyyy". */
function formatDateHeading(date: Date): string {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "MMM d, yyyy");
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`rounded-md border px-2.5 py-1 ${selected ? "bg-my-green-dark border-my-green-dark" : "bg-white border-my-black-light"}`}
    >
      <MyText className={`text-[11px] font-bold ${selected ? "text-my-white-light" : "text-my-black-light"}`}>{label}</MyText>
    </Pressable>
  );
}

/** Higher is a better match; -1 means no match. Every query token must match somewhere. */
function scoreMatch(haystack: string, query: string): number {
  let score = 0;
  for (const token of query.split(" ")) {
    if (!token) continue;
    const idx = haystack.indexOf(token);
    if (idx >= 0) {
      score += 100 - Math.min(idx, 50);
    } else if (isSubsequence(token, haystack)) {
      score += 10;
    } else {
      return -1;
    }
  }
  return score;
}

export default function Transactions({ transactions, onClose, embedded = false }: ITransactions) {
  const { envelopes, payments } = useDatabase();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [range, setRange] = useState<RangeFilter>("ALL");
  const [deletedIds, setDeletedIds] = useState<ReadonlySet<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, category, range]);

  const handleDeleted = useCallback((id: string) => {
    setDeletedIds((prev) => new Set(prev).add(id));
  }, []);

  function getCategory(t: NvelopesTransaction): Exclude<CategoryFilter, "ALL"> {
    const linkedId = t.nvelopeOrPaymentId;
    if (linkedId) {
      if (envelopes.some((e) => e.id === linkedId)) return "ENVELOPES";
      if (payments.some((p) => p.id === linkedId || linkedId.startsWith(`${p.id}-`))) return "PAYMENTS";
    }
    if (PAYMENT_TYPES.has(t.type)) return "PAYMENTS";
    if (t.type === "CASH" || t.type === "SPEND") return "CASH";
    return "OTHER";
  }

  const sorted = useMemo(() => {
    const rangeStart =
      range === "WEEK" ? startOfDay(subDays(new Date(), 6)) : range === "MONTH" ? startOfDay(subDays(new Date(), 29)) : null;
    const filtered = transactions.filter((t) => {
      if (deletedIds.has(t.id)) return false;
      if (category !== "ALL" && getCategory(t) !== category) return false;
      if (rangeStart && t.createdAt.toMillis() < rangeStart.getTime()) return false;
      return true;
    });
    const byDate = [...filtered].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    const q = normalize(query);
    if (!q) return byDate;

    const scored: { t: NvelopesTransaction; score: number }[] = [];
    for (const t of byDate) {
      const linkedId = t.nvelopeOrPaymentId;
      const linkedName = linkedId
        ? (envelopes.find((e) => e.id === linkedId)?.name ??
          payments.find((p) => p.id === linkedId)?.name ??
          payments.find((p) => linkedId.startsWith(`${p.id}-`))?.name ??
          "")
        : "";
      const haystack = normalize(
        [
          t.description ?? "",
          t.note ?? "",
          t.type,
          getTransactionActorLabel(t),
          linkedName,
          t.amount !== undefined ? `$${t.amount.toFixed(2)} ${t.amount}` : "",
          format(t.createdAt.toDate(), "MM/dd/yyyy MMM d yyyy h:mm a"),
        ].join(" "),
      );
      const score = scoreMatch(haystack, q);
      if (score >= 0) scored.push({ t, score });
    }
    return scored.sort((a, b) => b.score - a.score || b.t.createdAt.toMillis() - a.t.createdAt.toMillis()).map((s) => s.t);
  }, [transactions, query, envelopes, payments, category, range, deletedIds]);

  // Group the visible page into same-day buckets with a centered date heading above each,
  // instead of a per-row mini calendar badge (more rows fit, and a calendar per row read oddly).
  const groupedRows = useMemo(() => {
    const groups: { key: string; label: string; items: NvelopesTransaction[] }[] = [];
    for (const t of sorted.slice(0, visibleCount)) {
      const day = startOfDay(t.createdAt.toDate());
      const key = format(day, "yyyy-MM-dd");
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.key === key) {
        lastGroup.items.push(t);
      } else {
        groups.push({ key, label: formatDateHeading(day), items: [t] });
      }
    }
    return groups;
  }, [sorted, visibleCount]);

  const filtering = query.trim().length > 0 || category !== "ALL" || range !== "ALL";
  const rows =
    sorted.length === 0 ? (
      <View className="py-6 px-4 items-center bg-my-white-light">
        <MyText className="text-my-black-light text-sm text-center">
          {filtering ? "No transactions match your search/filters." : "No transactions yet."}
        </MyText>
      </View>
    ) : (
      groupedRows.map((group) => (
        <View key={group.key}>
          <View className="items-center py-1 bg-my-white-dark/50 border-b border-my-black-dark/10">
            <MyText className="text-[10px] font-bold uppercase tracking-wide text-my-black-light">{group.label}</MyText>
          </View>
          {group.items.map((t) => (
            <TinyTransaction t={t} key={t.id} onDeleted={handleDeleted} />
          ))}
        </View>
      ))
    );

  const showMore = sorted.length > visibleCount && (
    <Pressable onPress={() => setVisibleCount((c) => c + PAGE_SIZE)} className="py-3 px-4 items-center bg-my-white-light">
      <MyText className="text-my-blue-dark underline text-sm">{`Show more (${sorted.length - visibleCount} left)`}</MyText>
    </Pressable>
  );

  const searchBar = (
    <View className="px-3 py-2 bg-my-white-light border-b border-my-black-dark/15">
      <Input surface="light" placeholder="Search transactions..." value={query} onChange={setQuery} />
    </View>
  );

  const filters = (
    <View className="px-3 py-2 bg-my-white-light border-b border-my-black-dark/15 gap-1.5">
      <View className="flex-row flex-wrap gap-1.5 justify-center">
        <FilterChip label="All" selected={category === "ALL"} onPress={() => setCategory("ALL")} />
        <FilterChip label="Envelopes" selected={category === "ENVELOPES"} onPress={() => setCategory("ENVELOPES")} />
        <FilterChip label="Payments" selected={category === "PAYMENTS"} onPress={() => setCategory("PAYMENTS")} />
        <FilterChip label="Cash" selected={category === "CASH"} onPress={() => setCategory("CASH")} />
        <FilterChip label="Other" selected={category === "OTHER"} onPress={() => setCategory("OTHER")} />
      </View>
      <View className="flex-row flex-wrap gap-1.5 justify-center">
        <FilterChip label="All time" selected={range === "ALL"} onPress={() => setRange("ALL")} />
        <FilterChip label="Last 7 days" selected={range === "WEEK"} onPress={() => setRange("WEEK")} />
        <FilterChip label="Last 30 days" selected={range === "MONTH"} onPress={() => setRange("MONTH")} />
      </View>
    </View>
  );

  if (embedded) {
    return (
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="w-full bg-my-green-dark px-3 py-2.5">
          <MyText className="text-my-white-light text-sm font-bold">All transactions</MyText>
        </View>
        {searchBar}
        {filters}
        {rows}
        {showMore}
      </View>
    );
  }

  return (
    <View className="w-full gap-4">
      <ScrollView contentContainerClassName="justify-center" className="h-fit w-full">
        {searchBar}
        {filters}
        {rows}
        {showMore}
      </ScrollView>
      {onClose && <Btn color="red" text="Back" onPress={onClose} />}
    </View>
  );
}