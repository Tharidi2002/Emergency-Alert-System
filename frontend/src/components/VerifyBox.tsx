// A pop-up box where the admin verifies a report and links it to a disaster.

import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  getDisasterChoices,
  getReportOptions,
  type Classification,
  type IncidentSummary,
  type Option,
} from '../services/incidentApi';
import { MessageBox } from './MessageBox';
import { OptionPills } from './OptionPills';

interface VerifyBoxProps {
  report: IncidentSummary;
  sending: boolean;
  onCancel: () => void;
  onConfirm: (choice: Classification) => void;
}

const NEW_DISASTER = 1;
const EXISTING_DISASTER = 2;
const kinds: Option[] = [
  { id: NEW_DISASTER, name: 'New disaster' },
  { id: EXISTING_DISASTER, name: 'Existing disaster' },
];

const labelStyle = 'mb-2 mt-5 text-sm font-semibold text-navy';

export function VerifyBox({
  report,
  sending,
  onCancel,
  onConfirm,
}: VerifyBoxProps): React.JSX.Element {
  const [kind, setKind] = useState(NEW_DISASTER);
  const [disasterName, setDisasterName] = useState(report.name);
  const [severities, setSeverities] = useState<Option[]>([]);
  const [severityId, setSeverityId] = useState<number | null>(null);
  const [disasters, setDisasters] = useState<Option[]>([]);
  const [disasterId, setDisasterId] = useState<number | null>(null);
  const [warning, setWarning] = useState('');

  // Loads the severity levels and the existing disasters when the box opens.
  useEffect(() => {
    Promise.all([getReportOptions(), getDisasterChoices()])
      .then(([types, choices]) => {
        const levels = types.find((type) => type.name === report.type)?.severities ?? [];
        setSeverities(levels);
        // Start with the civilian's choice. The admin can change it.
        setSeverityId(levels.find((level) => level.name === report.severity)?.id ?? null);
        setDisasters(choices.map(({ id, name }) => ({ id, name: `#${id} ${name}` })));
      })
      .catch(() => setWarning('Could not load the choices. Please close this box and try again.'));
  }, [report]);

  function confirm(): void {
    if (kind === NEW_DISASTER) {
      if (disasterName.trim() === '') {
        setWarning('Please type a name for the disaster.');
      } else if (severityId === null) {
        setWarning('Please choose a severity.');
      } else {
        onConfirm({
          kind: 'new',
          disasterName: disasterName.trim(),
          severityLevelId: severityId,
        });
      }
    } else if (disasterId === null) {
      // Every verified incident must belong to a disaster (BR-04).
      setWarning('Please choose a disaster for this report.');
    } else {
      onConfirm({ kind: 'existing', disasterId });
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 p-6">
        <View className="max-h-full w-full max-w-md rounded-xl bg-white p-6">
          <ScrollView>
            <Text className="text-lg font-bold text-navy">Verify this report</Text>
            <Text className="mt-1 text-sm text-slate-600">{report.name}</Text>

            <Text className={labelStyle}>This report is part of a</Text>
            <OptionPills options={kinds} selectedId={kind} onSelect={setKind} />

            {kind === NEW_DISASTER ? (
              <>
                <Text className={labelStyle}>Disaster name</Text>
                <TextInput
                  accessibilityLabel="Disaster name"
                  className="rounded-lg border border-slate-400 bg-white p-3 text-base text-navy"
                  value={disasterName}
                  onChangeText={setDisasterName}
                  placeholder="Example: Colombo Flood"
                  placeholderTextColor="#64748B"
                  maxLength={120} // Same limit as the database
                />
                <Text className={labelStyle}>Official severity</Text>
                <OptionPills
                  options={severities}
                  selectedId={severityId}
                  onSelect={setSeverityId}
                />
              </>
            ) : (
              <>
                <Text className={labelStyle}>Choose the disaster</Text>
                {disasters.length === 0 ? (
                  <Text className="text-sm text-slate-600">There are no disasters yet.</Text>
                ) : (
                  <OptionPills
                    options={disasters}
                    selectedId={disasterId}
                    onSelect={setDisasterId}
                  />
                )}
              </>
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
                <Text className="font-bold text-white">{sending ? 'Verifying...' : 'Confirm'}</Text>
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
