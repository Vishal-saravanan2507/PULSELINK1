require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const BloodBank = require('../models/BloodBank');
const Hospital = require('../models/Hospital');
const Inventory = require('../models/Inventory');
const Recommendation = require('../models/Recommendation');
const Transfer = require('../models/Transfer');
const connectDB = require('./db');
const { generateRecommendations } = require('../services/recommendationService');

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const components = ['Whole Blood', 'Red Blood Cells', 'Platelets', 'Plasma'];

// ---------------------------------------------------------------------------
// Historical transfer backfill.
//
// The live pre-approval block above only ever creates records dated "now",
// so every seeded transfer landed on a single day. Anything that charts
// transfers over time (analyticsController groups Transfer by day, and any
// future demand-forecasting feature needs a real time series to learn from)
// showed either one big spike or a flat line — not a trend. This backfills
// a spread of backdated, internally-consistent Transfer + Recommendation
// pairs across the past ~90 days with a realistic mix of outcomes, without
// touching current live inventory (they're historical, so they don't
// decrement anything that's still "available" today).
// ---------------------------------------------------------------------------
const HISTORICAL_DAYS = 90;
const HISTORICAL_TRANSFERS_TARGET = 60;
const TRANSFER_STATUS_WEIGHTS = [
  { status: 'completed', weight: 0.7 },
  { status: 'in_transit', weight: 0.15 },
  { status: 'cancelled', weight: 0.15 },
];

function pickWeighted(buckets) {
  const r = Math.random();
  let acc = 0;
  for (const b of buckets) {
    acc += b.weight;
    if (r <= acc) return b;
  }
  return buckets[buckets.length - 1];
}

async function seedHistoricalTransfers(bloodBanks, admin) {
  const docs = [];
  for (let i = 0; i < HISTORICAL_TRANSFERS_TARGET; i++) {
    const daysAgo = Math.floor(Math.random() * HISTORICAL_DAYS) + 1; // 1..90 days back, never "today"
    const createdAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

    let source = bloodBanks[Math.floor(Math.random() * bloodBanks.length)];
    let destination = bloodBanks[Math.floor(Math.random() * bloodBanks.length)];
    if (source._id.equals(destination._id)) {
      destination = bloodBanks[(bloodBanks.indexOf(source) + 1) % bloodBanks.length];
    }

    const bloodGroup = bloodGroups[Math.floor(Math.random() * bloodGroups.length)];
    const component = components[Math.floor(Math.random() * components.length)];
    const units = Math.floor(Math.random() * 8) + 2;
    const distance = Math.round(5 + Math.random() * 60);
    const estimatedTransferTime = Math.round(30 + distance * 1.5); // minutes, roughly distance-scaled
    const expiryHoursRemaining = Math.round(4 + Math.random() * 44);
    const expiryScore = Math.round(100 - (expiryHoursRemaining / 48) * 100);
    const deficitScore = Math.round(40 + Math.random() * 60);
    const distanceScore = Math.round(Math.max(0, 100 - distance));
    const confidence = Math.round((expiryScore + deficitScore + distanceScore) / 3);
    const priority = confidence >= 80 ? 'critical' : confidence >= 60 ? 'high' : confidence >= 40 ? 'medium' : 'low';

    const recommendation = await Recommendation.create([{
      sourceBloodBank: source._id,
      destinationBloodBank: destination._id,
      bloodGroup,
      deficitBloodGroup: bloodGroup,
      matchType: 'exact',
      component,
      units,
      distance,
      priority,
      confidence,
      expiryScore,
      deficitScore,
      distanceScore,
      estimatedTransferTime,
      expiryHoursRemaining,
      aiReason: `Historical match: ${component} (${bloodGroup}) surplus at source redirected to a deficit destination.`,
      status: 'approved',
      createdAt,
      updatedAt: createdAt,
    }], { timestamps: false });

    const { status } = pickWeighted(TRANSFER_STATUS_WEIGHTS);
    const estimatedArrivalTime = new Date(createdAt.getTime() + estimatedTransferTime * 60 * 1000);

    docs.push({
      recommendationId: recommendation[0]._id,
      sourceBloodBank: source._id,
      destinationBloodBank: destination._id,
      bloodGroup,
      component,
      units,
      status,
      estimatedArrivalTime,
      approvedBy: admin._id,
      approvedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    });
  }

  await Transfer.insertMany(docs, { timestamps: false });
  return docs.length;
}

// Reusable seeding routine — used both by the `npm run seed` CLI command and
// automatically by server.js on boot whenever the database is empty (e.g. a
// fresh in-memory database), so the demo always has realistic data without a
// manual step.
const seedDatabase = async () => {
  console.log('Clearing existing data...');
    await User.deleteMany({});
    await BloodBank.deleteMany({});
    await Hospital.deleteMany({});
    await Inventory.deleteMany({});
    await Recommendation.deleteMany({});
    await Transfer.deleteMany({});

    console.log('Seeding Users...');
    const adminPassword = await bcrypt.hash('admin123', 10);
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@pulselink.com',
      password: adminPassword,
      role: 'admin'
    });
    console.log('Admin created: admin@pulselink.com / admin123');

    console.log('Seeding Blood Banks...');
    const bloodBanks = await BloodBank.create([
      {
        name: 'City Central Blood Bank',
        city: 'New York',
        address: '123 Main St, New York, NY',
        latitude: 40.7128,
        longitude: -74.0060,
        contact: '+1-212-555-0101',
        status: 'active'
      },
      {
        name: 'Metro Hospital Blood Center',
        city: 'New York',
        address: '456 Park Ave, New York, NY',
        latitude: 40.7580,
        longitude: -73.9855,
        contact: '+1-212-555-0102',
        status: 'active'
      },
      {
        name: 'Brooklyn Blood Services',
        city: 'Brooklyn',
        address: '789 Atlantic Ave, Brooklyn, NY',
        latitude: 40.6892,
        longitude: -73.9857,
        contact: '+1-718-555-0103',
        status: 'active'
      },
      {
        name: 'Queens Blood Donation Center',
        city: 'Queens',
        address: '321 Queens Blvd, Queens, NY',
        latitude: 40.7282,
        longitude: -73.7949,
        contact: '+1-718-555-0104',
        status: 'active'
      },
      {
        name: 'Bronx Community Blood Bank',
        city: 'Bronx',
        address: '654 Grand Concourse, Bronx, NY',
        latitude: 40.8448,
        longitude: -73.8648,
        contact: '+1-718-555-0105',
        status: 'active'
      }
    ]);

    console.log('Seeding Hospitals...');
    const hospitals = await Hospital.create([
      {
        name: 'Government Medical College',
        city: 'New York',
        address: '100 Medical Center Dr, New York, NY',
        latitude: 40.7300,
        longitude: -73.9950,
        contact: '+1-212-555-0201',
        status: 'active'
      },
      {
        name: 'Apollo Hospital',
        city: 'New York',
        address: '200 Health Ave, New York, NY',
        latitude: 40.7400,
        longitude: -73.9750,
        contact: '+1-212-555-0202',
        status: 'active'
      },
      {
        name: 'Brooklyn General Hospital',
        city: 'Brooklyn',
        address: '300 Hospital Way, Brooklyn, NY',
        latitude: 40.6800,
        longitude: -73.9750,
        contact: '+1-718-555-0203',
        status: 'active'
      },
      {
        name: 'Queens Medical Center',
        city: 'Queens',
        address: '400 Care Blvd, Queens, NY',
        latitude: 40.7200,
        longitude: -73.8200,
        contact: '+1-718-555-0204',
        status: 'active'
      },
      {
        name: 'Bronx Health Institute',
        city: 'Bronx',
        address: '500 Wellness Rd, Bronx, NY',
        latitude: 40.8500,
        longitude: -73.8800,
        contact: '+1-718-555-0205',
        status: 'active'
      }
    ]);

    console.log('Seeding Inventory...');
    // Deliberately mix expiry windows so the recommendation engine (which only
    // looks at inventory expiring within 48 hours, and within 100km of a hospital)
    // has plenty of real, matchable stock to work with — instead of leaving it to
    // chance with a fully random spread, which is why earlier demo runs only ever
    // produced 0-1 usable recommendation.
    const inventoryData = [];
    const expiryBuckets = [
      { weight: 0.35, minHours: 4, maxHours: 46 },   // urgent — feeds the AI engine directly
      { weight: 0.30, minHours: 46, maxHours: 240 }, // a few days out
      { weight: 0.35, minHours: 240, maxHours: 1440 } // healthy, longer-dated stock
    ];
    function pickExpiryHours() {
      const r = Math.random();
      let acc = 0;
      for (const b of expiryBuckets) {
        acc += b.weight;
        if (r <= acc) return b.minHours + Math.random() * (b.maxHours - b.minHours);
      }
      return expiryBuckets[expiryBuckets.length - 1].maxHours;
    }
    for (let i = 0; i < 90; i++) {
      const bloodBank = bloodBanks[Math.floor(Math.random() * bloodBanks.length)];
      const bloodGroup = bloodGroups[Math.floor(Math.random() * bloodGroups.length)];
      const component = components[Math.floor(Math.random() * components.length)];
      const expiryDate = new Date(Date.now() + pickExpiryHours() * 60 * 60 * 1000);

      inventoryData.push({
        bloodBank: bloodBank._id,
        bloodGroup,
        component,
        units: Math.floor(Math.random() * 12) + 3,
        expiryDate,
        status: 'available'
      });
    }
    await Inventory.insertMany(inventoryData);

    console.log('Generating AI recommendations from real inventory...');
    // Use the actual recommendation engine (same logic the "Regenerate AI" button
    // calls) instead of inserting disconnected random rows. This guarantees every
    // seeded recommendation is genuinely approvable — no more "Insufficient
    // inventory at source" errors when clicking Approve during a demo.
    const generatedRecommendations = await generateRecommendations();
    console.log(`   Generated ${generatedRecommendations.length} real recommendations.`);

    console.log('Pre-approving a handful of recommendations for transfer history...');
    // Approve a few of the freshly generated recommendations the same way the
    // /approve endpoint does, so the dashboard, analytics, and transfer history
    // all show real, internally consistent activity the moment the app opens —
    // no need to click anything first for the demo to look alive.
    const pendingRecs = await Recommendation.find({ status: 'pending' }).sort({ confidence: -1 });
    const toPreApprove = pendingRecs.slice(0, Math.min(4, pendingRecs.length));
    let preApprovedCount = 0;

    for (const rec of toPreApprove) {
      const sourceInventory = await Inventory.findOneAndUpdate(
        {
          bloodBank: rec.sourceBloodBank,
          bloodGroup: rec.bloodGroup,
          component: rec.component,
          status: 'available',
          expiryDate: { $gte: new Date() },
          units: { $gte: rec.units }
        },
        { $inc: { units: -rec.units } },
        { new: true }
      );

      if (!sourceInventory) continue;

      if (sourceInventory.units === 0) {
        sourceInventory.status = 'transferred';
        await sourceInventory.save();
      }

      const estimatedArrivalTime = new Date(Date.now() + rec.estimatedTransferTime * 60 * 1000);
      await Transfer.create({
        recommendationId: rec._id,
        sourceBloodBank: rec.sourceBloodBank,
        destinationBloodBank: rec.destinationBloodBank,
        bloodGroup: rec.bloodGroup,
        component: rec.component,
        units: rec.units,
        status: 'completed',
        estimatedArrivalTime,
        approvedBy: admin._id
      });

      rec.status = 'approved';
      await rec.save();
      preApprovedCount += 1;
    }

    console.log('Backfilling historical transfer trend (past 90 days)...');
    const historicalCount = await seedHistoricalTransfers(bloodBanks, admin);

    const finalPendingCount = await Recommendation.countDocuments({ status: 'pending' });
    const finalTransferCount = await Transfer.countDocuments();
    const finalInventoryCount = await Inventory.countDocuments();

    console.log('✅ Seed data completed successfully!');
    console.log('📊 Summary:');
    console.log(`   - 1 Admin user (admin@pulselink.com / admin123)`);
    console.log(`   - ${bloodBanks.length} Blood banks`);
    console.log(`   - ${hospitals.length} Hospitals`);
    console.log(`   - ${finalInventoryCount} Inventory records`);
    console.log(`   - ${generatedRecommendations.length} AI recommendations generated (${finalPendingCount} still pending, ready to approve/dismiss)`);
    console.log(`   - ${preApprovedCount} pre-approved to seed transfer history`);
    console.log(`   - ${historicalCount} historical transfers backfilled across the past ${HISTORICAL_DAYS} days`);
    console.log(`   - ${finalTransferCount} Transfers total`);
};

module.exports = { seedDatabase };

// CLI entry point: `npm run seed` runs this file directly, in which case we
// own the DB connection and process lifetime. When imported by server.js for
// auto-seeding, none of this block runs — the caller manages the connection.
if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seedDatabase();
      process.exit(0);
    } catch (error) {
      console.error('❌ Error seeding data:', error);
      process.exit(1);
    }
  })();
}
