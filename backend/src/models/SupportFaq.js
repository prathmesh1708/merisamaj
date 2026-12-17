const mongoose = require('mongoose');

/**
 * "Frequently asked questions" under Help & Support: one document per desk (key 'app'
 * or 'matrimonial') with its questions in the order members see them. Edited on the
 * admin Help & Support pages.
 */
const supportFaqSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    items: [{
      _id: false,
      question: { type: String, required: true, trim: true, maxlength: 200 },
      answer: { type: String, required: true, trim: true, maxlength: 1500 }
    }],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

module.exports = mongoose.model('SupportFaq', supportFaqSchema);
