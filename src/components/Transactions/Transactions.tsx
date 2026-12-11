import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { format } from "date-fns";
import { NvelopesTransaction } from "../../types";
import TinyTransaction from "./TinyTransaction";
import Btn from "../Buttons/Btn";
import Input from "../Input";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { useAuth } from "../../context/AuthContext/useAuth";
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
  const { user } = useAuth();
  const [query, setQuery] = useState("");

  const sorted = useMemo(() => {
    const byDate = [...transactions].sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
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
          getTransactionActorLabel(t, user),
          linkedName,
          t.amount !== undefined ? `$${t.amount.toFixed(2)} ${t.amount}` : "",
          format(t.createdAt.toDate(), "MM/dd/yyyy MMM d yyyy"),
        ].join(" "),
      );
      const score = scoreMatch(haystack, q);
      if (score >= 0) scored.push({ t, score });
    }
    return scored.sort((a, b) => b.score - a.score || b.t.createdAt.toMillis() - a.t.createdAt.toMillis()).map((s) => s.t);
  }, [transactions, query, envelopes, payments, user]);

  const searching = query.trim().length > 0;
  const rows =
    sorted.length === 0 ? (
      <View className="py-6 px-4 items-center bg-my-white-light">
        <MyText className="text-my-black-light text-sm text-center">
          {searching ? "No transactions match your search." : "No transactions yet."}
        </MyText>
      </View>
    ) : (
      sorted.map((t) => <TinyTransaction t={t} key={t.id} />)
    );

  const searchBar = (
    <View className="px-3 py-2 bg-my-white-light border-b border-my-black-dark/15">
      <Input surface="light" placeholder="Search transactions..." value={query} onChange={setQuery} />
    </View>
  );

  if (embedded) {
    return (
      <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
        <View className="w-full bg-my-green-dark px-3 py-2.5">
          <MyText className="text-my-white-light text-sm font-bold">All transactions</MyText>
        </View>
        {searchBar}
        {rows}
      </View>
    );
  }

  return (
    <View className="w-full gap-4">
      <ScrollView contentContainerClassName="justify-center" className="h-fit w-full">
        {searchBar}
        {rows}
      </ScrollView>
      {onClose && <Btn color="red" text="Back" onPress={onClose} />}
    </View>
  );
}