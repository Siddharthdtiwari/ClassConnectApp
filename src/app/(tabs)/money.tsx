import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import GlassCard from '../../components/GlassCard';
import { useTheme } from '../../context/ThemeContext';
import { cget } from '../../api/cache';
import { ScreenHeader, ScreenSkeleton, StatTile, Tap, EmptyState, SectionTitle } from '../../components/ui';

const inr = (n: any) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');
type Tab = 'finance' | 'salaries' | 'mine';

// Finance, Salaries and My Salary, the same numbers as the website pages (owner/admin see all three, other teachers see their own salary).
export default function MoneyScreen() {
  const { colors } = useTheme();
  const [role, setRole] = useState<string>('');
  const [tab, setTab] = useState<Tab>('finance');
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const manager = role === 'owner' || role === 'admin';

  const load = async (t: Tab, r = role) => {
    try {
      setErr('');
      const path = t === 'finance' ? '/staff/finance' : t === 'salaries' ? '/staff/salaries' : '/staff/my-salary';
      const res = await cget(path);
      setData((d: any) => ({ ...d, [t]: res.data }));
    } catch (e: any) { setErr(e?.response?.data?.error || e?.message || 'Could not load this.'); }
    finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => {
    (async () => {
      try { const me = await cget('/staff/me'); const r = me.data?.role || ''; setRole(r); const first: Tab = r === 'owner' || r === 'admin' ? 'finance' : 'mine'; setTab(first); load(first, r); }
      catch (e: any) { setErr(e?.response?.data?.error || e?.message || 'Could not load this.'); setLoading(false); }
    })();
  }, []);
  const pick = (t: Tab) => { setTab(t); if (!data[t]) { setLoading(true); load(t); } };

  if (loading && !data[tab]) return <ScreenSkeleton />;
  const d = data[tab];
  const tabs: { key: Tab; label: string }[] = manager ? [{ key: 'finance', label: 'Finance' }, { key: 'salaries', label: 'Salaries' }, { key: 'mine', label: 'My salary' }] : [{ key: 'mine', label: 'My salary' }];

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(tab); }} />}>
        <ScreenHeader eyebrow={d?.viewingYear ? `Academic year ${d.viewingYear}` : 'Money'} title="Finance" accent="" />
        {tabs.length > 1 && (
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12 }}>
            {tabs.map((t) => (
              <Tap key={t.key} onPress={() => pick(t.key)} label={t.label} style={{ flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t.key ? colors.p : colors.card, borderWidth: 1, borderColor: tab === t.key ? colors.p : colors.b }}>
                <Text style={{ fontFamily: 'Inter_600SemiBold', color: tab === t.key ? '#fff' : colors.fd }}>{t.label}</Text>
              </Tap>
            ))}
          </View>
        )}
        {err ? <EmptyState icon="cloud-offline-outline" title="Could not load" hint={err} /> : null}

        {d && tab === 'finance' && (
          <>
            <View style={styles.grid}>
              <View style={styles.half}><StatTile label="Fees collected" value={inr(d.studentFeeRevenue)} /></View>
              <View style={styles.half}><StatTile label="Other income" value={inr(d.manualIncome)} /></View>
              <View style={styles.half}><StatTile label="Expenses" value={inr(d.totalExpense)} /></View>
              <View style={styles.half}><StatTile label="Profit" value={inr(d.grossProfit)} /></View>
            </View>
            <SectionTitle title="Month by month" />
            {(d.monthlyBreakdown || []).map((m: any) => (
              <GlassCard key={m.month} style={styles.row}>
                <Text style={[styles.m, { color: colors.fg }]}>{m.month}</Text>
                <Text style={[styles.sub, { color: colors.fdd }]}>In {inr(m.totalIncome)}   Out {inr(m.totalExpense)}</Text>
                <Text style={[styles.net, { color: m.netProfit < 0 ? colors.rt : colors.gt }]}>{inr(m.netProfit)}</Text>
              </GlassCard>
            ))}
            <SectionTitle title="Entries" />
            {(d.transactions || []).length === 0 ? <EmptyState title="No entries yet" hint="Income and expenses recorded on the website show here." /> :
              (d.transactions || []).map((t: any) => (
                <GlassCard key={t._id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.m, { color: colors.fg }]}>{t.description || t.category || t.type}</Text>
                    <Text style={[styles.sub, { color: colors.fdd }]}>{new Date(t.date || t.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                  </View>
                  <Text style={[styles.net, { color: String(t.type).toUpperCase() === 'INCOME' ? colors.gt : colors.rt }]}>{String(t.type).toUpperCase() === 'INCOME' ? '+' : '-'}{inr(t.amount)}</Text>
                </GlassCard>
              ))}
          </>
        )}

        {d && tab === 'salaries' && (
          <>
            <View style={styles.grid}>
              <View style={styles.half}><StatTile label="Fees collected" value={inr(d.totals?.feeRevenue)} /></View>
              <View style={styles.half}><StatTile label="Salaries paid" value={inr(d.totals?.totalSalary)} /></View>
              <View style={styles.half}><StatTile label="Left over" value={inr(d.totals?.balance)} /></View>
            </View>
            <SectionTitle title="Month by month" />
            {(d.monthlyData || []).map((m: any) => (
              <GlassCard key={m.month} style={styles.row}>
                <Text style={[styles.m, { color: colors.fg }]}>{m.month}</Text>
                <Text style={[styles.sub, { color: colors.fdd }]}>Fees {inr(m.feeRevenue)}   Salaries {inr(m.totalSalary)}</Text>
                <Text style={[styles.net, { color: m.balance < 0 ? colors.rt : colors.gt }]}>{inr(m.balance)}</Text>
              </GlassCard>
            ))}
          </>
        )}

        {d && tab === 'mine' && (
          <>
            <View style={styles.grid}>
              <View style={styles.half}><StatTile label="Total received" value={inr(d.totalPaid)} /></View>
              <View style={styles.half}><StatTile label="Months paid" value={String(d.monthsPaid || 0)} /></View>
            </View>
            <SectionTitle title="Month by month" />
            {(d.monthlyData || []).map((m: any) => (
              <GlassCard key={m.month} style={styles.row}>
                <Text style={[styles.m, { color: colors.fg }]}>{m.month}</Text>
                <Text style={[styles.sub, { color: colors.fdd }]}>{m.paid ? 'Paid' : 'Not paid yet'}</Text>
                <Text style={[styles.net, { color: m.paid ? colors.gt : colors.fdd }]}>{inr(m.salary)}</Text>
              </GlassCard>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  half: { width: '48%', flexGrow: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 8, padding: 14, borderRadius: 14 },
  m: { fontFamily: 'Inter_600SemiBold', fontSize: 14, minWidth: 74 },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 12, flex: 1 },
  net: { fontFamily: 'Inter_700Bold', fontSize: 14 },
});
