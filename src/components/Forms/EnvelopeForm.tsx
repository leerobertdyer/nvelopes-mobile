import type { Nvelope } from "../../types";
import { randomUUID } from "../../util/util";
import { ScrollView, View } from "react-native";
import Input from "../Input";
import MoneyInput from "../Payments/MoneyInput";
import { MyText } from "../MyText";
import Btn from "../Buttons/Btn";
import NvelopeActionBtns from "../Buttons/NvelopeActionBtns";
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
                    labelColor="black"
                    placeholder="Spent"
                    value={newEnvelopeSpent ?? 0}
                    onChange={(n) => setNewEnvelopeSpent(n)}
                  />
                )}
              </>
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
                        });
                      }
                }
                color="green"
                text="Save"
              />
            )}
            </View>
          </View>
          {handleBack && <NvelopeActionBtns n={envelope} onBack={handleBack} />}
        </View>
      </ScrollView>
    </View>
  );
}
