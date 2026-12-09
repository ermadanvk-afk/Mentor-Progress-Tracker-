import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface PaginatedListSectionProps<T> {
  items: T[];
  pageSize?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  emptyText: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  getSearchText?: (item: T) => string;
  accentColor?: string;
}

export function PaginatedListSection<T>({
  items,
  pageSize = 5,
  renderItem,
  emptyText,
  searchable = false,
  searchPlaceholder = 'Search...',
  getSearchText,
  accentColor,
}: PaginatedListSectionProps<T>) {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q || !getSearchText) return items;
    return items.filter((item) => getSearchText(item).toLowerCase().includes(q));
  }, [items, query, searchable, getSearchText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [query]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const start = (page - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);
  const btnColor = accentColor || colors.primary;

  return (
    <View style={{ gap: 10 }}>
      {searchable && items.length > pageSize && (
        <TextInput
          style={[
            styles.searchInput,
            {
              borderColor: colors.border,
              backgroundColor: colors.surface,
              color: colors.text,
            },
          ]}
          placeholder={searchPlaceholder}
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
        />
      )}

      {filtered.length === 0 ? (
        <Text style={{ fontSize: 13, color: colors.muted }}>{emptyText}</Text>
      ) : (
        <>
          <View style={{ gap: 8 }}>{pageItems.map((item, idx) => renderItem(item, start + idx))}</View>

          {totalPages > 1 && (
            <View style={[styles.pager, { borderTopColor: colors.border }]}>
              <TouchableOpacity
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                style={[
                  styles.pageBtn,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                  page <= 1 && { opacity: 0.4 },
                ]}
              >
                <Text style={{ color: btnColor, fontWeight: '600', fontSize: 12 }}>← Prev</Text>
              </TouchableOpacity>

              <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>
                Page {page} of {totalPages} ({filtered.length})
              </Text>

              <TouchableOpacity
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={[
                  styles.pageBtn,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                  page >= totalPages && { opacity: 0.4 },
                ]}
              >
                <Text style={{ color: btnColor, fontWeight: '600', fontSize: 12 }}>Next →</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  searchInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  pager: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  pageBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
});
