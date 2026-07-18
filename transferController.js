const Transfer = require('../models/Transfer');

const getTransfers = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    
    const transfers = await Transfer.find(filter)
      .populate('sourceBloodBank', 'name city')
      .populate('destinationBloodBank', 'name city')
      .populate('recommendationId', 'priority confidence')
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });
    
    res.json({ success: true, data: transfers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getTransfer = async (req, res) => {
  try {
    const transfer = await Transfer.findById(req.params.id)
      .populate('sourceBloodBank', 'name city address')
      .populate('destinationBloodBank', 'name city address')
      .populate('recommendationId')
      .populate('approvedBy', 'name email');
    
    if (!transfer) {
      return res.status(404).json({ success: false, message: 'Transfer not found' });
    }
    res.json({ success: true, data: transfer });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getTransfers,
  getTransfer
};
