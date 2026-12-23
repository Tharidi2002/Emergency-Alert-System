// A pop-up box for success and error messages. Any screen can use it.

import { Modal, Pressable, Text, View } from 'react-native';

interface MessageBoxProps {
  type: 'success' | 'error';
  title: string;
  messages: string[];
  onClose: () => void;
}

export function MessageBox({ type, title, messages, onClose }: MessageBoxProps): React.JSX.Element {
  const success = type === 'success';

  return (
    // The box shows only when there is at least one message.
    <Modal visible={messages.length > 0} transparent animationType="fade" onRequestClose={onClose}>
      {/* The dark see-through background behind the box */}
      <View className="flex-1 items-center justify-center bg-black/50 p-6">
        <View className="w-full max-w-sm rounded-xl bg-white p-6">
          <View
            className={`h-12 w-12 items-center justify-center self-center rounded-full ${
              success ? 'bg-green-100' : 'bg-red-100'
            }`}
          >
            <Text className={`text-xl font-bold ${success ? 'text-green-800' : 'text-red-700'}`}>
              {success ? '✓' : '!'}
            </Text>
          </View>

          <Text className="mb-3 mt-4 text-center text-lg font-bold text-navy">{title}</Text>

          {messages.map((message) => (
            <Text key={message} className="mb-1 text-center text-sm text-slate-700">
              {message}
            </Text>
          ))}

          <Pressable
            role="button"
            onPress={onClose}
            className="mt-5 items-center rounded-lg bg-navy p-3"
          >
            <Text className="font-bold text-white">OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
