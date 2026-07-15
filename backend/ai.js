const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Clean filename helper
function sanitizeFileName(name) {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/__+/g, '_');
}

// Format Date to DD-MM-YYYY
function getFormattedDate(date = new Date()) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

// Generate fallback pitch locally if AI fails or key is missing
function generateFallbackPitch(lead) {
  const gaps = [];
  if (!lead.website) {
    gaps.push("Missing business website");
  }
  if (lead.reviewsAverage && lead.reviewsAverage < 4.3) {
    gaps.push(`Low reputation rating (${lead.reviewsAverage}/5)`);
  }
  if (lead.ratingsCount && lead.ratingsCount < 15) {
    gaps.push(`Low review volume (${lead.ratingsCount} reviews)`);
  }
  if (!lead.facebook && !lead.instagram && !lead.linkedin) {
    gaps.push("Missing or inactive social media footprint");
  }

  if (gaps.length === 0) {
    gaps.push("Stagnant digital presence");
  }

  const gapText = gaps.join(" and ");
  const pitch = `Hi ${lead.name} team,\n\nI was looking at your Google Business Profile in ${lead.location || 'your area'} and noticed a major growth opportunity. Specifically: ${gapText}.\n\nWith just a few simple adjustments, we can help you turn this around and drive more direct bookings. Let me know if you have 5 minutes for a quick chat this week to show you how.\n\nBest,\nLead Engine`;

  return {
    hasGaps: true,
    identifiedGaps: gaps,
    coldPitch: pitch
  };
}

// Process a single lead using OpenRouter AI
async function triageLeadWithAI(lead) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL || 'google/gemma-2-9b-it:free';

  if (!apiKey) {
    console.log(`[AI Triage] OpenRouter API Key missing. Using fallback generator for "${lead.name}".`);
    return generateFallbackPitch(lead);
  }

  const prompt = `
You are an expert AI Triage Engine for Lead Generation. Analyze the following business details and identify severe digital market gaps (e.g. low reviews, lack of website, missing socials, or poor rating average).

Business Info:
- Name: "${lead.name}"
- Website: "${lead.website || 'None'}"
- Ratings Count: ${lead.ratingsCount || 0}
- Review Average: ${lead.reviewsAverage || 0}
- Phone: "${lead.phone || 'None'}"
- Email: "${lead.email || 'None'}"
- Facebook: "${lead.facebook || 'None'}"
- Instagram: "${lead.instagram || 'None'}"
- LinkedIn: "${lead.linkedin || 'None'}"
- Location: "${lead.location || 'None'}"

TASK:
1. Determine if this business has any severe digital market gaps or weaknesses (e.g., rating under 4.3, under 20 reviews, missing website, or missing social channels).
2. If there are NO weaknesses/gaps (the business has a perfect score, great website, and active socials), set "hasGaps" to false.
3. If there are weaknesses/gaps, set "hasGaps" to true, list them in "identifiedGaps", and write a personalized, punchy cold outbound email/pitch.
   - Tone for pitch: conversational, value-driven, completely devoid of corporate buzzwords or generic filler, directly addressing their specific gaps with a clear call to action.

You MUST respond strictly in the following JSON format:
{
  "hasGaps": true,
  "identifiedGaps": ["Reason 1", "Reason 2"],
  "coldPitch": "A hyper-personalized outbound message targeting their specific gaps..."
}
`;

  try {
    const response = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
      model: model,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' }
    }, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Gap Hunter'
      },
      timeout: 15000
    });

    const content = response.data.choices[0].message.content.trim();
    let result;
    try {
      result = JSON.parse(content);
    } catch (parseErr) {
      // Robust syntax correction fallback
      console.warn("[AI Triage] Failed to parse JSON response. Attempting regex extract...");
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        result = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("Invalid JSON structure in AI response");
      }
    }

    if (result && typeof result.hasGaps === 'boolean') {
      return result;
    }
    return generateFallbackPitch(lead);

  } catch (err) {
    console.error(`[AI Triage] API Error for "${lead.name}":`, err.message);
    return generateFallbackPitch(lead);
  }
}

// Main logic for AI Triage and File writing
async function runTriageAndGenerateFiles(leads, updateStatus = () => {}) {
  updateStatus(`Starting AI Triage on ${leads.length} leads in a one-by-one loop...`);
  
  const baseFolder = path.join(__dirname, '..', 'JsonData');
  if (!fs.existsSync(baseFolder)) {
    fs.mkdirSync(baseFolder, { recursive: true });
  }

  const dateStr = getFormattedDate();
  const pitchFolder = path.join(baseFolder, `Pitches-${dateStr}`);
  if (!fs.existsSync(pitchFolder)) {
    fs.mkdirSync(pitchFolder, { recursive: true });
  }

  const jsonFilePath = path.join(baseFolder, `${dateStr}.json`);
  const purifiedLeads = [];

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    updateStatus(`[AI Loop ${i + 1}/${leads.length}] Triaging "${lead.name}"...`);

    // Run AI triaging one by one in a loop
    const aiResult = await triageLeadWithAI(lead);

    if (aiResult.hasGaps) {
      const purifiedLead = {
        name: lead.name,
        location: lead.location || '',
        website: lead.website || '',
        gmbLink: lead.gmbLink || '',
        ratingsCount: lead.ratingsCount || 0,
        reviewsAverage: lead.reviewsAverage || 0,
        phone: lead.phone || '',
        email: lead.email || '',
        facebook: lead.facebook || '',
        instagram: lead.instagram || '',
        tiktok: lead.tiktok || '',
        linkedin: lead.linkedin || '',
        identifiedGaps: aiResult.identifiedGaps || []
      };

      purifiedLeads.push(purifiedLead);

      // Generate Pitch File
      const safeBizName = sanitizeFileName(lead.name);
      const pitchFilePath = path.join(pitchFolder, `${safeBizName}.txt`);
      
      const pitchContent = `============================================================
BUSINESS NAME: ${lead.name}
DATE IDENTIFIED: ${dateStr.replace(/-/g, '/')}
EMAIL: ${lead.email || 'N/A'}
FACEBOOK LINK: ${lead.facebook || 'N/A'}
INSTAGRAM LINK: ${lead.instagram || 'N/A'}
LINKEDIN LINK: ${lead.linkedin || 'N/A'}
------------------------------------------------------------
COLD MESSAGE PITCH:
${aiResult.coldPitch}
============================================================`;

      fs.writeFileSync(pitchFilePath, pitchContent, 'utf8');
    }
  }

  updateStatus(`Saving results to Daily JSON File: ${dateStr}.json...`);

  // Merging logic for the daily JSON aggregation
  let existingLeads = [];
  if (fs.existsSync(jsonFilePath)) {
    try {
      const content = fs.readFileSync(jsonFilePath, 'utf8');
      if (content.trim()) {
        existingLeads = JSON.parse(content);
        if (!Array.isArray(existingLeads)) {
          existingLeads = [];
        }
      }
    } catch (readErr) {
      console.error("[AI Triage] Error reading existing daily JSON, will overwrite:", readErr);
    }
  }

  // Filter out duplicates (based on name or GMB link)
  const mergedLeads = [...existingLeads];
  purifiedLeads.forEach(newLead => {
    const isDup = mergedLeads.some(el => el.gmbLink === newLead.gmbLink || el.name === newLead.name);
    if (!isDup) {
      mergedLeads.push(newLead);
    }
  });

  fs.writeFileSync(jsonFilePath, JSON.stringify(mergedLeads, null, 2), 'utf8');

  updateStatus(`AI Triage completed. Saved ${purifiedLeads.length} "Severe Gap" leads in this run.`);
  return purifiedLeads;
}

module.exports = { runTriageAndGenerateFiles };
