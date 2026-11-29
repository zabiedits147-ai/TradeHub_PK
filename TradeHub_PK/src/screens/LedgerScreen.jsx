import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography, shadow } from '../utils/theme';
import {
  getMyLedger,
  createLedgerEntry,
  sendReminder,
  settleLedgerEntry,
} from '../services/ledgerService';
import { getAllUsers } from '../services/userService';

const AVATAR_COLORS = ['#1B7A4A', '#2563EB', '#7C3AED', '#EA580C', '#0891B2', '#DB2777'];

const getAvatarColor = (str) => {
  if (!str) return AVATAR_COLORS[0];
  const code = str.charCodeAt(0) || 0;
  return AVATAR_COLORS[code % AVATAR_COLORS.length];
};

const LedgerScreen = ({ navigation }) => {
  const [ledgerData, setLedgerData] = useState({ totalOwed: 0, activeAccounts: 0, entries: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const [settlingId, setSettlingId] = useState(null);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [parties, setParties] = useState([]);
  const [selectedPartyId, setSelectedPartyId] = useState(null);
  const [amountInput, setAmountInput] = useState('');
  const [creating, setCreating] = useState(false);

  const fetchLedger = useCallback(async () => {
    try {
      const data = await getMyLedger();
      setLedgerData(data);
    } catch (error) {
      console.log('Error fetching ledger:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchLedger();
    }, [fetchLedger])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLedger();
  }, [fetchLedger]);

  const openAddModal = async () => {
    setAddModalVisible(true);
    try {
      const users = await getAllUsers();
      setParties(users || []);
      if (users?.length > 0 && !selectedPartyId) {
        setSelectedPartyId(users[0]._id);
      }
    } catch (error) {
      console.log('Error loading parties:', error.message);
    }
  };

  const handleCreateEntry = async () => {
    const amount = Number(amountInput);
    if (!selectedPartyId) {
      alert('Please select a shop or merchant first.');
      return;
    }
    if (!amount || amount <= 0) {
      alert('Please enter a valid Udhari amount.');
      return;
    }

    setCreating(true);
    try {
      const defaultDue = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await createLedgerEntry(selectedPartyId, amount, defaultDue);
      setAmountInput('');
      setAddModalVisible(false);
      alert('Khata credit entry recorded with SHA-256 verification!');
      fetchLedger();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to add Khata entry.';
      alert(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleSendReminder = async (entryId, name) => {
    setSendingId(entryId);
    try {
      await sendReminder(entryId);
      alert(`SMS payment reminder sent to ${name}`);
    } catch (error) {
      alert('Failed to send reminder.');
    } finally {
      setSendingId(null);
    }
  };

  const handleMarkPaid = (entry, shopName) => {
    Alert.alert(
      'Settle Udhari',
      `Mark Rs. ${entry.amountOwed?.toLocaleString()} owed by ${shopName} as paid?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Paid',
          onPress: async () => {
            setSettlingId(entry._id);
            try {
              await settleLedgerEntry(entry._id);
              await fetchLedger();
              alert(`Rs. ${entry.amountOwed?.toLocaleString()} marked as paid!`);
            } catch (error) {
              const msg = error.response?.data?.message || 'Failed to settle Khata entry.';
              alert(msg);
            } finally {
              setSettlingId(null);
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }) => {
    const shopName = item.retailer?.shopName || item.retailer?.mobileNumber || 'Merchant';
    const initials = item.retailer?.shopName
      ? item.retailer.shopName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
      : 'KH';
    const dueDateText = item.createdAt
      ? `Pending since ${new Date(item.createdAt).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })}`
      : 'No due date set';
    const avatarColor = getAvatarColor(shopName);
    const isBusy = sendingId === item._id || settlingId === item._id;

    return (
      <View style={styles.dueCard}>
        <View style={styles.dueRow}>
          <View style={[styles.avatarBox, { backgroundColor: avatarColor }]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.dueInfo}>
            <Text style={styles.dueName} numberOfLines={1}>
              {shopName}
            </Text>
            <View style={styles.dueDateRow}>
              <Icon name="calendar-clock-outline" size={11} color={colors.textMuted} />
              <Text style={styles.dueDate}>{dueDateText}</Text>
            </View>
          </View>
          <View style={styles.amountWrap}>
            <Text style={styles.amountLabel}>OWES</Text>
            <Text style={styles.dueAmount}>Rs. {item.amountOwed?.toLocaleString()}</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.remindBtn}
            activeOpacity={0.85}
            onPress={() => handleSendReminder(item._id, shopName)}
            disabled={isBusy}
          >
            {sendingId === item._id ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Icon name="bell-outline" size={15} color={colors.primary} />
                <Text style={styles.remindBtnText}>Remind</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settleBtn}
            activeOpacity={0.85}
            onPress={() => handleMarkPaid(item, shopName)}
            disabled={isBusy}
          >
            {settlingId === item._id ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : (
              <>
                <Icon name="check-circle-outline" size={15} color={colors.textInverse} />
                <Text style={styles.settleBtnText}>Mark Paid</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContent]} edges={['top']}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation?.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Digital Khata</Text>
        <TouchableOpacity
          style={styles.addHeaderBtn}
          onPress={openAddModal}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="plus" size={20} color={colors.textInverse} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={ledgerData.entries}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListHeaderComponent={
          <>
            <LinearGradient
              colors={['#134E31', '#1B7A4A', '#22A05E']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.summaryCard}
            >
              <View style={styles.summaryTopRow}>
                <Text style={styles.summaryLabel}>Total Udhari Owed</Text>
                <View style={styles.summaryIconWrap}>
                  <Icon name="book-open-variant" size={16} color="#FFFFFF" />
                </View>
              </View>
              <Text style={styles.summaryAmount}>Rs. {ledgerData.totalOwed?.toLocaleString()}</Text>
              <View style={styles.updatedRow}>
                <Icon name="shield-lock-outline" size={13} color="rgba(255,255,255,0.85)" />
                <Text style={styles.updatedText}>SHA-256 tamper-protected credit ledger</Text>
              </View>
            </LinearGradient>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Pending Dues</Text>
              <View style={styles.sectionCountBadge}>
                <Text style={styles.sectionCountText}>{ledgerData.activeAccounts} Active</Text>
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Icon name="check-decagram-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>All clear!</Text>
            <Text style={styles.emptyText}>No pending dues right now</Text>
            <TouchableOpacity style={styles.emptyAddBtn} onPress={openAddModal}>
              <Icon name="plus" size={16} color={colors.textInverse} />
              <Text style={styles.emptyAddBtnText}>Add Udhari Entry</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={renderItem}
      />

      <Modal visible={addModalVisible} transparent animationType="slide" onRequestClose={() => setAddModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record New Udhari</Text>
              <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                <Icon name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Select Party / Shop</Text>
            {parties.length === 0 ? (
              <Text style={styles.noPartyText}>No other registered accounts found yet.</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.partyScroll}>
                {parties.map((p) => {
                  const active = p._id === selectedPartyId;
                  return (
                    <TouchableOpacity
                      key={p._id}
                      style={[styles.partyChip, active && styles.partyChipActive]}
                      onPress={() => setSelectedPartyId(p._id)}
                    >
                      <Text style={[styles.partyChipText, active && styles.partyChipTextActive]}>
                        {p.shopName || p.mobileNumber}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <Text style={styles.inputLabel}>Credit Amount (Rs.)</Text>
            <TextInput
              style={styles.amountInput}
              keyboardType="numeric"
              placeholder="e.g., 25000"
              placeholderTextColor={colors.textMuted}
              value={amountInput}
              onChangeText={setAmountInput}
            />

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleCreateEntry}
              disabled={creating || parties.length === 0}
            >
              {creating ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <>
                  <Icon name="check-circle-outline" size={18} color={colors.textInverse} />
                  <Text style={styles.saveBtnText}>Save Khata Entry</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  centerContent: { alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    backgroundColor: colors.bgCard,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.bgScreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addHeaderBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { ...typography.h4, color: colors.textPrimary },
  listContent: { padding: spacing.lg, paddingBottom: spacing.xxxl, flexGrow: 1 },
  summaryCard: {
    borderRadius: radius.xxl,
    padding: spacing.lg + 2,
    marginBottom: spacing.xl,
    ...shadow.cardStrong,
  },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summaryLabel: { color: 'rgba(255,255,255,0.85)', ...typography.caption, fontWeight: '600' },
  summaryIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryAmount: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginTop: spacing.sm },
  updatedRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  updatedText: { color: 'rgba(255,255,255,0.85)', ...typography.small, marginLeft: spacing.xs },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: { ...typography.h4, color: colors.textPrimary },
  sectionCountBadge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  sectionCountText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 40 },
  emptyIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary, marginTop: spacing.lg },
  emptyText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    marginTop: spacing.lg,
  },
  emptyAddBtnText: { color: colors.textInverse, fontWeight: '700', fontSize: 13, marginLeft: spacing.xs },
  dueCard: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadow.card,
  },
  dueRow: { flexDirection: 'row', alignItems: 'center' },
  avatarBox: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  dueInfo: { flex: 1, marginLeft: spacing.md },
  dueName: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary },
  dueDateRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  dueDate: { ...typography.small, color: colors.textMuted, marginLeft: 4 },
  amountWrap: { alignItems: 'flex-end' },
  amountLabel: { fontSize: 9, color: colors.textMuted, fontWeight: '700', letterSpacing: 0.5 },
  dueAmount: { ...typography.bodyBold, fontSize: 15, color: '#DC2626', marginTop: 2 },
  actionRow: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  remindBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  remindBtnText: { color: colors.primary, fontSize: 13, fontWeight: '700', marginLeft: spacing.xs },
  settleBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settleBtnText: { color: colors.textInverse, fontSize: 13, fontWeight: '700', marginLeft: spacing.xs },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.bgCard,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  modalTitle: { ...typography.h4, color: colors.textPrimary },
  inputLabel: { ...typography.captionBold, color: colors.textPrimary, marginBottom: spacing.xs },
  noPartyText: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.md },
  partyScroll: { marginBottom: spacing.lg },
  partyChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  partyChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  partyChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  partyChipTextActive: { color: colors.primary, fontWeight: '700' },
  amountInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 48,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    backgroundColor: colors.bgScreen,
    marginBottom: spacing.lg,
  },
  saveBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  saveBtnText: { color: colors.textInverse, fontSize: 14, fontWeight: '700', marginLeft: spacing.xs },
});

export default LedgerScreen;