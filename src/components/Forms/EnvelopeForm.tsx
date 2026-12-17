import type { Nvelope } from "../../types";
import { randomUUID } from "../../util/util";
import { Pressable, ScrollView, View } from "react-native";
import Input from "../Input";
import MoneyInput from "../Payments/MoneyInput";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import ActionButtonBar from "../Buttons/ActionButtonBar";
import NvelopeHeader from "../Nvelopes/NvelopeHeader";

interface IProps {
  newEnvelopeName: string;
  setNewEnvelopeName: (s: string) => void;
  newEnvelopeTotal: number;
  setNewEnvelopeTotal: (n: number) => void;
  isEditing: boolean;
  handleBack?: () => void;
  handleSaveEnvelope?: (envelope: Nvelope) => Promise<void>;
  editEnvelope?: (envelope: Nvelope, isSpending: boolean) => Promise<void>;
  envelope?: Nvelope;
  newEnvelopeSpent?: number;
  setNewEnvelopeSpent?: (n: number) => void;
  /** Tucked out of the main grid/totals/pickers. */
  hidden?: boolean;
  setHidden?: (b: boolean) => void;
  /** Protected envelope (e.g. Emergency Fund) - outbound actions get an extra confirmation. */
  vaulted?: boolean;
  setVaulted?: (b: boolean) => void;
}

function ToggleRow({
  label,
  helpText,
  checked,
  onToggle,
}: {
  label: string;
  helpText: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable onPress={onToggle} className="w-full flex-row items-center gap-3 py-1">
      <View
        className={`w-5 h-5 rounded-sm border-2 border-my-white-light items-center justify-center ${checked ? "bg-my-green-light" : "bg-transparent"}`}
      />
      <View className="flex-1">
        <MyText className="text-my-white-light text-sm font-semibold">{label}</MyText>
        <MyText className="text-my-white-light/70 text-xs">{helpText}</MyText>
      </View>
    </Pressable>
  );
}

export default function EnvelopeForm(props: IProps) {
  const {
    newEnvelopeName,
    setNewEnvelopeName,
    newEnvelopeTotal,
    setNewEnvelopeTotal,
    handleSaveEnvelope,
    handleBack,
    isEditing,
    editEnvelope,
    envelope,
    newEnvelopeSpent,
    setNewEnvelopeSpent,
    hidden = false,
    setHidden,
    vaulted = false,
    setVaulted,
  } = props;

  return (
    <View className="flex-1 w-full bg-my-white-light">
      {isEditing && envelope && <NvelopeHeader envelope={envelope} subtitle="Edit" />}
      <ScrollView
        className="flex-1 w-full"
        contentContainerClassName="flex-grow items-center justify-center px-4 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        <View className="w-full items-center gap-4">
          <View className="w-[95%] rounded-md bg-my-blue-dark h-fit items-center justify-center p-6 gap-4">
            {!isEditing && (
              <MyText className="text-my-white-dark p-2 text-3xl text-center w-full">Add New Nvelope</MyText>
            )}
            <View className="w-full gap-4">
            <Input
              id="newEnvelopeName"
              label="What is your nvelope for?"
              labelColor="text-my-white-light"
              placeholder="Nvelope name"
              value={newEnvelopeName ?? ""}
              onChange={(e) => setNewEnvelopeName(e.toLowerCase())}
            />
            {newEnvelopeName && (
              <>
                <MoneyInput
                  id="newTotal"
                  label="How much do you want to add?"
                  labelColor="text-my-white-light"
                  placeholder="Nvelope Amount"
                  value={newEnvelopeTotal}
                  onChange={setNewEnvelopeTotal}
                />
                {setNewEnvelopeSpent != null && (
                  <MoneyInput
                    id="newSpent"
                    label="How much is already spent?"
                    labelColor="white"
                    placeholder="Spent"
                    value={newEnvelopeSpent ?? 0}
                    onChange={(n) => setNewEnvelopeSpent(n)}
                  />
                )}
              </>
            )}
            {newEnvelopeName && setHidden && setVaulted && (
              <View className="w-full gap-1 border-t border-my-white-light/20 pt-3 mt-1">
                <ToggleRow
                  label="Hide this nvelope"
                  helpText="Tucks it out of the main grid and totals. Fund or unhide it anytime from Hidden & Vaulted."
                  checked={hidden}
                  onToggle={() => setHidden(!hidden)}
                />
                <ToggleRow
                  label="Protected / Emergency Vault"
                  helpText="Withdrawals need an extra confirmation. Good fit for an Emergency Fund."
                  checked={vaulted}
                  onToggle={() => setVaulted(!vaulted)}
                />
              </View>
            )}
            {newEnvelopeName && (
              <Btn
                onPress={
                  isEditing && envelope
                    ? () => {
                        editEnvelope?.(
                          {
                            id: envelope!.id,
                            name: newEnvelopeName,
                            total: newEnvelopeTotal,
                            spent: newEnvelopeSpent ?? envelope.spent,
                            order: envelope.order || 1000,
                            hidden,
                            vaulted,
                          },
                          false,
                        );
                      }
                    : () => {
                        handleSaveEnvelope?.({
                          id: randomUUID(),
                          name: newEnvelopeName,
                          total: newEnvelopeTotal,
                          spent: 0,
                          order: 0,
                          hidden,
                          vaulted,
                        });
                      }
                }
                color="green"
                text="Save"
              />
            )}
            </View>
          </View>
          {handleBack && <ActionButtonBar n={envelope} onBack={handleBack} />}
        </View>
      </ScrollView>
    </View>
  );
}
