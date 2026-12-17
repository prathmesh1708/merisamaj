const mongoose = require('mongoose');

/**
 * The contact details members see in Help & Support: key 'main' for the app's Settings,
 * key 'matrimonial' for Matrimonial. Each is set on its own admin Help & Support page. An empty field is simply not shown to members.
 */
const supportContactSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    phone: { type: String, default: '', trim: true },
    whatsapp: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    hours: { type: String, default: '', trim: true, maxlength: 80 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
);

module.exports = mongoose.model('SupportContact', supportContactSchema);
