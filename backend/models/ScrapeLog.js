const mongoose = require('mongoose');

const ScrapeLogSchema = new mongoose.Schema({
  searchQuery: {
    type: String,
    required: true,
  },
  niche: {
    type: String,
    required: true,
  },
  location: {
    type: String,
    required: true,
  },
  source: {
    type: String,
    default: 'google_maps',
  },
  status: {
    type: String,
    enum: ['pending', 'scraping', 'triage', 'completed', 'failed'],
    default: 'pending',
  },
  rawLeadsCount: {
    type: Number,
    default: 0,
  },
  filteredLeadsCount: {
    type: Number,
    default: 0,
  },
  purifiedLeadsCount: {
    type: Number,
    default: 0,
  },
  logs: {
    type: [String],
    default: [],
  },
  error: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  }
});

module.exports = mongoose.model('ScrapeLog', ScrapeLogSchema);
