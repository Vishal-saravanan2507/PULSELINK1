const express = require('express');
const router = express.Router();
const { auth, adminAuth } = require('../middleware/auth');
const {
  getRecommendations,
  getRecommendation,
  createRecommendation,
  generateRecommendationsHandler,
  approveRecommendation,
  rejectRecommendation,
} = require('../controllers/recommendationController');

router.get('/', getRecommendations);
router.get('/:id', getRecommendation);
router.post('/', adminAuth, createRecommendation);
router.post('/generate', generateRecommendationsHandler);
router.post('/:id/approve', approveRecommendation);
router.post('/:id/reject', rejectRecommendation);

module.exports = router;
