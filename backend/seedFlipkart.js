const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config();

const User = require('./src/models/User');
const Product = require('./src/models/Product');

const AI_SERVICE_DIR = path.join(__dirname, '..', 'ai-service');
const TARGET_PER_CATEGORY = 170; // 170 x 6 categories = ~1,000 products

// 6 Flipkart CSV files + high-res category images for Catalog & OpenCV Visual Search
const CATEGORIES = [
  {
    file: 'flipkart_laptops.csv',
    category: 'Laptops & Computers',
    badge: 'Bulk Sale, Verified Wholesaler',
    images: [
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600&q=80',
      'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?w=600&q=80',
      'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=600&q=80',
    ],
  },
  {
    file: 'flipkart_mobiles.csv',
    category: 'Smartphones',
    badge: 'Hot Wholesale, MOQ 5 Units',
    images: [
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&q=80',
      'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=600&q=80',
      'https://images.unsplash.com/photo-1565849904461-04a58ad377e0?w=600&q=80',
    ],
  },
  {
    file: 'flipkart_smart_watch.csv',
    category: 'Smart Watches',
    badge: 'Fast Moving, Bulk Stock',
    images: [
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80',
      'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=600&q=80',
      'https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?w=600&q=80',
    ],
  },
  {
    file: 'flipkart_tv.csv',
    category: 'Smart TVs',
    badge: 'Distributor Rate, Warranty',
    images: [
      'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=600&q=80',
      'https://images.unsplash.com/photo-1571415060716-baff5f717c37?w=600&q=80',
    ],
  },
  {
    file: 'flipkart_refrigerator.csv',
    category: 'Refrigerators',
    badge: 'Commercial & Home Bulk',
    images: [
      'https://images.unsplash.com/photo-1584568694244-14fbdf83bd30?w=600&q=80',
      'https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?w=600&q=80',
    ],
  },
  {
    file: 'flipkart_washing_machine.csv',
    category: 'Washing Machines',
    badge: 'Wholesale Lot, Direct Import',
    images: [
      'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=600&q=80',
      'https://images.unsplash.com/photo-1610557892470-55d9e80c0bce?w=600&q=80',
    ],
  },
];

// Simple CSV line parser handling quoted fields
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function seedProducts() {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tradehub';
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    // Find or create a verified wholesaler account
    let wholesaler = await User.findOne({ role: 'wholesaler' });
    if (!wholesaler) {
      wholesaler = await User.create({
        mobileNumber: '+923001234567',
        role: 'wholesaler',
        shopName: 'Al-Madina Electronics & Wholesale Hub',
        ntnCnic: '42101-1234567-1',
        shopAddress: 'Hall Road / Saddar Wholesale Market, Lahore',
        isVerified: true,
        isProAccount: true,
      });
      console.log('Created default Wholesaler:', wholesaler.shopName);
    }

    // Track existing titles so re-running never creates duplicate listings
    const existingDocs = await Product.find({}, { title: 1 }).lean();
    const existingTitles = new Set(existingDocs.map((doc) => doc.title));
    console.log(`Existing products in database: ${existingTitles.size}`);

    const productsToInsert = [];

    for (const item of CATEGORIES) {
      const filePath = path.join(AI_SERVICE_DIR, item.file);
      if (!fs.existsSync(filePath)) {
        console.log(`Skipping missing file: ${item.file}`);
        continue;
      }

      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) continue;

      const headers = parseCSVLine(lines[0]);
      const nameIdx = headers.findIndex((h) => h.toLowerCase() === 'name');
      const brandIdx = headers.findIndex((h) => h.toLowerCase() === 'brand');
      const priceIdx = headers.findIndex((h) => h.toLowerCase().includes('selling price'));
      const detailsIdx = headers.findIndex((h) => h.toLowerCase() === 'details');

      let categoryTotal = 0;
      let newlyPrepared = 0;

      for (let i = 1; i < lines.length && categoryTotal < TARGET_PER_CATEGORY; i++) {
        const cols = parseCSVLine(lines[i]);
        const rawName = cols[nameIdx] || '';
        const brand = cols[brandIdx] || '';
        const rawPrice = parseFloat((cols[priceIdx] || '0').replace(/[^0-9.]/g, ''));
        let details = cols[detailsIdx] || '';

        if (!rawName || isNaN(rawPrice) || rawPrice <= 0) continue;

        const title = rawName.length > 85 ? rawName.substring(0, 82) + '...' : rawName;
        categoryTotal++;

        // Skip if already in MongoDB from the earlier 60-item seed
        if (existingTitles.has(title)) continue;
        existingTitles.add(title);

        details = details
          .replace(/[\[\]']/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        const pkrPrice = Math.round((rawPrice * 3.1) / 100) * 100;
        const imgUrl = item.images[categoryTotal % item.images.length];

        productsToInsert.push({
          seller: wholesaler._id,
          title,
          description: `Brand: ${brand} | Wholesale Bulk Lot. Specs: ${details}`,
          originalPrice: pkrPrice,
          category: item.category,
          badge: item.badge,
          imageUrl: imgUrl,
          status: 'active',
        });
        newlyPrepared++;
      }
      console.log(`Prepared ${newlyPrepared} new products from ${item.file}`);
    }

    if (productsToInsert.length > 0) {
      await Product.insertMany(productsToInsert);
    }

    const totalInDb = await Product.countDocuments();
    console.log(`\nSUCCESS! Added ${productsToInsert.length} new products. Total products in MongoDB: ${totalInDb}`);

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

seedProducts();