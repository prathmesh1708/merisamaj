const express = require('express');
const ctrl = require('../../controllers/supportController');

/** Help & Support routes of one desk: 'app' (user profile) or 'matrimonial' */
module.exports = (source) => {
  const router = express.Router();
  router.use((req, res, next) => { req.supportSource = source; next(); });

  router.get('/', ctrl.adminList);
  router.get('/count', ctrl.adminCount);
  router.get('/contact', ctrl.adminGetContact);
  router.put('/contact', ctrl.adminSaveContact);
  router.get('/faqs', ctrl.adminGetFaqs);
  router.put('/faqs', ctrl.adminSaveFaqs);
  router.put('/requests/:id', ctrl.adminUpdate);

  return router;
};
