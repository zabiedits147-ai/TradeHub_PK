import React, { useState, useEffect, useRef, useCallback, createContext, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  Platform,
  StatusBar,
} from 'react-native';
import {
  NavigationContainer,
  useFocusEffect,
  CommonActions,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { initSocket, getSocket } from '../services/socket';

import SettingsScreen from '../screens/SettingsScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import PoolBuyingScreen from '../screens/PoolBuyingScreen';
import PoolDetailScreen from '../screens/PoolDetailScreen';
import InventoryListScreen from '../screens/InventoryListScreen';
import BarcodeScannerScreen from '../screens/BarcodeScannerScreen';
import InventoryScanResultScreen from '../screens/InventoryScanResultScreen';
import VisualSearchScreen from '../screens/VisualSearchScreen';
import ChangeNumberScreen from '../screens/ChangeNumberScreen';
import VerifyBusinessScreen from '../screens/VerifyBusinessScreen';
import SplashScreen from '../screens/SplashScreen';
import OTPLoginScreen from '../screens/OTPLoginScreen';
import VerifyOTPScreen from '../screens/VerifyOTPScreen';
import DashboardScreen from '../screens/DashboardScreen';
import BiddingScreen from '../screens/BiddingScreen';
import BidDetailScreen from '../screens/BidDetailScreen';
import LedgerScreen from '../screens/LedgerScreen';
import AIPredictorScreen from '../screens/AIPredictorScreen';
import ChatListScreen from '../screens/ChatListScreen';
import ChatScreen from '../screens/ChatScreen';

const RootStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const DashboardStack = createNativeStackNavigator();
const BiddingStack = createNativeStackNavigator();
const ChatStack = createNativeStackNavigator();
const AccountStack = createNativeStackNavigator();

const navRef = createNavigationContainerRef();

const RoleContext = createContext({
  activeView: 'buyer',
  setActiveView: () => {},
});

const DashboardStackNavigator = () => {
  return (
    <DashboardStack.Navigator screenOptions={{ headerShown: false }}>
      <DashboardStack.Screen name="DashboardHome" component={DashboardScreen} />
      <DashboardStack.Screen name="Ledger" component={LedgerScreen} />
      <DashboardStack.Screen name="Settings" component={SettingsScreen} />
      <DashboardStack.Screen name="EditProfile" component={EditProfileScreen} />
      <DashboardStack.Screen name="PoolBuying" component={PoolBuyingScreen} />
      <DashboardStack.Screen name="PoolDetail" component={PoolDetailScreen} />
      <DashboardStack.Screen name="InventoryList" component={InventoryListScreen} />
      <DashboardStack.Screen name="BarcodeScanner" component={BarcodeScannerScreen} />
      <DashboardStack.Screen name="InventoryScanResult" component={InventoryScanResultScreen} />
      <DashboardStack.Screen name="VisualSearch" component={VisualSearchScreen} />
      <DashboardStack.Screen name="ChangeNumber" component={ChangeNumberScreen} />
      <DashboardStack.Screen name="VerifyBusinessUpdate" component={VerifyBusinessScreen} />
    </DashboardStack.Navigator>
  );
};

const BiddingStackNavigator = () => {
  return (
    <BiddingStack.Navigator screenOptions={{ headerShown: false }}>
      <BiddingStack.Screen name="BiddingList" component={BiddingScreen} />
      <BiddingStack.Screen name="BidDetail" component={BidDetailScreen} />
    </BiddingStack.Navigator>
  );
};

const ChatStackNavigator = () => {
  return (
    <ChatStack.Navigator screenOptions={{ headerShown: false }}>
      <ChatStack.Screen name="ChatList" component={ChatListScreen} />
      <ChatStack.Screen name="ChatConversation" component={ChatScreen} />
    </ChatStack.Navigator>
  );
};

const AccountHomeScreen = ({ navigation }) => {
  const [user, setUser] = useState(null);
  const { activeView, setActiveView } = useContext(RoleContext);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const loadUser = async () => {
        const token = await AsyncStorage.getItem('authToken');
        const raw = await AsyncStorage.getItem('userData');
        const savedView = await AsyncStorage.getItem('activeView');
        if (!isActive) return;

        if (token && raw) {
          const parsed = JSON.parse(raw);
          setUser(parsed);

          if (parsed.role === 'wholesaler') {
            setActiveView(savedView || 'seller');
          } else {
            setActiveView('buyer');
            await AsyncStorage.setItem('activeView', 'buyer');
          }
        } else {
          setUser(null);
          setActiveView('buyer');
        }
      };
      loadUser();
      return () => {
        isActive = false;
      };
    }, [setActiveView])
  );

  const handleSwitchView = async (viewMode) => {
    if (!user || user.role !== 'wholesaler') return;
    setActiveView(viewMode);
    await AsyncStorage.setItem('activeView', viewMode);
    await AsyncStorage.setItem('userRole', viewMode === 'seller' ? 'wholesaler' : 'retailer');
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('authToken');
      await AsyncStorage.removeItem('userData');
      await AsyncStorage.removeItem('user');
      await AsyncStorage.removeItem('userRole');
      await AsyncStorage.removeItem('activeView');
      setUser(null);
      setActiveView('buyer');
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'OTPLogin' }],
        })
      );
    } catch (error) {
      console.log('Logout error:', error);
    }
  };

  if (!user) {
    return (
      <SafeAreaView style={accStyles.container}>
        <View style={accStyles.guestCard}>
          <View style={accStyles.avatarCircle}>
            <Icon name="account-outline" size={40} color="#1B7A4A" />
          </View>
          <Text style={accStyles.guestTitle}>Browsing in Explore Mode</Text>
          <Text style={accStyles.guestSub}>
            Create a Buyer or Seller account to place wholesale bids, chat with dealers, and manage your Digital Khata.
          </Text>
          <TouchableOpacity
            style={accStyles.primaryBtn}
            onPress={() => navigation.dispatch(CommonActions.navigate({ name: 'OTPLogin' }))}
          >
            <Text style={accStyles.primaryBtnText}>Login / Create Account</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isSellerAccount = user.role === 'wholesaler';

  return (
    <SafeAreaView style={accStyles.container}>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text style={accStyles.headerTitle}>My Account</Text>

        <View style={accStyles.profileCard}>
          <View style={accStyles.avatarCircle}>
            <Icon name={isSellerAccount ? 'storefront' : 'cart'} size={32} color="#1B7A4A" />
          </View>
          <Text style={accStyles.shopTitle}>
            {user.shopName || (isSellerAccount ? 'Wholesale Seller' : 'Retail Buyer')}
          </Text>
          <Text style={accStyles.phoneText}>{user.mobileNumber}</Text>
          {!!user.shopAddress && <Text style={accStyles.cityText}>{user.shopAddress}</Text>}

          <View style={[accStyles.badge, isSellerAccount ? accStyles.sellerBadge : accStyles.buyerBadge]}>
            <Text style={accStyles.badgeText}>
              {isSellerAccount ? 'SELLER / WHOLESALER ACCOUNT' : 'BUYER / RETAILER ACCOUNT'}
            </Text>
          </View>
        </View>

        {isSellerAccount && (
          <>
            <Text style={accStyles.sectionLabel}>Active Workspace Mode</Text>
            <View style={accStyles.switchRow}>
              <TouchableOpacity
                style={[accStyles.switchBtn, activeView === 'seller' && accStyles.switchBtnActive]}
                onPress={() => handleSwitchView('seller')}
              >
                <Text style={[accStyles.switchText, activeView === 'seller' && accStyles.switchTextActive]}>
                  Seller View
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[accStyles.switchBtn, activeView === 'buyer' && accStyles.switchBtnActive]}
                onPress={() => handleSwitchView('buyer')}
              >
                <Text style={[accStyles.switchText, activeView === 'buyer' && accStyles.switchTextActive]}>
                  Buyer View
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        <Text style={accStyles.sectionLabel}>Business & Settings</Text>
        <View style={accStyles.menuBox}>
          <TouchableOpacity style={accStyles.menuItem} onPress={() => navigation.navigate('EditProfile')}>
            <Icon name="account-edit-outline" size={20} color="#1B7A4A" />
            <Text style={accStyles.menuText}>Edit Shop Profile</Text>
            <Icon name="chevron-right" size={20} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity style={accStyles.menuItem} onPress={() => navigation.navigate('VerifyBusinessUpdate')}>
            <Icon name="shield-check-outline" size={20} color="#1B7A4A" />
            <Text style={accStyles.menuText}>Verify Business (NTN / CNIC)</Text>
            <Icon name="chevron-right" size={20} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity style={accStyles.menuItem} onPress={() => navigation.navigate('Ledger')}>
            <Icon name="book-open-variant" size={20} color="#1B7A4A" />
            <Text style={accStyles.menuText}>Digital Khata (Udhari)</Text>
            <Icon name="chevron-right" size={20} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity style={accStyles.menuItem} onPress={() => navigation.navigate('InventoryList')}>
            <Icon name="barcode-scan" size={20} color="#1B7A4A" />
            <Text style={accStyles.menuText}>Inventory & Stock</Text>
            <Icon name="chevron-right" size={20} color="#9CA3AF" />
          </TouchableOpacity>

          <TouchableOpacity style={[accStyles.menuItem, { borderBottomWidth: 0 }]} onPress={() => navigation.navigate('Settings')}>
            <Icon name="cog-outline" size={20} color="#1B7A4A" />
            <Text style={accStyles.menuText}>App Settings</Text>
            <Icon name="chevron-right" size={20} color="#9CA3AF" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={accStyles.logoutBtn} onPress={handleLogout}>
          <Icon name="logout" size={18} color="#DC2626" />
          <Text style={accStyles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const AccountStackNavigator = () => {
  return (
    <AccountStack.Navigator screenOptions={{ headerShown: false }}>
      <AccountStack.Screen name="AccountHome" component={AccountHomeScreen} />
      <AccountStack.Screen name="EditProfile" component={EditProfileScreen} />
      <AccountStack.Screen name="VerifyBusinessUpdate" component={VerifyBusinessScreen} />
      <AccountStack.Screen name="Ledger" component={LedgerScreen} />
      <AccountStack.Screen name="InventoryList" component={InventoryListScreen} />
      <AccountStack.Screen name="Settings" component={SettingsScreen} />
      <AccountStack.Screen name="ChangeNumber" component={ChangeNumberScreen} />
    </AccountStack.Navigator>
  );
};

const MainTabNavigator = () => {
  const [activeView, setActiveView] = useState('buyer');

  useFocusEffect(
    useCallback(() => {
      const syncView = async () => {
        const raw = await AsyncStorage.getItem('userData');
        const savedView = await AsyncStorage.getItem('activeView');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.role === 'wholesaler') {
            setActiveView(savedView || 'seller');
          } else {
            setActiveView('buyer');
          }
        } else {
          setActiveView('buyer');
        }
      };
      syncView();
    }, [])
  );

  const isSellerView = activeView === 'seller';
  const aiTabName = isSellerView ? 'AI Forecast' : 'Visual AI';

  const tabIcons = {
    Home: 'home-outline',
    Bidding: 'gavel',
    'Visual AI': 'image-search-outline',
    'AI Forecast': 'robot-outline',
    Chat: 'chat-outline',
    Account: 'account-circle-outline',
  };

  return (
    <RoleContext.Provider value={{ activeView, setActiveView }}>
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: '#1B7A4A',
          tabBarInactiveTintColor: '#9CA3AF',
          tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
          tabBarIcon: ({ color, size }) => (
            <Icon name={tabIcons[route.name] || 'circle-outline'} color={color} size={size} />
          ),
        })}
      >
        <Tab.Screen name="Home" component={DashboardStackNavigator} />
        <Tab.Screen name="Bidding" component={BiddingStackNavigator} />
        <Tab.Screen
          name={aiTabName}
          component={isSellerView ? AIPredictorScreen : VisualSearchScreen}
        />
        <Tab.Screen name="Chat" component={ChatStackNavigator} />
        <Tab.Screen name="Account" component={AccountStackNavigator} />
      </Tab.Navigator>
    </RoleContext.Provider>
  );
};

const AppNavigator = () => {
  const [banner, setBanner] = useState(null);
  const slideAnim = useRef(new Animated.Value(-130)).current;
  const hideTimerRef = useRef(null);

  const hideBanner = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    Animated.timing(slideAnim, {
      toValue: -130,
      duration: 220,
      useNativeDriver: true,
    }).start(() => setBanner(null));
  }, [slideAnim]);

  const showBanner = useCallback(
    (payload) => {
      setBanner(payload);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 70,
        friction: 10,
      }).start();

      hideTimerRef.current = setTimeout(() => {
        hideBanner();
      }, 4200);
    },
    [slideAnim, hideBanner]
  );

  useEffect(() => {
    let isMounted = true;

    const bindGlobalNotification = async () => {
      const raw = await AsyncStorage.getItem('userData');
      const user = raw ? JSON.parse(raw) : null;
      const myId = user?.id || user?._id;
      if (!myId || !isMounted) return;

      const socket = initSocket(myId);
      socket.off('globalNewMessage');
      socket.on('receiveMessage', async (msg) => {
        // Only show banner for incoming messages sent TO me
        if (msg.receiver !== myId || msg.sender === myId) return;

        // Check if notifications are enabled in Settings
        const notifSetting = await AsyncStorage.getItem('notificationsEnabled');
        if (notifSetting === 'false') return;

        // Check if user is already viewing this exact sender's ChatConversation
        if (navRef.isReady()) {
          const currentRoute = navRef.getCurrentRoute();
          if (
            currentRoute?.name === 'ChatConversation' &&
            currentRoute?.params?.otherUserId === msg.sender
          ) {
            return;
          }
        }

        showBanner({
          senderId: msg.sender,
          senderName: msg.senderName || 'New Message',
          text: msg.text,
        });
      });
    };

    bindGlobalNotification();
    const interval = setInterval(bindGlobalNotification, 4000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [showBanner]);

  const handleBannerPress = () => {
    if (!banner) return;
    const target = { ...banner };
    hideBanner();
    if (navRef.isReady()) {
      navRef.navigate('MainApp', {
        screen: 'Chat',
        params: {
          screen: 'ChatConversation',
          params: {
            otherUserId: target.senderId,
            name: target.senderName,
          },
        },
      });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navRef}>
        <RootStack.Navigator
          initialRouteName="Splash"
          screenOptions={{ headerShown: false }}
        >
          <RootStack.Screen name="Splash" component={SplashScreen} />
          <RootStack.Screen name="OTPLogin" component={OTPLoginScreen} />
          <RootStack.Screen name="VerifyOTP" component={VerifyOTPScreen} />
          <RootStack.Screen
            name="VerifyBusiness"
            component={VerifyBusinessScreen}
          />
          <RootStack.Screen name="MainApp" component={MainTabNavigator} />
        </RootStack.Navigator>
      </NavigationContainer>

      {banner && (
        <Animated.View
          style={[
            notifStyles.bannerWrap,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <TouchableOpacity
            style={notifStyles.bannerCard}
            activeOpacity={0.92}
            onPress={handleBannerPress}
          >
            <View style={notifStyles.iconCircle}>
              <Icon name="whatsapp" size={20} color="#FFFFFF" />
            </View>
            <View style={notifStyles.textCol}>
              <View style={notifStyles.headerRow}>
                <Text style={notifStyles.appLabel}>TradeHub PK • now</Text>
              </View>
              <Text style={notifStyles.senderText} numberOfLines={1}>
                {banner.senderName}
              </Text>
              <Text style={notifStyles.msgText} numberOfLines={1}>
                {banner.text}
              </Text>
            </View>
            <TouchableOpacity
              onPress={hideBanner}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={notifStyles.closeBtn}
            >
              <Icon name="close" size={16} color="#9CA3AF" />
            </TouchableOpacity>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
};

const notifStyles = StyleSheet.create({
  bannerWrap: {
    position: 'absolute',
    top: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 48,
    left: 12,
    right: 12,
    zIndex: 9999,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderLeftWidth: 4,
    borderLeftColor: '#1B7A4A',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1B7A4A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  textCol: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 1,
  },
  appLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1B7A4A',
  },
  senderText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#111827',
  },
  msgText: {
    fontSize: 12.5,
    color: '#4B5563',
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
    marginLeft: 6,
  },
});

const accStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F9F8' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#111827', marginBottom: 16 },
  guestCard: {
    margin: 20,
    marginTop: 60,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    elevation: 3,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E7F3EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  guestTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 8 },
  guestSub: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  primaryBtn: {
    width: '100%',
    backgroundColor: '#1B7A4A',
    borderRadius: 14,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    elevation: 2,
  },
  shopTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  phoneText: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  cityText: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  badge: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  buyerBadge: { backgroundColor: '#E7F3EC' },
  sellerBadge: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#111827' },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#6B7280', marginTop: 20, marginBottom: 8 },
  switchRow: { flexDirection: 'row', backgroundColor: '#E5E7EB', borderRadius: 12, padding: 4 },
  switchBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  switchBtnActive: { backgroundColor: '#1B7A4A' },
  switchText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  switchTextActive: { color: '#FFFFFF' },
  menuBox: { backgroundColor: '#FFFFFF', borderRadius: 18, paddingHorizontal: 16, elevation: 1 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  menuText: { flex: 1, marginLeft: 12, fontSize: 14, fontWeight: '600', color: '#111827' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
    marginBottom: 30,
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    height: 48,
  },
  logoutText: { marginLeft: 8, fontSize: 14, fontWeight: '700', color: '#DC2626' },
});

export default AppNavigator;