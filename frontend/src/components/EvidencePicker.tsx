// Lets the civilian add photos and videos to a report.

import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { MessageBox } from './MessageBox';

export type EvidenceFile = ImagePicker.ImagePickerAsset;

const MAX_FILES = 5;
const MAX_SIZE_MB = 50;

interface EvidencePickerProps {
  files: EvidenceFile[];
  onChange: (files: EvidenceFile[]) => void;
}

export function EvidencePicker({ files, onChange }: EvidencePickerProps): React.JSX.Element {
  const [warnings, setWarnings] = useState<string[]>([]);

  async function chooseFiles(): Promise<void> {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
      });
      if (result.canceled) return;

      const problems: string[] = [];
      // Only photos and videos are allowed (NFR-SEC-06).
      const rightType = result.assets.filter((file) =>
        /^(image|video)\//.test(file.mimeType ?? `${file.type}/`),
      );
      if (rightType.length < result.assets.length) {
        problems.push('Only photos and videos can be added.');
      }
      const rightSize = rightType.filter(
        (file) => (file.fileSize ?? 0) <= MAX_SIZE_MB * 1024 * 1024,
      );
      if (rightSize.length < rightType.length) {
        problems.push(`Each file must be ${MAX_SIZE_MB} MB or smaller.`);
      }
      const all = [...files, ...rightSize];
      if (all.length > MAX_FILES) {
        problems.push(`You can add up to ${MAX_FILES} files.`);
      }

      onChange(all.slice(0, MAX_FILES));
      setWarnings(problems);
    } catch {
      setWarnings(['Could not open your photos. Please try again.']);
    }
  }

  return (
    <View>
      <Pressable
        role="button"
        onPress={chooseFiles}
        className="items-center rounded-lg border border-dashed border-navy bg-white p-4"
      >
        <Text className="font-semibold text-navy">Add photos or videos</Text>
        <Text className="mt-1 text-xs text-slate-600">
          Optional. Up to {MAX_FILES} files, {MAX_SIZE_MB} MB each.
        </Text>
      </Pressable>

      {/* A small preview of each chosen file */}
      <View className="mt-3 flex-row flex-wrap gap-3">
        {files.map((file, index) => (
          <View key={`${file.uri}-${index}`} className="w-24">
            {file.type === 'video' ? (
              <View className="h-24 w-24 items-center justify-center rounded-lg bg-navy">
                <Text className="text-xs font-bold text-white">VIDEO</Text>
              </View>
            ) : (
              <Image
                source={{ uri: file.uri }}
                accessibilityLabel={file.fileName ?? 'Chosen photo'}
                className="h-24 w-24 rounded-lg"
              />
            )}
            <Text numberOfLines={1} className="mt-1 text-xs text-slate-600">
              {file.fileName ?? 'File'}
            </Text>
            <Pressable
              role="button"
              onPress={() => onChange(files.filter((_, position) => position !== index))}
            >
              <Text className="text-xs font-bold text-red-700">Remove</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <MessageBox
        type="error"
        title="Please check your files"
        messages={warnings}
        onClose={() => setWarnings([])}
      />
    </View>
  );
}
