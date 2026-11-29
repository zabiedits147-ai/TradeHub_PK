import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography, shadow } from '../utils/theme';
import { getProducts, createProduct } from '../services/productService';

const CATEGORIES = ['Apparel', 'Footwear', 'Accessories', 'Electronics', 'Groceries', 'General'];

const DEFAULT_IMAGES = {
  Apparel: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=400',
  Footwear: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400',
  Accessories: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400',
  Electronics: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400',
  Groceries: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400',
  General: 'https://images.unsplash.com/photo-1553456558-aff5527933a4?w=400',
};

const BiddingScreen = ({ navigation }) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSeller, setIsSeller] = useState(false);

  const [postModalVisible, setPostModalVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Apparel');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [posting, setPosting] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const data = await getProducts();
      setProducts(data || []);
    } catch (error) {
      console.log('Error fetching products:', error.message);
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
      fetchProducts();
    }, [fetchProducts])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchProducts();
  }, [fetchProducts]);

  const handleCreateProduct = async () => {
    const numericPrice = Number(price);
    if (!title.trim()) {
      alert('Please enter a product title.');
      return;
    }
    if (!numericPrice || numericPrice <= 0) {
      alert('Please enter a valid wholesale price.');
      return;
    }

    setPosting(true);
    try {
      await createProduct({
        title: title.trim(),
        originalPrice: numericPrice,
        category,
        description: description.trim() || `Bulk wholesale lot - ${category}`,
        badge: 'Bulk Sale, Verified Seller',
        imageUrl: imageUrl.trim() || DEFAULT_IMAGES[category] || DEFAULT_IMAGES.General,
      });

      setTitle('');
      setPrice('');
      setDescription('');
      setImageUrl('');
      setPostModalVisible(false);
      alert('Wholesale product listed live!');
      fetchProducts();
    } catch (error) {
      const msg = error.response?.data?.message || 'Failed to post product.';
      alert(msg);
    } finally {
      setPosting(false);
    }
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation?.navigate('BidDetail', { product: item })}
    >
      <Image
        source={{ uri: item.imageUrl || DEFAULT_IMAGES.General }}
        style={styles.cardImage}
        resizeMode="cover"
      />
      <View style={styles.cardInfo}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={styles.badgeRow}>
          <Icon name="package-variant" size={11} color={colors.primary} />
          <Text style={styles.badgeText}>{item.badge}</Text>
        </View>
        <Text style={styles.cardPrice}>Rs. {item.originalPrice?.toLocaleString()}</Text>
      </View>
      <View style={styles.chevronWrap}>
        <Icon name="chevron-right" size={18} color={colors.primary} />
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContent]} edges={['top']}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <LinearGradient
        colors={['#134E31', '#1B7A4A', '#22A05E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.topBar}
      >
        <View style={styles.topBarRow}>
          <View style={styles.topBarLeft}>
            <View style={styles.topBarIconWrap}>
              <Icon name="gavel" size={20} color="#FFFFFF" />
            </View>
            <View style={{ marginLeft: spacing.md }}>
              <Text style={styles.headerTitle}>Live Bidding</Text>
              <Text style={styles.headerSubtitle}>
                {products.length} active listing{products.length !== 1 ? 's' : ''}
              </Text>
            </View>
          </View>

          {isSeller && (
            <TouchableOpacity
              style={styles.postHeaderBtn}
              onPress={() => setPostModalVisible(true)}
              activeOpacity={0.85}
            >
              <Icon name="plus" size={16} color={colors.primary} />
              <Text style={styles.postHeaderBtnText}>Post Lot</Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      <FlatList
        data={products}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Icon name="package-variant-closed" size={36} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>No products listed yet</Text>
            <Text style={styles.emptyText}>Check back soon or pull down to refresh</Text>
          </View>
        }
      />

      <Modal
        visible={postModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPostModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Post Wholesale Product</Text>
              <TouchableOpacity onPress={() => setPostModalVisible(false)}>
                <Icon name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Product Title *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Super Kernel Basmati Rice (50kg)"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.inputLabel}>Wholesale Asking Price (Rs.) *</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholder="e.g., 14500"
                placeholderTextColor={colors.textMuted}
                value={price}
                onChangeText={setPrice}
              />

              <Text style={styles.inputLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {CATEGORIES.map((cat) => {
                  const active = cat === category;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.catChip, active && styles.catChipActive]}
                      onPress={() => setCategory(cat)}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLabel}>Bulk Specifications (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., MOQ 20 bags, Grade-A export quality"
                placeholderTextColor={colors.textMuted}
                value={description}
                onChangeText={setDescription}
              />

              <Text style={styles.inputLabel}>Product Image URL (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Leave blank to use category photo"
                placeholderTextColor={colors.textMuted}
                value={imageUrl}
                onChangeText={setImageUrl}
                autoCapitalize="none"
              />

              <TouchableOpacity style={styles.submitBtn} onPress={handleCreateProduct} disabled={posting}>
                {posting ? (
                  <ActivityIndicator color={colors.textInverse} />
                ) : (
                  <>
                    <Icon name="check-circle-outline" size={18} color={colors.textInverse} />
                    <Text style={styles.submitBtnText}>Publish Wholesale Listing</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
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
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg + 4,
  },
  topBarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topBarLeft: { flexDirection: 'row', alignItems: 'center' },
  topBarIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2, fontWeight: '600' },
  postHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  postHeaderBtnText: { color: colors.primary, fontWeight: '700', fontSize: 12.5, marginLeft: 4 },
  listContent: { padding: spacing.lg, flexGrow: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadow.card,
  },
  cardImage: { width: 62, height: 62, borderRadius: radius.md, backgroundColor: colors.border },
  cardInfo: { flex: 1, marginLeft: spacing.md },
  cardTitle: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    marginTop: spacing.xs,
  },
  badgeText: { ...typography.small, color: colors.primary, marginLeft: 4, fontWeight: '700' },
  cardPrice: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary, marginTop: spacing.xs },
  chevronWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 80 },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary, marginTop: spacing.lg },
  emptyText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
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
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { ...typography.h4, color: colors.textPrimary },
  inputLabel: { ...typography.captionBold, color: colors.textPrimary, marginBottom: spacing.xs, marginTop: spacing.sm },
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
  chipScroll: { marginBottom: spacing.sm },
  catChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  catChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  catChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  catChipTextActive: { color: colors.primary, fontWeight: '700' },
  submitBtn: {
    flexDirection: 'row',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  submitBtnText: { color: colors.textInverse, fontSize: 14, fontWeight: '700', marginLeft: spacing.xs },
});

export default BiddingScreen;