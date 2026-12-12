import Loading from "../Loading";
import Input from "../Input";
import { ScrollView, View } from "react-native";
import MoneyInput from "../Payments/MoneyInput";
import Btn from "../Buttons/Btn";
import { MyText } from "../MyText";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import Spacer from "../Spacer";
import SuggestionChips from "../SuggestionChips";
import { useTransactions } from "../../context/TransactionContext/useTransactions";
import { getAmountSuggestions, getNoteSuggestions } from "../../util/transactionSuggestions";

interface ISpendCashForm {
  showLoading: boolean;
  loadingText: string;
  setIsSpendingCash: (b: boolean) => void;
  spendCash: (b: boolean) => Promise<void>;
  cashAmount: number;
  setCashAmount: (n: number) => void;
  cashName: string;
  setCashName: (s: string) => void;
}
export default function SpendCashForm({
  showLoading,
  loadingText,
  setIsSpendingCash,
  spendCash,
  cashAmount,
  setCashAmount,
  cashName,
  setCashName,
}: ISpendCashForm) {
  const { transactions } = useTransactions();
  async function handleSave() {
    await spendCash(true);
    setCashName("");
    setCashAmount(0);
    setIsSpendingCash(false);
  }

  function handleBack() {
    setCashName("");
    setCashAmount(0);
    setIsSpendingCash(false);
  }

  return (
    <View className="flex-1 w-full bg-my-white-light">
      {showLoading && <Loading text={loadingText} />}
      <View className="bg-my-red-dark w-full px-4 py-6 items-center">
        <MyText className="text-my-white-light text-2xl font-bold">Spend cash</MyText>
        <MyText className="text-my-white-light/90 mt-1 text-sm">Direct spend from your available budget</MyText>
      </View>
      <ScrollView
        className="flex-1 w-full"
        contentContainerClassName="flex-grow justify-center items-center px-4 py-6 gap-4"
        keyboardShouldPersistTaps="handled"
      >
        <View className="w-full max-w-md gap-4">
          <SuggestionChips
            suggestions={getAmountSuggestions(transactions, { types: ["SPEND", "CASH"], unlinkedOnly: true }).map((a) => ({
              label: `$${a.toFixed(2)}`,
              value: String(a),
            }))}
            onSelect={(v) => setCashAmount(Number(v))}
          />
          <MoneyInput
            surface="light"
            label=""
            id="newCashAmount"
            placeholder="Amount to spend"
            value={cashAmount}
            onChange={setCashAmount}
          />
            <SuggestionChips
              suggestions={getNoteSuggestions(transactions, { types: ["SPEND", "CASH"], unlinkedOnly: true }).map((n) => ({
                label: n,
                value: n,
              }))}
              onSelect={setCashName}
            />
            <Input
              id="newCashName"
              surface="light"
              label=""
              value={cashName}
              onChange={(e) => setCashName(e)}
              placeholder="Reason (optional)"
            />
        </View>
        {cashAmount > 0 && <Btn text={`Spend $${cashAmount.toFixed(2)}`} onPress={handleSave} color="gold" />}
        <Spacer h={2} />
        <ActionButtonBar onBack={handleBack} />
      </ScrollView>
    </View>
  );
}
