import { format, isBefore, startOfDay } from "date-fns";
import { useState, type ReactNode } from "react";
import Entypo from "@expo/vector-icons/Entypo";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Payment } from "../../types";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY } from "../../constants";
import { deriveIsPaid, getEffectivePaymentAmount, removeVirtualIdPortion } from "../../util/util";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import PaymentRowActions from "./PaymentRowActions";
import {
  getNextOccurrenceForPaidUI,
  resolvePaymentForPaidToggle,
  supportsPayAhead,
} from "../../util/paymentUtils";
import PayAheadSheet from "./PayAheadSheet";

interface PaymentMapProps {
  handleUpdatePaid: (payment: Payment) => void;
  handleEditBill: (payment: Payment) => void;
  paymentsThisPeriod: Payment[];
}

/** A payment tagged with which paid-toggle semantics its row should use. */
type SectionItem = { payment: Payment; listView: "CURRENT" | "ALL" };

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
  paymentsThisPeriod,
}: PaymentMapProps) {
  const { payments, payPeriodInterval, payDate } = useDatabase();
  const [payAheadPayment, setPayAheadPayment] = useState<Payment | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  /** Reserve header, New Bill, and horizontal padding. Bottom safe area is on App root. */
  const paymentsListMaxHeight = Math.max(220, windowHeight - 260);

  const today = startOfDay(new Date());
  const monthlyBillsRaw = payments.filter(isMonthlyBucketPayment).sort(sortByDayOfMonth);
  const oneTimeRaw = payments
    .filter((p) => isOneTimePayment(p) && !isBefore(startOfDay(p.dueDate.toDate()), today))
    .sort(sortByDueDate);
  const yearlyBillsRaw = payments.filter((p) => p.interval === YEARLY && !isPaidOffDebt(p)).sort(sortYearly);

  const paidToggleContext =
    payDate && payPeriodInterval
      ? { payPeriodInterval, payDate, today: startOfDay(new Date()) }
      : undefined;

  /** "Caught up" paid semantics used for the Monthly/Yearly/One-Time reference buckets (same as the old "All Bills" tab). */
  function isCaughtUp(storedPayment: Payment): boolean {
    if (isOneTimePayment(storedPayment)) return deriveIsPaid(storedPayment);
    if (!paidToggleContext) return deriveIsPaid(storedPayment);
    return getNextOccurrenceForPaidUI(storedPayment, paidToggleContext.payPeriodInterval, paidToggleContext.payDate, {
      today: paidToggleContext.today,
    }).caughtUpInHorizon;
  }

  const monthlyUnpaid = monthlyBillsRaw.filter((p) => !isCaughtUp(p));
  const monthlyPaid = monthlyBillsRaw.filter((p) => isCaughtUp(p));
  const yearlyUnpaid = yearlyBillsRaw.filter((p) => !isCaughtUp(p));
  const yearlyPaid = yearlyBillsRaw.filter((p) => isCaughtUp(p));
  const oneTimeUnpaid = oneTimeRaw.filter((p) => !isCaughtUp(p));
  const oneTimePaid = oneTimeRaw.filter((p) => isCaughtUp(p));

  const isMonthlyPayPeriod = payPeriodInterval === MONTHLY;

  // When the pay period itself is monthly, "Due this period" and "Monthly" are the same bills,
  // so we rely on Monthly alone (opened by default) instead of showing both.
  const dueThisPeriodRaw = isMonthlyPayPeriod ? [] : paymentsThisPeriod.filter((p) => !isOneTimePayment(p));
  const dueThisPeriodUnpaid: Payment[] = [];
  const dueThisPeriodPaid: Payment[] = [];
  for (const p of dueThisPeriodRaw) {
    const resolved = resolvePaymentForPaidToggle(p, paymentsThisPeriod, paidToggleContext);
    (deriveIsPaid(resolved) ? dueThisPeriodPaid : dueThisPeriodUnpaid).push(p);
  }

  // A bill already counted as paid via the Monthly/Yearly/One-Time "caught up" check shouldn't also
  // show a second time via its current-period occurrence.
  const alreadyPaidIds = new Set(
    [...monthlyPaid, ...yearlyPaid, ...oneTimePaid].map((p) => removeVirtualIdPortion(p)),
  );
  const dueThisPeriodPaidDeduped = dueThisPeriodPaid.filter((p) => !alreadyPaidIds.has(removeVirtualIdPortion(p)));

  // A bill already actionable in "Due this period" shouldn't also show (unpaid, looking contradictory)
  // under Monthly — Monthly becomes "everything else recurring" once Due This Period is showing.
  const dueThisPeriodIds = new Set(dueThisPeriodUnpaid.map((p) => removeVirtualIdPortion(p)));
  const monthlyUnpaidOther = monthlyUnpaid.filter((p) => !dueThisPeriodIds.has(removeVirtualIdPortion(p)));

  const dueThisPeriodItems: SectionItem[] = dueThisPeriodUnpaid.map((payment) => ({ payment, listView: "CURRENT" }));
  const monthlyItems: SectionItem[] = monthlyUnpaidOther.map((payment) => ({ payment, listView: "ALL" }));
  const yearlyItems: SectionItem[] = yearlyUnpaid.map((payment) => ({ payment, listView: "ALL" }));
  const oneTimeItems: SectionItem[] = oneTimeUnpaid.map((payment) => ({ payment, listView: "ALL" }));
  const paidBillsItems: SectionItem[] = [
    ...dueThisPeriodPaidDeduped.map((payment) => ({ payment, listView: "CURRENT" as const })),
    ...oneTimePaid.map((payment) => ({ payment, listView: "ALL" as const })),
    ...monthlyPaid.map((payment) => ({ payment, listView: "ALL" as const })),
    ...yearlyPaid.map((payment) => ({ payment, listView: "ALL" as const })),
  ];

  function RenderPayment({ p, listView }: { p: Payment; listView: "CURRENT" | "ALL" }) {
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
          : resolvePaymentForPaidToggle(p, paymentsThisPeriod, paidToggleContext);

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

    const allBillsSubtitle =
      listView === "ALL" && allBillsPaidState && !isOneTimePayment(p)
        ? allBillsPaidState.caughtUpInHorizon
          ? `Paid through ${format(allBillsPaidState.occurrence.dueDate.toDate(), "MMM d")}`
          : `Next due ${format(allBillsPaidState.occurrence.dueDate.toDate(), "MMM d")}`
        : null;

    const showMarkPaidDatesIcon =
      listView === "ALL" && !isOneTime && storedPayment && paidToggleContext && supportsPayAhead(storedPayment);
    const showDirectPayToggle = listView === "CURRENT" || (listView === "ALL" && isOneTime);
    const amountForDisplay = storedDebt != null ? getEffectivePaymentAmount(storedDebt) : getEffectivePaymentAmount(p);

    return (
      <View key={p.id} className="w-full">
        <View className="flex-row items-center w-full px-3 py-3 border-t border-my-black-dark/15 bg-my-white-light">
          <View className="w-[3.1rem] h-[3.25rem] rounded-md bg-white overflow-hidden">
            <MyText className="text-[9px] font-bold text-center text-my-white-light bg-my-red-base">
              {format(p.dueDate.toDate(), "MMM").toUpperCase()}
            </MyText>
            <View className="flex-1 items-center justify-center">
              <MyText className="text-base font-bold text-my-black-dark">{format(p.dueDate.toDate(), "d")}</MyText>
            </View>
            <MyText className={`text-[9px] w-full text-center py-[1px] ${typeColor}`}>{typeBadge}</MyText>
          </View>

          <View className="flex-1 min-w-0 px-3">
            <MyText numberOfLines={1} className="text-sm font-semibold text-my-black-dark">
              {p.name}
            </MyText>
            <MyText className="text-xs font-bold mt-0.5 text-my-green-dark">${amountForDisplay.toFixed(2)}</MyText>
            {storedDebt?.total != null && (
              <MyText className="text-[10px] text-my-black-light mt-0.5">{`$${storedDebt.total.toFixed(2)} remaining`}</MyText>
            )}
            {allBillsSubtitle ? (
              <MyText className="text-[10px] text-my-black-light/80 mt-0.5">{allBillsSubtitle}</MyText>
            ) : null}
          </View>

          <PaymentRowActions
            name={p.name}
            isPaid={showDirectPayToggle || showMarkPaidDatesIcon ? isPaid : undefined}
            onTogglePaid={showDirectPayToggle ? () => handleUpdatePaid(paymentForToggle) : undefined}
            onOpenPaidDates={showMarkPaidDatesIcon ? () => setPayAheadPayment(storedPayment!) : undefined}
            onEdit={() => handleEditBill(p)}
          />
        </View>
      </View>
    );
  }

  const currentPaymentsTotal = `$${dueThisPeriodUnpaid
    .reduce((acc, p) => getEffectivePaymentAmount(p) + acc, 0)
    .toFixed(2)}`;

  const monthlySubtotal = `$${sumPaymentAmounts(monthlyUnpaidOther).toFixed(2)}/mo`;
  const monthlyTitle = isMonthlyPayPeriod ? "Monthly" : "Other monthly";
  const oneTimeSubtotal = `$${sumPaymentAmounts(oneTimeUnpaid).toFixed(2)}`;
  const yearlySubtotal = `$${sumPaymentAmounts(yearlyUnpaid).toFixed(2)}/yr`;
  const paidBillsSummary = `${paidBillsItems.length} item${paidBillsItems.length === 1 ? "" : "s"}`;

  function renderSectionList(items: SectionItem[], emptyMessage: string) {
    if (items.length === 0) {
      return (
        <View className="py-4 px-4 items-center bg-my-white-light border-t border-my-black-dark/15">
          <MyText className="text-my-black-light text-sm text-center">{emptyMessage}</MyText>
        </View>
      );
    }
    return items.map(({ payment, listView }) => <RenderPayment key={payment.id} p={payment} listView={listView} />);
  }

  return (
    <View className="h-fit w-full mb-2">
      <ScrollView style={{ maxHeight: paymentsListMaxHeight }} contentContainerClassName="p-4 pb-4" nestedScrollEnabled>
        <BillSection title={`Paid Bills (${paidBillsItems.length})`} summary={paidBillsSummary} defaultOpen={false}>
          {renderSectionList(paidBillsItems, "No paid bills yet.")}
        </BillSection>

        {!isMonthlyPayPeriod && (
          <BillSection title={`Due this period (${dueThisPeriodUnpaid.length})`} summary={currentPaymentsTotal} defaultOpen>
            {renderSectionList(dueThisPeriodItems, "No payments due in this period.")}
          </BillSection>
        )}

        <BillSection
          title={`${monthlyTitle} (${monthlyUnpaidOther.length})`}
          summary={monthlySubtotal}
          defaultOpen={isMonthlyPayPeriod}
        >
          {renderSectionList(monthlyItems, "No recurring monthly bills or active debts.")}
        </BillSection>

        <BillSection title={`Upcoming one-time (${oneTimeUnpaid.length})`} summary={oneTimeSubtotal} defaultOpen={false}>
          {renderSectionList(oneTimeItems, "No upcoming one-time payments.")}
        </BillSection>

        <BillSection title={`Yearly (${yearlyUnpaid.length})`} summary={yearlySubtotal} defaultOpen={false}>
          {renderSectionList(yearlyItems, "No yearly bills.")}
        </BillSection>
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
