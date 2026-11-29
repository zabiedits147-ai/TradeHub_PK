import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography, shadow } from '../utils/theme';
import { getPools, createPool } from '../services/poolService';
import { getProducts } from '../services/productService';

const DURATION_OPTIONS = [3, 7, 14];

const PoolBuyingScreen = ({ navigation }) => {
  const [pools, setPools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSeller, setIsSeller] = useState(false);

  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [targetQty, setTargetQty] = useState('200');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [durationDays, setDurationDays] = useState(7);
  const [creatingPool, setCreatingPool] = useState(false);

  const fetchPools = useCallback(async () => {
    try {
      const data = await getPools();
      setPools(data || []);
    } catch (error) {
      console.log('Error fetching pools:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const checkRole = async () => {
        const token = await AsyncStorage.getItem('authToken');
        const userStr = await AsyncStorage.getItem('userData');
        const activeView = await AsyncStorage.getItem('activeView');
        const user = token && userStr ? JSON.parse(userStr) : null;
        const sellerActive =
          Boolean(user) &&
          (activeView === 'seller' || (activeView !== 'buyer' && user.role === 'wholesaler'));
        setIsSeller(sellerActive);
      };

      checkRole();
      fetchPools();
    }, [fetchPools])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPools();
  }, [fetchPools]);

  const openCreateModal = async () => {
    setCreateModalVisible(true);
    try {
      const list = await getProducts();
      const recentProducts = (list || []).slice(0, 15);
      setProducts(recentProducts);
      if (recentProducts.length > 0 && !selectedProductId) {
        setSelectedProductId(recentProducts[0]._id);
        if (!pricePerUnit) {
          setPricePerUnit(String(Math.round(recentProducts[0].originalPrice * 0.85)));
        }
      }
    } catch (error) {
      console.log('Error loading products for pool:', error.message);
    }
  };

  const handleSelectProduct = (prod) => {
    setSelectedProductId(prod._id);
    setPricePerUnit(String(Math.round(prod.originalPrice * 0.85)));
  };

  const handleCreatePool = async () => {
    const qty = Number(targetQty);
    const unitPrice = Number(pricePerUnit);
    if (!selectedProductId) {
      alert('Please select a wholesale product.');
      return;
    }
    if (!qty || qty <= 0) {
      alert('Please enter a valid target quantity.');
      return;
    }
    if (!unitPrice || unitPrice <= 0) {
      alert('Please enter a valid pool price per unit.');
      return;
    }

    setCreatingPool(true);
    try {
      const deadline = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
      await createPool(selectedProductId, qty, unitPrice, deadline);
      setCreateModalVisible(false);
      alert('Group Pool campaign launched!');
      fetchPools();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to create pool campaign.';
      alert(msg);
    } finally {
      setCreatingPool(false);
    }
  };

  const renderItem = ({ item }) => {
    const progress = Math.min((item.currentQuantity / item.targetQuantity) * 100, 100);
    const daysLeft = Math.max(0, Math.ceil((new Date(item.deadline) - new Date()) / (1000 * 60 * 60 * 24)));

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation?.navigate('PoolDetail', { poolId: item._id })}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{item.product?.title}</Text>
          <View style={styles.deadlineBadge}>
            <Icon name="clock-outline" size={11} color={colors.accentOrange} />
            <Text style={styles.deadlineText}>{daysLeft}d left</Text>
          </View>
        </View>

        <Text style={styles.wholesalerText}>by {item.wholesaler?.shopName || item.wholesaler?.mobileNumber}</Text>

        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.progressText}>
            {item.currentQuantity} / {item.targetQuantity} units
          </Text>
          <Text style={styles.priceText}>Rs. {item.pricePerUnit}/unit</Text>
        </View>
      </TouchableOpacity>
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
        <TouchableOpacity onPress={() => navigation?.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-left" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pool Buying</Text>
        {isSeller ? (
          <TouchableOpacity
            style={styles.addBtn}
            onPress={openCreateModal}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="plus" size={20} color={colors.textInverse} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 32 }} />
        )}
      </View>

      <FlatList
        data={pools}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Icon name="account-group-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyText}>No active pools right now</Text>
            {isSeller && (
              <TouchableOpacity style={styles.emptyCreateBtn} onPress={openCreateModal}>
                <Icon name="plus" size={16} color={colors.textInverse} />
                <Text style={styles.emptyCreateBtnText}>Launch First Group Pool</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />

      <Modal
        visible={createModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Group Pool Deal</Text>
              <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                <Icon name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Select Product</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              {products.map((prod) => {
                const active = prod._id === selectedProductId;
                return (
                  <TouchableOpacity
                    key={prod._id}
                    style={[styles.prodChip, active && styles.prodChipActive]}
                    onPress={() => handleSelectProduct(prod)}
                  >
                    <Text style={[styles.prodChipText, active && styles.prodChipTextActive]} numberOfLines={1}>
                      {prod.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.inputLabel}>Target Bulk Quantity (MOQ Units)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g., 200"
              placeholderTextColor={colors.textMuted}
              value={targetQty}
              onChangeText={setTargetQty}
            />

            <Text style={styles.inputLabel}>Discounted Pool Price / Unit (Rs.)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              placeholder="e.g., 950"
              placeholderTextColor={colors.textMuted}
              value={pricePerUnit}
              onChangeText={setPricePerUnit}
            />

            <Text style={styles.inputLabel}>Campaign Duration</Text>
            <View style={styles.durationRow}>
              {DURATION_OPTIONS.map((days) => {
                const active = durationDays === days;
                return (
                  <TouchableOpacity
                    key={days}
                    style={[styles.durationChip, active && styles.durationChipActive]}
                    onPress={() => setDurationDays(days)}
                  >
                    <Text style={[styles.durationText, active && styles.durationTextActive]}>{days} Days</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={styles.submitBtn} onPress={handleCreatePool} disabled={creatingPool}>
              {creatingPool ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <>
                  <Icon name="account-group" size={18} color={colors.textInverse} />
                  <Text style={styles.submitBtnText}>Launch Group Pool</Text>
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
  headerTitle: { ...typography.h4, color: colors.textPrimary },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: { padding: spacing.lg, flexGrow: 1 },
  card: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary, flex: 1 },
  deadlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentOrangeLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  deadlineText: { fontSize: 10, color: colors.accentOrange, marginLeft: 3, fontWeight: '700' },
  wholesalerText: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  progressBarBg: {
    height: 8,
    backgroundColor: colors.divider,
    borderRadius: 4,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  progressBarFill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  progressText: { ...typography.small, color: colors.textSecondary, fontWeight: '600' },
  priceText: { ...typography.small, color: colors.textPrimary, fontWeight: '700' },
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 60 },
  emptyText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  emptyCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    marginTop: spacing.lg,
  },
  emptyCreateBtnText: { color: colors.textInverse, fontWeight: '700', fontSize: 13, marginLeft: spacing.xs },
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
    marginBottom: spacing.md,
  },
  modalTitle: { ...typography.h4, color: colors.textPrimary },
  inputLabel: { ...typography.captionBold, color: colors.textPrimary, marginBottom: spacing.xs, marginTop: spacing.sm },
  chipScroll: { marginBottom: spacing.sm },
  prodChip: {
    maxWidth: 180,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  prodChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  prodChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  prodChipTextActive: { color: colors.primary, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 46,
    fontSize: 14,
    color: colors.textPrimary,
    backgroundColor: colors.bgScreen,
    marginBottom: spacing.sm,
  },
  durationRow: { flexDirection: 'row', marginBottom: spacing.lg },
  durationChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  durationChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  durationText: { ...typography.captionBold, color: colors.textSecondary },
  durationTextActive: { color: colors.primary },
  submitBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  submitBtnText: { color: colors.textInverse, fontSize: 14, fontWeight: '700', marginLeft: spacing.xs },
});

export default PoolBuyingScreen;