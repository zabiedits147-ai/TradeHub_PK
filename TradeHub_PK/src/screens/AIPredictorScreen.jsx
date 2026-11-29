import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography, shadow } from '../utils/theme';
import { getSalesForecast } from '../services/aiService';

const AIPredictorScreen = ({ navigation }) => {
  const [forecast, setForecast] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [restockQty, setRestockQty] = useState('50');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  const fetchForecast = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await getSalesForecast(7);
      setForecast(data.forecast || []);
      setSummary(data.summary || null);

      const suggested = Math.max(Math.ceil((data.summary?.predictedAverage || 12) * 7), 15);
      setRestockQty(String(suggested));
    } catch (err) {
      console.log('Error fetching AI forecast:', err.message);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForecast();
    AsyncStorage.getItem('lastRestockOrder').then((saved) => {
      if (saved) {
        setPlacedOrder(JSON.parse(saved));
      }
    });
  }, []);

  const handleOpenRestock = () => {
    const suggested = Math.max(Math.ceil((summary?.predictedAverage || 12) * 7), 15);
    if (!restockQty || Number(restockQty) <= 0) {
      setRestockQty(String(suggested));
    }
    setModalVisible(true);
  };

  const handleConfirmRestock = async () => {
    const units = Number(restockQty);
    if (!units || units <= 0) {
      alert('Please enter a valid restock quantity.');
      return;
    }

    setPlacingOrder(true);
    try {
      const orderRecord = {
        orderId: `RST-${Math.floor(100000 + Math.random() * 900000)}`,
        units,
        growthPercent: summary?.growthPercent || 0,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      await AsyncStorage.setItem('lastRestockOrder', JSON.stringify(orderRecord));
      setPlacedOrder(orderRecord);
      setModalVisible(false);
      alert(`Restock Order ${orderRecord.orderId} placed for ${units} units!`);
    } catch (err) {
      alert('Could not save restock order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleSourceFromCatalog = () => {
    setModalVisible(false);
    if (navigation) {
      navigation.navigate('Bidding');
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContent]} edges={['top']}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Running AI forecast...</Text>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContent]} edges={['top']}>
        <Icon name="cloud-off-outline" size={40} color={colors.textMuted} />
        <Text style={styles.emptyText}>Could not reach AI service</Text>
        <TouchableOpacity onPress={fetchForecast} style={styles.retryBtn}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const maxYhat = Math.max(...forecast.map((f) => f.yhat), 1);
  const growthPositive = (summary?.growthPercent || 0) >= 0;
  const recommendedWeeklyUnits = Math.max(Math.ceil((summary?.predictedAverage || 12) * 7), 15);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.dashboardLabel}>SELLER INTELLIGENCE</Text>
        <Text style={styles.headerTitle}>AI Sales Predictor</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.alertCard}>
          <View style={styles.alertIconWrap}>
            <Icon name="robot-outline" size={18} color={colors.accentOrange} />
          </View>
          <View style={styles.alertTextWrap}>
            <Text style={styles.alertTitle}>
              AI Insight: Sales predicted to {growthPositive ? 'grow' : 'decline'} by{' '}
              {Math.abs(summary?.growthPercent || 0)}% next week!
            </Text>
            <Text style={styles.alertSubtitle}>
              {growthPositive
                ? `Recommended 7-day restock: ${recommendedWeeklyUnits} units to prevent stockouts.`
                : 'Consider adjusting bulk procurement levels.'}
            </Text>
          </View>
        </View>

        <View style={styles.chartCard}>
          <View style={styles.chartHeaderRow}>
            <Text style={styles.chartTitle}>Sales Trend</Text>
            <View style={[styles.growthBadge, !growthPositive && styles.growthBadgeNeg]}>
              <Icon
                name={growthPositive ? 'arrow-top-right' : 'arrow-bottom-right'}
                size={12}
                color={growthPositive ? colors.primary : colors.accentOrange}
              />
              <Text style={[styles.growthText, !growthPositive && styles.growthTextNeg]}>
                {growthPositive ? '+' : ''}
                {summary?.growthPercent}%
              </Text>
            </View>
          </View>
          <Text style={styles.chartSubtitle}>7-day demand forecast (Prophet model)</Text>

          <View style={styles.chartArea}>
            {forecast.map((point) => {
              const heightPx = Math.max((point.yhat / maxYhat) * 100, 10);
              const dateLabel = new Date(point.ds).toLocaleDateString('en-GB', { weekday: 'short' });
              return (
                <View key={point.ds} style={styles.barWrap}>
                  <View style={[styles.bar, { height: heightPx }]} />
                  <Text style={styles.barLabel}>{dateLabel}</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Recent Avg (30d)</Text>
            <Text style={styles.statValue}>{summary?.recentAverage} units</Text>
          </View>
          <View style={[styles.statCard, { marginRight: 0 }]}>
            <Text style={styles.statLabel}>Predicted Avg</Text>
            <Text style={styles.statValue}>{summary?.predictedAverage} units</Text>
          </View>
        </View>

        {placedOrder && (
          <View style={styles.confirmedBanner}>
            <Icon name="check-decagram" size={20} color={colors.primary} />
            <View style={{ flex: 1, marginLeft: spacing.sm }}>
              <Text style={styles.confirmedTitle}>
                Active Restock Order: {placedOrder.orderId}
              </Text>
              <Text style={styles.confirmedSub}>
                {placedOrder.units} units scheduled at {placedOrder.createdAt}
              </Text>
            </View>
          </View>
        )}

        <TouchableOpacity style={styles.restockBtn} onPress={handleOpenRestock} activeOpacity={0.85}>
          <Icon name="truck-fast-outline" size={18} color={colors.textInverse} />
          <Text style={styles.restockText}>
            {placedOrder ? 'Update / Place New Restock Order' : 'Place Restock Order'}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Confirm Wholesale Restock</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Icon name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDesc}>
              Based on your 7-day Prophet forecast ({summary?.predictedAverage} units/day), we recommend ordering{' '}
              <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{recommendedWeeklyUnits} units</Text>.
            </Text>

            <Text style={styles.inputLabel}>Restock Quantity (Units)</Text>
            <TextInput
              style={styles.qtyInput}
              keyboardType="numeric"
              value={restockQty}
              onChangeText={setRestockQty}
              placeholder="Enter units"
              placeholderTextColor={colors.textMuted}
            />

            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              onPress={handleConfirmRestock}
              disabled={placingOrder}
            >
              {placingOrder ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <>
                  <Icon name="check-circle-outline" size={18} color={colors.textInverse} />
                  <Text style={styles.modalPrimaryText}>Confirm Restock Order</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.modalSecondaryBtn} onPress={handleSourceFromCatalog}>
              <Icon name="gavel" size={17} color={colors.primary} />
              <Text style={styles.modalSecondaryText}>Source Stock in Wholesale Bidding</Text>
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
  loadingText: { ...typography.caption, color: colors.textSecondary, marginTop: spacing.md },
  emptyText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  retryBtn: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  retryText: { color: colors.textInverse, fontWeight: '700' },
  topBar: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    backgroundColor: colors.bgCard,
  },
  dashboardLabel: { ...typography.tag, color: colors.textMuted },
  headerTitle: { ...typography.h3, color: colors.textPrimary, marginTop: 2 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
  alertCard: {
    flexDirection: 'row',
    backgroundColor: colors.accentOrangeLight,
    borderRadius: radius.xl,
    padding: spacing.md + 2,
    marginBottom: spacing.lg,
  },
  alertIconWrap: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.accentOrangeBadge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTextWrap: { flex: 1, marginLeft: spacing.md },
  alertTitle: { ...typography.captionBold, color: colors.textPrimary, lineHeight: 18 },
  alertSubtitle: { ...typography.small, color: colors.textSecondary, marginTop: spacing.xs },
  chartCard: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xxl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadow.card,
  },
  chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartTitle: { ...typography.h4, fontSize: 15, color: colors.textPrimary },
  chartSubtitle: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  growthBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  growthBadgeNeg: { backgroundColor: colors.accentOrangeLight },
  growthText: { color: colors.primary, ...typography.caption, marginLeft: 2, fontWeight: '700' },
  growthTextNeg: { color: colors.accentOrange },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 100,
    marginTop: spacing.xl,
  },
  barWrap: { alignItems: 'center', flex: 1 },
  bar: { width: 14, backgroundColor: colors.primary, borderRadius: 6 },
  barLabel: { fontSize: 10, color: colors.textMuted, marginTop: spacing.sm },
  statsRow: { flexDirection: 'row', marginBottom: spacing.lg },
  statCard: {
    flex: 1,
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.md + 2,
    marginRight: spacing.md,
    ...shadow.card,
  },
  statLabel: { ...typography.caption, color: colors.textSecondary },
  statValue: { ...typography.h4, fontSize: 18, color: colors.textPrimary, marginTop: spacing.xs },
  confirmedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  confirmedTitle: { ...typography.captionBold, color: colors.primary },
  confirmedSub: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  restockBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
    ...shadow.card,
  },
  restockText: { color: colors.textInverse, fontSize: 15, fontWeight: '700', marginLeft: spacing.sm },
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
  modalDesc: { ...typography.caption, color: colors.textSecondary, lineHeight: 20, marginBottom: spacing.lg },
  inputLabel: { ...typography.captionBold, color: colors.textPrimary, marginBottom: spacing.xs },
  qtyInput: {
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
  modalPrimaryBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  modalPrimaryText: { color: colors.textInverse, fontSize: 14, fontWeight: '700', marginLeft: spacing.xs },
  modalSecondaryBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primaryLight,
    borderRadius: radius.lg,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  modalSecondaryText: { color: colors.primary, fontSize: 13, fontWeight: '700', marginLeft: spacing.xs },
});

export default AIPredictorScreen;