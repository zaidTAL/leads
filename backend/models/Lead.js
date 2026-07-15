const mongoose = require('mongoose');

const LeadSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  location: {
    type: String,
    default: '',
  },
  website: {
    type: String,
    default: '',
  },
  gmbLink: {
    type: String,
    default: '',
  },
  ratingsCount: {
    type: Number,
    default: 0,
  },
  reviewsAverage: {
    type: Number,
    default: 0,
  },
  phone: {
    type: String,
    default: '',
  },
  email: {
    type: String,
    default: '',
  },
  facebook: {
    type: String,
    default: '',
  },
  instagram: {
    type: String,
    default: '',
  },
  tiktok: {
    type: String,
    default: '',
  },
  linkedin: {
    type: String,
    default: '',
  },
  identifiedGaps: {
    type: [String],
    default: [],
  },
  hasGaps: {
    type: Boolean,
    default: false,
  },
  source: {
    type: String,
    default: 'google_maps',
  },
  searchQuery: {
    type: String,
    default: '',
  },
  niche: {
    type: String,
    default: '',
  },
  city: {
    type: String,
    default: '',
  },
  country: {
    type: String,
    default: '',
  },
  scrapedAt: {
    type: Date,
    default: Date.now,
  }
});

module.exports = mongoose.model('Lead', LeadSchema);
