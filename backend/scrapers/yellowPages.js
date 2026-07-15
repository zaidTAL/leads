const axios = require('axios');
const cheerio = require('cheerio');

// Helper to extract contacts from website
async function extractContactsFromWebsite(url) {
  const result = { email: '', facebook: '', instagram: '', linkedin: '', tiktok: '' };
  if (!url || url.includes('yellowpages.com') || url.includes('google.com')) return result;

  let targetUrl = url;
  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = 'http://' + targetUrl;
  }

  try {
    const response = await axios.get(targetUrl, {
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5'
      },
      maxRedirects: 3,
      validateStatus: () => true
    });

    const html = response.data;
    if (typeof html !== 'string') return result;

    const $ = cheerio.load(html);

    $('a').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;

      const cleanHref = href.trim();

      if (cleanHref.startsWith('mailto:')) {
        const email = cleanHref.replace(/^mailto:/i, '').split('?')[0].trim();
        if (email && !result.email) result.email = email;
      }

      if (/facebook\.com|fb\.com/i.test(cleanHref) && !result.facebook) {
        if (!/sharer|share|widgets/i.test(cleanHref)) {
          result.facebook = cleanHref;
        }
      }
      if (/instagram\.com/i.test(cleanHref) && !result.instagram) {
        result.instagram = cleanHref;
      }
      if (/linkedin\.com/i.test(cleanHref) && !result.linkedin) {
        if (!/shareArticle|sharing/i.test(cleanHref)) {
          result.linkedin = cleanHref;
        }
      }
      if (/tiktok\.com/i.test(cleanHref) && !result.tiktok) {
        result.tiktok = cleanHref;
      }
    });

    if (!result.email) {
      const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
      const text = $('body').text();
      const matches = text.match(emailRegex);
      if (matches && matches.length > 0) {
        const validEmails = matches.filter(e => !/\.(png|jpg|jpeg|gif|webp|svg|css|js)$/i.test(e));
        if (validEmails.length > 0) {
          result.email = validEmails[0];
        }
      }
    }
  } catch (err) {
    // Ignore errors for individual website fetch
  }

  return result;
}

// Scrape YellowPages listings using Axios and Cheerio directly (fast, no browser needed!)
async function scrapeYellowPages(niche, location, updateStatus = () => {}) {
  const query = `${niche} in ${location}`;
  updateStatus(`Launching fast YellowPages Axios parser for query: "${query}"...`);

  const rawBusinesses = [];
  const pagesToScrape = 6; // YellowPages lists 30 results per page, so 6 pages = 180+ potential results

  try {
    for (let p = 1; p <= pagesToScrape; p++) {
      const searchUrl = `https://www.yellowpages.com/search?search_terms=${encodeURIComponent(niche)}&geo_location_terms=${encodeURIComponent(location)}&page=${p}`;
      updateStatus(`Fetching YellowPages Page ${p}/${pagesToScrape}...`);

      const response = await axios.get(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
        },
        timeout: 20000,
        validateStatus: () => true
      });

      if (response.status !== 200) {
        updateStatus(`[Warning] Failed to fetch YellowPages Page ${p}: Received Status ${response.status}`);
        continue;
      }

      const html = response.data;
      if (typeof html !== 'string') continue;

      const $ = cheerio.load(html);
      const resultsCountBefore = rawBusinesses.length;

      $('.search-results .result').each((_, el) => {
        // Business Name and Profile link
        const nameLinkEl = $(el).find('a.business-name');
        if (!nameLinkEl.length) return;

        const name = nameLinkEl.text().trim();
        const profileUrl = 'https://www.yellowpages.com' + nameLinkEl.attr('href');

        // Phone
        const phone = $(el).find('.phone').text().trim();

        // Rating
        let rating = 0;
        const ratingDiv = $(el).find('.ratings');
        if (ratingDiv.length) {
          const starsClass = ratingDiv.find('.stars').attr('class') || '';
          // Stars class typically like "stars two half", "stars five", etc. Let's map it
          const classes = starsClass.split(' ');
          const numbers = {
            'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
            'half': 0.5
          };
          let score = 0;
          classes.forEach(c => {
            if (numbers[c]) {
              score += numbers[c];
            }
          });
          rating = score;
        }

        // Reviews Count
        let reviewsCount = 0;
        const reviewsCountText = $(el).find('.ratings .count').text().replace(/[()]/g, '').trim();
        if (reviewsCountText) {
          reviewsCount = parseInt(reviewsCountText, 10) || 0;
        }

        // Website URL
        const websiteEl = $(el).find('.links a.track-visit-website');
        const website = websiteEl.length ? websiteEl.attr('href') : '';

        // Add
        const isDup = rawBusinesses.some(biz => biz.gmbLink === profileUrl);
        if (!isDup && name) {
          rawBusinesses.push({
            name,
            location: '',
            website,
            gmbLink: profileUrl,
            ratingsCount: reviewsCount,
            reviewsAverage: rating,
            phone
          });
        }
      });

      const extractedOnPage = rawBusinesses.length - resultsCountBefore;
      updateStatus(`Extracted ${extractedOnPage} listings from page ${p}.`);

      if (extractedOnPage === 0) {
        updateStatus("No more listings found on page. Stopping crawl.");
        break;
      }

      if (rawBusinesses.length >= 210) {
        break;
      }

      // Small delay between requests
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    updateStatus(`YellowPages parser finished. Found ${rawBusinesses.length} unique businesses. Resolving websites for communication details...`);

    const CONCURRENCY_LIMIT = 15;
    const filteredLeads = [];

    for (let i = 0; i < rawBusinesses.length; i += CONCURRENCY_LIMIT) {
      const batch = rawBusinesses.slice(i, i + CONCURRENCY_LIMIT);
      updateStatus(`Scraping websites for batch ${Math.floor(i / CONCURRENCY_LIMIT) + 1}/${Math.ceil(rawBusinesses.length / CONCURRENCY_LIMIT)}...`);

      const batchPromises = batch.map(async (biz) => {
        let contacts = { email: '', facebook: '', instagram: '', linkedin: '', tiktok: '' };
        if (biz.website) {
          contacts = await extractContactsFromWebsite(biz.website);
        }

        const enrichedBiz = {
          ...biz,
          location: location,
          email: contacts.email,
          facebook: contacts.facebook,
          instagram: contacts.instagram,
          linkedin: contacts.linkedin,
          tiktok: contacts.tiktok,
        };

        const hasComm = enrichedBiz.email || enrichedBiz.facebook || enrichedBiz.instagram || enrichedBiz.linkedin;
        if (hasComm) {
          return enrichedBiz;
        }
        return null;
      });

      const batchResults = await Promise.all(batchPromises);
      batchResults.forEach(res => {
        if (res) {
          filteredLeads.push(res);
        }
      });
    }

    updateStatus(`YellowPages scraping complete: ${rawBusinesses.length} raw, ${filteredLeads.length} passed communication filter.`);
    return {
      rawCount: rawBusinesses.length,
      filteredLeads
    };

  } catch (err) {
    console.error("Error in YellowPages scraper:", err);
    throw err;
  }
}

module.exports = { scrapeYellowPages };
