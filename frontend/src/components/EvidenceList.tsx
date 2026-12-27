// Shows the photos and videos of a report to the admin (US-DR-004).

import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { getAttachments, getAttachmentUrl, type AttachmentSummary } from '../services/incidentApi';
import { EvidenceViewer } from './EvidenceViewer';

interface EvidenceListProps {
  incidentId: number;
  onError: (message: string) => void;
}

export function EvidenceList({ incidentId, onError }: EvidenceListProps): React.JSX.Element | null {
  const [files, setFiles] = useState<AttachmentSummary[]>([]);
  // Photos that could not be shown, for example because they are on another laptop.
  const [missing, setMissing] = useState<number[]>([]);
  // The file open in the viewer. null means the viewer is closed.
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    getAttachments(incidentId)
      .then(setFiles)
      .catch(() => onError('Could not load the photos and videos. Please refresh the page.'));
  }, [incidentId, onError]);

  if (files.length === 0) return null;

  // Only these files can be opened.
  const readyFiles = files.filter(
    (file) => file.status === 'Uploaded' && !missing.includes(file.id),
  );

  // The words on a file that cannot be shown as a picture.
  function getLabel(file: AttachmentSummary): string {
    if (file.status === 'Pending') return 'Still uploading';
    if (file.status === 'Failed') return 'Upload failed';
    return file.type === 'Video' ? '▶ Play video' : 'Not available';
  }

  return (
    <View className="mt-4">
      <Text className="text-xs font-bold text-navy">EVIDENCE ({files.length})</Text>
      <View className="mt-2 flex-row flex-wrap gap-3">
        {files.map((file) => {
          const ready = readyFiles.includes(file);
          return (
            <Pressable
              key={file.id}
              role="button"
              aria-label={`Open ${file.name}`}
              disabled={!ready}
              onPress={() => setOpenId(file.id)}
              className="w-28"
            >
              {ready && file.type === 'Image' ? (
                <Image
                  source={{ uri: getAttachmentUrl(file.id) }}
                  onError={() => setMissing((ids) => [...ids, file.id])}
                  className="h-28 w-28 rounded-lg"
                />
              ) : (
                <View
                  className={`h-28 w-28 items-center justify-center rounded-lg p-2 ${
                    ready ? 'bg-navy' : 'bg-slate-600'
                  }`}
                >
                  <Text className="text-center text-xs font-bold text-white">{getLabel(file)}</Text>
                </View>
              )}
              <Text numberOfLines={1} className="mt-1 text-xs text-slate-600">
                {file.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {openId !== null && (
        <EvidenceViewer
          files={readyFiles}
          startIndex={readyFiles.findIndex((file) => file.id === openId)}
          onClose={() => setOpenId(null)}
        />
      )}
    </View>
  );
}
