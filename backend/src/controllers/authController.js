const User = require('../models/User');
const jwt = require('jsonwebtoken');

// Generate 6-digit OTP
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// Helper: Send OTP via free CallMeBot WhatsApp API (with terminal backup)
const sendWhatsAppOTP = async (mobileNumber, otp) => {
  console.log(`========================================`);
  console.log(`OTP for ${mobileNumber}: ${otp}`);
  console.log(`========================================`);

  const apiKey = process.env.CALLMEBOT_APIKEY;
  if (!apiKey) return;

  // Convert Pakistani 03xxxxxxxxx format to 923xxxxxxxxx for WhatsApp
  let waNumber = (process.env.WHATSAPP_PHONE || mobileNumber).replace(/\D/g, '');
  if (waNumber.startsWith('03')) {
    waNumber = '92' + waNumber.slice(1);
  }

  const text = encodeURIComponent(`Your TradeHub PK verification OTP is: *${otp}* (Valid for 5 minutes)`);
  const url = `https://api.callmebot.com/whatsapp.php?phone=${waNumber}&text=${text}&apikey=${apiKey}`;

  try {
    await fetch(url);
    console.log(`WhatsApp OTP sent to ${waNumber}`);
  } catch (err) {
    console.log('WhatsApp delivery skipped (using terminal OTP):', err.message);
  }
};

// @route  POST /api/auth/send-otp
// @desc   Send OTP & save Buyer/Seller role + shop info
exports.sendOTP = async (req, res) => {
  try {
    const { mobileNumber, role, shopName, shopAddress } = req.body;

    if (!mobileNumber || mobileNumber.length < 10) {
      return res.status(400).json({ message: 'Valid mobile number is required' });
    }

    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
    const validRole = role === 'wholesaler' ? 'wholesaler' : 'retailer';

    let user = await User.findOne({ mobileNumber });

    if (!user) {
      user = await User.create({
        mobileNumber,
        otp,
        otpExpiry,
        role: validRole,
        shopName: shopName ? shopName.trim() : '',
        shopAddress: shopAddress ? shopAddress.trim() : '',
      });
    } else {
      user.otp = otp;
      user.otpExpiry = otpExpiry;
      if (role) user.role = validRole;
      if (shopName && shopName.trim()) user.shopName = shopName.trim();
      if (shopAddress && shopAddress.trim()) user.shopAddress = shopAddress.trim();
      await user.save();
    }

    await sendWhatsAppOTP(mobileNumber, otp);

    res.status(200).json({ message: 'OTP sent to WhatsApp & terminal' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @route  POST /api/auth/verify-otp
// @desc   Verify OTP and return JWT token + user role
exports.verifyOTP = async (req, res) => {
  try {
    const { mobileNumber, otp } = req.body;
    const user = await User.findOne({ mobileNumber });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.otp !== otp || new Date() > user.otpExpiry) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    user.otp = null;
    user.otpExpiry = null;
    await user.save();

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '30d' });

    res.status(200).json({
      message: 'OTP verified successfully',
      token,
      user: {
        id: user._id,
        mobileNumber: user.mobileNumber,
        role: user.role,
        shopName: user.shopName,
        shopAddress: user.shopAddress,
        isVerified: user.isVerified,
        isProAccount: user.isProAccount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @route  POST /api/auth/verify-business
exports.verifyBusiness = async (req, res) => {
  try {
    const { shopName, ntnCnic, shopAddress } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.shopName = shopName;
    user.ntnCnic = ntnCnic;
    user.shopAddress = shopAddress;
    user.isVerified = true;
    await user.save();

    res.status(200).json({ message: 'Business verified successfully', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @route  PUT /api/auth/profile
exports.updateProfile = async (req, res) => {
  try {
    const { shopName, shopAddress, role } = req.body;
    if (!shopName || shopName.trim().length < 3) {
      return res.status(400).json({ message: 'Shop name must be at least 3 characters' });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.shopName = shopName.trim();
    if (shopAddress) user.shopAddress = shopAddress.trim();
    if (role === 'wholesaler' || role === 'retailer') user.role = role;
    await user.save();

    res.status(200).json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        mobileNumber: user.mobileNumber,
        role: user.role,
        isVerified: user.isVerified,
        shopName: user.shopName,
        shopAddress: user.shopAddress,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @route  POST /api/auth/change-number/request
exports.requestNumberChange = async (req, res) => {
  try {
    const { newMobileNumber } = req.body;
    if (!newMobileNumber || newMobileNumber.length < 10) {
      return res.status(400).json({ message: 'Valid mobile number is required' });
    }

    const existing = await User.findOne({ mobileNumber: newMobileNumber });
    if (existing) {
      return res.status(400).json({ message: 'This number is already registered' });
    }

    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 5 * 60 * 1000);

    const user = await User.findById(req.user.id);
    user.pendingMobileNumber = newMobileNumber;
    user.otp = otp;
    user.otpExpiry = otpExpiry;
    await user.save();

    await sendWhatsAppOTP(newMobileNumber, otp);
    res.status(200).json({ message: 'OTP sent to new number' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @route  POST /api/auth/change-number/confirm
exports.confirmNumberChange = async (req, res) => {
  try {
    const { otp } = req.body;
    const user = await User.findById(req.user.id);

    if (!user.pendingMobileNumber) {
      return res.status(400).json({ message: 'No pending number change request' });
    }
    if (user.otp !== otp || new Date() > user.otpExpiry) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    user.mobileNumber = user.pendingMobileNumber;
    user.pendingMobileNumber = null;
    user.otp = null;
    user.otpExpiry = null;
    await user.save();

    res.status(200).json({
      message: 'Mobile number updated successfully',
      user: {
        id: user._id,
        mobileNumber: user.mobileNumber,
        role: user.role,
        isVerified: user.isVerified,
        shopName: user.shopName,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};