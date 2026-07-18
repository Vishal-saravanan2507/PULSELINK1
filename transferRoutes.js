const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const {
  getTransfers,
  getTransfer
} = require('../controllers/transferController');

router.get('/', getTransfers);
router.get('/:id', getTransfer);

module.exports = router;
