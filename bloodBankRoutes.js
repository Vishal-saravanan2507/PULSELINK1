const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const {
  getBloodBanks,
  getBloodBank,
  createBloodBank,
  updateBloodBank,
  deleteBloodBank
} = require('../controllers/bloodBankController');

router.get('/', getBloodBanks);
router.get('/:id', getBloodBank);
// NOTE: adminAuth removed for local/demo workflow — no login flow is wired up
// in the frontend yet, matching the same simplification already applied to
// the recommendation routes (generate/approve/reject).
router.post('/', createBloodBank);
router.put('/:id', updateBloodBank);
router.delete('/:id', deleteBloodBank);

module.exports = router;
