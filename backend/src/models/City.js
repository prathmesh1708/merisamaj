const mongoose = require('mongoose');

const citySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    state: {
      type: String,
      default: 'Madhya Pradesh',
      trim: true,
    },
    // District the city / village belongs to (empty on cities added before 2026-12-07)
    district: {
      type: String,
      default: '',
      trim: true,
    },
    country: {
      type: String,
      default: 'India',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }
  },
  {
    timestamps: true,
  }
);

// Auto-generate slug from name (+ district) and state before saving to ensure uniqueness across states
citySchema.pre('validate', function (next) {
  if (!this.slug && this.name) {
    // Villages with the same name exist in many districts, so the district is part of it
    const baseStr = this.district ? `${this.name}-${this.district}-${this.state || ''}` : `${this.name}-${this.state || ''}`;
    this.slug = baseStr
      .toLowerCase()
      .replace(/\s+/g, '-')          
      .replace(/[^\w-]+/g, '')       
      .replace(/--+/g, '-')          
      .trim();
  }
  next();
});

const City = mongoose.model('City', citySchema);

module.exports = City;
