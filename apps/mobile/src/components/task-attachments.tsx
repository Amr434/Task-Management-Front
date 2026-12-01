import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  deleteAttachment,
  formatFileSize,
  getTaskAttachments,
  uploadAttachment,
  type AttachmentItem,
} from '@task/core/features/attachments/api';
import { userDisplayName } from '@task/core/features/tasks/types';
import { en as t } from '@task/core/i18n/dictionaries/en';

import { Icon } from '@/components/icon';
import { Sheet, SheetOption } from '@/components/ui';
import { FileTooLargeError, pickDocument, pickImage, takePhoto, type PickedFile } from '@/features/attachments/pick';
import { useTheme } from '@/theme';

/**
 * The attachments section of the task screen, the mobile twin of the web
 * sidebar's: the task's files, adding one (camera, photos or any file) and
 * removing one. Opening a file is web-only for now (it needs a file-saving
 * package in the app). Give it key={taskId}.
 */
export function TaskAttachments({ taskId, onChange }: { taskId: number; onChange?: () => void }) {
  const theme = useTheme();
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [picking, setPicking] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getTaskAttachments(taskId)
      .then((list) => { if (!cancelled) setItems(list); })
      .catch(() => { /* the section just stays empty */ });
    return () => { cancelled = true; };
  }, [taskId]);

  const add = async (pick: () => Promise<PickedFile | null>) => {
    setPicking(false);
    try {
      const picked = await pick();
      if (!picked) return;
      setUploading(true);
      const created = await uploadAttachment(taskId, picked.file);
      setItems((prev) => [...prev, created]);
      onChange?.();
    } catch (err) {
      Alert.alert(
        err instanceof FileTooLargeError ? 'File too large' : t.uploadFailed,
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setUploading(false);
    }
  };

  const confirmRemove = (item: AttachmentItem) =>
    Alert.alert(item.fileName, undefined, [
      { text: t.cancel, style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAttachment(item.id);
            setItems((prev) => prev.filter((a) => a.id !== item.id));
            onChange?.();
          } catch (err) {
            Alert.alert('Could not delete', err instanceof Error ? err.message : 'Please try again.');
          }
        },
      },
    ]);

  return (
    <View style={styles.section}>
      <Text style={[styles.title, { color: theme.textPrimary }]}>
        {t.attachments}{' '}
        {items.length ? <Text style={[styles.count, { color: theme.textSecondary }]}>{items.length}</Text> : null}
      </Text>

      {items.map((a) => (
        <View key={a.id} style={[styles.row, { borderBottomColor: theme.border }]}>
          <Icon name="attach" size={18} color={theme.textSecondary} />
          <View style={styles.main}>
            <Text style={[styles.name, { color: theme.textPrimary }]} numberOfLines={1}>{a.fileName}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {formatFileSize(a.fileSize)}
              {a.uploadedBy ? ` · ${userDisplayName(a.uploadedBy)}` : ''}
            </Text>
          </View>
          <Pressable hitSlop={10} onPress={() => confirmRemove(a)} accessibilityLabel={`Delete ${a.fileName}`}>
            <Icon name="trash" size={17} color={theme.textFaint} />
          </Pressable>
        </View>
      ))}

      <Pressable
        onPress={() => setPicking(true)}
        disabled={uploading}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.add,
          { borderColor: theme.border, backgroundColor: pressed ? theme.bgHover : theme.bgCanvas },
        ]}
      >
        {uploading ? <ActivityIndicator size="small" color={theme.accent} /> : <Icon name="add" size={20} color={theme.accent} />}
        <Text style={[styles.addText, { color: theme.accent }]}>{uploading ? t.uploading : 'Add attachment'}</Text>
      </Pressable>

      <Sheet visible={picking} title="Add attachment" onClose={() => setPicking(false)}>
        <SheetOption label="Take a photo" onPress={() => void add(takePhoto)} />
        <SheetOption label="Choose from photos" onPress={() => void add(pickImage)} />
        <SheetOption label="Choose a file" onPress={() => void add(pickDocument)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 26 },
  title: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  count: { fontSize: 13, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: { flex: 1, gap: 2 },
  name: { fontSize: 14 },
  meta: { fontSize: 12 },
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
});
