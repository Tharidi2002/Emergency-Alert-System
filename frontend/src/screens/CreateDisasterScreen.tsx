// The screen where an admin creates a disaster without waiting for a report (FR-DR-02).

import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AppHeader } from '../components/AppHeader';
import { DisasterForm } from '../components/DisasterForm';
import { MessageBox } from '../components/MessageBox';
import { createDisaster, type IncidentReport } from '../services/incidentApi';

export function CreateDisasterScreen(): React.JSX.Element {
  // The number of the disaster that was just created. null means no box is open.
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [formNumber, setFormNumber] = useState(1);

  async function create(disaster: IncidentReport): Promise<void> {
    setCreatedId(await createDisaster(disaster));
    setFormNumber((number) => number + 1); // A new key gives an empty form
  }

  return (
    <View className="flex-1 bg-page">
      <AppHeader />

      <ScrollView contentContainerClassName="w-full max-w-2xl self-center p-4">
        <View className="rounded-xl border border-slate-200 bg-white p-5">
          <Text className="text-xl font-bold text-navy">Create a Disaster</Text>
          <Text className="mt-1 text-sm text-slate-600">
            For a disaster you already know about, before any reports arrive.
          </Text>
        </View>

        <DisasterForm key={formNumber} buttonText="Create Disaster" onSave={create} />
      </ScrollView>

      <MessageBox
        type="success"
        title="Disaster created"
        messages={
          createdId === null
            ? []
            : [`The disaster number is ${createdId}.`, 'You can now link reports to it.']
        }
        onClose={() => setCreatedId(null)}
      />
    </View>
  );
}
