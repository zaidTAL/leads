require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const { scrapeLeads } = require('./scraper');
const { runTriageAndGenerateFiles } = require('./ai');
const Lead = require('./models/Lead');
const ScrapeLog = require('./models/ScrapeLog');

const app = express();
const PORT = process.env.PORT || 5000;

// Connect to MongoDB
connectDB();

// 1. Helmet configuration
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "http://localhost:5000", "http://127.0.0.1:5000"]
    }
  }
}));

// Enable CORS
app.use(cors({
  origin: '*', // Allow all for convenience, but can be restricted
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// 3. Database Sanitization
app.use(mongoSanitize());

// 2. XSS Prevention custom middleware
function sanitizeHtml(val) {
  if (typeof val === 'string') {
    return val
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#x27;")
      .replace(/\//g, "&#x2F;");
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeHtml);
  }
  if (val !== null && typeof val === 'object') {
    const sanitized = {};
    for (const key in val) {
      sanitized[key] = sanitizeHtml(val[key]);
    }
    return sanitized;
  }
  return val;
}

app.use((req, res, next) => {
  if (req.body) req.body = sanitizeHtml(req.body);
  if (req.query) req.query = sanitizeHtml(req.query);
  if (req.params) req.params = sanitizeHtml(req.params);
  next();
});

// 4. Rate Limiting for Scraping endpoint (5 hits per hour per IP)
const scrapeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: {
    success: false,
    message: "Too many scraping requests. Maximum 5 requests per hour allowed per IP address."
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Keep track of active SSE connections
const activeClients = {};

// SSE status endpoint for real-time progress
app.get('/api/v1/scrape/status/:logId', (req, res) => {
  const { logId } = req.params;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  activeClients[logId] = res;

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'info', message: 'SSE Connection Established' })}\n\n`);

  req.on('close', () => {
    delete activeClients[logId];
    console.log(`SSE connection closed for log: ${logId}`);
  });
});

// Helper to broadcast status updates to SSE client
function sendStatusUpdate(logId, type, message, extraData = {}) {
  const client = activeClients[logId];
  if (client) {
    client.write(`data: ${JSON.stringify({ type, message, ...extraData })}\n\n`);
  }
  // Also push log to DB ScrapeLog
  ScrapeLog.findById(logId).then(logDoc => {
    if (logDoc) {
      logDoc.logs.push(`[${new Date().toLocaleTimeString()}] ${message}`);
      logDoc.save().catch(err => console.error("Error saving log update:", err));
    }
  });
}

// POST endpoint to trigger scraping
app.post('/api/v1/scrape', scrapeLimiter, async (req, res) => {
  const { source, niche, country, state, city, area } = req.body;
  const activeSource = source || 'google_maps';

  if (!niche || !country || !city) {
    return res.status(400).json({ success: false, message: 'Niche, Country, and City are required fields.' });
  }

  // Construct target location query details
  let locationDetail = city;
  if (area) locationDetail = `${area}, ${city}`;
  if (state && state !== city) locationDetail = `${locationDetail}, ${state}`;
  locationDetail = `${locationDetail}, ${country}`;

  const query = `${niche} in ${locationDetail}`;

  try {
    // Create log entry in DB
    const logDoc = new ScrapeLog({
      searchQuery: query,
      niche,
      location: locationDetail,
      source: activeSource,
      status: 'pending'
    });
    await logDoc.save();

    const logId = logDoc._id.toString();

    // Trigger scraping asynchronously in the background
    // We respond to the client immediately with the logId, so the request doesn't timeout!
    res.status(202).json({
      success: true,
      message: 'Scraping started. Listen to SSE status endpoint for updates.',
      logId
    });

    // Run background scraper routine
    runBackgroundScraper(logId, activeSource, niche, locationDetail, query);

  } catch (err) {
    console.error("Error initiating scrape:", err);
    res.status(500).json({ success: false, message: 'Server error while starting scrape.' });
  }
});

// Background worker wrapper
async function runBackgroundScraper(logId, source, niche, location, query) {
  try {
    const logDoc = await ScrapeLog.findById(logId);
    if (!logDoc) return;

    logDoc.status = 'scraping';
    await logDoc.save();

    sendStatusUpdate(logId, 'info', `Starting ${source} search query: "${query}"`);

    // 1. Unified Scrape Routine
    const scrapeResult = await scrapeLeads(source, niche, location, (msg) => {
      sendStatusUpdate(logId, 'scraping', msg);
    });

    logDoc.rawLeadsCount = scrapeResult.rawCount;
    logDoc.filteredLeadsCount = scrapeResult.filteredLeads.length;
    logDoc.status = 'triage';
    await logDoc.save();

    sendStatusUpdate(logId, 'info', `Scraping finished. Starting AI Triage on ${scrapeResult.filteredLeads.length} leads.`);

    // 2. AI Vetting & Pitch Generation Loop (one-by-one)
    const purifiedLeads = await runTriageAndGenerateFiles(scrapeResult.filteredLeads, (msg) => {
      sendStatusUpdate(logId, 'triage', msg);
    });

    // 3. Save leads to MongoDB
    sendStatusUpdate(logId, 'info', `Saving ${purifiedLeads.length} leads with verified gaps to database.`);
    
    for (const lead of purifiedLeads) {
      await Lead.findOneAndUpdate(
        { gmbLink: lead.gmbLink },
        {
          ...lead,
          niche,
          city: location.split(',')[0].trim(),
          country: location.split(',').pop().trim(),
          source: source,
          hasGaps: true
        },
        { upsert: true, new: true }
      );
    }

    logDoc.purifiedLeadsCount = purifiedLeads.length;
    logDoc.status = 'completed';
    await logDoc.save();

    sendStatusUpdate(logId, 'completed', 'Lead generation process successfully completed.', {
      leads: purifiedLeads
    });

  } catch (err) {
    console.error(`Error processing scrape log ${logId}:`, err);
    await ScrapeLog.findByIdAndUpdate(logId, {
      status: 'failed',
      error: err.message
    });
    sendStatusUpdate(logId, 'failed', `Error: ${err.message}`);
  } finally {
    // Make sure we close SSE connection cleanly if client hasn't
    setTimeout(() => {
      const client = activeClients[logId];
      if (client) {
        client.end();
        delete activeClients[logId];
      }
    }, 10000);
  }
}

// GET all leads
app.get('/api/v1/leads', async (req, res) => {
  try {
    const leads = await Lead.find().sort({ scrapedAt: -1 });
    res.json({ success: true, count: leads.length, leads });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error retrieving leads.' });
  }
});

// GET logs
app.get('/api/v1/logs', async (req, res) => {
  try {
    const logs = await ScrapeLog.find().sort({ createdAt: -1 }).limit(10);
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error retrieving logs.' });
  }
});

// GET statistics
app.get('/api/v1/dashboard/stats', async (req, res) => {
  try {
    const totalLeads = await Lead.countDocuments();
    const hasWebsiteCount = await Lead.countDocuments({ website: { $ne: '' } });
    const noWebsiteCount = totalLeads - hasWebsiteCount;

    // Get count of common identified gaps
    const leads = await Lead.find({}, 'identifiedGaps');
    const gapCounts = {};
    leads.forEach(l => {
      l.identifiedGaps.forEach(g => {
        gapCounts[g] = (gapCounts[g] || 0) + 1;
      });
    });

    res.json({
      success: true,
      stats: {
        totalLeads,
        noWebsiteCount,
        hasWebsiteCount,
        gapCounts
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error retrieving stats.' });
  }
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
