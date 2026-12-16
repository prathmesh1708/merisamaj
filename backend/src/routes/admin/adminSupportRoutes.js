const express = require('express');
const ctrl = require('../../controllers/supportController');

// Admin → Help & Support
const router = express.Router();

router.get('/', ctrl.adminList);
router.get('/count', ctrl.adminCount);
router.get('/contact', ctrl.adminGetContact);
router.put('/contact', ctrl.adminSaveContact);
router.put('/requests/:id', ctrl.adminUpdate);

module.exports = router;
