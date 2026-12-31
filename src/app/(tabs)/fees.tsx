import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl, TouchableOpacity, TextInput, Alert, Linking, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { useAuth } from '../../context/AuthContext';
import client from '../../api/client';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import GlassCard from '../../components/GlassCard';
import PremiumButton from '../../components/PremiumButton';
import GlassInput from '../../components/GlassInput';
import { useTheme } from '../../context/ThemeContext';
import { openSafeUrl } from '../../utils/safeLinking';
import { ScreenHeader, Hero, Pill, IconButton, ActionRow, RowIcon } from '../../components/ui';
import { swrGet } from '../../api/cache';
import { ScreenSkeleton } from '../../components/ui';
import { openDoc } from '../../utils/docs';
import { WEB_URL } from '../../api/client';
import { notify } from '../../utils/notify';
import { Modal } from '../../components/KModal';
import { useListView } from '../../components/ListTools';
import { webLoginUrl, BRAND } from '../../brand';

export default function FeesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Teacher state
  const [showModal, setShowModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [feeMonth, setFeeMonth] = useState('');
  const [feeYear, setFeeYear] = useState(String(new Date().getFullYear()));
  const [feeAmount, setFeeAmount] = useState('');
  const [feeMethod, setFeeMethod] = useState('Cash');
  const [saving, setSaving] = useState(false);
  const [batches, setBatches] = useState<any[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);

  // Defaulters & PDF state
  const [showDefaulters, setShowDefaulters] = useState(false);
  const [defaulters, setDefaulters] = useState<any[]>([]);
  const [defaultersMonth, setDefaultersMonth] = useState('January');
  const [loadingDefaulters, setLoadingDefaulters] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Student online payment (Razorpay) state
  const [paying, setPaying] = useState(false);
  const [checkout, setCheckout] = useState<null | { orderId: string; keyId: string; amountPaise: number; amountRupees: number }>(null);
  const { colors, isDark } = useTheme();

  const months = ['May','June','July','August','September','October','November','December','January','February','March','April'];

  const fetchFees = async () => {
    try {
      const endpoint = user?.role === 'student' ? '/student/fees' : '/teacher/fees';
      await swrGet(endpoint, (d: any) => { setData(d); setLoading(false); });

      if (user?.role === 'teacher') {
        await swrGet('/teacher/batches', (b: any) => {
        setBatches(b.batches || []);
        if (b.batches?.length > 0 && !selectedBatch) setSelectedBatch(b.batches[0]._id);
      }, 30000);
      }
    } catch (err) {
      console.error('Failed to fetch fees', err);
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { fetchFees(); }, []);

  const openPaymentModal = (student: any) => {
    setSelectedStudent(student);
    setFeeAmount('');
    setFeeMonth('');
    setFeeYear(String(new Date().getFullYear()));
    setFeeMethod('Cash');
    setShowModal(true);
  };

  const recordPayment = async () => {
    if (!feeMonth || !feeAmount || !feeYear) {
      notify('Error', 'Please fill in all fields.');
      return;
    }

    setSaving(true);
    try {
      // The server records the fee against the student's own batch.
      await client.post('/teacher/fees', {
        studentId: selectedStudent._id,
        amount: Number(feeAmount),
        month: feeMonth,
        year: Number(feeYear),
        method: feeMethod,
        datePaid: new Date().toISOString(),
      });
      notify('Success', `Fee recorded for ${selectedStudent.studentName}!`);
      setShowModal(false);
      setRefreshing(true);
      fetchFees();
    } catch (err: any) {
      notify('Error', err.response?.data?.error || 'Failed to record fee.');
    } finally { setSaving(false); }
  };

  const fetchDefaulters = async () => {
    setLoadingDefaulters(true);
    try {
      const res = await client.get(`/teacher/defaulters/fees?month=${defaultersMonth}&year=${new Date().getFullYear()}`);
      setDefaulters(res.data.defaulters || []);
    } catch (err) {
      notify('Error', 'Failed to fetch defaulters');
    } finally {
      setLoadingDefaulters(false);
    }
  };

  useEffect(() => {
    if (showDefaulters) fetchDefaulters();
  }, [defaultersMonth, showDefaulters]);

  const downloadPDF = (endpoint: string, filename: string) => {
    notify(
      'Web Feature Only',
      'Heavy PDF downloads are optimized for the web dashboard. Redirecting to web...',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Web', onPress: () => openSafeUrl(webLoginUrl) }
      ]
    );
  };

  // ─── Student online payment (Razorpay checkout inside a WebView) ───
  const startOnlinePayment = async (amountRupees: number) => {
    if (Platform.OS === 'web') {
      notify('Use the web portal', `Online payment on the web runs at ${BRAND.webUrl.replace(/^https?:\/\//, '')}. Log in there to pay.`);
      return;
    }
    setPaying(true);
    try {
      const res = await client.post('/student/fees/create-order', { amount: amountRupees });
      const order = res.data;
      if (!order?.id || !order?.key_id) throw new Error('Order creation failed');
      setCheckout({ orderId: order.id, keyId: order.key_id, amountPaise: order.amount, amountRupees });
    } catch (err: any) {
      notify('Error', err.response?.data?.error || 'Could not start the payment. Try again.');
    } finally {
      setPaying(false);
    }
  };

  const onCheckoutMessage = async (event: any) => {
    let msg: any = {};
    try { msg = JSON.parse(event.nativeEvent.data); } catch { return; }

    if (msg.type === 'success') {
      const amountRupees = checkout?.amountRupees;
      setCheckout(null);
      try {
        await client.post('/student/fees/verify-payment', {
          razorpay_order_id: msg.data.razorpay_order_id,
          razorpay_payment_id: msg.data.razorpay_payment_id,
          razorpay_signature: msg.data.razorpay_signature,
          amount: amountRupees,
        });
        notify('Payment successful', 'Your fee payment has been verified and recorded.');
        setRefreshing(true);
        fetchFees();
      } catch (err: any) {
        notify('Verification failed', err.response?.data?.error || 'Payment was made but could not be verified. Contact your teacher.');
      }
    } else if (msg.type === 'failed') {
      setCheckout(null);
      notify('Payment failed', msg.error?.description || 'The payment did not go through.');
    } else if (msg.type === 'dismiss') {
      setCheckout(null);
    }
  };

  const checkoutHtml = checkout ? `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
</head><body style="background:${isDark ? '#0b0b12' : '#f4f1fa'}">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  var rzp = new Razorpay({
    key: ${JSON.stringify(checkout.keyId)},
    order_id: ${JSON.stringify(checkout.orderId)},
    amount: ${JSON.stringify(checkout.amountPaise)},
    currency: 'INR',
    name: BRAND.appName,
    description: 'Tuition fee payment',
    prefill: { name: ${JSON.stringify(user?.name || '')} },
    theme: { color: '#5d3a9b' },
    handler: function (resp) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'success', data: resp })); },
    modal: { ondismiss: function () { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dismiss' })); } }
  });
  rzp.on('payment.failed', function (resp) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'failed', error: resp.error })); });
  rzp.open();
</script></body></html>` : '';

  const feeList = useListView(data?.report || [], { text: (s: any) => `${s.studentName} ${s.studentId} ${s.standard || ''}`, name: (s: any) => s.studentName || '' }, ['name'], 'Search students');

  if (loading) return <ScreenSkeleton />;

  // ─── STUDENT VIEW ───
  if (user?.role === 'student') {
    const feesByMonth = data?.feesByMonth || [];
    const totalDue = data?.totalDue || 0;

    return (
      <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} refreshControl={<RefreshControl refreshing={refreshing} colors={[colors.p]} onRefresh={() => { setRefreshing(true); fetchFees(); }} />}>
        <ScreenHeader eyebrow="Academic year" title="Fees" />
        {totalDue > 0 ? (
          <Hero
            label="Total due"
            value={`₹${totalDue.toLocaleString('en-IN')}`}
            detail="Pay online, or at the centre"
            action={{ label: paying ? 'Opening payment...' : 'Pay online now', onPress: () => { if (!paying) startOnlinePayment(totalDue); } }}
            style={{ marginBottom: 14 }}
          />
        ) : (
          <Hero label="Fees" value="All clear" detail="No fees are due right now." style={{ marginBottom: 14 }} />
        )}

        {data?.links?.feeSummary ? (
          <TouchableOpacity accessibilityRole="button" onPress={() => openDoc(`${WEB_URL}${data.links.feeSummary}`, 'Fee summary')} accessibilityLabel="Open fee summary PDF" style={{ marginHorizontal: 16, marginBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.b, backgroundColor: colors.card }}>
            <Ionicons name="document-text-outline" size={20} color={colors.pt} />
            <Text style={{ flex: 1, fontFamily: 'Inter_600SemiBold', fontSize: 14, color: colors.fg }}>Fee summary (PDF)</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.fdd} />
          </TouchableOpacity>
        ) : null}

        <GlassCard style={[styles.glassCard, { margin: 16, marginTop: 0 }]}>
          <Text style={[styles.sectionTitle, { color: colors.fg }]}>Fee Payments</Text>
          <View style={styles.divider} />
          {feesByMonth.map((fee: any, index: number) => (
            <View key={index} style={styles.feeRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.feeMonth, { color: colors.fg }]}>{fee.month} {fee.year}</Text>
                {fee.datePaid && <Text style={[styles.feeMeta, { color: colors.fdd }]}>Paid: {new Date(fee.datePaid).toLocaleDateString('en-IN')}</Text>}
                {fee.status === 'Paid' && fee._id ? (
                  <TouchableOpacity accessibilityRole="button" onPress={() => openDoc(`${WEB_URL}/public/receipt/${fee._id}`, `Receipt ${fee.month} ${fee.year}`)} accessibilityLabel={`View receipt for ${fee.month} ${fee.year}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, minHeight: 28 }}>
                    <Ionicons name="receipt-outline" size={14} color={colors.pt} />
                    <Text style={{ fontFamily: 'SpaceMono_700Bold', fontSize: 10, letterSpacing: 0.8, color: colors.pt, textTransform: 'uppercase' }}>View receipt</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.feeAmount, { color: colors.pm }]}>₹{fee.amount?.toLocaleString('en-IN')}</Text>
                <Pill text={String(fee.status)} tone={fee.status === 'Paid' ? 'ok' : fee.status === 'Due' ? 'due' : 'neutral'} />
              </View>
            </View>
          ))}
        </GlassCard>
      </ScrollView>

      {/* Razorpay Checkout */}
      <Modal visible={!!checkout} animationType="slide" onRequestClose={() => setCheckout(null)}>
        <View style={{ flex: 1, backgroundColor: isDark ? '#0b0b12' : '#f4f1fa' }}>
          <TouchableOpacity accessibilityRole="button" style={styles.checkoutClose} onPress={() => setCheckout(null)}>
            <Ionicons name="close" size={26} color={isDark ? '#fff' : '#111'} />
          </TouchableOpacity>
          {checkout && (
            <WebView
              originWhitelist={['*']}
              source={{ html: checkoutHtml, baseUrl: BRAND.webUrl }}
              onMessage={onCheckoutMessage}
              javaScriptEnabled
              domStorageEnabled
              style={{ flex: 1, backgroundColor: 'transparent' }}
            />
          )}
        </View>
      </Modal>
      </View>
    );
  }

  // ─── TEACHER VIEW — INTERACTIVE FEE COLLECTION ───
  const report = data?.report || [];
  const selectedBatchName = batches.find(b => b._id === selectedBatch)?.name;

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={refreshing} colors={[colors.p]} onRefresh={() => { setRefreshing(true); fetchFees(); }} />}>
        <ScreenHeader
          eyebrow={`${report.length} students`}
          title="Fee Collection"
          right={<View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton name="warning-outline" label="Fee defaulters" onPress={() => setShowDefaulters(true)} />
            <IconButton name="document-text-outline" label="Download fee sheet" busy={downloading} onPress={() => downloadPDF('/teacher/fees/sheet/pdf', 'FeeSheet.pdf')} />
          </View>}
        />
        <ActionRow items={[{ icon: 'grid-outline', label: 'Bulk entry', onPress: () => router.push('/bulk_fees' as any) }]} />
        {feeList.tools}
        {feeList.none}
        {feeList.rows.map((student: any, index: number) => (
          <GlassCard key={index} style={styles.teacherRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.teacherName, { color: colors.fg }]}>{student.studentName}</Text>
              <Text style={[styles.teacherMeta, { color: colors.fdd }]}>{student.studentId} • {student.standard}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.paidText, { color: colors.gt }]}>Paid: ₹{student.totalPaid}</Text>
              <Text style={[styles.balanceText, { color: student.balance > 0 ? colors.rt : colors.gt }]}>
                {student.balance > 0 ? `Due: ₹${student.balance}` : 'Clear'}
              </Text>
            </View>
            {student.balance > 0 && (
              <TouchableOpacity accessibilityRole="button" style={styles.addPayBtn} onPress={() => openPaymentModal(student)}>
                <Ionicons name="add-circle" size={28} color={colors.pm} />
              </TouchableOpacity>
            )}
          </GlassCard>
        ))}
      </ScrollView>

      {/* Payment Modal */}
      <Modal visible={showModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <GlassCard style={styles.modalContent} intensity={isDark ? 50 : 30}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.fg }]}>Record Payment</Text>
              <RowIcon name="close" size={24} color={colors.fdd} label="Close" onPress={() => setShowModal(false)} />
            </View>

            <Text style={[styles.modalStudentName, { color: colors.pm }]}>{selectedStudent?.studentName}</Text>
            <Text style={[styles.modalStudentId, { color: colors.fdd }]}>{selectedStudent?.studentId}</Text>

            <Text style={[styles.fieldLabel, { color: colors.fdd }]}>MONTH</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {months.map(m => (
                <TouchableOpacity accessibilityRole="button" key={m} onPress={() => setFeeMonth(m)}
                  style={[styles.monthPill, { backgroundColor: colors.bgc, borderColor: colors.b }, feeMonth === m && { backgroundColor: colors.pm, borderColor: colors.pm }]}>
                  <Text style={[styles.monthPillText, { color: colors.fdd }, feeMonth === m && { color: '#fff' }]}>{m.slice(0, 3)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: colors.fdd }]}>YEAR</Text>
            <GlassInput value={feeYear} onChangeText={setFeeYear} keyboardType="number-pad" />

            <Text style={[styles.fieldLabel, { color: colors.fdd }]}>AMOUNT (₹)</Text>
            <GlassInput value={feeAmount} onChangeText={setFeeAmount} keyboardType="number-pad" placeholder="Enter amount" />

            <Text style={[styles.fieldLabel, { color: colors.fdd }]}>PAYMENT METHOD</Text>
            <View style={styles.methodRow}>
              {['Cash', 'UPI', 'Razorpay'].map(m => (
                <TouchableOpacity accessibilityRole="button" key={m} onPress={() => setFeeMethod(m)}
                  style={[styles.methodPill, { backgroundColor: colors.bgc, borderColor: colors.b }, feeMethod === m && { backgroundColor: colors.pm, borderColor: colors.pm }]}>
                  <Text style={[styles.methodPillText, { color: colors.fdd }, feeMethod === m && { color: '#fff' }]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <PremiumButton
              title="RECORD PAYMENT"
              onPress={recordPayment}
              loading={saving}
              style={{ marginTop: 8 }}
            />
          </GlassCard>
        </View>
      </Modal>

      {/* Defaulters Modal */}
      <Modal visible={showDefaulters} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <GlassCard style={[styles.modalContent, { maxHeight: '95%', height: '85%' }]} intensity={isDark ? 50 : 30}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="warning" size={22} color={colors.rt} style={{ marginRight: 8 }} />
                <Text style={[styles.modalTitle, { color: colors.fg }]}>Fee Defaulters</Text>
              </View>
              <RowIcon name="close" size={24} color={colors.fdd} label="Close" onPress={() => setShowDefaulters(false)} />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16, flexGrow: 0, minHeight: 45 }}>
              {months.map(m => (
                <TouchableOpacity accessibilityRole="button" key={m} onPress={() => setDefaultersMonth(m)}
                  style={[styles.monthPill, { backgroundColor: colors.bgc, borderColor: colors.b }, defaultersMonth === m && { backgroundColor: colors.pm, borderColor: colors.pm }]}>
                  <Text style={[styles.monthPillText, { color: colors.fdd }, defaultersMonth === m && { color: '#fff' }]}>{m.slice(0, 3)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ flex: 1, backgroundColor: isDark ? colors.bg2 : '#ffffff', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.b }}>
              {loadingDefaulters ? (
                <View style={[styles.center, { backgroundColor: 'transparent' }]}><ActivityIndicator color={colors.p} /></View>
              ) : defaulters.length === 0 ? (
                <View style={[styles.center, { backgroundColor: 'transparent' }]}><Text style={{ color: colors.fdd }}>No defaulters found for {defaultersMonth}.</Text></View>
              ) : (
                <ScrollView>
                  {defaulters.map((student: any, index: number) => (
                    <View key={index} style={[styles.feeRow, { borderBottomColor: colors.b }]}>
                      <View style={{ flex: 1, padding: 16 }}>
                        <Text style={[styles.teacherName, { color: colors.fg }]}>{student.studentName}</Text>
                        <Text style={[styles.teacherMeta, { color: colors.fdd }]}>{student.studentId} • {student.mobileNo}</Text>
                      </View>
                      <View style={{ paddingRight: 16 }}>
                        <Text style={[styles.balanceText, { color: colors.rt }]}>Unpaid</Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>

            <TouchableOpacity accessibilityRole="button" onPress={() => downloadPDF('/teacher/fees/defaulters/pdf', 'FeeDefaulters.pdf')} disabled={downloading} activeOpacity={0.85}>
              <LinearGradient colors={[colors.rt, '#b91c1c']} style={[styles.modalSaveBtn, { marginTop: 16 }]}>
                {downloading ? <ActivityIndicator color="#fff" /> : (
                  <Text style={styles.modalSaveBtnText}>DOWNLOAD DEFAULTERS PDF</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </GlassCard>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  glassCard: { padding: 20 },
  sectionTitle: { fontFamily: 'Unbounded_700Bold', fontSize: 16 },
  divider: { height: 1, backgroundColor: 'rgba(12,12,12,0.07)', marginVertical: 12 },
  dueCard: { margin: 16, padding: 24, borderRadius: 20, alignItems: 'center' },
  dueLabel: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, color: '#FCA5A5', letterSpacing: 2 },
  dueAmount: { fontFamily: 'Unbounded_900Black', fontSize: 32, color: '#fff', marginTop: 8 },
  clearCard: { borderWidth: 1, borderColor: 'rgba(5,150,105,0.30)', margin: 16, padding: 24, borderRadius: 20, alignItems: 'center' },
  payOnlineBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 24, marginTop: 16 },
  payOnlineBtnText: { fontFamily: 'Unbounded_700Bold', fontSize: 12, color: '#dc2626', letterSpacing: 1 },
  checkoutClose: { position: 'absolute', top: 54, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(128,128,128,0.25)', justifyContent: 'center', alignItems: 'center' },
  clearText: { fontFamily: 'Unbounded_700Bold', fontSize: 14, marginTop: 12 },
  feeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(12,12,12,0.05)' },
  feeMonth: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  feeMeta: { fontFamily: 'SpaceMono_400Regular', fontSize: 10, marginTop: 3 },
  feeAmount: { fontFamily: 'Unbounded_700Bold', fontSize: 14 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, marginTop: 4 },
  statusPillText: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, letterSpacing: 1 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendText: { fontFamily: 'Inter_500Medium', fontSize: 12 },

  // Teacher UI
  teacherBar: { flexDirection: 'row', padding: 16, paddingTop: 60, alignItems: 'center' },
  teacherBarTitle: { fontFamily: 'Unbounded_700Bold', fontSize: 13, color: '#fff' },
  teacherBarSub: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: 'rgba(255,255,255,0.70)', marginTop: 2 },
  modeBtn: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, alignItems: 'center', gap: 6 },
  modeBtnText: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, color: '#fff', letterSpacing: 1 },
  teacherBanner: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center' },
  teacherBannerTitle: { fontFamily: 'Unbounded_900Black', fontSize: 22, },
  teacherBannerSub: { fontFamily: 'SpaceMono_400Regular', fontSize: 10, marginTop: 4, letterSpacing: 1.2, textTransform: 'uppercase' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  teacherRow: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, padding: 14, borderRadius: 14, alignItems: 'center' },
  teacherName: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  teacherMeta: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, marginTop: 2 },
  paidText: { fontFamily: 'SpaceMono_400Regular', fontSize: 12 },
  balanceText: { fontFamily: 'SpaceMono_700Bold', fontSize: 12, marginTop: 2 },
  addPayBtn: { marginLeft: 10 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.50)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontFamily: 'Unbounded_700Bold', fontSize: 18 },
  modalStudentName: { fontFamily: 'Inter_600SemiBold', fontSize: 16 },
  modalStudentId: { fontFamily: 'SpaceMono_400Regular', fontSize: 12, marginTop: 2, marginBottom: 20 },
  fieldLabel: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, letterSpacing: 2, marginBottom: 8, marginLeft: 2 },
  monthPill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, marginRight: 6 },
  monthPillText: { fontFamily: 'SpaceMono_400Regular', fontSize: 12 },
  methodRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  methodPill: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  methodPillText: { fontFamily: 'SpaceMono_400Regular', fontSize: 12 },
  modalSaveBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  modalSaveBtnText: { fontFamily: 'Unbounded_700Bold', fontSize: 13, color: '#fff', letterSpacing: 1 },
});
