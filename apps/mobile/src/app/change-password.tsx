import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuthStore } from '@task/core/features/auth/store/useAuthStore';
import { changePassword, changePasswordWithCode, sendPasswordChangeCode } from '@task/core/features/auth/api';
import type { PasswordChangeCodeSent } from '@task/core/features/auth/types';
import { en as t } from '@task/core/i18n/dictionaries/en';

import { Icon } from '@/components/icon';
import { Field, PrimaryButton } from '@/components/ui';
import { useTheme } from '@/theme';

type Method = 'current' | 'code';

const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Please try again.');

/**
 * Change password while signed in, the mobile twin of the web's account-menu
 * window: with the current password, or (if forgotten) with a 6-digit code
 * emailed to the user. Opened from Profile.
 */
export default function ChangePasswordScreen() {
  const theme = useTheme();
  const email = useAuthStore((s) => s.user?.email ?? '');

  const [method, setMethod] = useState<Method>('current');
  const [currentPassword, setCurrentPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [sent, setSent] = useState<PasswordChangeCodeSent | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);

  // Counts down until another code may be requested.
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const sendCode = async () => {
    setSending(true);
    try {
      const result = await sendPasswordChangeCode();
      setSent(result);
      setResendIn(result.resendAfterSeconds);
      setCode('');
    } catch (err) {
      Alert.alert(t.useEmailCode, messageOf(err));
    } finally {
      setSending(false);
    }
  };

  const digits = code.replace(/\D/g, '');
  const ready =
    newPassword.length >= 8 &&
    newPassword === confirm &&
    (method === 'current' ? currentPassword.length > 0 : sent !== null && digits.length === 6);

  const save = async () => {
    if (newPassword.length < 8) return Alert.alert(t.changePasswordTitle, t.passwordMin8);
    if (newPassword !== confirm) return Alert.alert(t.changePasswordTitle, t.passwordsDontMatch);
    setSaving(true);
    try {
      if (method === 'current') await changePassword({ currentPassword, newPassword });
      else await changePasswordWithCode({ code: digits, newPassword });
      Alert.alert(t.changePasswordTitle, t.passwordChangedDone, [{ text: t.done, onPress: back }]);
    } catch (err) {
      Alert.alert(t.changePasswordTitle, messageOf(err));
    } finally {
      setSaving(false);
    }
  };

  const tab = (value: Method, label: string) => {
    const active = method === value;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => setMethod(value)}
        style={[styles.tab, active ? { backgroundColor: theme.bgMain } : null]}
      >
        <Text style={[styles.tabText, { color: active ? theme.textPrimary : theme.textSecondary }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.bgMain }}>
      <View style={styles.header}>
        <Pressable onPress={back} hitSlop={10} accessibilityLabel="Back" style={[styles.round, { backgroundColor: theme.bgHover }]}>
          <Icon name="back" size={20} color={theme.textSecondary} />
        </Pressable>
        <Text style={[styles.title, { color: theme.textPrimary }]}>{t.changePasswordTitle}</Text>
        <View style={styles.round} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={[styles.tabs, { backgroundColor: theme.bgHover }]}>
            {tab('current', t.useCurrentPassword)}
            {tab('code', t.useEmailCode)}
          </View>

          {method === 'current' ? (
            <>
              <Field
                label={t.currentPassword}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
              />
              <Pressable onPress={() => setMethod('code')} hitSlop={6}>
                <Text style={[styles.link, { color: theme.accent }]}>{t.forgotCurrentPassword}</Text>
              </Pressable>
            </>
          ) : sent ? (
            <>
              <View style={[styles.notice, { backgroundColor: theme.accentMuted, borderColor: theme.border }]}>
                <Text style={[styles.noticeText, { color: theme.textPrimary }]}>
                  {t.codeSentTo.replace('{email}', sent.email).replace('{minutes}', String(sent.expiresInMinutes))}
                </Text>
              </View>
              <Field
                label={t.verificationCode}
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                keyboardType="number-pad"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
              />
              <Pressable onPress={sendCode} disabled={resendIn > 0 || sending} hitSlop={6}>
                <Text style={[styles.link, { color: resendIn > 0 ? theme.textFaint : theme.accent }]}>
                  {resendIn > 0 ? t.resendCodeIn.replace('{seconds}', String(resendIn)) : t.resendCode}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[styles.hint, { color: theme.textSecondary }]}>{t.emailCodeIntro.replace('{email}', email)}</Text>
              <PrimaryButton label={sending ? t.sendingCode : t.sendCode} onPress={sendCode} busy={sending} />
            </>
          )}

          {method === 'current' || sent ? (
            <View style={styles.newPassword}>
              <Field
                label={t.newPassword}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder={t.atLeast8}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
              />
              <Field
                label={t.confirmNewPassword}
                value={confirm}
                onChangeText={setConfirm}
                placeholder={t.repeatNewPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
              />
              <PrimaryButton label={t.changePasswordTitle} onPress={save} disabled={!ready} busy={saving} />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700' },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 60 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 10, marginBottom: 18 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 8 },
  tabText: { fontSize: 14, fontWeight: '600' },
  link: { fontSize: 14, fontWeight: '600', marginTop: -4, marginBottom: 6 },
  hint: { fontSize: 14, lineHeight: 20, marginBottom: 14 },
  notice: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 14 },
  noticeText: { fontSize: 14, lineHeight: 20 },
  newPassword: { marginTop: 18 },
});
