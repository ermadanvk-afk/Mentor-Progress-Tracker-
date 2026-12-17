import React from 'react';
import { Text, TextStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface RichTextViewProps {
  text: string;
  style?: TextStyle;
}

/**
 * Renders multi-line text with **bold** and *italic* formatting safely across Web & Native.
 */
export function RichTextView({ text, style }: RichTextViewProps) {
  const { colors } = useTheme();
  const lines = text.split('\n');

  const renderInline = (line: string, lineIdx: number) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return (
      <Text key={lineIdx} style={[{ color: colors.text, fontSize: 13, lineHeight: 20 }, style]}>
        {tokens.map((tok, i) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return (
              <Text key={i} style={{ fontWeight: '700' }}>
                {tok.slice(2, -2)}
              </Text>
            );
          }
          if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
            return (
              <Text key={i} style={{ fontStyle: 'italic' }}>
                {tok.slice(1, -1)}
              </Text>
            );
          }
          return <Text key={i}>{tok}</Text>;
        })}
        {lineIdx < lines.length - 1 ? '\n' : ''}
      </Text>
    );
  };

  return <Text>{lines.map((line, idx) => renderInline(line, idx))}</Text>;
}
