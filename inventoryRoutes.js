const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const {
  getInventory,
  getInventoryItem,
  createInventory,
  updateInventory,
  deleteInventory
} = require('../controllers/inventoryController');

router.get('/', getInventory);
router.get('/:id', getInventoryItem);
// NOTE: adminAuth removed for local/demo workflow — no login flow is wired up
// in the frontend yet, matching the same simplification already applied to
// the recommendation routes (generate/approve/reject).
router.post('/', createInventory);
router.put('/:id', updateInventory);
router.delete('/:id', deleteInventory);

module.exports = router;
