const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const {
  getHospitals,
  getHospital,
  createHospital,
  updateHospital,
  deleteHospital
} = require('../controllers/hospitalController');

router.get('/', auth, getHospitals);
router.get('/:id', auth, getHospital);
router.post('/', adminAuth, createHospital);
router.put('/:id', adminAuth, updateHospital);
router.delete('/:id', adminAuth, deleteHospital);

module.exports = router;
