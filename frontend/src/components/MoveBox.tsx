// The pop-up where the admin moves a report to another disaster (US-DR-005).

import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { MessageBox } from './MessageBox';
import { OptionPills } from './OptionPills';

interface MoveBoxProps {
  reportName: string;
  disasters: { id: number; name: string }[]; // The disasters it can move to
  sending: boolean;
  onCancel: () => void;
  onConfirm: (disasterId: number) => void;
}

export function MoveBox({
  reportName,
  disasters,
  sending,
  onCancel,
  onConfirm,
}: MoveBoxProps): React.JSX.Element {
  const [disasterId, setDisasterId] = useState<number | null>(null);
  const [warning, setWarning] = useState('');

  function confirm(): void {
    if (disasterId === null) {
      setWarning('Please choose a disaster.');
      return;
    }
    onConfirm(disasterId);
  }

  // Show the number too, because two disasters can have the same name.
  const options = disasters.map(({ id, name }) => ({ id, name: `#${id} ${name}` }));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 p-6">
        <View className="max-h-full w-full max-w-md rounded-xl bg-white">
          <ScrollView contentContainerClassName="p-6">
            <Text className="text-lg font-bold text-navy">Move this report</Text>
            <Text className="mt-1 text-sm text-slate-600">{reportName}</Text>

            <Text className="mb-2 mt-5 text-sm font-semibold text-navy">Move it to</Text>
            {options.length === 0 ? (
              <Text className="text-sm text-slate-600">There are no other disasters.</Text>
            ) : (
              <OptionPills options={options} selectedId={disasterId} onSelect={setDisasterId} />
            )}

            <View className="mt-6 flex-row gap-3">
              <Pressable
                role="button"
                disabled={sending}
                onPress={onCancel}
                className="flex-1 items-center rounded-lg border border-slate-400 p-3"
              >
                <Text className="font-bold text-navy">Cancel</Text>
              </Pressable>
              <Pressable
                role="button"
                disabled={sending}
                onPress={confirm}
                className="flex-1 items-center rounded-lg bg-navy p-3"
              >
                <Text className="font-bold text-white">{sending ? 'Moving...' : 'Confirm'}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>

      {/* The warning opens on top of this box */}
      <MessageBox
        type="error"
        title="Please check"
        messages={warning ? [warning] : []}
        onClose={() => setWarning('')}
      />
    </Modal>
  );
}
