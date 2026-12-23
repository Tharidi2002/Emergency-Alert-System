// A pop-up box where the admin types why a report is rejected.

import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { MessageBox } from './MessageBox';

interface RejectBoxProps {
  reportName: string;
  sending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function RejectBox({
  reportName,
  sending,
  onCancel,
  onConfirm,
}: RejectBoxProps): React.JSX.Element {
  const [reason, setReason] = useState('');
  const [showWarning, setShowWarning] = useState(false);

  function confirm(): void {
    // A reason is required (US-DR-004).
    if (reason.trim() === '') {
      setShowWarning(true);
      return;
    }
    onConfirm(reason.trim());
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 p-6">
        <View className="w-full max-w-md rounded-xl bg-white p-6">
          <Text className="text-lg font-bold text-navy">Reject this report?</Text>
          <Text className="mt-1 text-sm text-slate-600">{reportName}</Text>

          <Text className="mb-2 mt-5 text-sm font-semibold text-navy">Reason</Text>
          <TextInput
            accessibilityLabel="Reason"
            className="min-h-[100px] rounded-lg border border-slate-400 bg-white p-3 text-base text-navy"
            value={reason}
            onChangeText={setReason}
            placeholder="Example: Same as report number 5"
            placeholderTextColor="#64748B"
            multiline
            textAlignVertical="top"
          />

          <View className="mt-5 flex-row gap-3">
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
              className="flex-1 items-center rounded-lg bg-red-700 p-3"
            >
              <Text className="font-bold text-white">{sending ? 'Rejecting...' : 'Reject'}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* The warning opens on top of this box */}
      <MessageBox
        type="error"
        title="Reason needed"
        messages={showWarning ? ['Please type a reason for rejecting this report.'] : []}
        onClose={() => setShowWarning(false)}
      />
    </Modal>
  );
}
