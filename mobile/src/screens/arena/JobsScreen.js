import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { api } from "../../api";
import { useAccount } from "../../hooks";
import { colors, radius } from "../../theme";
import { Button, Field, Notice, StatusBadge, Title } from "../../ui";

const ACTIVE = ["QUEUED", "RUNNING"];
const DURATIONS = [3, 5, 10, 20, 30];

export default function JobsScreen() {
  const { user } = useAccount();
  const userId = user?.id;
  const [name, setName] = useState("Aylıq hesabat");
  const [duration, setDuration] = useState(10);
  const [failEnabled, setFailEnabled] = useState(false);
  const [failAt, setFailAt] = useState("50");
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = current && ACTIVE.includes(current.status);

  const loadHistory = useCallback(() => {
    if (!userId) return;
    api.jobs(userId).then(setHistory).catch(() => {});
  }, [userId]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!current || !active) return undefined;
    const t = setInterval(async () => {
      try {
        const j = await api.job(current.id);
        setCurrent(j);
        if (!ACTIVE.includes(j.status)) loadHistory();
      } catch (e) {
        setError(e.message);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [current?.id, active, loadHistory]);

  async function start() {
    setError("");
    setBusy(true);
    try {
      const j = await api.createJob({
        name,
        duration_seconds: duration,
        fail_at_percent: failEnabled ? Number(failAt) : null,
      });
      setCurrent(j);
      loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!current) return;
    setError("");
    try {
      const j = await api.cancelJob(current.id);
      setCurrent(j);
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <ScrollView testID="jobs-page" contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Title sub="QUEUED -> RUNNING -> DONE / FAILED / CANCELLED. Eyni anda ən çox 3 aktiv iş.">Asinxron iş</Title>

      <View style={styles.panel}>
        <Field label="İşin adı" testID="job-name" value={name} onChangeText={setName} />
        <Text style={styles.label}>Müddət (saniyə)</Text>
        <View style={styles.durRow}>
          {DURATIONS.map((d) => (
            <Pressable
              key={d}
              onPress={() => setDuration(d)}
              style={[styles.durChip, duration === d && styles.durChipActive]}
            >
              <Text style={[styles.durText, duration === d && styles.durTextActive]}>{d}s</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.label}>Xəta ilə bitsin</Text>
          <Switch testID="job-fail-toggle" value={failEnabled} onValueChange={setFailEnabled} />
        </View>
        {failEnabled ? (
          <Field label="Hansı faizdə (1–99)" testID="job-fail-at" keyboardType="number-pad" value={failAt} onChangeText={setFailAt} />
        ) : null}
        {error ? <Notice tone="error" testID="job-error">{error}</Notice> : null}
        <Button label="Başlat" testID="job-start" loading={busy} onPress={start} />
      </View>

      {current ? (
        <View style={styles.panel} testID="job-panel">
          <View style={styles.rowBetween}>
            <Text style={styles.h2} testID="job-title">#{current.id}: {current.name}</Text>
            <StatusBadge status={current.status} testID="job-status" />
          </View>
          <Text style={styles.percent} testID="job-percent">{current.progress}%</Text>
          <View style={styles.barTrack} testID="job-progress-bar">
            <View
              style={[
                styles.barFill,
                {
                  width: `${current.progress}%`,
                  backgroundColor: current.status === "FAILED" ? colors.signal : current.status === "DONE" ? colors.pine : colors.cobalt,
                },
              ]}
            />
          </View>
          {current.status === "DONE" ? <Notice tone="success" testID="job-result">{current.result}</Notice> : null}
          {current.status === "FAILED" ? <Notice tone="error" testID="job-failed-message">İş {current.progress}% mərhələsində xəta ilə dayandı.</Notice> : null}
          {current.status === "CANCELLED" ? <Notice tone="info" testID="job-cancelled-message">İş ləğv edildi ({current.progress}%).</Notice> : null}
          <Button label="Ləğv et" small variant="danger" testID="job-cancel" disabled={!active} onPress={cancel} style={{ alignSelf: "flex-start" }} />
        </View>
      ) : null}

      {history.length > 0 ? (
        <View style={{ gap: 8 }} testID="jobs-list">
          <Text style={styles.h2}>Son işlər</Text>
          {history.map((j) => (
            <View key={j.id} testID={`job-row-${j.id}`} style={styles.histRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.histTitle}>#{j.id} {j.name}</Text>
                <Text style={styles.meta} testID={`job-row-percent-${j.id}`}>{j.progress}%</Text>
              </View>
              <StatusBadge status={j.status} testID={`job-row-status-${j.id}`} />
              <Button label="İzlə" small variant="secondary" testID={`job-watch-${j.id}`} onPress={() => setCurrent(j)} />
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  panel: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 16, gap: 12 },
  label: { fontSize: 15, fontWeight: "700", color: colors.ink },
  h2: { fontSize: 18, fontWeight: "800", color: colors.ink },
  durRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  durChip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6 },
  durChipActive: { borderColor: colors.cobalt, backgroundColor: colors.cobaltTint },
  durText: { fontSize: 14, fontWeight: "600", color: colors.inkSoft },
  durTextActive: { color: colors.cobalt, fontWeight: "800" },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  percent: { fontSize: 22, fontWeight: "800", color: colors.ink },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: colors.rule, overflow: "hidden" },
  barFill: { height: "100%" },
  histRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, padding: 12 },
  histTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  meta: { fontSize: 13, color: colors.inkSoft },
});
