const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const axios = require('axios');
const cheerio = require('cheerio');

// Import other scrapers
const { scrapeYelp } = require('./scrapers/yelp');
const { scrapeYellowPages } = require('./scrapers/yellowPages');

// Helper to extract contacts from website
async function extractContactsFromWebsite(url) {
  const result = { email: '', facebook: '', instagram: '', linkedin: '', tiktok: '' };
  if (!url || url.includes('google.com/maps') || url.includes('gstatic.com')) {
    return result;
  }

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

    // Regex fallback for emails in body text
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

// Scrape Google Maps
async function scrapeGoogleMaps(niche, location, updateStatus = () => {}) {
  const query = `${niche} in ${location}`;
  updateStatus(`Launching browser for query: "${query}"...`);
  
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

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    
    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;
    await page.goto(searchUrl, { waitUntil: 'networkidle2', timeout: 60000 });

    updateStatus("Scrolling listing sidebar to load businesses (targeting at least 200 leads)...");

    // Scroll container loop
    let prevHeight = 0;
    let scrollAttempts = 0;
    const maxScrollAttempts = 80;
    let currentCount = 0;
    
    while (scrollAttempts < maxScrollAttempts) {
      const feedScrollHeight = await page.evaluate(() => {
        const feed = document.querySelector('div[role="feed"]');
        if (feed) {
          feed.scrollTop = feed.scrollHeight;
          return feed.scrollHeight;
        }
        return 0;
      });

      // Wait for network requests and list items to render
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      currentCount = await page.evaluate(() => {
        return document.querySelectorAll('a[href*="/maps/place/"]').length;
      });
      
      updateStatus(`Loaded raw entries: ${currentCount} / 200+`);
      
      // Stop condition: we reached 200+ and didn't change height, or we hit bottom
      const isEnd = await page.evaluate(() => {
        const text = document.body.innerText || '';
        return text.includes("You've reached the end of the list") || 
               text.includes("No more results") ||
               text.includes("End of results");
      });

      if (currentCount >= 200 && isEnd) {
        break;
      }
      
      if (currentCount >= 210) {
        updateStatus(`Reached target volume: ${currentCount} listings. Extracted enough.`);
        break;
      }

      if (feedScrollHeight === prevHeight) {
        scrollAttempts++;
      } else {
        scrollAttempts = 0; 
      }
      
      prevHeight = feedScrollHeight;
      
      if (isEnd) {
        updateStatus("Reached end of Google Maps listings.");
        break;
      }
    }

    updateStatus("Extracting core business details from loaded listings...");

    // Extract basic GMB info
    const rawBusinesses = await page.evaluate(() => {
      const items = [];
      const placeLinks = document.querySelectorAll('a[href*="/maps/place/"]');
      const seenUrls = new Set();

      placeLinks.forEach(link => {
        const href = link.href;
        if (seenUrls.has(href)) return;
        seenUrls.add(href);

        let container = link.closest('div.Nv2y3c') || link.closest('div.Uahtib') || link.parentElement;
        for (let i = 0; i < 5; i++) {
          if (container && (container.classList.contains('Nv2y3c') || container.innerText.includes(link.getAttribute('aria-label') || ''))) {
            break;
          }
          if (container && container.parentElement) {
            container = container.parentElement;
          }
        }

        const name = link.getAttribute('aria-label') || '';
        if (!name) return;

        let rating = 0;
        let reviewsCount = 0;

        const ratingSpan = container.querySelector('span[role="img"]');
        if (ratingSpan) {
          const label = ratingSpan.getAttribute('aria-label') || '';
          const starsMatch = label.match(/([0-9][.,][0-9])/);
          if (starsMatch) {
            rating = parseFloat(starsMatch[1].replace(',', '.'));
          }

          const parentSpan = ratingSpan.parentElement;
          if (parentSpan) {
            const text = parentSpan.innerText || '';
            const countMatch = text.match(/\((\d+[\d,.]*)\)/);
            if (countMatch) {
              reviewsCount = parseInt(countMatch[1].replace(/[,.]/g, ''), 10);
            }
          }
        }

        let website = '';
        const webLink = container.querySelector('a[aria-label*="Website"], a[data-item-id="authority"]');
        if (webLink) {
          website = webLink.href;
        }

        let phone = '';
        const textElements = container.querySelectorAll('span, div');
        const phoneRegex = /(?:\+?\d{1,3}[ -]?)?\(?\d{2,4}\)?[ -]?\d{3,4}[ -]?\d{4,6}/;
        for (const el of textElements) {
          const text = (el.innerText || '').trim();
          if (phoneRegex.test(text) && text.length >= 8 && text.length <= 25 && !text.includes('★') && !text.includes('star') && !text.includes('Website') && !text.includes('Open') && !text.includes('Closed')) {
            phone = text;
            break;
          }
        }
        
        items.push({
          name,
          location: '',
          website,
          gmbLink: href,
          ratingsCount: reviewsCount,
          reviewsAverage: rating,
          phone
        });
      });

      return items;
    });

    updateStatus(`Extracted ${rawBusinesses.length} business entries. Filtering and scraping websites...`);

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

    updateStatus(`Scrape complete: ${rawBusinesses.length} raw, ${filteredLeads.length} passed communication filter.`);
    return {
      rawCount: rawBusinesses.length,
      filteredLeads
    };

  } catch (err) {
    console.error("Error in Google Maps scraper:", err);
    throw err;
  } finally {
    await browser.close();
  }
}

// Unified scraping controller
async function scrapeLeads(source, niche, location, updateStatus = () => {}) {
  switch (source) {
    case 'google_maps':
      return await scrapeGoogleMaps(niche, location, updateStatus);
    case 'yelp':
      return await scrapeYelp(niche, location, updateStatus);
    case 'yellow_pages':
      return await scrapeYellowPages(niche, location, updateStatus);
    default:
      updateStatus(`[Warning] Unknown source "${source}". Defaulting to Google Maps.`);
      return await scrapeGoogleMaps(niche, location, updateStatus);
  }
}

module.exports = { scrapeLeads };
