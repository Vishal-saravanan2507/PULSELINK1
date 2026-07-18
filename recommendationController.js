const Recommendation = require('../models/Recommendation');
const Inventory = require('../models/Inventory');
const Transfer = require('../models/Transfer');
const User = require('../models/User');
const BloodBank = require('../models/BloodBank');
const { generateRecommendations } = require('../services/recommendationService');

const getRecommendations = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    
    const recommendations = await Recommendation.find(filter)
      .populate('sourceBloodBank', 'name city')
      .populate('destinationBloodBank', 'name city')
      .sort({ createdAt: -1 });
    
    res.json({ success: true, data: recommendations });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getRecommendation = async (req, res) => {
  try {
    const recommendation = await Recommendation.findById(req.params.id)
      .populate('sourceBloodBank', 'name city address latitude longitude')
      .populate('destinationBloodBank', 'name city address latitude longitude');
    
    if (!recommendation) {
      return res.status(404).json({ success: false, message: 'Recommendation not found' });
    }
    res.json({ success: true, data: recommendation });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const createRecommendation = async (req, res) => {
  try {
    const { sourceBloodBank, destinationBloodBank } = req.body;
    if (sourceBloodBank || destinationBloodBank) {
      const idsToCheck = [sourceBloodBank, destinationBloodBank].filter(Boolean);
      const foundCount = await BloodBank.countDocuments({ _id: { $in: idsToCheck } });
      if (foundCount !== idsToCheck.length) {
        return res.status(400).json({ success: false, message: 'sourceBloodBank/destinationBloodBank must reference existing blood banks' });
      }
    }
    const recommendation = await Recommendation.create(req.body);
    await recommendation.populate('sourceBloodBank', 'name city');
    await recommendation.populate('destinationBloodBank', 'name city');
    res.status(201).json({ success: true, data: recommendation });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

const generateRecommendationsHandler = async (req, res) => {
  try {
    const recommendations = await generateRecommendations();
    res.json({ success: true, data: recommendations });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const rejectRecommendation = async (req, res) => {
  try {
    const recommendation = await Recommendation.findById(req.params.id);
    if (!recommendation) {
      return res.status(404).json({ success: false, message: 'Recommendation not found' });
    }

    if (recommendation.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Recommendation is not pending' });
    }

    recommendation.status = 'rejected';
    await recommendation.save();

    res.json({ success: true, data: recommendation });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// NOTE: Approval is done via a manual two-phase rollback instead of a native
// Mongo transaction. `session.startTransaction()` requires MongoDB to be running
// as a replica set / mongos, which a plain local `mongodb://localhost:27017/...`
// instance is not. Using transactions there throws:
//   "Transaction numbers are only allowed on a replica set member or mongos"
// on every single approval. The manual approach below works on any MongoDB setup:
//   1. Atomically decrement the source inventory ONLY if enough units are still
//      available (a conditional update, so two simultaneous approvals can't both
//      pass the check and push units negative).
//   2. Create the Transfer record and flip the recommendation to 'approved'.
//   3. If step 2 fails for any reason, compensate by crediting the units back
//      to the source inventory so no stock is silently lost.
const approveRecommendation = async (req, res) => {
  try {
    const recommendation = await Recommendation.findById(req.params.id);

    if (!recommendation) {
      return res.status(404).json({ success: false, message: 'Recommendation not found' });
    }

    if (recommendation.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Recommendation is not pending' });
    }

    // Step 1: atomic conditional decrement — only succeeds if enough units
    // are still available at the moment of the update.
    const sourceInventory = await Inventory.findOneAndUpdate(
      {
        bloodBank: recommendation.sourceBloodBank,
        bloodGroup: recommendation.bloodGroup,
        component: recommendation.component,
        status: 'available',
        expiryDate: { $gte: new Date() },
        units: { $gte: recommendation.units }
      },
      { $inc: { units: -recommendation.units } },
      { new: true }
    );

    if (!sourceInventory) {
      return res.status(400).json({ success: false, message: 'Insufficient inventory at source' });
    }

    if (sourceInventory.units === 0) {
      sourceInventory.status = 'transferred';
      await sourceInventory.save();
    }

    try {
      const estimatedArrivalTime = new Date(Date.now() + recommendation.estimatedTransferTime * 60 * 1000);

      let adminUserId = req.user ? req.user._id : null;
      if (!adminUserId) {
        const adminUser = await User.findOne({ role: 'admin' }).select('_id').lean();
        adminUserId = adminUser ? adminUser._id : undefined;
      }

      const transfer = await Transfer.create({
        recommendationId: recommendation._id,
        sourceBloodBank: recommendation.sourceBloodBank,
        destinationBloodBank: recommendation.destinationBloodBank,
        bloodGroup: recommendation.bloodGroup,
        component: recommendation.component,
        units: recommendation.units,
        status: 'initiated',
        estimatedArrivalTime,
        approvedBy: adminUserId
      });

      recommendation.status = 'approved';
      await recommendation.save();

      await recommendation.populate('sourceBloodBank', 'name city');
      await recommendation.populate('destinationBloodBank', 'name city');

      res.json({ success: true, data: recommendation, transfer });
    } catch (error) {
      // Step 3: compensate — credit the units back since the transfer/record
      // step failed after we already decremented the source.
      await Inventory.findByIdAndUpdate(sourceInventory._id, {
        $inc: { units: recommendation.units },
        status: 'available'
      });
      throw error;
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getRecommendations,
  getRecommendation,
  createRecommendation,
  generateRecommendationsHandler,
  approveRecommendation,
  rejectRecommendation,
};
