import { format, getMonth } from "date-fns";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Payment } from "../../types";
import { deriveIsPaid, getEffectivePaymentAmount, getNextPayDate } from "../../util/util";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import TinyTransaction from "../Transactions/TinyTransaction";
import { useTransactions } from "../../context/TransactionContext/useTransactions";
import PaymentRowActionBar from "./PaymentRowActionBar";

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
  const { payments, payPeriodInterval } = useDatabase();
  const { transactions } = useTransactions();
  const [view, setView] = useState<"CURRENT" | "ALL" | "TRANSACTIONS">("CURRENT");
  const [allMonthlyPayments, setAllMonthlyPayments] = useState<Payment[]>([]);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const { payDate } = useDatabase();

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
    const isSplitPayment = p.id.includes("-SPLIT-") || (p.type === "BILL" && p.recurring === true);
    const typeColor =
      p.type === "BILL"
        ? "bg-my-red-dark text-my-white-light"
        : p.type === "DEBT"
          ? "bg-my-blue-dark text-my-white-light"
          : "bg-my-green-dark text-my-white-light";
    const isExpanded = expandedPaymentId === p.id;
    const actionMode = hidePayments ? "all-bills" : "current-period";

    return (
      <View key={p.id} className="w-full">
        <Pressable
          onPress={() => toggleExpanded(p)}
          className={`flex-row p-2 justify-center items-center w-full border-b-[2px] border-black
          ${deriveIsPaid(p) && !hidePayments ? "bg-my-white-dark/20" : "bg-my-white-dark/50"} ${hidePayments && "rounded-md"} ${isExpanded ? "bg-my-white-dark/70" : ""}`}
        >
          <View className="justify-center items-center w-full flex-row rounded-sm gap-2 ">
            <View
              className="w-[3.1rem] h-[3.25rem] mr-2 rounded-md bg-my-white-light border border-my-black-light"
              style={hidePayments && { marginLeft: 10 }}
            >
              <View className="h-2 bg-my-red-base" />
              <View className="flex-1 items-center justify-center">
                <MyText className="text-sm font-bold">{format(p.dueDate.toDate(), "do")}</MyText>
              </View>
              <MyText
                className={`text-[10px] px-2 w-[3rem] text-center ${isSplitPayment ? "bg-my-green-dark text-my-white-light" : typeColor}`}
              >
                {isSplitPayment ? "SPLIT" : p.type?.toUpperCase()}
              </MyText>
            </View>
            <View className="flex-row items-center justify-start text-xs flex-[5] gap-4 px-2">
              <MyText numberOfLines={1} className={`max-w-[9rem] text-sm ${deriveIsPaid(p) && "text-my-black-light"}`}>
                {p.name}
              </MyText>
            </View>

            {p.total != null ? (
              <View className="flex-row items-center justify-end gap-[2px] w-16 mr-[1rem]">
                <MyText className={`w-fit text-sm ${deriveIsPaid(p) && "text-my-black-light"}`}>
                  ${Math.ceil(getEffectivePaymentAmount(p))}
                </MyText>
                <MyText>/</MyText>
                <MyText className={`w-fit text-sm ${deriveIsPaid(p) && "text-my-black-light"}`}>{Math.ceil(p.total)}</MyText>
              </View>
            ) : (
              <View className="items-end justify-center gap-[2px] w-16 mr-[1rem]">
                <MyText className={`w-fit text-sm ${deriveIsPaid(p) && "text-my-black-light"}`}>
                  ${getEffectivePaymentAmount(p).toFixed(2)}
                </MyText>
              </View>
            )}
          </View>
        </Pressable>
        {isExpanded && (
          <PaymentRowActionBar
            payment={p}
            mode={actionMode}
            onTogglePaid={hidePayments ? undefined : () => handleUpdatePaid(p)}
            onEdit={() => handleEditBill(p)}
            onDelete={() => handleDeleteBill(p)}
            onExtra={() => handleExtraPayment(p)}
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
    <View className="h-fit w-full mb-8">
      <View className="w-full flex-row items-center border-y-2 bg-my-white-base">
        <Pressable className="w-1/2" onPress={() => setView("CURRENT")}>
          <MyText className={`text-center px-4 py-2 w-full ${view === "CURRENT" && "bg-my-white-dark"}`}>
            Due by {format(getNextPayDate(payPeriodInterval, payDate!), "LLL dd")}
          </MyText>
        </Pressable>
        <View className="w-[1px] h-full bg-black"></View>
        <Pressable className="w-1/2" onPress={() => setView("ALL")}>
          <MyText className={`px-8 py-2 text-center ${view === "ALL" && "bg-my-white-dark"}`}>All Bills</MyText>
        </Pressable>
        <View className="w-[1px] h-full bg-black"></View>
      </View>
      <ScrollView className="">
        <View className="h-fit w-full mb-8">
          {view === "CURRENT" && (
            <View className=" p-4 w-full">
              <View className="w-full bg-my-green-dark/40 p-2 text-my-black-dark flex-row items-center justify-center gap-4 rounded-t-md">
                <MyText>Remainder Due This Period: </MyText>
                <MyText>{currentPaymentsTotal}</MyText>
              </View>

              {paymentsThisPeriod.map((p) => (
                <RenderPayment key={p.id} p={p} />
              ))}
            </View>
          )}
        </View>
        <View className="h-fit w-full">
          {view === "ALL" && (
            <View className="p-4 w-full">
              <View className="w-full bg-my-green-dark/40 p-2 text-my-black-dark flex-row items-center justify-center gap-4 rounded-t-md">
                <MyText>Total Due Monthly: </MyText>
                <MyText>{monthlyPaymentsMinusFunds}</MyText>
              </View>
              {[...allMonthlyPayments]
                .sort((a, b) => a.dueDate.toDate().getDate() - b.dueDate.toDate().getDate())
                .map((p) => (
                  <RenderPayment key={p.id} p={p} hidePayments />
                ))}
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