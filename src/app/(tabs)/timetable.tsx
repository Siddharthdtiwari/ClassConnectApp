import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import client from '../../api/client';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import GlassCard from '../../components/GlassCard';
import PremiumButton from '../../components/PremiumButton';
import GlassInput from '../../components/GlassInput';
import { useTheme } from '../../context/ThemeContext';
import { swrGet } from '../../api/cache';
import { ScreenSkeleton, RowIcon } from '../../components/ui';
import { notify } from '../../utils/notify';
import { Modal } from '../../components/KModal';
import { deleteWithUndo } from '../../utils/deleteUndo';

export default function TimetableScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Teacher State
  const [batches, setBatches] = useState<any[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string | null>(null);

  // Add/Edit Timetable Form
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [examDate, setExamDate] = useState('');
  const [subject, setSubject] = useState('');
  const [examType, setExamType] = useState('');
  const [chapters, setChapters] = useState('');
  const [saving, setSaving] = useState(false);
  const { colors, isDark } = useTheme();

  const fetchTimetable = async () => {
    try {
      const endpoint = user?.role === 'student' ? '/student/timetable' : '/teacher/timetable';
      await swrGet(endpoint, (d: any) => { setData(d); setLoading(false); });

      if (user?.role === 'teacher') {
        await swrGet('/teacher/batches', (b: any) => {
        setBatches(b.batches || []);
        if (b.batches?.length > 0 && !selectedBatch) setSelectedBatch(b.batches[0]._id);
      }, 30000);
      }
    } catch (err) {
      console.error('Failed to fetch timetable', err);
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { fetchTimetable(); }, []);

  const handleSaveEntry = async () => {
    if (!examDate || !subject) {
      notify('Error', 'Date and Subject are required.');
      return;
    }

    setSaving(true);
    try {
      if (isEditing) {
        await client.put(`/teacher/timetable/${editingId}`, {
          examDate, subject, examType, chapters
        });
        notify('Success', 'Timetable updated successfully!');
      } else {
        await client.post('/teacher/timetable', {
          batchId: selectedBatch,
          examDate, subject, examType, chapters
        });
        notify('Success', 'Timetable entry added successfully!');
      }
      setShowModal(false);
      setExamDate(''); setSubject(''); setExamType(''); setChapters('');
      setRefreshing(true);
      fetchTimetable();
    } catch (err: any) {
      notify('Error', err.response?.data?.error || 'Failed to save timetable entry');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = (id: string) => {
    const e = (data?.entries || []).find((x: any) => x._id === id);
    const prev = data;
    deleteWithUndo({
      kind: 'exam', name: `${e?.subject || 'Exam'}${e?.examDate || e?.date ? ' on ' + new Date(e.examDate || e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}`,
      remove: () => setData({ ...data, entries: (data?.entries || []).filter((x: any) => x._id !== id) }),
      restore: () => setData(prev),
      commit: () => client.delete(`/teacher/timetable/${id}`),
      after: () => fetchTimetable(),
    });
  };

  const openEditModal = (entry: any) => {
    setIsEditing(true);
    setEditingId(entry._id);
    setExamDate(new Date(entry.examDate).toISOString().split('T')[0]);
    setSubject(entry.subject);
    setExamType(entry.examType || '');
    setChapters(entry.chapters || '');
    setShowModal(true);
  };

  const openAddModal = () => {
    setIsEditing(false);
    setEditingId('');
    setExamDate('');
    setSubject('');
    setExamType('');
    setChapters('');
    setShowModal(true);
  };

  if (loading) return <ScreenSkeleton />;

  const allEntries = data?.entries || [];
  const entries = user?.role === 'teacher' && selectedBatch
    ? allEntries.filter((e: any) => typeof e.batch === 'object' ? e.batch._id === selectedBatch : e.batch === selectedBatch)
    : allEntries;

  const now = new Date();
  const upcoming = entries.filter((e: any) => new Date(e.examDate) >= now);
  const past = entries.filter((e: any) => new Date(e.examDate) < now);

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} refreshControl={<RefreshControl refreshing={refreshing} colors={[colors.p]} onRefresh={() => { setRefreshing(true); fetchTimetable(); }} />}>
        
        {/* Teacher Banner */}
        {user?.role === 'teacher' && (
          <View style={styles.teacherBanner}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.teacherBannerTitle, { color: colors.fg }]}>Exam Schedule</Text>
              <Text style={[styles.teacherBannerSub, { color: colors.fdd }]}>Manage timetable and syllabus</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={openAddModal} style={[styles.addBtn, { backgroundColor: colors.bgc }]}>
              <Ionicons name="add" size={24} color={colors.pm} />
            </TouchableOpacity>
          </View>
        )}

        {/* Batch Selector for Teacher */}
        {user?.role === 'teacher' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingHorizontal: 12, marginBottom: 16 }}>
            {batches.map((batch) => (
              <TouchableOpacity accessibilityRole="button"
                key={batch._id}
                onPress={() => setSelectedBatch(batch._id)}
                style={[styles.batchPill, { backgroundColor: isDark ? colors.bg2 : 'rgba(255,255,255,0.8)', borderColor: colors.b }, selectedBatch === batch._id && [styles.batchPillActive, { backgroundColor: colors.pm, borderColor: colors.pm }]]}
              >
                <Text style={[styles.batchPillText, { color: colors.fdd }, selectedBatch === batch._id && styles.batchPillTextActive]}>
                  {batch.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Upcoming */}
        {upcoming.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={[styles.sectionHeader, { color: colors.fg }]}>Upcoming Exams</Text>
            {upcoming.map((entry: any, index: number) => (
              <GlassCard key={index} style={[styles.examCard, { padding: 0 }]}>
                <View style={[styles.dateBox, { backgroundColor: isDark ? colors.bg2 : '#EDE8F5' }]}>
                  <Text style={[styles.dateDay, { color: colors.p }]}>{new Date(entry.examDate).getDate()}</Text>
                  <Text style={[styles.dateMonth, { color: colors.pm }]}>{new Date(entry.examDate).toLocaleString('default', { month: 'short' }).toUpperCase()}</Text>
                </View>
                <View style={styles.examInfo}>
                  <Text style={[styles.examSubject, { color: colors.fg }]}>{entry.subject}</Text>
                  <Text style={[styles.examType, { color: colors.fdd }]}>{entry.examType}</Text>
                  <Text style={[styles.examChapters, { color: colors.pm }]}>{entry.chapters || 'All chapters'}</Text>
                </View>
                {user?.role === 'teacher' && (
                  <View style={{ flexDirection: 'row', gap: 12, paddingRight: 10, alignItems: 'center' }}>
                    <RowIcon name="pencil" size={20} color={colors.fdd} label="Edit" onPress={() => openEditModal(entry)} />
                    <RowIcon name="trash" size={20} color={colors.rt} label="Delete" onPress={() => handleDeleteEntry(entry._id)} />
                  </View>
                )}
              </GlassCard>
            ))}
          </View>
        )}

        {/* Past */}
        {past.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={[styles.sectionHeader, { color: colors.fg }]}>Past Exams</Text>
            {past.map((entry: any, index: number) => (
              <GlassCard key={index} style={[styles.examCard, { padding: 0, opacity: 0.55 }]}>
                <View style={[styles.dateBox, { backgroundColor: isDark ? colors.bg2 : '#EDE8F5' }]}>
                  <Text style={[styles.dateDay, { color: colors.fdd }]}>{new Date(entry.examDate).getDate()}</Text>
                  <Text style={[styles.dateMonth, { color: colors.fdd }]}>{new Date(entry.examDate).toLocaleString('default', { month: 'short' }).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, padding: 14, justifyContent: 'center' }}>
                  <Text style={[styles.examSubject, { color: colors.fg }]}>{entry.subject}</Text>
                  <Text style={[styles.examType, { color: colors.fdd }]}>{entry.examType || 'Internal Exam'} • Chapters: {entry.chapters || 'All'}</Text>
                </View>
                {user?.role === 'teacher' && (
                  <View style={{ flexDirection: 'row', gap: 12, paddingRight: 10, alignItems: 'center' }}>
                    <RowIcon name="pencil" size={20} color={colors.fdd} label="Edit" onPress={() => openEditModal(entry)} />
                    <RowIcon name="trash" size={20} color={colors.rt} label="Delete" onPress={() => handleDeleteEntry(entry._id)} />
                  </View>
                )}
              </GlassCard>
            ))}
          </View>
        )}

        {entries.length === 0 && (
          <View style={styles.emptyContainer}>
            <Ionicons name="calendar-outline" size={48} color={colors.pt} />
            <Text style={[styles.emptyText, { color: colors.fdd }]}>No exams scheduled yet.</Text>
          </View>
        )}
      </ScrollView>

      {/* Add/Edit Exam Modal */}
      {user?.role === 'teacher' && (
        <Modal visible={showModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <GlassCard style={styles.modalContent} intensity={isDark ? 50 : 30}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.fg }]}>{isEditing ? 'Edit Exam' : 'Schedule Exam'}</Text>
                <RowIcon name="close" size={24} color={colors.fdd} label="Close" onPress={() => setShowModal(false)} />
              </View>

              <Text style={[styles.fieldLabel, { color: colors.fdd }]}>EXAM DATE (YYYY-MM-DD)</Text>
              <GlassInput value={examDate} onChangeText={setExamDate} placeholder="e.g. 2026-05-20" />

              <Text style={[styles.fieldLabel, { color: colors.fdd }]}>SUBJECT</Text>
              <GlassInput value={subject} onChangeText={setSubject} placeholder="e.g. Science" />

              <Text style={[styles.fieldLabel, { color: colors.fdd }]}>EXAM TYPE (Optional)</Text>
              <GlassInput value={examType} onChangeText={setExamType} placeholder="e.g. Unit Test 1" />

              <Text style={[styles.fieldLabel, { color: colors.fdd }]}>CHAPTERS (Optional)</Text>
              <GlassInput value={chapters} onChangeText={setChapters} placeholder="e.g. Ch 1, 2, 3" />

              <PremiumButton
                title={isEditing ? 'SAVE CHANGES' : 'SCHEDULE EXAM'}
                onPress={handleSaveEntry}
                loading={saving}
                style={{ marginTop: 8 }}
              />
            </GlassCard>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sectionHeader: { fontFamily: 'Unbounded_700Bold', fontSize: 16, marginHorizontal: 16, marginBottom: 12 },
  examCard: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 10,
    overflow: 'hidden',
  },
  dateBox: {
    width: 68,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
  },
  dateDay: { fontFamily: 'Unbounded_900Black', fontSize: 22 },
  dateMonth: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, letterSpacing: 1, marginTop: 2 },
  examInfo: { flex: 1, padding: 14, justifyContent: 'center' },
  examSubject: { fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  examType: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, marginTop: 3 },
  examChapters: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, marginTop: 4 },
  emptyContainer: { justifyContent: 'center', alignItems: 'center', paddingTop: 80 },
  emptyText: { fontFamily: 'Inter_400Regular', fontSize: 16, marginTop: 12 },

  // Teacher specific
  teacherBanner: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center' },
  teacherBannerTitle: { fontFamily: 'Unbounded_900Black', fontSize: 22, },
  teacherBannerSub: { fontFamily: 'SpaceMono_400Regular', fontSize: 10, marginTop: 4, letterSpacing: 1.2, textTransform: 'uppercase' },
  addBtn: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  batchPill: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginHorizontal: 4 },
  batchPillActive: { },
  batchPillText: { fontFamily: 'SpaceMono_400Regular', fontSize: 12 },
  batchPillTextActive: { color: '#fff' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.50)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { fontFamily: 'Unbounded_700Bold', fontSize: 18 },
  fieldLabel: { fontFamily: 'SpaceMono_700Bold', fontSize: 10, letterSpacing: 2, marginBottom: 8, marginLeft: 2 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  typePill: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  typePillActive: { },
  typePillText: { fontFamily: 'SpaceMono_400Regular', fontSize: 11 },
});
