import { useEffect, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../../api";
import { formatAzn } from "../../pricing";
import { colors, radius } from "../../theme";
import { Button, Loading, Notice, Title } from "../../ui";

const DEPARTMENTS = ["", "Engineering", "QA", "Product", "Design", "Support", "Finance"];

export default function GridScreen() {
  const [page, setPage] = useState(1);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [department, setDepartment] = useState("");
  const [sort, setSort] = useState("id");
  const [dir, setDir] = useState("asc");
  const [state, setState] = useState({ status: "loading", data: null, error: "" });

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(qInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, status: "loading", error: "" }));
    api
      .employees({ page, size: 10, sort, dir, q, department }, ctrl.signal)
      .then((data) => setState({ status: "ready", data, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", data: null, error: err.message });
      });
    return () => ctrl.abort();
  }, [page, sort, dir, q, department]);

  const data = state.data;
  const pages = data?.pages ?? 0;

  function toggleSort(col) {
    if (sort === col) setDir(dir === "asc" ? "desc" : "asc");
    else {
      setSort(col);
      setDir("asc");
    }
    setPage(1);
  }

  const header = (
    <View style={{ gap: 12 }}>
      <Title sub="60 işçi: axtarış, departament filtri, sıralama və səhifələmə.">İşçilər cədvəli</Title>
      <TextInput
        testID="grid-search"
        placeholder="Axtarış (ad, vəzifə)..."
        placeholderTextColor={colors.inkSoft}
        value={qInput}
        onChangeText={setQInput}
        style={styles.search}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {DEPARTMENTS.map((d) => {
          const active = department === d;
          return (
            <Pressable
              key={d || "all"}
              testID={`grid-dep-${d || "all"}`}
              onPress={() => { setDepartment(d); setPage(1); }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{d || "Hamısı"}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.sortRow}>
        <Button label={`ID${sort === "id" ? (dir === "asc" ? " ▲" : " ▼") : ""}`} small variant="secondary" testID="sort-id" onPress={() => toggleSort("id")} />
        <Button label={`Ad${sort === "full_name" ? (dir === "asc" ? " ▲" : " ▼") : ""}`} small variant="secondary" testID="sort-full_name" onPress={() => toggleSort("full_name")} />
        <Button label={`Maaş${sort === "salary" ? (dir === "asc" ? " ▲" : " ▼") : ""}`} small variant="secondary" testID="sort-salary" onPress={() => toggleSort("salary")} />
      </View>
      {state.status === "loading" ? <Loading testID="grid-loading">Yüklənir…</Loading> : null}
      {state.status === "error" ? <Notice tone="error" testID="grid-error">{state.error}</Notice> : null}
      {data && data.items.length === 0 ? (
        <View testID="grid-empty" style={styles.empty}>
          <Text style={styles.emptyText}>Nəticə tapılmadı.</Text>
        </View>
      ) : null}
    </View>
  );

  const footer = data ? (
    <View style={styles.pager}>
      <Button label="Əvvəlki" small variant="secondary" testID="page-prev" disabled={page <= 1} onPress={() => setPage(page - 1)} />
      <Text style={styles.pageInfo} testID="grid-page-info">
        {data.total === 0 ? "0 / 0" : `${data.page} / ${data.pages} (${data.total})`}
      </Text>
      <Button label="Növbəti" small variant="secondary" testID="page-next" disabled={page >= pages} onPress={() => setPage(page + 1)} />
    </View>
  ) : null;

  return (
    <FlatList
      testID="grid-table"
      data={data ? data.items : []}
      keyExtractor={(e) => String(e.id)}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      contentContainerStyle={styles.list}
      renderItem={({ item: e }) => (
        <View testID={`grid-row-${e.id}`} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.name} testID={`cell-name-${e.id}`}>{e.full_name}</Text>
            <Text style={styles.id}>#{e.id}</Text>
          </View>
          <Text style={styles.meta}>{e.department} • {e.job_title}</Text>
          <View style={styles.rowBetween}>
            <Text style={styles.salary} testID={`cell-salary-${e.id}`}>{formatAzn(e.salary)}</Text>
            <Text style={[styles.status, !e.active && { color: colors.signal }]}>
              {e.active ? "Aktiv" : "Qeyri-aktiv"}
            </Text>
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
  search: { minHeight: 44, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, backgroundColor: colors.sheet, paddingHorizontal: 12, fontSize: 16, color: colors.ink },
  chips: { gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, backgroundColor: colors.sheet, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { borderColor: colors.cobalt, backgroundColor: colors.cobaltTint },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.inkSoft },
  chipTextActive: { color: colors.cobalt, fontWeight: "800" },
  sortRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, padding: 12, gap: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
  id: { fontSize: 13, color: colors.inkSoft },
  meta: { fontSize: 13, color: colors.inkSoft },
  salary: { fontSize: 16, fontWeight: "800", color: colors.ink },
  status: { fontSize: 12, fontWeight: "700", color: colors.pine },
  pager: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 },
  pageInfo: { fontSize: 14, fontWeight: "700", color: colors.ink },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.rule, borderRadius: radius.md, padding: 18, backgroundColor: colors.sheet },
  emptyText: { color: colors.inkSoft, fontSize: 15 },
});
