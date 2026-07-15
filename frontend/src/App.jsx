import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  Search, Globe, MapPin, Building, Phone, Mail, 
  Trash, Terminal, Play, CheckCircle2, AlertTriangle, Loader2, Database, BarChart3, 
  ExternalLink, FileText, Download, Award, ArrowRight, ShieldAlert, Sparkles, RefreshCw
} from 'lucide-react';

const FacebookIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
  </svg>
);

const InstagramIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
  </svg>
);

const LinkedinIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/>
    <rect x="2" y="9" width="4" height="12"/>
    <circle cx="4" cy="4" r="2"/>
  </svg>
);

const API_URL = 'http://localhost:5000/api/v1';

const LOCATION_DATA = {
  "Pakistan": {
    "Karachi": ["Clifton", "DHA", "Gulshan-e-Iqbal", "Gulistan-e-Jouhar", "Malir", "Federal B Area", "North Nazimabad"],
    "Lahore": ["Gulberg", "DHA", "Model Town", "Johar Town", "Bahria Town"],
    "Islamabad": ["F-6", "F-7", "G-11", "E-7", "Blue Area"],
    "Peshawar": ["Hayatabad", "University Road", "Saddar"]
  },
  "USA": {
    "NY": ["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"],
    "Delaware": ["Wilmington", "Newark", "Dover"],
    "SD": ["Sioux Falls", "Rapid City", "Aberdeen"],
    "ND": ["Fargo", "Bismarck", "Grand Forks"],
    "California": ["Beverly Hills", "Santa Monica", "Palo Alto", "Downtown LA"],
    "Texas": ["Downtown Austin", "Galleria Houston", "Downtown Dallas"]
  },
  "Canada": {
    "Ontario": ["Downtown Toronto", "Mississauga", "Ottawa", "North York"],
    "Quebec": ["Downtown Montreal", "Old Montreal", "Quebec City"],
    "BC": ["Downtown Vancouver", "Richmond", "Victoria"],
    "Alberta": ["Calgary", "Edmonton"]
  },
  "United Kingdom": {
    "London": ["Westminster", "Camden", "Chelsea", "Kensington", "Soho"],
    "Manchester": ["Deansgate", "Ancoats", "Northern Quarter"],
    "Birmingham": ["Jewellery Quarter", "Edgbaston", "Digbeth"],
    "Leeds": ["City Centre", "Headingley"]
  }
};

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState('scraper'); // 'scraper' | 'database' | 'analytics'

  // Form State
  const [source, setSource] = useState('google_maps'); // 'google_maps' | 'yelp' | 'yellow_pages'
  const [niche, setNiche] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedArea, setSelectedArea] = useState('');
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);

  // Scraper Execution State
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeLogId, setScrapeLogId] = useState(null);
  const [statusStep, setStatusStep] = useState('');
  const [consoleLogs, setConsoleLogs] = useState([]);
  const [scrapedLeads, setScrapedLeads] = useState([]);
  const [progressPercent, setProgressPercent] = useState(0);

  // Database Data State
  const [dbLeads, setDbLeads] = useState([]);
  const [filteredDbLeads, setFilteredDbLeads] = useState([]);
  const [dbStats, setDbStats] = useState({ totalLeads: 0, noWebsiteCount: 0, hasWebsiteCount: 0, gapCounts: {} });
  const [dbLogs, setDbLogs] = useState([]);
  const [loadingDb, setLoadingDb] = useState(false);

  // DB Filter States
  const [dbFilterNiche, setDbFilterNiche] = useState('');
  const [dbFilterCity, setDbFilterCity] = useState('');
  const [dbFilterGap, setDbFilterGap] = useState('');

  // Pitch Modal State
  const [activePitchLead, setActivePitchLead] = useState(null);

  // Notification State
  const [notification, setNotification] = useState(null);

  const logsEndRef = useRef(null);

  // Toast helper
  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // Scroll to bottom of terminal console
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [consoleLogs]);

  // Load database items
  const loadDatabaseData = async () => {
    setLoadingDb(true);
    try {
      const leadsRes = await axios.get(`${API_URL}/leads`);
      if (leadsRes.data.success) {
        setDbLeads(leadsRes.data.leads);
        setFilteredDbLeads(leadsRes.data.leads);
      }

      const statsRes = await axios.get(`${API_URL}/dashboard/stats`);
      if (statsRes.data.success) {
        setDbStats(statsRes.data.stats);
      }

      const logsRes = await axios.get(`${API_URL}/logs`);
      if (logsRes.data.success) {
        setDbLogs(logsRes.data.logs);
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to load data from server", "error");
    } finally {
      setLoadingDb(false);
    }
  };

  // Load database data once on mount and when changing tabs
  useEffect(() => {
    loadDatabaseData();
  }, [activeTab]);

  // Filter Leads Local Logic
  useEffect(() => {
    let result = [...dbLeads];
    if (dbFilterNiche) {
      result = result.filter(l => l.niche && l.niche.toLowerCase().includes(dbFilterNiche.toLowerCase()));
    }
    if (dbFilterCity) {
      result = result.filter(l => l.city && l.city.toLowerCase().includes(dbFilterCity.toLowerCase()));
    }
    if (dbFilterGap) {
      result = result.filter(l => l.identifiedGaps && l.identifiedGaps.some(g => g.toLowerCase().includes(dbFilterGap.toLowerCase())));
    }
    setFilteredDbLeads(result);
  }, [dbFilterNiche, dbFilterCity, dbFilterGap, dbLeads]);

  // Get available countries
  const countries = Object.keys(LOCATION_DATA);
  const filteredCountries = countries.filter(c => 
    c.toLowerCase().includes(countrySearch.toLowerCase())
  );

  // Get available cities based on selected country
  const cities = selectedCountry ? Object.keys(LOCATION_DATA[selectedCountry] || {}) : [];

  // Get available areas based on selected city
  const areas = (selectedCountry && selectedCity) ? (LOCATION_DATA[selectedCountry][selectedCity] || []) : [];

  // Reset conditional fields when parent selection changes
  const handleCountryChange = (c) => {
    setSelectedCountry(c);
    setSelectedCity('');
    setSelectedArea('');
    setShowCountryDropdown(false);
    setCountrySearch('');
  };

  const handleCityChange = (e) => {
    setSelectedCity(e.target.value);
    setSelectedArea('');
  };

  // Run lead generation scraper
  const handleSubmitScrape = async (e) => {
    e.preventDefault();
    if (!niche || !selectedCountry || !selectedCity) {
      showToast("Please fill in Niche, Country and City", "error");
      return;
    }

    setIsScraping(true);
    setScrapedLeads([]);
    setConsoleLogs([]);
    setStatusStep('Initiating lead generation request...');
    setProgressPercent(10);

    try {
      const response = await axios.post(`${API_URL}/scrape`, {
        source,
        niche,
        country: selectedCountry,
        state: selectedCity, // Pass City as State/City conditional
        city: selectedCity,
        area: selectedArea
      });

      if (response.data.success) {
        const { logId } = response.data;
        setScrapeLogId(logId);
        showToast("Lead generation routine started successfully!");
        
        // Connect to SSE for progress updates
        connectToSSE(logId);
      }
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.message || "Failed to start scraping routine";
      showToast(errMsg, "error");
      setIsScraping(false);
    }
  };

  // SSE connection handling
  const connectToSSE = (logId) => {
    const eventSource = new EventSource(`${API_URL}/scrape/status/${logId}`);
    setConsoleLogs([`[System] SSE connection opened for Scrape Session #${logId}`]);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === 'info') {
        setConsoleLogs(prev => [...prev, `[INFO] ${data.message}`]);
      } else if (data.type === 'scraping') {
        setStatusStep("Extracting Raw Profiles...");
        setProgressPercent(35);
        setConsoleLogs(prev => [...prev, `[SCRAPER] ${data.message}`]);
      } else if (data.type === 'triage') {
        setStatusStep("AI Vetting & Purifying Gaps...");
        setProgressPercent(70);
        setConsoleLogs(prev => [...prev, `[AI TRIAGE] ${data.message}`]);
      } else if (data.type === 'completed') {
        setStatusStep("Process Complete. Pitch Files Generated!");
        setProgressPercent(100);
        setConsoleLogs(prev => [...prev, `[SUCCESS] ${data.message}`]);
        setIsScraping(false);
        setScrapedLeads(data.leads || []);
        showToast(`Successfully extracted and vetted ${data.leads?.length || 0} Leads!`);
        eventSource.close();
        loadDatabaseData(); // refresh db data
      } else if (data.type === 'failed') {
        setStatusStep("Execution Failed");
        setProgressPercent(100);
        setConsoleLogs(prev => [...prev, `[ERROR] ${data.message}`]);
        setIsScraping(false);
        showToast(`Scraper error: ${data.message}`, "error");
        eventSource.close();
      }
    };

    eventSource.onerror = (err) => {
      console.error("SSE Error:", err);
      setConsoleLogs(prev => [...prev, `[SYSTEM ERROR] SSE Connection Interrupted.`]);
      setIsScraping(false);
      eventSource.close();
    };
  };

  // Export purified leads to JSON
  const downloadJSON = (leadsData, filename = "leads.json") => {
    const blob = new Blob([JSON.stringify(leadsData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Render a specific AI Pitch text layout
  const renderPitchText = (lead) => {
    const dateStr = new Date(lead.scrapedAt || Date.now()).toLocaleDateString();
    const gapsList = lead.identifiedGaps && lead.identifiedGaps.length > 0
      ? lead.identifiedGaps.join("\n- ")
      : "No severe gaps identified";

    // Recreate text file template output for modal
    return `============================================================
BUSINESS NAME: ${lead.name}
DATE IDENTIFIED: ${dateStr}
EMAIL: ${lead.email || 'N/A'}
FACEBOOK LINK: ${lead.facebook || 'N/A'}
INSTAGRAM LINK: ${lead.instagram || 'N/A'}
LINKEDIN LINK: ${lead.linkedin || 'N/A'}
------------------------------------------------------------
IDENTIFIED GAPS:
- ${gapsList}

COLD MESSAGE PITCH:
Hi ${lead.name} Team,

I noticed a couple of items on your Google Business Profile that could be blocking new bookings, specifically:
${lead.identifiedGaps?.map(g => `* ${g}`).join("\n")}

If we optimize these, we can likely drive more clients straight to your business. Let me know if you are open to a 5-minute call to chat about this.

Best regards,
Lead Gen Engine
============================================================`;
  };

  return (
    <div className="min-h-screen bg-[#070b13] text-[#e2e8f0] font-sans antialiased">
      
      {/* Toast Notification */}
      {notification && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-4 rounded-xl shadow-2xl backdrop-blur-md transition-all duration-300 border ${
          notification.type === 'error' 
            ? 'bg-red-950/80 border-red-500/30 text-red-200' 
            : 'bg-emerald-950/80 border-emerald-500/30 text-emerald-200'
        }`}>
          {notification.type === 'error' ? <ShieldAlert className="w-5 h-5 text-red-400" /> : <Sparkles className="w-5 h-5 text-emerald-400" />}
          <span className="font-medium text-sm">{notification.message}</span>
        </div>
      )}

      {/* Hero Header */}
      <header className="border-b border-slate-800 bg-[#080d1a]/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-brand-700 to-brand-500 rounded-xl shadow-lg shadow-brand-500/20 animate-pulse">
              <Award className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold font-heading bg-gradient-to-r from-white via-slate-100 to-brand-400 bg-clip-text text-transparent leading-none">
                GAP-HUNTER
              </h1>
              <p className="text-xs text-slate-400 font-medium tracking-wide mt-1">Lead Gen & AI Triage Engine</p>
            </div>
          </div>
          
          <nav className="flex bg-[#0f172a] p-1 rounded-xl border border-slate-800">
            <button 
              onClick={() => setActiveTab('scraper')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === 'scraper' 
                  ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              Scraper Console
            </button>
            <button 
              onClick={() => setActiveTab('database')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === 'database' 
                  ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Leads Database ({dbLeads.length})
            </button>
            <button 
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all duration-200 ${
                activeTab === 'analytics' 
                  ? 'bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-md' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analytics & Logs
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Tab 1: Scraper Console */}
        {activeTab === 'scraper' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Lead Form Panel */}
            <div className="lg:col-span-4 bg-slate-900/40 backdrop-blur-md p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-6">
                  <Play className="w-5 h-5 text-brand-400" />
                  <h2 className="text-lg font-bold font-heading text-white">Target Extraction</h2>
                </div>

                <form onSubmit={handleSubmitScrape} className="space-y-5">
                  {/* Field 0: Data Source */}
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Data Source</label>
                    <div className="relative">
                      <Database className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                      <select
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                        disabled={isScraping}
                        className="w-full bg-[#0a0f1d] border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition duration-200 text-white appearance-none"
                        required
                      >
                        <option value="google_maps">Google Maps Listings</option>
                        <option value="yelp">Yelp Directory</option>
                        <option value="yellow_pages">YellowPages Directory</option>
                      </select>
                    </div>
                  </div>

                  {/* Field 1: Target Niche */}
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Target Niche</label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                      <input 
                        type="text"
                        value={niche}
                        onChange={(e) => setNiche(e.target.value)}
                        placeholder="e.g., dentist, plumber, gym"
                        className="w-full bg-[#0a0f1d] border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition duration-200 text-white placeholder-slate-600"
                        required
                        disabled={isScraping}
                      />
                    </div>
                  </div>

                  {/* Field 2: Country Search & Dropdown */}
                  <div className="relative">
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Country</label>
                    <div className="relative">
                      <Globe className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                      <input 
                        type="text"
                        value={selectedCountry ? selectedCountry : countrySearch}
                        onChange={(e) => {
                          setCountrySearch(e.target.value);
                          setSelectedCountry('');
                          setShowCountryDropdown(true);
                        }}
                        onFocus={() => setShowCountryDropdown(true)}
                        placeholder="Search and select country..."
                        className="w-full bg-[#0a0f1d] border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition duration-200 text-white placeholder-slate-600"
                        disabled={isScraping}
                      />
                      {selectedCountry && (
                        <button 
                          type="button"
                          onClick={() => handleCountryChange('')}
                          className="absolute right-3.5 top-3.5 text-xs text-brand-400 hover:text-brand-300 font-semibold"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    {/* Country List Dropdown */}
                    {showCountryDropdown && (
                      <div className="absolute z-10 w-full mt-2 bg-[#0d1424] border border-slate-800 rounded-xl shadow-2xl max-h-48 overflow-y-auto">
                        {filteredCountries.length > 0 ? (
                          filteredCountries.map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => handleCountryChange(c)}
                              className="w-full text-left px-4 py-2.5 text-sm hover:bg-[#16223f] text-slate-300 transition duration-150 border-b border-slate-900/50 last:border-0"
                            >
                              {c}
                            </button>
                          ))
                        ) : (
                          <div className="px-4 py-3 text-sm text-slate-500">No countries match search</div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Field 3: State/City Dropdown (Conditional) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">State / City</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                      <select
                        value={selectedCity}
                        onChange={handleCityChange}
                        disabled={!selectedCountry || isScraping}
                        className="w-full bg-[#0a0f1d] border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition duration-200 text-white appearance-none disabled:opacity-50 disabled:cursor-not-allowed"
                        required
                      >
                        <option value="">-- Choose State/City --</option>
                        {cities.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Field 4: Area / Neighborhood Dropdown (Conditional) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Area / Neighborhood (Optional)</label>
                    <div className="relative">
                      <Building className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                      <select
                        value={selectedArea}
                        onChange={(e) => setSelectedArea(e.target.value)}
                        disabled={!selectedCity || isScraping || areas.length === 0}
                        className="w-full bg-[#0a0f1d] border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition duration-200 text-white appearance-none disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="">
                          {areas.length === 0 ? '-- No predefined areas --' : '-- Choose Area --'}
                        </option>
                        {areas.map(a => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isScraping}
                    className="w-full py-3.5 px-4 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white font-bold text-sm rounded-xl shadow-lg shadow-brand-600/10 hover:shadow-brand-600/25 active:scale-98 transition-all duration-200 flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isScraping ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Scraping in progress...
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        Launch Lead Extraction
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Security Advisory */}
              <div className="mt-8 p-4 bg-slate-950/50 border border-slate-800/80 rounded-xl">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-brand-400 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Engine Safety Protocols</h4>
                    <p className="text-[11px] text-slate-400 leading-normal mt-1">
                      Rate limiter strictly restricts requests to 5 hits per hour per IP to prevent search-ban. Anti-detection scripts initialized.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Terminal Log Console */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              
              {/* Progress Panel */}
              {isScraping && (
                <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-slate-200">{statusStep}</span>
                    <span className="text-xs font-bold bg-brand-500/10 text-brand-400 px-2 py-0.5 rounded-md border border-brand-500/20">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div 
                      className="bg-gradient-to-r from-brand-600 to-brand-500 h-full rounded-full transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    ></div>
                  </div>
                  <p className="text-xs text-slate-500 mt-2 italic">
                    Attempting to load and scroll 200+ raw entries. This process will take 2-4 minutes depending on listing size.
                  </p>
                </div>
              )}

              {/* Terminal Panel */}
              <div className="bg-slate-950/80 border border-slate-800/80 rounded-2xl shadow-2xl flex-1 flex flex-col overflow-hidden min-h-[420px]">
                <div className="bg-[#0c1221] border-b border-slate-800 px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Terminal className="w-4 h-4 text-brand-400" />
                    <span className="text-xs font-bold text-slate-400 tracking-wide uppercase font-mono">Live Extraction Terminal</span>
                  </div>
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/80"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80"></div>
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/80"></div>
                  </div>
                </div>

                <div className="flex-1 p-5 font-mono text-xs text-slate-300 overflow-y-auto space-y-2 bg-[#05070c] min-h-[300px] max-h-[400px]">
                  {consoleLogs.length === 0 ? (
                    <div className="text-slate-600 italic">Console is idle. Launch extraction to view active system logs...</div>
                  ) : (
                    consoleLogs.map((log, index) => {
                      let colorClass = "text-slate-300";
                      if (log.includes("[SUCCESS]")) colorClass = "text-emerald-400 font-bold";
                      if (log.includes("[ERROR]")) colorClass = "text-red-400 font-bold";
                      if (log.includes("[AI TRIAGE]")) colorClass = "text-violet-400";
                      if (log.includes("[SCRAPER]")) colorClass = "text-sky-400";
                      
                      return (
                        <div key={index} className={`${colorClass} leading-relaxed break-all`}>
                          {log}
                        </div>
                      );
                    })
                  )}
                  <div ref={logsEndRef} />
                </div>
              </div>

              {/* Display Result Summary if Finished */}
              {!isScraping && scrapedLeads.length > 0 && (
                <div className="bg-emerald-950/20 border border-emerald-500/30 p-5 rounded-2xl flex items-center justify-between shadow-xl">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white font-heading">Lead Vetting Succeeded!</h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Found <strong className="text-emerald-400">{scrapedLeads.length}</strong> businesses with verified severe gaps from this search.
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => downloadJSON(scrapedLeads, `purified-${niche}-${selectedCity}.json`)}
                    className="flex items-center gap-2 py-2.5 px-4 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/10 transition duration-150 border-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download JSON Data
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Leads Database */}
        {activeTab === 'database' && (
          <div className="space-y-6">
            
            {/* Database Filters */}
            <div className="bg-slate-900/40 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-brand-400" />
                <h2 className="text-md font-bold font-heading text-white">Verified Gap Leads Database</h2>
              </div>

              <div className="flex flex-wrap gap-3">
                <input 
                  type="text"
                  placeholder="Filter by Niche..."
                  value={dbFilterNiche}
                  onChange={(e) => setDbFilterNiche(e.target.value)}
                  className="bg-[#0a0f1d] border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500 placeholder-slate-600"
                />
                <input 
                  type="text"
                  placeholder="Filter by City..."
                  value={dbFilterCity}
                  onChange={(e) => setDbFilterCity(e.target.value)}
                  className="bg-[#0a0f1d] border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500 placeholder-slate-600"
                />
                <input 
                  type="text"
                  placeholder="Filter by Gap Type..."
                  value={dbFilterGap}
                  onChange={(e) => setDbFilterGap(e.target.value)}
                  className="bg-[#0a0f1d] border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500 placeholder-slate-600"
                />
                
                <button
                  onClick={loadDatabaseData}
                  disabled={loadingDb}
                  className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 active:scale-95 transition cursor-pointer"
                  title="Reload database"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingDb ? 'animate-spin' : ''}`} />
                </button>

                <button
                  onClick={() => downloadJSON(filteredDbLeads, "database-leads.json")}
                  className="flex items-center gap-2 py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-brand-500/10 transition cursor-pointer border-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Filters ({filteredDbLeads.length})
                </button>
              </div>
            </div>

            {/* Leads Table Card */}
            <div className="bg-slate-900/40 backdrop-blur-md rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
              {loadingDb ? (
                <div className="py-24 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
                  <span className="text-sm font-semibold text-slate-400">Querying MongoDB repository...</span>
                </div>
              ) : filteredDbLeads.length === 0 ? (
                <div className="py-20 text-center text-slate-500">
                  <AlertTriangle className="w-10 h-10 text-slate-600 mx-auto mb-3" />
                  <span className="text-sm font-medium">No leads matching selected parameters found.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0e1526]/80 text-slate-400 font-bold uppercase tracking-wider">
                        <th className="px-6 py-4">Name</th>
                        <th className="px-6 py-4">Location</th>
                        <th className="px-6 py-4">Google Score</th>
                        <th className="px-6 py-4">Channels</th>
                        <th className="px-6 py-4">Identified Severe Gaps</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredDbLeads.map((lead) => (
                        <tr key={lead._id} className="hover:bg-slate-800/20 transition duration-150 group">
                          <td className="px-6 py-4 font-semibold text-white">
                            <div className="flex flex-col">
                              <span>{lead.name}</span>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider bg-slate-950/50 px-1.5 py-0.5 rounded border border-slate-800/50">
                                  {lead.niche || 'Niche'}
                                </span>
                                <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                  lead.source === 'yelp' ? 'bg-red-500/10 text-red-400 border border-red-500/10' :
                                  lead.source === 'yellow_pages' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/10' :
                                  'bg-blue-500/10 text-blue-400 border border-blue-500/10'
                                }`}>
                                  {lead.source ? lead.source.replace('_', ' ') : 'Google Maps'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-slate-400 font-medium">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                              <span>{lead.location || 'N/A'}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {lead.reviewsAverage ? (
                              <div className="flex flex-col">
                                <span className="font-bold text-amber-400">★ {lead.reviewsAverage} / 5</span>
                                <span className="text-slate-500 text-[10px]">{lead.ratingsCount} reviews</span>
                              </div>
                            ) : (
                              <span className="text-slate-500">No Reviews</span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              {lead.website && (
                                <a href={lead.website} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-slate-950/60 rounded border border-slate-800 hover:bg-brand-500/10 hover:border-brand-500/30 text-slate-400 hover:text-brand-400 transition" title="Website">
                                  <Globe className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {lead.email && (
                                <a href={`mailto:${lead.email}`} className="p-1.5 bg-slate-950/60 rounded border border-slate-800 hover:bg-brand-500/10 hover:border-brand-500/30 text-slate-400 hover:text-brand-400 transition" title={lead.email}>
                                  <Mail className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {lead.phone && (
                                <span className="p-1.5 bg-slate-950/60 rounded border border-slate-800 text-slate-400 transition" title={lead.phone}>
                                  <Phone className="w-3.5 h-3.5" />
                                </span>
                              )}
                              {lead.facebook && (
                                <a href={lead.facebook} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-slate-950/60 rounded border border-slate-800 hover:bg-brand-500/10 hover:border-brand-500/30 text-slate-400 hover:text-brand-400 transition" title="Facebook">
                                  <FacebookIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {lead.instagram && (
                                <a href={lead.instagram} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-slate-950/60 rounded border border-slate-800 hover:bg-brand-500/10 hover:border-brand-500/30 text-slate-400 hover:text-brand-400 transition" title="Instagram">
                                  <InstagramIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {lead.linkedin && (
                                <a href={lead.linkedin} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-slate-950/60 rounded border border-slate-800 hover:bg-brand-500/10 hover:border-brand-500/30 text-slate-400 hover:text-brand-400 transition" title="LinkedIn">
                                  <LinkedinIcon className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-wrap gap-1">
                              {lead.identifiedGaps && lead.identifiedGaps.length > 0 ? (
                                lead.identifiedGaps.map((g, idx) => (
                                  <span key={idx} className="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded text-[10px] font-medium leading-none">
                                    {g}
                                  </span>
                                ))
                              ) : (
                                <span className="text-slate-500 italic">None</span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              onClick={() => setActivePitchLead(lead)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white font-bold text-[11px] rounded-lg shadow-md transition duration-150 border-0 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              Pitch Outbound
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Analytics & Logs */}
        {activeTab === 'analytics' && (
          <div className="space-y-8">
            
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <Database className="w-5 h-5 text-brand-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Total Leads</span>
                </div>
                <div className="text-3xl font-bold text-white font-heading">{dbStats.totalLeads}</div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">Verified severe digital gap businesses</p>
              </div>

              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <Globe className="w-5 h-5 text-indigo-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Has Website</span>
                </div>
                <div className="text-3xl font-bold text-indigo-400 font-heading">{dbStats.hasWebsiteCount}</div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">Scraped from Google profiles</p>
              </div>

              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Missing Website</span>
                </div>
                <div className="text-3xl font-bold text-red-400 font-heading">{dbStats.noWebsiteCount}</div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">Severe market gap opportunity</p>
              </div>

              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <ShieldAlert className="w-5 h-5 text-amber-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Gap Types Found</span>
                </div>
                <div className="text-3xl font-bold text-amber-400 font-heading">
                  {Object.keys(dbStats.gapCounts || {}).length}
                </div>
                <p className="text-[11px] text-slate-400 mt-2 font-medium">Distinct categories of weaknesses</p>
              </div>
            </div>

            {/* Gap Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              
              {/* Gap Categories */}
              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl">
                <div className="flex items-center gap-2 mb-6">
                  <BarChart3 className="w-5 h-5 text-brand-400" />
                  <h3 className="text-sm font-bold font-heading text-white uppercase tracking-wider">Weakness Distribution</h3>
                </div>
                
                {Object.keys(dbStats.gapCounts || {}).length === 0 ? (
                  <div className="py-8 text-center text-slate-600 italic">No gap stats compiled yet</div>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(dbStats.gapCounts).map(([gap, count]) => {
                      const percentage = dbStats.totalLeads ? Math.round((count / dbStats.totalLeads) * 100) : 0;
                      return (
                        <div key={gap}>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span className="text-slate-300">{gap}</span>
                            <span className="text-slate-400">{count} ({percentage}%)</span>
                          </div>
                          <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                            <div className="bg-gradient-to-r from-brand-600 to-indigo-500 h-full rounded-full" style={{ width: `${percentage}%` }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Extraction Sessions */}
              <div className="bg-slate-900/40 p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col">
                <div className="flex items-center gap-2 mb-6">
                  <Terminal className="w-5 h-5 text-brand-400" />
                  <h3 className="text-sm font-bold font-heading text-white uppercase tracking-wider">Session Audit Trail</h3>
                </div>

                <div className="flex-1 space-y-4 max-h-64 overflow-y-auto pr-2">
                  {dbLogs.length === 0 ? (
                    <div className="text-slate-600 italic text-center py-8">No session logs available</div>
                  ) : (
                    dbLogs.map((logDoc) => {
                      let statusColor = "bg-slate-800 text-slate-400";
                      if (logDoc.status === 'completed') statusColor = "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
                      if (logDoc.status === 'failed') statusColor = "bg-red-500/10 text-red-400 border border-red-500/20";
                      if (logDoc.status === 'scraping' || logDoc.status === 'triage') statusColor = "bg-brand-500/10 text-brand-400 border border-brand-500/20";

                      return (
                        <div key={logDoc._id} className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 flex flex-col gap-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-300 font-mono">{logDoc.searchQuery}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusColor}`}>
                              {logDoc.status}
                            </span>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                            <span>Date: {new Date(logDoc.createdAt).toLocaleString()}</span>
                            <span>Purified: {logDoc.purifiedLeadsCount} / {logDoc.rawLeadsCount} raw</span>
                          </div>
                          <div className="flex items-center gap-1 text-[9px] font-semibold uppercase text-slate-500">
                            <span>Source:</span>
                            <span className="text-brand-400">{logDoc.source ? logDoc.source.replace('_', ' ') : 'Google Maps'}</span>
                          </div>
                          {logDoc.error && (
                            <p className="text-[10px] text-red-400 font-semibold bg-red-950/20 border border-red-500/20 p-2 rounded">
                              Err: {logDoc.error}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

            </div>
          </div>
        )}
      </main>

      {/* Modal dialog for Pitches Output layout */}
      {activePitchLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-[#0b101d] border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-[#121a2d] px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-brand-400" />
                <h3 className="text-sm font-bold font-heading text-white">Outbound Pitch - {activePitchLead.name}</h3>
              </div>
              <button 
                onClick={() => setActivePitchLead(null)}
                className="text-slate-400 hover:text-slate-200 text-sm font-bold p-1 bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
            
            <div className="flex-1 p-6 overflow-y-auto">
              <p className="text-xs text-slate-400 mb-4">
                Below is the raw pitch content template written for the identified market gaps. This is automatically saved as a pitch text file inside `/JsonData/Pitches-[Date]/`.
              </p>
              <pre className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-emerald-400 overflow-x-auto whitespace-pre-wrap leading-relaxed select-all">
                {renderPitchText(activePitchLead)}
              </pre>
            </div>

            <div className="bg-[#0c1221] px-6 py-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[10px] text-slate-500 font-medium">Tip: Click inside the box and press Ctrl+A to select all.</span>
              <button 
                onClick={() => {
                  const content = renderPitchText(activePitchLead);
                  navigator.clipboard.writeText(content);
                  showToast("Pitch copied to clipboard!");
                }}
                className="py-2.5 px-4 bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs rounded-xl transition border-0 cursor-pointer"
              >
                Copy Output Schema
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#060a12] py-6 mt-16 text-center text-slate-500 text-[11px] font-medium">
        <div className="max-w-7xl mx-auto px-4">
          <p>© {new Date().getFullYear()} GAP-HUNTER Lead Generation & AI Triage Engine. Built for production scale.</p>
        </div>
      </footer>

    </div>
  );
}
