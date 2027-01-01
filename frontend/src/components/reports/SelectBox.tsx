import { type ComponentRef, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectBoxProps {
  label: string;
  value: string;
  options: ReadonlyArray<SelectOption>;
  onChange: (value: string) => void;
}

interface MenuBox {
  top: number;
  left: number;
  width: number;
}

export function SelectBox({
  label,
  value,
  options,
  onChange,
}: SelectBoxProps): React.JSX.Element {
  const { height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<ComponentRef<typeof View> | null>(null);

  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuBox>({ top: 0, left: 0, width: 200 });

  const selectedOption = options.find((item) => item.value === value) ?? options[0];

  // Measure the combo box position so the dropdown expands directly below it
  const handleToggle = (): void => {
    if (open) {
      setOpen(false);
      return;
    }

    if (triggerRef.current && typeof triggerRef.current.measureInWindow === 'function') {
      triggerRef.current.measureInWindow((x: number, y: number, width: number, height: number) => {
        setMenuPos({
          top: y + height + 4,
          left: x,
          width: Math.max(width, 160),
        });
        setOpen(true);
      });
    } else {
      setOpen(true);
    }
  };

  const maxMenuHeight = Math.min(260, Math.max(120, windowHeight - menuPos.top - 16));

  return (
    <View className="min-w-[160px] flex-1">
      <Text className="mb-1 text-xs font-semibold text-slate-600">{label}</Text>
      <View collapsable={false} ref={triggerRef}>
        <Pressable
          accessibilityLabel={label}
          accessibilityRole="button"
          className={`flex-row items-center justify-between rounded-lg border bg-white px-3 py-2 ${
            open ? 'border-cobalt' : 'border-slate-300'
          }`}
          onPress={handleToggle}
        >
          <Text className="shrink text-xs font-semibold text-slate-800" numberOfLines={1}>
            {selectedOption?.label ?? value}
          </Text>
          <Text className="ml-2 text-[10px] font-bold text-slate-500">{open ? '^' : 'v'}</Text>
        </Pressable>
      </View>

      <Modal
        animationType="none"
        onRequestClose={() => setOpen(false)}
        transparent
        visible={open}
      >
        <View className="flex-1">
          <Pressable
            accessibilityLabel="Close dropdown"
            className="absolute inset-0"
            onPress={() => setOpen(false)}
          />
          <View
            className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md"
            style={{
              position: 'absolute',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              elevation: 6,
            }}
          >
            <ScrollView style={{ maxHeight: maxMenuHeight }}>
              <View className="p-1">
                {options.map((option) => {
                  const active = option.value === value;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      className={`flex-row items-center justify-between rounded-md px-3 py-2 ${
                        active ? 'bg-cobalt' : 'bg-white'
                      }`}
                      key={option.value}
                      onPress={() => {
                        onChange(option.value);
                        setOpen(false);
                      }}
                    >
                      <Text
                        className={`shrink text-xs font-semibold ${
                          active ? 'text-white' : 'text-slate-700'
                        }`}
                        numberOfLines={1}
                      >
                        {option.label}
                      </Text>
                      {active ? (
                        <Text className="ml-2 text-[10px] font-bold text-white">Selected</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}