import { useState } from "react";
import { Modal, View } from "react-native";
import firestore from "@react-native-firebase/firestore";
import { Payment } from "../../types";
import { useAuth } from "../../context/AuthContext/useAuth";
import { useBudget } from "../../context/BudgetContext/useBudget";
import { useDatabase } from "../../context/DatabaseContext/useDatabase";
import { createTransactionId, removeVirtualIdPortion } from "../../util/util";
import { editDatabaseWithTransaction, editPayments } from "../../firebase/editData";
import { roundDollars } from "../../util/bankStyleMoney";
import MoneyInput from "./MoneyInput";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";

interface ExtraPaymentModalProps {
  payment: Payment | null;
  onClose: () => void;
  onPaymentUpdated?: (payment: Payment) => void;
}

export default function ExtraPaymentModal({ payment, onClose, onPaymentUpdated }: ExtraPaymentModalProps) {
  const [extraPaymentAmount, setExtraPaymentAmount] = useState(0);
  const [extraPaymentError, setExtraPaymentError] = useState<string | null>(null);
  const { user } = useAuth();
  const { activeBudgetId } = useBudget();
  const { payments, setPayments } = useDatabase();

  if (!payment || payment.type !== "DEBT" || (payment.total ?? 0) <= 0) return null;

  async function applyExtraToDebt(extra: number) {
    if (!user || !payment || payment.type !== "DEBT" || !activeBudgetId) return;
    const currentTotal = payment.total ?? 0;
    if (currentTotal <= 0) return;
    const amount = roundDollars(Math.min(extra, currentTotal));
    const newTotal = roundDollars(Math.max(0, currentTotal - amount));
    const originalId = removeVirtualIdPortion(payment);
    const updatedPayment: Payment = { ...payment, id: originalId, total: newTotal };
    const updatedPayments = payments.map((pay) => (removeVirtualIdPortion(pay) === originalId ? updatedPayment : pay));
    setPayments(updatedPayments);
    await editDatabaseWithTransaction({
      t: {
        id: createTransactionId(user),
        type: "EXTRA",
        description: `Paid $${amount.toFixed(2)} extra towards debt for ${payment.name}`,
        nvelopeOrPaymentId: payment.id,
        createdAt: firestore.Timestamp.now(),
        createdBy: user.email ?? user.uid,
      },
      budgetId: activeBudgetId,
      func: () => editPayments(updatedPayments, activeBudgetId),
    });
    onPaymentUpdated?.(updatedPayment);
  }

  async function handlePayExtra() {
    if (!payment) return;
    const currentTotal = payment.total ?? 0;
    if (extraPaymentAmount <= 0) {
      setExtraPaymentError("Enter a positive amount");
      return;
    }
    if (extraPaymentAmount > currentTotal) {
      setExtraPaymentError(`Remaining balance is $${currentTotal.toFixed(2)}`);
      return;
    }
    setExtraPaymentError(null);
    await applyExtraToDebt(extraPaymentAmount);
    resetAndClose();
  }

  async function handlePayAll() {
    if (!payment) return;
    const currentTotal = payment.total ?? 0;
    await applyExtraToDebt(currentTotal);
    resetAndClose();
  }

  function resetAndClose() {
    setExtraPaymentAmount(0);
    setExtraPaymentError(null);
    onClose();
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={resetAndClose}>
      <View className="flex-1 bg-my-black-dark/80 items-center justify-center p-4">
        <View className="bg-my-white-light border-2 border-my-blue-dark rounded-md p-5 w-full max-w-[24rem] items-center gap-2">
          <MyText className="text-2xl font-medium mb-1 text-my-black-dark">Extra Payment</MyText>
          <MyText className="text-lg text-my-black-light mb-2">Remaining: ${(payment.total ?? 0).toFixed(2)}</MyText>
          <Btn color="gold" onPress={handlePayAll} text="Pay All" w="w-full" h="h-[3.25rem]" />
          <MoneyInput
            id="extraPaymentAmount"
            label=""
            value={extraPaymentAmount}
            onChange={(d) => {
              setExtraPaymentAmount(d);
              setExtraPaymentError(null);
            }}
            placeholder="Amount"
          />
          <Btn text="Apply" color="green" onPress={handlePayExtra} w="w-full" h="h-[3.25rem]" />
          {extraPaymentError && <MyText className="text-xs text-my-red-dark mb-2">{extraPaymentError}</MyText>}
          <Btn color="red" text="Cancel" onPress={resetAndClose} w="w-full" h="h-[3.25rem]" />
        </View>
      </View>
    </Modal>
  );
}