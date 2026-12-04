import { format, getMonth } from "date-fns";
import { useEffect, useState } from "react";
import Entypo from "@expo/vector-icons/Entypo";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Payment } from "../../types";
import { deriveIsPaid, getEffectivePaymentAmount } from "../../util/util";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import TinyTransaction from "../Transactions/TinyTransaction";
import { useTransactions } from "../../context/TransactionContext/useTransactions";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import { resolvePaymentForPaidToggle } from "../../util/paymentUtils";

interface PaymentMapProps {
  handleUpdatePaid: (payment: Payment) => void;
  handleEditBill: (payment: Payment) => void;
  handleDeleteBill: (payment: Payment) => void;
  handleExtraPayment: (payment: Payment) => void;
  paymentsThisPeriod: Payment[];
}
export default function PaymentMap({
  handleEditBill,
  handleUpdatePaid,
  handleDeleteBill,
  handleExtraPayment,
  paymentsThisPeriod,
}: PaymentMapProps) {
  const { payments } = useDatabase();
  const { transactions } = useTransactions();
  const [view, setView] = useState<"CURRENT" | "ALL" | "TRANSACTIONS">("CURRENT");
  const [allMonthlyPayments, setAllMonthlyPayments] = useState<Payment[]>([]);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  /** Leave room for header, tab bar, New Bill, and bottom nav so the card border stays visible. */
  const paymentsListMaxHeight = Math.max(220, windowHeight - 340);

  useEffect(() => {
    const currentMonth = getMonth(new Date());

    const filtered = payments.filter((p) => {
      if (p.type === "DEBT" && typeof p.total === "number" && p.total <= 0) {
        return false;
      }
      if (p.interval === "YEARLY" && p.dueDate.toDate().getMonth() !== currentMonth) {
        return false;
      }
      return true;
    });

    setAllMonthlyPayments(filtered);
  }, [payments]);

  function toggleExpanded(p: Payment) {
    setExpandedPaymentId((prev) => (prev === p.id ? null : p.id));
  }

  function RenderPayment({ p, hidePayments }: { p: Payment; hidePayments?: boolean }) {
    const isOneTime = p.type === "ONE_TIME" || p.interval === "ONE_TIME";
    const isSplitPayment = p.id.includes("-SPLIT-") || (p.type === "BILL" && p.recurring === true);
    const typeColor = isOneTime
      ? "bg-my-black-light text-my-white-light"
      : p.type === "BILL"
        ? "bg-my-red-dark text-my-white-light"
        : p.type === "DEBT"
          ? "bg-my-blue-dark text-my-white-light"
          : "bg-my-green-dark text-my-white-light";
    const typeBadge = isOneTime ? "1X" : isSplitPayment ? "SPLIT" : p.type?.toUpperCase();
    const isExpanded = expandedPaymentId === p.id;
    const paymentForToggle = resolvePaymentForPaidToggle(p, paymentsThisPeriod);
    const isPaid = deriveIsPaid(paymentForToggle);
    const dueLabel = format(p.dueDate.toDate(), hidePayments ? "MMM d" : "EEE, MMM d");

    return (
      <View key={p.id} className="w-full">
        <Pressable
          onPress={() => toggleExpanded(p)}
          className={`flex-row items-center w-full px-3 py-3 border-t border-my-black-dark/15 ${
            isPaid ? "bg-my-white-dark/20" : "bg-my-white-base"
          } ${isExpanded ? "bg-my-white-dark/40" : ""}`}
        >
          <View className="w-[3.1rem] h-[3.25rem] rounded-md bg-my-white-light overflow-hidden">
            <View className="h-2 bg-my-red-base" />
            <View className="flex-1 items-center justify-center">
              <MyText className="text-sm font-bold text-my-black-dark">{format(p.dueDate.toDate(), "do")}</MyText>
            </View>
            <MyText className={`text-[9px] w-full text-center py-[1px] ${typeColor}`}>{typeBadge}</MyText>
          </View>

          <View className="flex-1 min-w-0 px-3">
            <MyText
              numberOfLines={1}
              className={`text-sm font-semibold ${isPaid ? "text-my-black-light" : "text-my-black-dark"}`}
            >
              {p.name}
            </MyText>
            <MyText className="text-[11px] text-my-black-light mt-0.5">{dueLabel}</MyText>
          </View>

          <View className="items-end mr-2 shrink-0">
            {p.total != null ? (
              <MyText
                className={`text-sm font-bold ${isPaid ? "text-my-black-light" : "text-my-green-dark"}`}
              >{`$${Math.ceil(getEffectivePaymentAmount(p))}`}</MyText>
            ) : (
              <MyText className={`text-sm font-bold ${isPaid ? "text-my-black-light" : "text-my-green-dark"}`}>
                ${getEffectivePaymentAmount(p).toFixed(2)}
              </MyText>
            )}
            {p.total != null && (
              <MyText className="text-[10px] text-my-black-light">{`of $${Math.ceil(p.total)} left`}</MyText>
            )}
          </View>

          <View
            className={`rounded px-1.5 py-0.5 mr-1 ${isPaid ? "bg-my-green-dark/25" : "bg-my-red-dark/15"}`}
          >
            <MyText className={`text-[9px] font-bold uppercase ${isPaid ? "text-my-green-dark" : "text-my-red-dark"}`}>
              {isPaid ? "Paid" : "Due"}
            </MyText>
          </View>

          <Entypo name={isExpanded ? "chevron-up" : "chevron-down"} size={18} color="#3d3d3d" />
        </Pressable>
        {isExpanded && (
          <ActionButtonBar
            variant="toolbar"
            isPaid={deriveIsPaid(paymentForToggle)}
            onTogglePaid={() => handleUpdatePaid(paymentForToggle)}
            onEdit={() => handleEditBill(p)}
            onDelete={() => handleDeleteBill(p)}
            onExtra={p.type === "DEBT" && (p.total ?? 0) > 0 ? () => handleExtraPayment(p) : undefined}
          />
        )}
      </View>
    );
  }

  const currentPaymentsTotal = `$${paymentsThisPeriod
    .reduce((acc, p) => (deriveIsPaid(p) ? acc : getEffectivePaymentAmount(p) + acc), 0)
    .toFixed(2)}`;

  const monthlyPaymentsMinusFunds = `$${allMonthlyPayments
    .reduce((acc, p) => {
      return p.amount + acc;
    }, 0)
    .toFixed(2)}`;

  return (
    <View className="h-fit w-full mb-2">
      <View className="w-full flex-row items-center border-y-2 bg-my-white-base">
        <Pressable className="w-1/2" onPress={() => setView("CURRENT")}>
          <MyText className={`text-center px-4 py-2 w-full ${view === "CURRENT" && "bg-my-white-dark"}`}>
            This Period
          </MyText>
        </Pressable>
        <View className="w-[1px] h-full bg-black"></View>
        <Pressable className="w-1/2" onPress={() => setView("ALL")}>
          <MyText className={`px-8 py-2 text-center ${view === "ALL" && "bg-my-white-dark"}`}>All Bills</MyText>
        </Pressable>
        <View className="w-[1px] h-full bg-black"></View>
      </View>
      <ScrollView
        style={{ maxHeight: paymentsListMaxHeight }}
        contentContainerClassName="pb-4"
        nestedScrollEnabled
      >
        <View className="h-fit w-full">
          {view === "CURRENT" && (
            <View className="p-4 w-full">
              <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
                <View className="w-full bg-my-green-dark px-3 py-2.5 flex-row items-center justify-between">
                  <MyText className="text-my-white-light text-sm font-bold">Due this period</MyText>
                  <MyText className="text-my-white-light text-sm font-bold">{currentPaymentsTotal} left</MyText>
                </View>
                {paymentsThisPeriod.length === 0 ? (
                  <View className="py-6 px-4 items-center bg-my-white-light">
                    <MyText className="text-my-black-light text-sm text-center">No payments due in this period.</MyText>
                  </View>
                ) : (
                  paymentsThisPeriod.map((p) => <RenderPayment key={p.id} p={p} />)
                )}
              </View>
            </View>
          )}
        </View>
        <View className="h-fit w-full">
          {view === "ALL" && (
            <View className="p-4 w-full">
              <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white">
                <View className="w-full bg-my-green-dark px-3 py-2.5 flex-row items-center justify-between">
                  <MyText className="text-my-white-light text-sm font-bold">All bills</MyText>
                  <MyText className="text-my-white-light text-sm font-bold">{monthlyPaymentsMinusFunds}/mo</MyText>
                </View>
                {[...allMonthlyPayments]
                  .sort((a, b) => a.dueDate.toDate().getDate() - b.dueDate.toDate().getDate())
                  .map((p) => (
                    <RenderPayment key={p.id} p={p} hidePayments />
                  ))}
              </View>
            </View>
          )}
        </View>
        {transactions && view === "TRANSACTIONS" && transactions.length > 0 && (
          <View className="p-4 w-full">
            <View className="w-full bg-my-green-dark/40 p-2 text-my-black-dark flex-row items-center justify-center gap-4 rounded-t-md">
              <MyText>Transaction Log For Current Pay Period</MyText>
            </View>
            {transactions.map((t) => (
              <>
                <TinyTransaction key={t.id} t={t} />
              </>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}