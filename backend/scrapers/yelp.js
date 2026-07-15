const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const axios = require('axios');
const cheerio = require('cheerio');

// Helper to extract contacts from website
async function extractContactsFromWebsite(url) {
  const result = { email: '', facebook: '', instagram: '', linkedin: '', tiktok: '' };
  if (!url || url.includes('yelp.com') || url.includes('google.com')) return result;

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

// Scrape Yelp listings
async function scrapeYelp(niche, location, updateStatus = () => {}) {
  const query = `${niche} in ${location}`;
  updateStatus(`Launching Yelp crawler for query: "${query}"...`);

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1280,800'
    ]
  });

  const rawBusinesses = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // Yelp uses pagination through "start=0", "start=10", etc.
    // To scrape up to 200 listings, we will scan 5 pages (10 results per page normally, sometimes more)
    const pagesToScrape = 5;

    for (let p = 0; p < pagesToScrape; p++) {
      const start = p * 10;
      const searchUrl = `https://www.yelp.com/search?find_desc=${encodeURIComponent(niche)}&find_loc=${encodeURIComponent(location)}&start=${start}`;
      updateStatus(`Loading Yelp Page ${p + 1}/${pagesToScrape}...`);

      try {
        await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 45000 });
      } catch (gotoErr) {
        updateStatus(`[Warning] Failed to load Yelp page ${p + 1}: ${gotoErr.message}`);
        continue;
      }

      // Allow page scripts to settle
      await new Promise(resolve => setTimeout(resolve, 3000));

      const pageLeads = await page.evaluate(() => {
        const results = [];
        // Yelp listing items are usually housed inside container divs
        const cards = document.querySelectorAll('div[data-testid="serp-ia-card"]');
        
        cards.forEach(card => {
          // Name and Link
          const linkEl = card.querySelector('a[href*="/biz/"]');
          if (!linkEl) return;

          const name = linkEl.innerText || '';
          const yelpLink = linkEl.href;

          // Rating
          let rating = 0;
          const starsEl = card.querySelector('[class*="star-rating"]');
          if (starsEl) {
            const label = starsEl.getAttribute('aria-label') || '';
            const match = label.match(/([0-9.]+)\s+star/);
            if (match) rating = parseFloat(match[1]);
          }

          // Reviews count
          let reviewsCount = 0;
          const countEl = card.querySelector('span.css-chan3m'); // Yelp reviews count span class (often changes, fallback to sibling text)
          const textElements = card.querySelectorAll('span, p');
          for (const el of textElements) {
            const txt = el.innerText || '';
            const match = txt.match(/^(\d+)\s+reviews?$/i);
            if (match) {
              reviewsCount = parseInt(match[1], 10);
              break;
            }
          }

          // Website
          let website = '';
          const webEl = card.querySelector('a[href^="http"]:not([href*="yelp.com"])');
          if (webEl) {
            website = webEl.href;
          }

          // Phone
          let phone = '';
          // Search for telephone pattern in card text
          const phoneRegex = /\(?\d{2,4}\)?[ -]?\d{3,4}[ -]?\d{4,6}/;
          const spans = card.querySelectorAll('span');
          for (const sp of spans) {
            const txt = sp.innerText || '';
            if (phoneRegex.test(txt) && txt.length >= 8 && txt.length <= 18) {
              phone = txt;
              break;
            }
          }

          results.push({
            name,
            location: '',
            website,
            gmbLink: yelpLink, // map yelp link to GMB/source link
            ratingsCount: reviewsCount,
            reviewsAverage: rating,
            phone
          });
        });

        return results;
      });

      updateStatus(`Extracted ${pageLeads.length} listings from page ${p + 1}.`);
      pageLeads.forEach(lead => {
        // De-duplicate
        const isDup = rawBusinesses.some(el => el.gmbLink === lead.gmbLink);
        if (!isDup && lead.name) {
          rawBusinesses.push(lead);
        }
      });

      // Break early if we hit 200+ raw entries
      if (rawBusinesses.length >= 210) {
        break;
      }
    }

    updateStatus(`Yelp crawl finished. Found ${rawBusinesses.length} unique businesses. Resolving websites for communication details...`);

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

    updateStatus(`Yelp scraping complete: ${rawBusinesses.length} raw, ${filteredLeads.length} passed communication filter.`);
    return {
      rawCount: rawBusinesses.length,
      filteredLeads
    };

  } catch (err) {
    console.error("Error in Yelp scraper:", err);
    throw err;
  } finally {
    await browser.close();
  }
}

module.exports = { scrapeYelp };
