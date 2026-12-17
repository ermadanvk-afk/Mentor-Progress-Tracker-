import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { RichTextView } from './RichTextView';

interface RichTextEditorProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  minHeight?: number;
}

export function RichTextEditor({
  value,
  onChangeText,
  placeholder = 'Write description... (Press Enter for new line)',
  minHeight = 110,
}: RichTextEditorProps) {
  const { colors } = useTheme();
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [preview, setPreview] = useState(false);

  function wrapSelection(prefix: string, suffix: string, fallbackText: string) {
    const start = Math.min(selection.start, value.length);
    const end = Math.min(selection.end, value.length);
    const selected = value.slice(start, end);
    const insert = selected ? `${prefix}${selected}${suffix}` : `${prefix}${fallbackText}${suffix}`;
    const next = value.slice(0, start) + insert + value.slice(end);
    onChangeText(next);
  }

  function insertBullet() {
    const start = Math.min(selection.start, value.length);
    const needsNewline = start > 0 && value[start - 1] !== '\n';
    const insert = `${needsNewline ? '\n' : ''}• `;
    const next = value.slice(0, start) + insert + value.slice(start);
    onChangeText(next);
  }

  return (
    <View style={[styles.wrapper, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <View style={[styles.toolbar, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TouchableOpacity
            style={[styles.toolBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={() => wrapSelection('**', '**', 'bold text')}
          >
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>B</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toolBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={() => wrapSelection('*', '*', 'italic text')}
          >
            <Text style={{ color: colors.text, fontStyle: 'italic', fontWeight: '600', fontSize: 13 }}>
              I
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toolBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={insertBullet}
          >
            <Text style={{ color: colors.text, fontWeight: '600', fontSize: 12 }}>• List</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.toolBtn,
            {
              borderColor: colors.border,
              backgroundColor: preview ? colors.adminAccent : colors.surface,
            },
          ]}
          onPress={() => setPreview((v) => !v)}
        >
          <Text style={{ color: preview ? '#FFF' : colors.text, fontWeight: '600', fontSize: 12 }}>
            {preview ? 'Edit' : 'Preview'}
          </Text>
        </TouchableOpacity>
      </View>

      {preview ? (
        <View style={{ padding: 12, minHeight }}>
          {value.trim() ? (
            <RichTextView text={value} />
          ) : (
            <Text style={{ color: colors.muted, fontSize: 13 }}>Nothing to preview yet.</Text>
          )}
        </View>
      ) : (
        <TextInput
          style={[styles.input, { color: colors.text, minHeight }]}
          multiline
          textAlignVertical="top"
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          value={value}
          onChangeText={onChangeText}
          onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  toolBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    minWidth: 32,
    alignItems: 'center',
  },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
});
