import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

interface DeleteAccountScreenProps {
  onCancel: () => void;
  onRequestConfirmation: () => Promise<{ confirmationToken: string }>;
  onConfirm: (confirmationToken: string) => Promise<void>;
}

export default function DeleteAccountScreen({
  onCancel,
  onRequestConfirmation,
  onConfirm,
}: DeleteAccountScreenProps): React.JSX.Element {
  const [confirmationToken, setConfirmationToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const requestConfirmation = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await onRequestConfirmation();
      setConfirmationToken(result.confirmationToken);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not start account deletion.');
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    // Issue: A successful confirmation left loading true because loading was reset
    // only in the error branch. The fix uses finally to clear loading for success and failure.
    setError('');
    setLoading(true);
    try {
      await onConfirm(confirmationToken);
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Could not delete the account.');
      /*
      setLoading(false);
      */
    } finally {
      setLoading(false);
    }
  };

  return (
    <View className="flex-1 justify-center bg-dmeas-navy px-5">
      <View className="mx-auto w-full max-w-md rounded-3xl bg-white p-7">
        <Text className="text-2xl font-bold text-dmeas-navy">
          {confirmationToken ? 'Confirm account deletion' : 'Delete your account'}
        </Text>
        <Text className="mt-3 text-sm leading-5 text-slate-600">
          Your account will be deactivated. Historical operational records will be retained, while your personal identifiers will be anonymized.
        </Text>

        {!!error && <Text className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</Text>}

        {!confirmationToken ? (
          <Pressable
            onPress={requestConfirmation}
            disabled={loading}
            className="mt-6 h-14 items-center justify-center rounded-xl bg-red-600"
          >
            {loading ? <ActivityIndicator color="white" /> : <Text className="font-bold text-white">Request deletion</Text>}
          </Pressable>
        ) : (
          <Pressable
            onPress={confirm}
            disabled={loading}
            className="mt-6 h-14 items-center justify-center rounded-xl bg-red-600"
          >
            {loading ? <ActivityIndicator color="white" /> : <Text className="font-bold text-white">Confirm permanent deletion</Text>}
          </Pressable>
        )}

        <Pressable onPress={onCancel} disabled={loading} className="mt-5 items-center">
          <Text className="font-semibold text-slate-500">Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}
