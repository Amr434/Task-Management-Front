import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useChecklist } from '@task/core/features/tasks/hooks/useChecklist';
import type { ChecklistItem } from '@task/core/features/tasks/types';
import { en as t } from '@task/core/i18n/dictionaries/en';

import { Icon } from '@/components/icon';
import { PrimaryButton, Sheet } from '@/components/ui';
import { DONE_GREEN as GREEN } from '@/features/tasks/display';
import { useTheme } from '@/theme';

// What the bottom sheet is doing: adding new items, or renaming one.
type Editing = { mode: 'add' } | { mode: 'rename'; item: ChecklistItem } | null;

/**
 * The checklist section of the task screen (the mobile twin of the web
 * sidebar's). Tap the box to tick, tap the text to rename, the bin to delete.
 * Typing happens in a sheet so the Android keyboard never covers the input.
 * Give it key={taskId}.
 */
export function TaskChecklist({ taskId, onChange }: { taskId: number; onChange?: () => void }) {
  const theme = useTheme();
  const { items, progress, add, toggle, rename, remove } = useChecklist(taskId, {
    onSaved: () => onChange?.(),
    onError: (message) => Alert.alert('Something went wrong', message),
  });

  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const openAdd = () => {
    setDraft('');
    setEditing({ mode: 'add' });
  };

  const openRename = (item: ChecklistItem) => {
    setDraft(item.text);
    setEditing({ mode: 'rename', item });
  };

  const submit = async () => {
    const text = draft.trim();
    if (!text || !editing) return;
    setBusy(true);
    try {
      if (editing.mode === 'add') {
        await add(text);
        setDraft(''); // stay open to add the next one
      } else {
        await rename(editing.item, text);
        setEditing(null);
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = (item: ChecklistItem) =>
    Alert.alert(t.deleteChecklistItem, `"${item.text}"`, [
      { text: t.cancel, style: 'cancel' },
      { text: t.deleteChecklistItem, style: 'destructive', onPress: () => void remove(item) },
    ]);

  const percent = progress.total === 0 ? 0 : progress.done / progress.total;

  return (
    <View style={styles.section}>
      <Text style={[styles.title, { color: theme.textPrimary }]}>
        {t.checklist}{' '}
        {progress.total ? (
          <Text style={[styles.count, { color: theme.textSecondary }]}>
            {progress.done}/{progress.total}
          </Text>
        ) : null}
      </Text>

      {progress.total > 0 ? (
        <View style={[styles.bar, { backgroundColor: theme.bgHover }]}>
          <View
            style={[
              styles.barFill,
              { width: `${Math.round(percent * 100)}%`, backgroundColor: percent === 1 ? GREEN : theme.accent },
            ]}
          />
        </View>
      ) : null}

      {items.map((item) => (
        <View key={item.id} style={[styles.row, { borderBottomColor: theme.border }]}>
          <Pressable
            hitSlop={10}
            onPress={() => void toggle(item)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.isDone }}
          >
            <Icon
              name={item.isDone ? 'checkbox' : 'checkboxEmpty'}
              size={21}
              color={item.isDone ? GREEN : theme.textSecondary}
            />
          </Pressable>
          <Pressable style={styles.main} onPress={() => openRename(item)}>
            <Text
              style={[
                styles.text,
                { color: theme.textPrimary },
                item.isDone ? { textDecorationLine: 'line-through', color: theme.textSecondary } : null,
              ]}
            >
              {item.text}
            </Text>
          </Pressable>
          <Pressable hitSlop={10} onPress={() => confirmRemove(item)} accessibilityLabel={t.deleteChecklistItem}>
            <Icon name="trash" size={17} color={theme.textFaint} />
          </Pressable>
        </View>
      ))}

      <Pressable
        onPress={openAdd}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.add,
          { borderColor: theme.border, backgroundColor: pressed ? theme.bgHover : theme.bgCanvas },
        ]}
      >
        <Icon name="add" size={20} color={theme.accent} />
        <Text style={[styles.addText, { color: theme.accent }]}>{t.addChecklistItem}</Text>
      </Pressable>

      <Sheet
        visible={editing !== null}
        title={editing?.mode === 'rename' ? t.checklist : t.addChecklistItem}
        onClose={() => setEditing(null)}
      >
        <TextInput
          style={[styles.input, { color: theme.textPrimary, borderColor: theme.accent, backgroundColor: theme.bgCanvas }]}
          value={draft}
          onChangeText={setDraft}
          placeholder={t.addChecklistItem}
          placeholderTextColor={theme.textFaint}
          maxLength={500}
          autoFocus
          returnKeyType="done"
          submitBehavior="submit"
          onSubmitEditing={submit}
          editable={!busy}
        />
        <PrimaryButton
          label={editing?.mode === 'rename' ? t.save : t.addChecklistItem}
          onPress={submit}
          disabled={!draft.trim()}
          busy={busy}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 26 },
  title: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  count: { fontSize: 13, fontWeight: '600' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: 4 },
  barFill: { height: '100%', borderRadius: 3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: { flex: 1 },
  text: { fontSize: 14 },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
    marginTop: 12,
  },
  addText: { fontSize: 15, fontWeight: '600' },
  input: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, height: 50, fontSize: 16, marginBottom: 12 },
});
