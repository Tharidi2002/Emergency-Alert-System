// Shows a report's photos and videos in full size, on top of the same page.

import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { getAttachmentUrl, type AttachmentSummary } from '../services/incidentApi';
import { MessageBox } from './MessageBox';

interface VideoPlayerProps {
  url: string;
  onError: () => void;
}

function VideoPlayer({ url, onError }: VideoPlayerProps): React.JSX.Element {
  const player = useVideoPlayer(url);

  // Starts playing as soon as the video is on the screen.
  useEffect(() => {
    player.play();
  }, [player]);

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });

  // VideoView does not support NativeWind, so it uses a normal style.
  return (
    <VideoView
      player={player}
      nativeControls
      contentFit="contain"
      style={{ position: 'absolute', width: '100%', height: '100%' }}
    />
  );
}

interface EvidenceViewerProps {
  files: AttachmentSummary[];
  startIndex: number;
  onClose: () => void;
}

export function EvidenceViewer({
  files,
  startIndex,
  onClose,
}: EvidenceViewerProps): React.JSX.Element {
  const [index, setIndex] = useState(startIndex);
  const [error, setError] = useState('');

  const file = files[index];
  const isFirst = index === 0;
  const isLast = index === files.length - 1;
  const buttonStyle = 'rounded-lg border border-white px-5 py-3';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/95 p-4">
        <View className="flex-row items-center gap-4">
          <Pressable role="button" onPress={onClose} className={buttonStyle}>
            <Text className="font-bold text-white">← Back</Text>
          </Pressable>
          <Text numberOfLines={1} className="flex-1 text-sm text-white">
            {file.name}
          </Text>
        </View>

        <View className="my-4 min-h-0 flex-1">
          {file.type === 'Video' ? (
            // "key" makes a new player for each video, so the old one stops.
            <VideoPlayer
              key={file.id}
              url={getAttachmentUrl(file.id)}
              onError={() => setError('This video could not be played.')}
            />
          ) : (
            <Image
              key={file.id}
              source={{ uri: getAttachmentUrl(file.id) }}
              accessibilityLabel={file.name}
              resizeMode="contain"
              onError={() => setError('This photo could not be opened.')}
              className="h-full w-full"
            />
          )}
        </View>

        {/* Previous and Next are shown only when there is more than one file */}
        {files.length > 1 && (
          <View className="flex-row items-center justify-center gap-5">
            <Pressable
              role="button"
              disabled={isFirst}
              onPress={() => setIndex(index - 1)}
              className={`${buttonStyle} ${isFirst ? 'opacity-30' : ''}`}
            >
              <Text className="font-bold text-white">Previous</Text>
            </Pressable>
            <Text className="text-white">
              {index + 1} of {files.length}
            </Text>
            <Pressable
              role="button"
              disabled={isLast}
              onPress={() => setIndex(index + 1)}
              className={`${buttonStyle} ${isLast ? 'opacity-30' : ''}`}
            >
              <Text className="font-bold text-white">Next</Text>
            </Pressable>
          </View>
        )}
      </View>

      <MessageBox
        type="error"
        title="Something went wrong"
        messages={error ? [error] : []}
        onClose={() => setError('')}
      />
    </Modal>
  );
}
