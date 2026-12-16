const express = require('express');
const ctrl = require('../../controllers/appVideoController');

// "How to use the app" videos (Admin → User App Edits → App Videos)
const router = express.Router();

router.get('/', ctrl.adminList);
router.post('/', ctrl.adminCreate);
router.post('/upload-signature', ctrl.adminUploadSignature); // before '/:id'
router.put('/:id', ctrl.adminUpdate);
router.delete('/:id', ctrl.adminDelete);

module.exports = router;
