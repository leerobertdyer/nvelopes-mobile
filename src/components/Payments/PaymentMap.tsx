import { format, startOfDay } from "date-fns";
import { useState, type ReactNode } from "react";
import Entypo from "@expo/vector-icons/Entypo";
import { Modal, Pressable, View } from "react-native";
import { Payment, type SnowballConfig } from "../../types";
import { BIWEEKLY, MONTHLY, ONE_TIME, SPLIT, WEEKLY, YEARLY } from "../../constants";
import {
  buildVirtualSnowballPayment,
  deriveIsPaid,
  getEffectiveDebtAmountWithSnowball,
  getEffectivePaymentAmount,
  getSnowballExtraForDebtOccurrence,
  isSnowballEffectivelySplit,
  removeVirtualIdPortion,
  resolveEffectiveSnowballTargetId,
} from "../../util/util";
import { MyText } from "../MyText";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import PaymentRowActions from "./PaymentRowActions";
import {
  getNextOccurrenceForPaidUI,
  getSnowballName,
  isSnowballPayment,
  resolvePaymentForPaidToggle,
  supportsPayAhead,
} from "../../util/paymentUtils";
import PayAheadSheet from "./PayAheadSheet";
import ConfirmOverlay from "../ConfirmOverlay";
import Btn from "../Buttons/Btn";

interface PaymentMapProps {
  handleUpdatePaid: (payment: Payment) => void;
  handleEditBill: (payment: Payment) => void;
  paymentsThisPeriod: Payment[];
}

/** CURRENT rows are one due date in this pay period; ALL rows are one stored bill. */
type SectionItem = {
  payment: Payment;
  listView: "CURRENT" | "ALL";
  /** Pre-computed overrides for synthetic/combined-mode snowball rows, bypassing the normal stored-payment lookup. */
  subtitleOverride?: string;
  amountOverride?: number;
  /** True for the snowball's own row (split mode) or the debt it's folded into (combined mode) - drives the ❄️/SNOW badge. */
  isSnowballRow?: boolean;
};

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
  const {
    payments,
    payPeriodInterval,
    payDate,
    snowball,
    snowballTargetPaymentId,
    snowballSplit,
    snowballPaidDates,
  } = useDatabase();
  const [payAheadPayment, setPayAheadPayment] = useState<Payment | null>(null);
  /** One-time BILL pending the "mark paid" confirmation (paying it removes it from this list). */
  const [confirmPayOneTime, setConfirmPayOneTime] = useState<{ toggle: Payment; name: string } | null>(null);

  const snowballConfig: SnowballConfig = {
    amount: snowball,
    targetPaymentId: snowballTargetPaymentId,
    split: snowballSplit,
    paidDates: snowballPaidDates,
  };
  const effectiveSnowballTargetId = resolveEffectiveSnowballTargetId(payments, snowballTargetPaymentId);
  const snowballSplitActive = isSnowballEffectivelySplit(snowballConfig, payPeriodInterval, effectiveSnowballTargetId);
  const snowballTargetName = effectiveSnowballTargetId ? getSnowballName(payments, effectiveSnowballTargetId) : null;
  const targetDebtForSnowball = effectiveSnowballTargetId
    ? payments.find((pay) => pay.id === effectiveSnowballTargetId)
    : undefined;
  // Combined-mode extra folded onto the target debt's Monthly row (0 when split or no target).
  const snowballMonthlyExtra =
    !snowballSplitActive && targetDebtForSnowball && snowball > 0
      ? getSnowballExtraForDebtOccurrence(targetDebtForSnowball, snowballConfig, payPeriodInterval, effectiveSnowballTargetId)
      : 0;

  const monthlyBillsRaw = payments.filter(isMonthlyBucketPayment).sort(sortByDayOfMonth);
  // All active one-time payments always show here (past-due, today, and future) - they don't
  // disappear until the user pays them and confirms removal (see handleUpdatePaid upstream).
  const oneTimeRaw = payments.filter((p) => isOneTimePayment(p) && !isPaidOffDebt(p)).sort(sortByDueDate);
  const yearlyBillsRaw = payments.filter((p) => p.interval === YEARLY && !isPaidOffDebt(p)).sort(sortYearly);

  const paidToggleContext =
    payDate && payPeriodInterval
      ? { payPeriodInterval, payDate, today: startOfDay(new Date()) }
      : undefined;

  function isPaidThisPeriod(p: Payment): boolean {
    return deriveIsPaid(resolvePaymentForPaidToggle(p, paymentsThisPeriod, paidToggleContext));
  }

  // Unpaid first so what's due is at the top; paid bills sink but stay visible.
  const thisPeriodItems: SectionItem[] = [...paymentsThisPeriod]
    .sort((a, b) => Number(isPaidThisPeriod(a)) - Number(isPaidThisPeriod(b)) || sortByDueDate(a, b))
    .map((payment) => ({
      payment,
      listView: "CURRENT" as const,
      subtitleOverride: isSnowballPayment(payment) && snowballTargetName ? `Towards "${snowballTargetName}"` : undefined,
      isSnowballRow:
        isSnowballPayment(payment) ||
        (snowballMonthlyExtra > 0 && removeVirtualIdPortion(payment) === effectiveSnowballTargetId),
    }));

  const monthlyItems: SectionItem[] = monthlyBillsRaw.map((payment) => {
    if (snowballMonthlyExtra > 0 && payment.id === effectiveSnowballTargetId) {
      return {
        payment,
        listView: "ALL" as const,
        amountOverride: getEffectiveDebtAmountWithSnowball(payment, snowballConfig, payPeriodInterval, effectiveSnowballTargetId),
        subtitleOverride: `$${payment.amount.toFixed(2)} min + $${snowballMonthlyExtra.toFixed(2)} snowball`,
        isSnowballRow: true,
      };
    }
    return { payment, listView: "ALL" as const };
  });
  // Split mode has no stored row - show a transient entry so the Monthly section stays complete and editable.
  if (snowballSplitActive && payDate && snowball > 0) {
    monthlyItems.push({
      payment: buildVirtualSnowballPayment(snowballConfig, payDate),
      listView: "ALL" as const,
      subtitleOverride: snowballTargetName ? `Towards "${snowballTargetName}"` : undefined,
      isSnowballRow: true,
    });
  }
  const monthlyTotal =
    sumPaymentAmounts(monthlyBillsRaw) + snowballMonthlyExtra + (snowballSplitActive ? snowball : 0);

  const oneTimeItems: SectionItem[] = oneTimeRaw.map((payment) => ({ payment, listView: "ALL" }));
  const yearlyItems: SectionItem[] = yearlyBillsRaw.map((payment) => ({ payment, listView: "ALL" }));
  const allBillsCount = monthlyItems.length + oneTimeItems.length + yearlyItems.length;

  const thisPeriodUnpaidTotal = paymentsThisPeriod.reduce(
    (acc, p) => (isPaidThisPeriod(p) ? acc : acc + getEffectivePaymentAmount(p)),
    0,
  );

  function RenderPayment({
    p,
    listView,
    subtitleOverride,
    amountOverride,
    isSnowballRow,
  }: {
    p: Payment;
    listView: "CURRENT" | "ALL";
    subtitleOverride?: string;
    amountOverride?: number;
    isSnowballRow?: boolean;
  }) {
    const isOneTime = isOneTimePayment(p);
    const isSplitPayment = p.id.includes("-SPLIT-") || (p.type === "BILL" && p.recurring === true);
    const typeColor = isSnowballRow
      ? "bg-my-blue-light text-my-white-light"
      : isOneTime
        ? "bg-my-black-light text-my-white-light"
        : p.type === "BILL"
          ? "bg-my-red-dark text-my-white-light"
          : p.type === "DEBT"
            ? "bg-my-blue-dark text-my-white-light"
            : "bg-my-green-dark text-my-white-light";
    const typeBadge = isSnowballRow ? "SNOW" : isOneTime ? "1X" : isSplitPayment ? "SPLIT" : p.type?.toUpperCase();
    const displayName = isSnowballRow && !p.name.includes("❄️") ? `❄️ ${p.name}` : p.name;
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
    // Combined-mode breakdown / split "Towards" text takes priority over the generic next-due/paid messaging.
    const subtitle = subtitleOverride ?? allBillsSubtitle ?? (isPaid ? "Paid" : null);
    const subtitleIsPaidStyle = !subtitleOverride && isPaid && !allBillsSubtitle;
    const displayDate =
      listView === "ALL" && allBillsPaidState && !isOneTime ? allBillsPaidState.occurrence.dueDate.toDate() : p.dueDate.toDate();

    const showMarkPaidDatesIcon =
      listView === "ALL" && !isOneTime && storedPayment && paidToggleContext && supportsPayAhead(storedPayment);
    const showDirectPayToggle = listView === "CURRENT" || (listView === "ALL" && isOneTime);
    // CURRENT rows are this period's virtual occurrence - its amount already reflects any combined-mode
    // snowball extra, so use it directly (just refreshed with storedDebt's latest remaining total).
    // ALL rows show the bare stored debt/bill instead, unless an amountOverride folds the snowball in.
    const amountForDisplay =
      amountOverride ??
      (listView === "CURRENT"
        ? getEffectivePaymentAmount({ ...p, total: storedDebt?.total ?? p.total })
        : storedDebt != null
          ? getEffectivePaymentAmount(storedDebt)
          : getEffectivePaymentAmount(p));
    // One-time bills (not debts - those flow through the debt payoff/congrats modal instead)
    // get a confirmation before marking paid, since doing so removes them from this list.
    const isOneTimeBillPayToggle = showDirectPayToggle && isOneTime && p.type !== "DEBT" && !isPaid;

    return (
      <View key={p.id} className="w-full">
        <View className="flex-row items-center w-full px-3 py-3 border-t border-my-black-dark/15 bg-my-white-light">
          <View className="w-[3.1rem] h-[3.25rem] rounded-md bg-white overflow-hidden">
            <MyText className="text-[9px] font-bold text-center text-my-white-light bg-my-red-base">
              {format(displayDate, "MMM").toUpperCase()}
            </MyText>
            <View className="flex-1 items-center justify-center">
              <MyText className="text-base font-bold text-my-black-dark">{format(displayDate, "d")}</MyText>
            </View>
            <MyText className={`text-[9px] w-full text-center py-[1px] ${typeColor}`}>{typeBadge}</MyText>
          </View>

          <View className="flex-1 min-w-0 px-3">
            <MyText numberOfLines={1} className="text-sm font-semibold text-my-black-dark">
              {displayName}
            </MyText>
            <MyText className="text-xs font-bold mt-0.5 text-my-green-dark">${amountForDisplay.toFixed(2)}</MyText>
            {storedDebt?.total != null && (
              <MyText className="text-[10px] text-my-black-light mt-0.5">{`$${storedDebt.total.toFixed(2)} remaining`}</MyText>
            )}
            {subtitle ? (
              <MyText
                className={`text-[10px] mt-0.5 ${subtitleIsPaidStyle ? "font-bold text-my-green-dark" : "text-my-black-light/80"}`}
              >
                {subtitle}
              </MyText>
            ) : null}
          </View>

          <PaymentRowActions
            name={p.name}
            isPaid={showDirectPayToggle || showMarkPaidDatesIcon ? isPaid : undefined}
            onTogglePaid={
              showDirectPayToggle
                ? isOneTimeBillPayToggle
                  ? () => setConfirmPayOneTime({ toggle: paymentForToggle, name: p.name })
                  : () => handleUpdatePaid(paymentForToggle)
                : undefined
            }
            onOpenPaidDates={showMarkPaidDatesIcon ? () => setPayAheadPayment(storedPayment!) : undefined}
            onEdit={() => handleEditBill(p)}
          />
        </View>
      </View>
    );
  }

  function renderItems(items: SectionItem[], emptyMessage: string) {
    if (items.length === 0) {
      return (
        <View className="py-4 px-4 items-center bg-my-white-light border-t border-my-black-dark/15">
          <MyText className="text-my-black-light text-sm text-center">{emptyMessage}</MyText>
        </View>
      );
    }
    return items.map(({ payment, listView, subtitleOverride, amountOverride, isSnowballRow }) => (
      <RenderPayment
        key={`${listView}-${payment.id}`}
        p={payment}
        listView={listView}
        subtitleOverride={subtitleOverride}
        amountOverride={amountOverride}
        isSnowballRow={isSnowballRow}
      />
    ));
  }

  return (
    <View className="h-fit w-full mb-2">
      <View className="p-4 pb-4">

        <BillSection title={`Monthly (${monthlyItems.length})`} summary={`$${monthlyTotal.toFixed(2)}/mo`} defaultOpen={false}>
          {renderItems(monthlyItems, "No recurring monthly bills or active debts.")}
        </BillSection>

        <BillSection title={`Yearly (${yearlyItems.length})`} summary={`$${sumPaymentAmounts(yearlyBillsRaw).toFixed(2)}/yr`} defaultOpen={false}>
          {renderItems(yearlyItems, "No yearly bills.")}
        </BillSection>

        <BillSection title={`One-time (${oneTimeItems.length})`} summary={`$${sumPaymentAmounts(oneTimeRaw).toFixed(2)}`} defaultOpen={false}>
          {renderItems(oneTimeItems, "No upcoming one-time payments.")}
        </BillSection>

        <BillSection title={`This period (${thisPeriodItems.length})`} summary={`$${thisPeriodUnpaidTotal.toFixed(2)} due`} defaultOpen>
          {renderItems(thisPeriodItems, "No payments due in this period.")}
        </BillSection>
      </View>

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

      {confirmPayOneTime && (
        <Modal transparent animationType="fade" onRequestClose={() => setConfirmPayOneTime(null)}>
          <ConfirmOverlay borderClassName="border-my-black-dark">
            <MyText className="text-my-black-dark text-center text-lg font-bold">
              Mark &quot;{confirmPayOneTime.name}&quot; paid?
            </MyText>
            <MyText className="text-center text-my-black-light text-sm">
              This records it in Transactions and removes it from your one-time payments.
            </MyText>
            <View className="gap-2 items-center justify-center w-full mt-1">
              <Btn
                color="gold"
                w="w-full"
                h="h-[3.25rem]"
                text="Mark paid"
                onPress={() => {
                  handleUpdatePaid(confirmPayOneTime.toggle);
                  setConfirmPayOneTime(null);
                }}
              />
              <Btn color="red" w="w-full" h="h-[3.25rem]" text="Cancel" onPress={() => setConfirmPayOneTime(null)} />
            </View>
          </ConfirmOverlay>
        </Modal>
      )}
    </View>
  );
}
