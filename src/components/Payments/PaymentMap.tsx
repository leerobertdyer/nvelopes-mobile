import { format, isBefore, startOfDay } from "date-fns";
import { useMemo, useState, type ReactNode } from "react";
import Entypo from "@expo/vector-icons/Entypo";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Payment } from "../../types";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY } from "../../constants";
import { deriveIsPaid, getEffectivePaymentAmount, removeVirtualIdPortion } from "../../util/util";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import Btn from "../Buttons/Btn";
import {
  getNextOccurrenceForPaidUI,
  resolvePaymentForPaidToggle,
  supportsPayAhead,
} from "../../util/paymentUtils";
import PayAheadSheet from "./PayAheadSheet";

interface PaymentMapProps {
  handleUpdatePaid: (payment: Payment) => void;
  handleEditBill: (payment: Payment) => void;
  handleDeleteBill: (payment: Payment) => void;
  handleExtraPayment: (payment: Payment) => void;
  paymentsThisPeriod: Payment[];
}

function isPaidOffDebt(p: Payment) {
  return p.type === "DEBT" && typeof p.total === "number" && p.total <= 0;
}

function isOneTimePayment(p: Payment) {
  return p.type === "ONE_TIME" || p.interval === ONE_TIME;
}

function isMonthlyBucketPayment(p: Payment) {
  if (isPaidOffDebt(p)) return false;
  if (isOneTimePayment(p)) return false;
  if (p.interval === YEARLY) return false;
  if (p.type === "DEBT") return true;
  return p.interval === MONTHLY || p.interval === WEEKLY || p.interval === BIWEEKLY || p.interval === SPLIT;
}

function sumPaymentAmounts(list: Payment[]) {
  return list.reduce((acc, p) => acc + p.amount, 0);
}

function sortByDayOfMonth(a: Payment, b: Payment) {
  return a.dueDate.toDate().getDate() - b.dueDate.toDate().getDate();
}

function sortByDueDate(a: Payment, b: Payment) {
  return a.dueDate.toMillis() - b.dueDate.toMillis();
}

function sortYearly(a: Payment, b: Payment) {
  const ad = a.dueDate.toDate();
  const bd = b.dueDate.toDate();
  const aKey = ad.getMonth() * 32 + ad.getDate();
  const bKey = bd.getMonth() * 32 + bd.getDate();
  return aKey - bKey;
}

function BillSection({
  title,
  summary,
  defaultOpen = true,
  children,
}: {
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View className="w-full rounded-md border-2 border-my-black-dark overflow-hidden bg-white mb-3">
      <Pressable
        onPress={() => setOpen((prev) => !prev)}
        className="bg-my-green-dark px-3 py-2.5 flex-row items-center justify-between"
      >
        <MyText className="text-my-white-light text-sm font-bold">{title}</MyText>
        <View className="flex-row items-center gap-2">
          <MyText className="text-my-white-light text-sm font-bold">{summary}</MyText>
          <Entypo name={open ? "chevron-up" : "chevron-down"} size={18} color="#fff2d9" />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export default function PaymentMap({
  handleEditBill,
  handleUpdatePaid,
  handleDeleteBill,
  handleExtraPayment,
  paymentsThisPeriod,
}: PaymentMapProps) {
  const { payments, payPeriodInterval, payDate } = useDatabase();
  const [view, setView] = useState<"CURRENT" | "ALL">("CURRENT");
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const [payAheadPayment, setPayAheadPayment] = useState<Payment | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  /** Reserve header, New Bill, compact tab bar, and horizontal padding. Bottom safe area is on App root. */
  const paymentsListMaxHeight = Math.max(220, windowHeight - 300);

  const { monthlyBills, upcomingOneTime, yearlyBills } = useMemo(() => {
    const today = startOfDay(new Date());
    const monthly = payments.filter(isMonthlyBucketPayment).sort(sortByDayOfMonth);
    const oneTime = payments
      .filter((p) => isOneTimePayment(p) && !deriveIsPaid(p) && !isBefore(startOfDay(p.dueDate.toDate()), today))
      .sort(sortByDueDate);
    const yearly = payments.filter((p) => p.interval === YEARLY && !isPaidOffDebt(p)).sort(sortYearly);
    return { monthlyBills: monthly, upcomingOneTime: oneTime, yearlyBills: yearly };
  }, [payments]);

  function toggleExpanded(p: Payment) {
    setExpandedPaymentId((prev) => (prev === p.id ? null : p.id));
  }

  const paidToggleContext =
    payDate && payPeriodInterval
      ? { payPeriodInterval, payDate, today: startOfDay(new Date()) }
      : undefined;

  function RenderPayment({
    p,
    dueLabelFormat,
    listView,
  }: {
    p: Payment;
    dueLabelFormat?: "default" | "yearly" | "all";
    listView: "CURRENT" | "ALL";
  }) {
    const isOneTime = isOneTimePayment(p);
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
    const storedPayment =
      listView === "ALL" || p.type === "DEBT"
        ? payments.find((pay) => pay.id === removeVirtualIdPortion(p))
        : undefined;
    const storedDebt = p.type === "DEBT" ? storedPayment : undefined;

    const paymentForToggle =
      listView === "CURRENT"
        ? resolvePaymentForPaidToggle(p, paymentsThisPeriod, paidToggleContext)
        : paidToggleContext && storedPayment
          ? getNextOccurrenceForPaidUI(storedPayment, paidToggleContext.payPeriodInterval, paidToggleContext.payDate, {
              today: paidToggleContext.today,
            }).occurrence
          : resolvePaymentForPaidToggle(p, paymentsThisPeriod, { ...paidToggleContext, allBillsView: true });

    const allBillsPaidState =
      listView === "ALL" && paidToggleContext && storedPayment
        ? getNextOccurrenceForPaidUI(storedPayment, paidToggleContext.payPeriodInterval, paidToggleContext.payDate, {
            today: paidToggleContext.today,
          })
        : null;

    const isPaid =
      listView === "ALL" && allBillsPaidState
        ? isOneTimePayment(storedPayment ?? p)
          ? deriveIsPaid(storedPayment ?? p)
          : allBillsPaidState.caughtUpInHorizon
        : deriveIsPaid(paymentForToggle);

    const dueLabel =
      dueLabelFormat === "yearly" || dueLabelFormat === "all"
        ? format(p.dueDate.toDate(), "MMM d")
        : format(p.dueDate.toDate(), "EEE, MMM d");

    const allBillsSubtitle =
      listView === "ALL" && allBillsPaidState && !isOneTimePayment(p)
        ? allBillsPaidState.caughtUpInHorizon
          ? `Paid through ${format(allBillsPaidState.occurrence.dueDate.toDate(), "MMM d")}`
          : `Next due ${format(allBillsPaidState.occurrence.dueDate.toDate(), "MMM d")}`
        : null;

    const showMarkPaidDatesBtn =
      listView === "ALL" && storedPayment && paidToggleContext && supportsPayAhead(storedPayment);
    const showToolbarPayToggle = listView === "CURRENT" || (listView === "ALL" && isOneTime);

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
            {allBillsSubtitle ? (
              <MyText className="text-[10px] text-my-black-light/80 mt-0.5">{allBillsSubtitle}</MyText>
            ) : null}
          </View>

          <View className="items-end mr-2 shrink-0">
            {storedDebt != null ? (
              <>
                <MyText
                  className={`text-sm font-bold ${isPaid ? "text-my-black-light" : "text-my-green-dark"}`}
                >{`$${getEffectivePaymentAmount(storedDebt).toFixed(2)}`}</MyText>
                {storedDebt.total != null && (
                  <MyText className="text-[10px] text-my-black-light">{`$${storedDebt.total.toFixed(2)} remaining`}</MyText>
                )}
              </>
            ) : (
              <MyText className={`text-sm font-bold ${isPaid ? "text-my-black-light" : "text-my-green-dark"}`}>
                ${getEffectivePaymentAmount(p).toFixed(2)}
              </MyText>
            )}
          </View>

          <View className={`rounded px-1.5 py-0.5 mr-1 ${isPaid ? "bg-my-green-dark/25" : "bg-my-red-dark/15"}`}>
            <MyText className={`text-[9px] font-bold uppercase ${isPaid ? "text-my-green-dark" : "text-my-red-dark"}`}>
              {isPaid ? "Paid" : "Due"}
            </MyText>
          </View>

          <Entypo name={isExpanded ? "chevron-up" : "chevron-down"} size={18} color="#3d3d3d" />
        </Pressable>
        {isExpanded && (
          <View className="w-full border-b-2 border-my-black-dark/15">
            <ActionButtonBar
              variant="toolbar"
              isPaid={showToolbarPayToggle ? isPaid : undefined}
              onTogglePaid={showToolbarPayToggle ? () => handleUpdatePaid(paymentForToggle) : undefined}
              onEdit={() => handleEditBill(p)}
              onDelete={() => handleDeleteBill(p)}
              onExtra={storedDebt && (storedDebt.total ?? 0) > 0 ? () => handleExtraPayment(storedDebt) : undefined}
            />
            {showMarkPaidDatesBtn && (
              <View className="px-3 pb-3 pt-1 w-full">
                <Btn
                  color="green"
                  text="Mark paid dates"
                  w="w-full"
                  h="h-[2.5rem]"
                  onPress={() => setPayAheadPayment(storedPayment!)}
                />
              </View>
            )}
          </View>
        )}
      </View>
    );
  }

  const currentPaymentsTotal = `$${paymentsThisPeriod
    .reduce((acc, p) => (deriveIsPaid(p) ? acc : getEffectivePaymentAmount(p) + acc), 0)
    .toFixed(2)}`;

  const monthlySubtotal = `$${sumPaymentAmounts(monthlyBills).toFixed(2)}/mo`;
  const oneTimeSubtotal = `$${sumPaymentAmounts(upcomingOneTime).toFixed(2)}`;
  const yearlySubtotal = `$${sumPaymentAmounts(yearlyBills).toFixed(2)}/yr`;

  function renderSectionList(
    list: Payment[],
    emptyMessage: string,
    dueLabelFormat: "default" | "yearly" | "all",
    listView: "CURRENT" | "ALL",
  ) {
    if (list.length === 0) {
      return (
        <View className="py-4 px-4 items-center bg-my-white-light border-t border-my-black-dark/15">
          <MyText className="text-my-black-light text-sm text-center">{emptyMessage}</MyText>
        </View>
      );
    }
    return list.map((p) => (
      <RenderPayment key={p.id} p={p} dueLabelFormat={dueLabelFormat} listView={listView} />
    ));
  }

  return (
    <View className="h-fit w-full mb-2">
      <View className="w-full flex-row items-center border-y-2 bg-my-white-base">
        <Pressable className="w-1/2" onPress={() => setView("CURRENT")}>
          <MyText className={`text-center px-4 py-2 w-full ${view === "CURRENT" && "bg-my-white-dark"}`}>This Period</MyText>
        </Pressable>
        <View className="w-[1px] h-full bg-black" />
        <Pressable className="w-1/2" onPress={() => setView("ALL")}>
          <MyText className={`px-8 py-2 text-center ${view === "ALL" && "bg-my-white-dark"}`}>All Bills</MyText>
        </Pressable>
      </View>
      <ScrollView style={{ maxHeight: paymentsListMaxHeight }} contentContainerClassName="pb-4" nestedScrollEnabled>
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
                paymentsThisPeriod.map((p) => <RenderPayment key={p.id} p={p} listView="CURRENT" />)
              )}
            </View>
          </View>
        )}

        {view === "ALL" && (
          <View className="p-4 w-full">
            <BillSection title={`Upcoming one-time (${upcomingOneTime.length})`} summary={oneTimeSubtotal}>
              {renderSectionList(upcomingOneTime, "No upcoming one-time payments.", "all", "ALL")}
            </BillSection>

            <BillSection title={`Monthly (${monthlyBills.length})`} summary={monthlySubtotal} defaultOpen>
              {renderSectionList(monthlyBills, "No recurring monthly bills or active debts.", "all", "ALL")}
            </BillSection>

            <BillSection title={`Yearly (${yearlyBills.length})`} summary={yearlySubtotal}>
              {renderSectionList(yearlyBills, "No yearly bills.", "yearly", "ALL")}
            </BillSection>
          </View>
        )}
      </ScrollView>

      {payDate && payPeriodInterval && (
        <PayAheadSheet
          payment={payAheadPayment}
          storedPayments={payments}
          payPeriodInterval={payPeriodInterval}
          payDate={payDate}
          visible={payAheadPayment != null}
          onClose={() => setPayAheadPayment(null)}
          onTogglePaid={(virtual) => handleUpdatePaid(virtual)}
        />
      )}
    </View>
  );
}
