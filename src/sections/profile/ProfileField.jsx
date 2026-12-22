import { Text, TextInput, View } from "react-native";

import Show from "@/components/Show";

// A small label over a rounded box with an icon. With `error`, the box turns
// red and the message shows under it.
export default function ProfileField({
  label,
  Icon,
  placeholder,
  keyboardType,
  autoComplete,
  textContentType,
  value,
  onChangeText,
  maxLength,
  error,
}) {
  return (
    <View className="gap-2">
      <Text className="ml-1 font-helvetica text-xs text-black/50">{label}</Text>
      <View
        className={`h-14 flex-row items-center gap-3 rounded-2xl border bg-black/[0.04] px-4 ${
          error ? "border-red-400" : "border-transparent"
        }`}
      >
        <Icon size={18} color="rgba(0,0,0,0.35)" strokeWidth={1.5} />
        <TextInput
          placeholder={placeholder}
          keyboardType={keyboardType}
          // Lets the keyboard offer the user's own name / number to fill in.
          autoComplete={autoComplete}
          textContentType={textContentType}
          value={value}
          onChangeText={onChangeText}
          maxLength={maxLength}
          placeholderTextColor="rgba(0,0,0,0.3)"
          className="h-full flex-1 font-helvetica text-base text-brand-black"
        />
      </View>
      <Show>
        <Show.If isTrue={!!error}>
          <Text className="ml-1 font-helvetica text-xs text-red-600">
            {error}
          </Text>
        </Show.If>
      </Show>
    </View>
  );
}
