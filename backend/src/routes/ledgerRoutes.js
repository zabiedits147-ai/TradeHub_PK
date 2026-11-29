const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getMyLedger,
  createLedgerEntry,
  sendReminder,
  settleLedgerEntry,
} = require('../controllers/ledgerController');

router.get('/', protect, getMyLedger);
router.post('/', protect, createLedgerEntry);
router.put('/:id/remind', protect, sendReminder);
router.put('/:id/settle', protect, settleLedgerEntry);

module.exports = router;