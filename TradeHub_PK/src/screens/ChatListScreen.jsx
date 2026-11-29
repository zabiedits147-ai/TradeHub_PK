import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, CommonActions } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, spacing, radius, typography, shadow } from '../utils/theme';
import { getConversationsList } from '../services/chatService';
import { getAllUsers } from '../services/userService';
import { initSocket, getSocket } from '../services/socket';

const ChatListScreen = ({ navigation }) => {
  const [isGuest, setIsGuest] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showContacts, setShowContacts] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        setIsGuest(true);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setIsGuest(false);
      const [convos, users] = await Promise.all([getConversationsList(), getAllUsers()]);
      setConversations(convos || []);
      setAllUsers(users || []);
    } catch (error) {
      console.log('Error fetching chat data:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();

      let socketInstance = null;
      const handleLiveUpdate = () => {
        fetchData();
      };

      const bindSocket = async () => {
        const raw = await AsyncStorage.getItem('userData');
        const user = raw ? JSON.parse(raw) : null;
        const myId = user?.id || user?._id;
        if (!myId) return;

        initSocket(myId);
        socketInstance = getSocket();
        socketInstance.on('receiveMessage', handleLiveUpdate);
        socketInstance.on('messageDeleted', handleLiveUpdate);
        socketInstance.on('messagesSeen', handleLiveUpdate);
      };

      bindSocket();

      return () => {
        if (socketInstance) {
          socketInstance.off('receiveMessage', handleLiveUpdate);
          socketInstance.off('messageDeleted', handleLiveUpdate);
          socketInstance.off('messagesSeen', handleLiveUpdate);
        }
      };
    }, [fetchData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const openChat = (userId, name) => {
    navigation.navigate('ChatConversation', { otherUserId: userId, name });
  };

  const goToLogin = () => {
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'OTPLogin' }],
      })
    );
  };

  const renderConversation = ({ item }) => {
    const hasUnread = (item.unreadCount || 0) > 0;
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => openChat(item.contactId, item.shopName || item.mobileNumber)}
      >
        <View style={styles.avatarBox}>
          <Icon name="account" size={20} color={colors.textInverse} />
        </View>
        <View style={styles.rowInfo}>
          <Text style={styles.rowName}>{item.shopName || item.mobileNumber}</Text>
          <Text
            style={[styles.rowLastMsg, hasUnread && styles.rowLastMsgUnread]}
            numberOfLines={1}
          >
            {item.lastMessage}
          </Text>
        </View>
        <View style={styles.rowMeta}>
          <Text style={[styles.rowTime, hasUnread && styles.rowTimeUnread]}>
            {new Date(item.lastMessageTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
          </Text>
          {hasUnread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{item.unreadCount}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderContact = ({ item }) => (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.7}
      onPress={() => openChat(item._id, item.shopName || item.mobileNumber)}
    >
      <View style={[styles.avatarBox, { backgroundColor: colors.primary }]}>
        <Icon name="account" size={20} color={colors.textInverse} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowName}>{item.shopName || item.mobileNumber}</Text>
        <Text style={styles.rowLastMsg}>{item.isVerified ? 'Verified Business' : 'Registered Merchant'}</Text>
      </View>
      <Icon name="message-plus-outline" size={20} color={colors.primary} />
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContent]} edges={['top']}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (isGuest) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.topBar}>
          <Text style={styles.headerTitle}>Chats</Text>
        </View>
        <View style={styles.guestState}>
          <View style={styles.guestIconWrap}>
            <Icon name="chat-processing-outline" size={34} color={colors.primary} />
          </View>
          <Text style={styles.guestTitle}>Login to Message Merchants</Text>
          <Text style={styles.guestSub}>
            Sign in with your mobile number to negotiate bulk orders and delivery details in real time.
          </Text>
          <TouchableOpacity style={styles.loginBtn} onPress={goToLogin}>
            <Text style={styles.loginBtnText}>Login / Create Account</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <Text style={styles.headerTitle}>Chats</Text>
        <TouchableOpacity
          onPress={() => setShowContacts(!showContacts)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name={showContacts ? 'message-outline' : 'account-plus-outline'} size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {showContacts ? (
        <FlatList
          data={allUsers}
          keyExtractor={(item) => item._id}
          renderItem={renderContact}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={<Text style={styles.sectionLabel}>ALL USERS — TAP TO START CHAT</Text>}
          ListEmptyComponent={<Text style={styles.emptyText}>No other users registered yet</Text>}
        />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.contactId}
          renderItem={renderConversation}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Icon name="chat-outline" size={40} color={colors.textMuted} />
              <Text style={styles.emptyText}>No conversations yet</Text>
              <TouchableOpacity onPress={() => setShowContacts(true)}>
                <Text style={styles.emptyLink}>Start a new chat</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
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
  headerTitle: { ...typography.h3, color: colors.textPrimary },
  listContent: { padding: spacing.lg, flexGrow: 1 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadow.card,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.bgDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: { flex: 1, marginLeft: spacing.md },
  rowName: { ...typography.bodyBold, fontSize: 14, color: colors.textPrimary },
  rowLastMsg: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  rowLastMsgUnread: { fontWeight: '700', color: colors.textPrimary },
  rowMeta: { alignItems: 'flex-end', marginLeft: spacing.sm },
  rowTime: { ...typography.small, color: colors.textMuted },
  rowTimeUnread: { color: colors.primary, fontWeight: '700' },
  unreadBadge: {
    marginTop: 5,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyState: { alignItems: 'center', justifyContent: 'center', marginTop: 60 },
  emptyText: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  emptyLink: { ...typography.captionBold, color: colors.primary, marginTop: spacing.md },
  guestState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl },
  guestIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  guestTitle: { ...typography.h4, color: colors.textPrimary, textAlign: 'center' },
  guestSub: { ...typography.caption, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm, lineHeight: 20 },
  loginBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    marginTop: spacing.xl,
  },
  loginBtnText: { color: colors.textInverse, fontWeight: '700', fontSize: 14 },
});

export default ChatListScreen;