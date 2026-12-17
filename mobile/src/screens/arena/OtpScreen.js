import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { colors, radius } from "../../theme";
import { Button, Field, Notice, Title } from "../../ui";

function Row({ label, value, testID }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} testID={testID}>{value}</Text>
    </View>
  );
}

export default function OtpScreen() {
  const [status, setStatus] = useState(null);
  const [t, setT] = useState({ expires: 0, resend: 0, locked: 0 });
  const [msg, setMsg] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const sync = useCallback(async () => {
    const st = await api.otpStatus();
    setStatus(st);
    setT({ expires: st.expires_in, resend: st.resend_after, locked: st.locked_for });
  }, []);

  useEffect(() => {
    sync().catch(() => {});
  }, [sync]);

  useEffect(() => {
    const i = setInterval(
      () => setT((x) => ({ expires: Math.max(0, x.expires - 1), resend: Math.max(0, x.resend - 1), locked: Math.max(0, x.locked - 1) })),
      1000,
    );
    return () => clearInterval(i);
  }, []);

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.otpSend();
      setT((x) => ({ ...x, expires: r.expires_in, resend: r.resend_after }));
      setMsg({ tone: "success", text: r.message });
      setCode("");
      sync().catch(() => {});
    } catch (err) {
      const wait = err.body?.retry_after;
      if (wait) setT((x) => (err.status === 423 ? { ...x, locked: wait } : { ...x, resend: wait }));
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.otpVerify(code);
      setMsg({ tone: "success", text: r.message });
    } catch (err) {
      if (err.body?.retry_after && err.status === 423) setT((x) => ({ ...x, locked: err.body.retry_after }));
      setMsg({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
      sync().catch(() => {});
    }
  }

  const sendDisabled = busy || t.resend > 0 || t.locked > 0;

  return (
    <ScrollView testID="otp-page" contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Title sub="Kod 60 san. keçərlidir, cooldown 30 san., 3 səhvdən sonra 120 san. blok. Kodu arena_otps cədvəlindən oxuyun.">
        OTP və sürət limiti
      </Title>

      <View style={styles.panel}>
        <Text style={styles.h2}>1. Kod göndər</Text>
        <Button
          label={t.resend > 0 ? `Kod göndər (${t.resend} san.)` : "Kod göndər"}
          testID="otp-send"
          disabled={sendDisabled}
          onPress={send}
        />
        <View style={styles.stats}>
          <Row label="Kodun qalan ömrü" value={`${t.expires} san.`} testID="otp-expires" />
          <Row label="Yenidən göndərmək" value={`${t.resend} san.`} testID="otp-resend-timer" />
          <Row label="Qalan cəhd" value={String(status ? status.attempts_left : 3)} testID="otp-attempts-left" />
          <Row label="Blok" value={`${t.locked} san.`} testID="otp-locked" />
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.h2}>2. Kodu təsdiqlə</Text>
        <Field
          label="6 rəqəmli kod"
          testID="otp-code"
          keyboardType="number-pad"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, ""))}
        />
        <Button label="Təsdiqlə" testID="otp-verify" disabled={busy || code.length !== 6} onPress={verify} />
      </View>

      {msg ? (
        <Notice tone={msg.tone} testID={msg.tone === "error" ? "otp-error" : "otp-message"}>
          {msg.text}
        </Notice>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  panel: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 16, gap: 12 },
  h2: { fontSize: 18, fontWeight: "800", color: colors.ink },
  stats: { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 10, gap: 6 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  rowLabel: { fontSize: 14, color: colors.inkSoft },
  rowValue: { fontSize: 15, fontWeight: "700", color: colors.ink },
});
