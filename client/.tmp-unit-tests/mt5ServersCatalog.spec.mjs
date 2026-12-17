// tests/mt5ServersCatalog.spec.ts
import test from "node:test";
import assert from "node:assert/strict";

// src/constants/mt5ServersCatalog.ts
function faviconUrl(domain) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
}
function buildNumberedServers(opts) {
  const out = [];
  const start = opts.start ?? 2;
  const fmt = (n) => opts.padWidth ? String(n).padStart(opts.padWidth, "0") : String(n);
  if (opts.includeUnnumberedFirst !== false) {
    out.push({
      name: opts.firstName,
      env: opts.env,
      description: `${opts.descriptionPrefix} 1`
    });
  }
  for (let n = start; n <= opts.end; n += 1) {
    out.push({
      name: `${opts.numberedPrefix}${fmt(n)}`,
      env: opts.env,
      description: `${opts.descriptionPrefix} ${n}`
    });
  }
  return out;
}
var MT5_BROKERS_CATALOG = [
  // ==========================================
  // 1. DERIV
  // ==========================================
  {
    id: "deriv",
    broker: "Deriv",
    category: "Deriv",
    domain: "deriv.com",
    logoUrl: faviconUrl("deriv.com"),
    brandColor: "#FF444F",
    shortMark: "D",
    popular: true,
    servers: [
      { name: "Deriv-Demo", env: "DEMO", description: "Servidor Demo Global Deriv (Sint\xE9ticos & Forex)" },
      { name: "Deriv-Server", env: "REAL", description: "Servidor Real Principal Deriv (Cluster 01)" },
      { name: "Deriv-Server-02", env: "REAL", description: "Servidor Real Deriv (Cluster 02)" },
      { name: "Deriv-Server-03", env: "REAL", description: "Servidor Real Deriv (Cluster 03)" },
      { name: "DerivSVG-Demo", env: "DEMO", description: "Deriv (SVG) LLC - Conta Demo" },
      { name: "DerivSVG-Server", env: "REAL", description: "Deriv (SVG) LLC - Servidor Real 01" },
      { name: "DerivSVG-Server-02", env: "REAL", description: "Deriv (SVG) LLC - Servidor Real 02" },
      { name: "DerivSVG-Server-03", env: "REAL", description: "Deriv (SVG) LLC - Servidor Real 03" },
      { name: "DerivBVI-Demo", env: "DEMO", description: "Deriv (BVI) Ltd - Conta Demo" },
      { name: "DerivBVI-Server", env: "REAL", description: "Deriv (BVI) Ltd - Servidor Real" },
      { name: "DerivBVI-Server-02", env: "REAL", description: "Deriv (BVI) Ltd - Servidor Real 02" },
      { name: "DerivVU-Demo", env: "DEMO", description: "Deriv (V) Ltd (Vanuatu) - Conta Demo" },
      { name: "DerivVU-Server", env: "REAL", description: "Deriv (V) Ltd (Vanuatu) - Servidor Real" },
      { name: "DerivFX-Demo", env: "DEMO", description: "Deriv (FX) Ltd (Labuan) - Conta Demo" },
      { name: "DerivFX-Server", env: "REAL", description: "Deriv (FX) Ltd (Labuan) - Servidor Real" },
      { name: "DerivMauritius-Demo", env: "DEMO", description: "Deriv (Mauritius) Ltd - Conta Demo" },
      { name: "DerivMauritius-Server", env: "REAL", description: "Deriv (Mauritius) Ltd - Servidor Real" }
    ]
  },
  // ==========================================
  // 2. MESAS PROPRIETÁRIAS (PROP FIRMS)
  // ==========================================
  {
    id: "goatfunded",
    broker: "Goat Funded Trader (GFT)",
    category: "Prop Firm",
    domain: "goatfundedtrader.com",
    logoUrl: faviconUrl("goatfundedtrader.com"),
    brandColor: "#10B981",
    shortMark: "GFT",
    popular: true,
    servers: [
      { name: "GoatFunded-Server", env: "REAL", description: "Goat Funded Trader - Servidor Principal 1" },
      { name: "GoatFunded-Server2", env: "REAL", description: "Goat Funded Trader - Servidor 2 (Challenges & Funded)" },
      { name: "GoatFunded-Server3", env: "REAL", description: "Goat Funded Trader - Servidor 3" },
      { name: "GoatFunded-Server4", env: "REAL", description: "Goat Funded Trader - Servidor 4" },
      { name: "GoatFunded-Demo", env: "DEMO", description: "Goat Funded Trader - Conta de Avalia\xE7\xE3o / Demo" },
      { name: "GoatFundedTrader-Server", env: "REAL", description: "GoatFundedTrader Official MT5 Server" },
      { name: "GoatFundedTrader-Server2", env: "REAL", description: "GoatFundedTrader Official MT5 Server 2" }
    ]
  },
  {
    id: "ftmo",
    broker: "FTMO",
    category: "Prop Firm",
    domain: "ftmo.com",
    logoUrl: faviconUrl("ftmo.com"),
    brandColor: "#00C2FF",
    shortMark: "FT",
    popular: true,
    servers: [
      { name: "FTMO-Demo", env: "DEMO", description: "FTMO Challenge / Verification / Free Trial 1" },
      { name: "FTMO-Demo2", env: "DEMO", description: "FTMO Challenge / Verification 2" },
      { name: "FTMO-Demo3", env: "DEMO", description: "FTMO Challenge / Verification 3" },
      { name: "FTMO-Server", env: "REAL", description: "FTMO Funded Account Server 1" },
      { name: "FTMO-Server2", env: "REAL", description: "FTMO Funded Account Server 2" },
      { name: "FTMO-Server3", env: "REAL", description: "FTMO Funded Account Server 3" },
      { name: "FTMO-Server4", env: "REAL", description: "FTMO Funded Account Server 4" },
      { name: "FTMO-Server5", env: "REAL", description: "FTMO Funded Account Server 5" },
      { name: "FTMO-Server6", env: "REAL", description: "FTMO Funded Account Server 6" }
    ]
  },
  {
    id: "fundednext",
    broker: "FundedNext",
    category: "Prop Firm",
    domain: "fundednext.com",
    logoUrl: faviconUrl("fundednext.com"),
    brandColor: "#635BFF",
    shortMark: "FN",
    popular: true,
    servers: [
      { name: "FundedNext-Trial", env: "DEMO", description: "FundedNext Challenge / Evaluation 1" },
      { name: "FundedNext-Trial2", env: "DEMO", description: "FundedNext Challenge / Evaluation 2" },
      { name: "FundedNext-Trial3", env: "DEMO", description: "FundedNext Challenge / Evaluation 3" },
      { name: "FundedNext-Server", env: "REAL", description: "FundedNext Funded / Live Server 1" },
      { name: "FundedNext-Server 2", env: "REAL", description: "FundedNext Funded / Live Server 2" },
      { name: "FundedNext-Server 3", env: "REAL", description: "FundedNext Funded / Live Server 3" },
      { name: "FundedNext-Server 4", env: "REAL", description: "FundedNext Funded / Live Server 4" },
      { name: "FundedNext-Server 5", env: "REAL", description: "FundedNext Funded / Live Server 5" },
      { name: "GrowthNext-Demo", env: "DEMO", description: "GrowthNext / FundedNext Demo" },
      { name: "GrowthNext-Server", env: "REAL", description: "GrowthNext / FundedNext Server" }
    ]
  },
  {
    id: "fundingpips",
    broker: "FundingPips",
    category: "Prop Firm",
    domain: "fundingpips.com",
    logoUrl: faviconUrl("fundingpips.com"),
    brandColor: "#3B82F6",
    shortMark: "FP",
    popular: true,
    servers: [
      { name: "FundingPips-Demo", env: "DEMO", description: "FundingPips Evaluation / Challenge 1" },
      { name: "FundingPips-Demo2", env: "DEMO", description: "FundingPips Evaluation / Challenge 2" },
      { name: "FundingPips-Server", env: "REAL", description: "FundingPips Master / Funded Server 1" },
      { name: "FundingPips-Server2", env: "REAL", description: "FundingPips Master / Funded Server 2" },
      { name: "FundingPips-Server3", env: "REAL", description: "FundingPips Master / Funded Server 3" },
      { name: "FundingPips-Server4", env: "REAL", description: "FundingPips Master / Funded Server 4" },
      { name: "FundingPips2-SIM", env: "DEMO", description: "FundingPips SIM Evaluation Server" }
    ]
  },
  {
    id: "the5ers",
    broker: "The5%ers (Five Percent Online)",
    category: "Prop Firm",
    domain: "the5ers.com",
    logoUrl: faviconUrl("the5ers.com"),
    brandColor: "#F59E0B",
    shortMark: "5%",
    popular: true,
    servers: [
      { name: "FivePercentOnline-Real", env: "REAL", description: "The5ers Official MT5 Server (Evaluation & Funded)" },
      { name: "FivePercentOnline-Demo", env: "DEMO", description: "The5ers Demo / Bootcamp Server" },
      { name: "FivePercentOnline-Server", env: "REAL", description: "The5ers Secondary MT5 Server" }
    ]
  },
  {
    id: "alphacapital",
    broker: "Alpha Capital Group",
    category: "Prop Firm",
    domain: "alphacapitalgroup.uk",
    logoUrl: faviconUrl("alphacapitalgroup.uk"),
    brandColor: "#06B6D4",
    shortMark: "ACG",
    popular: true,
    servers: [
      { name: "AlphaCapitalGroup-Server", env: "REAL", description: "Alpha Capital Group MT5 Server 1" },
      { name: "AlphaCapitalGroup-Server2", env: "REAL", description: "Alpha Capital Group MT5 Server 2" },
      { name: "AlphaCapitalGroup-Demo", env: "DEMO", description: "Alpha Capital Group Assessment / Demo" },
      { name: "ACGMarkets-Live", env: "REAL", description: "ACG Markets Official MT5 Server" },
      { name: "ACGMarkets-Demo", env: "DEMO", description: "ACG Markets Demo / Evaluation" }
    ]
  },
  {
    id: "maven",
    broker: "Maven Trading",
    category: "Prop Firm",
    domain: "maventrading.com",
    logoUrl: faviconUrl("maventrading.com"),
    brandColor: "#8B5CF6",
    shortMark: "MV",
    popular: true,
    servers: [
      { name: "Maven-Server", env: "REAL", description: "Maven Trading MT5 Server 1" },
      { name: "Maven-Server2", env: "REAL", description: "Maven Trading MT5 Server 2" },
      { name: "Maven-Demo", env: "DEMO", description: "Maven Trading Challenge / Demo" },
      { name: "MavenTrade-Server", env: "REAL", description: "MavenTrade Official MT5 Server" }
    ]
  },
  {
    id: "e8markets",
    broker: "E8 Markets (E8 Funding)",
    category: "Prop Firm",
    domain: "e8markets.com",
    logoUrl: faviconUrl("e8markets.com"),
    brandColor: "#38BDF8",
    shortMark: "E8",
    popular: true,
    servers: [
      { name: "E8Markets-Server", env: "REAL", description: "E8 Markets Funded / Evaluation Server" },
      { name: "E8Markets-Demo", env: "DEMO", description: "E8 Markets Trial / Assessment" },
      { name: "E8Funding-Server", env: "REAL", description: "E8 Funding Legacy MT5 Server" }
    ]
  },
  {
    id: "blueguardian",
    broker: "Blue Guardian",
    category: "Prop Firm",
    domain: "blueguardian.com",
    logoUrl: faviconUrl("blueguardian.com"),
    brandColor: "#2563EB",
    shortMark: "BG",
    popular: true,
    servers: [
      { name: "BlueGuardian-Server", env: "REAL", description: "Blue Guardian Official MT5 Server 1" },
      { name: "BlueGuardian-Server2", env: "REAL", description: "Blue Guardian Official MT5 Server 2" },
      { name: "BlueGuardian-Demo", env: "DEMO", description: "Blue Guardian Evaluation / Demo" }
    ]
  },
  {
    id: "fxify",
    broker: "FXIFY",
    category: "Prop Firm",
    domain: "fxify.com",
    logoUrl: faviconUrl("fxify.com"),
    brandColor: "#14B8A6",
    shortMark: "FXI",
    popular: true,
    servers: [
      { name: "FXIFY-Server", env: "REAL", description: "FXIFY Official MT5 Server" },
      { name: "FXIFY-Demo", env: "DEMO", description: "FXIFY Assessment / Demo" },
      { name: "FXPIG-MT5", env: "REAL", description: "FXIFY / FXPIG Liquidity MT5 Server" }
    ]
  },
  {
    id: "fundedtradingplus",
    broker: "Funded Trading Plus",
    category: "Prop Firm",
    domain: "fundedtradingplus.com",
    logoUrl: faviconUrl("fundedtradingplus.com"),
    brandColor: "#10B981",
    shortMark: "FTP",
    popular: true,
    servers: [
      { name: "FundedTradingPlus-Live", env: "REAL", description: "Funded Trading Plus Live / Master Server" },
      { name: "FundedTradingPlus-Demo", env: "DEMO", description: "Funded Trading Plus Evaluation / Demo" }
    ]
  },
  {
    id: "fortraders",
    broker: "For Traders",
    category: "Prop Firm",
    domain: "fortraders.com",
    logoUrl: faviconUrl("fortraders.com"),
    brandColor: "#6366F1",
    shortMark: "4T",
    servers: [
      { name: "fttrading-server", env: "REAL", description: "For Traders Official MT5 Server" },
      { name: "ForTraders-Demo", env: "DEMO", description: "For Traders Challenge / Demo" }
    ]
  },
  {
    id: "fundingtraders",
    broker: "Funding Traders",
    category: "Prop Firm",
    domain: "fundingtraders.com",
    logoUrl: faviconUrl("fundingtraders.com"),
    brandColor: "#8B5CF6",
    shortMark: "FTR",
    servers: [
      { name: "FundingTradersGroup-Server", env: "REAL", description: "Funding Traders Official MT5 Server" },
      { name: "FundingTraders-Demo", env: "DEMO", description: "Funding Traders Evaluation / Demo" }
    ]
  },
  {
    id: "thefundedtrader",
    broker: "The Funded Trader",
    category: "Prop Firm",
    domain: "thefundedtraderprogram.com",
    logoUrl: faviconUrl("thefundedtraderprogram.com"),
    brandColor: "#F59E0B",
    shortMark: "TFT",
    servers: [
      { name: "TheFundedTrader-Server", env: "REAL", description: "The Funded Trader Official MT5 Server" },
      { name: "TheFundedTrader-Demo", env: "DEMO", description: "The Funded Trader Challenge / Demo" }
    ]
  },
  {
    id: "dnafunded",
    broker: "DNA Funded",
    category: "Prop Firm",
    domain: "dnafunded.com",
    logoUrl: faviconUrl("dnafunded.com"),
    brandColor: "#0EA5E9",
    shortMark: "DNA",
    servers: [
      { name: "DNAFunded-Live", env: "REAL", description: "DNA Funded Live / Master Server" },
      { name: "DNAFunded-Demo", env: "DEMO", description: "DNA Funded Challenge / Demo" },
      { name: "DNAMarkets-Live", env: "REAL", description: "DNA Markets MT5 Live" },
      { name: "DNAMarkets-Demo", env: "DEMO", description: "DNA Markets MT5 Demo" }
    ]
  },
  {
    id: "oandaproptrader",
    broker: "OANDA Prop Trader",
    category: "Prop Firm",
    domain: "proptrader.oanda.com",
    logoUrl: faviconUrl("oanda.com"),
    brandColor: "#14B8A6",
    shortMark: "OPT",
    servers: [
      { name: "OANDAPropTrader-Live", env: "REAL", description: "OANDA Prop Trader Funded Server" },
      { name: "OANDAPropTrader-Demo", env: "DEMO", description: "OANDA Prop Trader Challenge / Demo" }
    ]
  },
  {
    id: "brightfunded",
    broker: "BrightFunded",
    category: "Prop Firm",
    domain: "brightfunded.com",
    logoUrl: faviconUrl("brightfunded.com"),
    brandColor: "#FBBF24",
    shortMark: "BF",
    servers: [
      { name: "BrightFunded-Server", env: "REAL", description: "BrightFunded MT5 Server" },
      { name: "BrightFunded-Demo", env: "DEMO", description: "BrightFunded Evaluation / Challenge" }
    ]
  },
  {
    id: "instantfunding",
    broker: "Instant Funding",
    category: "Prop Firm",
    domain: "instantfunding.io",
    logoUrl: faviconUrl("instantfunding.io"),
    brandColor: "#A855F7",
    shortMark: "IF",
    servers: [
      { name: "InstantFunding-Server", env: "REAL", description: "Instant Funding Official MT5 Server" },
      { name: "InstantFunding-Server2", env: "REAL", description: "Instant Funding MT5 Server 2" },
      { name: "InstantFunding-Demo", env: "DEMO", description: "Instant Funding Challenge / Demo" }
    ]
  },
  {
    id: "aquafunded",
    broker: "AquaFunded",
    category: "Prop Firm",
    domain: "aquafunded.com",
    logoUrl: faviconUrl("aquafunded.com"),
    brandColor: "#0EA5E9",
    shortMark: "AQ",
    servers: [
      { name: "AquaFunded-Server", env: "REAL", description: "AquaFunded MT5 Server 1" },
      { name: "AquaFunded-Server2", env: "REAL", description: "AquaFunded MT5 Server 2" },
      { name: "AquaFunded-Demo", env: "DEMO", description: "AquaFunded Evaluation / Demo" }
    ]
  },
  {
    id: "myfundedfx",
    broker: "MyFundedFX (SeacrestFunded)",
    category: "Prop Firm",
    domain: "myfundedfx.com",
    logoUrl: faviconUrl("myfundedfx.com"),
    brandColor: "#3B82F6",
    shortMark: "MFFX",
    servers: [
      { name: "SeacrestMarkets-MT5", env: "REAL", description: "MyFundedFX / Seacrest Markets MT5 Server" },
      { name: "SeacrestMarkets-Demo", env: "DEMO", description: "MyFundedFX / Seacrest Markets MT5 Demo" },
      { name: "MyFundedFX-Server", env: "REAL", description: "MyFundedFX Official Server" },
      { name: "MyFundedFX-Demo", env: "DEMO", description: "MyFundedFX Challenge / Demo" }
    ]
  },
  {
    id: "thinkcapital",
    broker: "ThinkCapital",
    category: "Prop Firm",
    domain: "thinkcapital.com",
    logoUrl: faviconUrl("thinkcapital.com"),
    brandColor: "#10B981",
    shortMark: "TC",
    servers: [
      { name: "ThinkCapital-Server", env: "REAL", description: "ThinkCapital MT5 Live / Funded" },
      { name: "ThinkCapital-Demo", env: "DEMO", description: "ThinkCapital Evaluation / Demo" },
      { name: "ThinkMarkets-Demo", env: "DEMO", description: "ThinkMarkets / ThinkCapital Demo" }
    ]
  },
  {
    id: "fintokei",
    broker: "Fintokei",
    category: "Prop Firm",
    domain: "fintokei.com",
    logoUrl: faviconUrl("fintokei.com"),
    brandColor: "#6366F1",
    shortMark: "FK",
    servers: [
      { name: "Fintokei-Server", env: "REAL", description: "Fintokei ProTrader / Funded Server" },
      { name: "Fintokei-Demo", env: "DEMO", description: "Fintokei Evaluation / Trial" },
      { name: "PurpleTrading-MT5", env: "REAL", description: "Fintokei / Purple Trading MT5" }
    ]
  },
  {
    id: "cti",
    broker: "City Traders Imperium (CTI)",
    category: "Prop Firm",
    domain: "citytradersimperium.com",
    logoUrl: faviconUrl("citytradersimperium.com"),
    brandColor: "#F59E0B",
    shortMark: "CTI",
    servers: [
      { name: "CityTradersImperium-Server", env: "REAL", description: "CTI Funded MT5 Server" },
      { name: "CityTradersImperium-Demo", env: "DEMO", description: "CTI Evaluation / Challenge" }
    ]
  },
  {
    id: "larkfunding",
    broker: "Lark Funding",
    category: "Prop Firm",
    domain: "larkfunding.com",
    logoUrl: faviconUrl("larkfunding.com"),
    brandColor: "#EC4899",
    shortMark: "LF",
    servers: [
      { name: "LarkFunding-Server", env: "REAL", description: "Lark Funding MT5 Server" },
      { name: "LarkFunding-Demo", env: "DEMO", description: "Lark Funding Evaluation" }
    ]
  },
  {
    id: "audacity",
    broker: "Audacity Capital",
    category: "Prop Firm",
    domain: "audacitycapital.co.uk",
    logoUrl: faviconUrl("audacitycapital.co.uk"),
    brandColor: "#0EA5E9",
    shortMark: "AU",
    servers: [
      { name: "AudacityCapital-Server", env: "REAL", description: "Audacity Capital Funded Trader Server" },
      { name: "AudacityCapital-Demo", env: "DEMO", description: "Audacity Capital Ability Challenge" }
    ]
  },
  {
    id: "toptier",
    broker: "TopTier Trader",
    category: "Prop Firm",
    domain: "toptiertrader.com",
    logoUrl: faviconUrl("toptiertrader.com"),
    brandColor: "#EF4444",
    shortMark: "TT",
    servers: [
      { name: "TopTierTrader-Server", env: "REAL", description: "TopTier Trader Funded Server" },
      { name: "TopTierTrader-Demo", env: "DEMO", description: "TopTier Trader Challenge" }
    ]
  },
  {
    id: "blueberryfunded",
    broker: "Blueberry Funded",
    category: "Prop Firm",
    domain: "blueberryfunded.com",
    logoUrl: faviconUrl("blueberryfunded.com"),
    brandColor: "#3B82F6",
    shortMark: "BBF",
    servers: [
      { name: "BlueberryFunded-Server", env: "REAL", description: "Blueberry Funded Live / Master Server" },
      { name: "BlueberryFunded-Demo", env: "DEMO", description: "Blueberry Funded Challenge" },
      { name: "BlueberryMarkets-Demo", env: "DEMO", description: "Blueberry Markets MT5 Demo" },
      { name: "BlueberryMarkets-Live", env: "REAL", description: "Blueberry Markets MT5 Live" }
    ]
  },
  // ==========================================
  // 3. CORRETORAS FOREX / ECN / MULTIMERCADO
  // ==========================================
  {
    id: "exness",
    broker: "Exness",
    category: "Forex / ECN",
    domain: "exness.com",
    logoUrl: faviconUrl("exness.com"),
    brandColor: "#FFCF01",
    shortMark: "EX",
    popular: true,
    servers: [
      ...buildNumberedServers({
        firstName: "Exness-MT5Trial",
        numberedPrefix: "Exness-MT5Trial",
        start: 2,
        end: 20,
        env: "DEMO",
        descriptionPrefix: "Exness Trial / Demo"
      }),
      ...buildNumberedServers({
        firstName: "Exness-MT5Real",
        numberedPrefix: "Exness-MT5Real",
        start: 2,
        end: 45,
        env: "REAL",
        descriptionPrefix: "Exness Real"
      }),
      { name: "ExnessKE-MT5Trial", env: "DEMO", description: "Exness Kenya (CMA) - Trial / Demo" },
      { name: "ExnessKE-MT5Real", env: "REAL", description: "Exness Kenya (CMA) - Real" },
      { name: "ExnessZA-MT5Trial", env: "DEMO", description: "Exness South Africa (FSCA) - Trial / Demo" },
      { name: "ExnessZA-MT5Real", env: "REAL", description: "Exness South Africa (FSCA) - Real" },
      { name: "ExnessEU-MT5Trial", env: "DEMO", description: "Exness Europe (CySEC) - Trial / Demo" },
      { name: "ExnessEU-MT5Real", env: "REAL", description: "Exness Europe (CySEC) - Real" },
      { name: "ExnessUK-MT5Trial", env: "DEMO", description: "Exness UK (FCA) - Trial / Demo" },
      { name: "ExnessUK-MT5Real", env: "REAL", description: "Exness UK (FCA) - Real" }
    ]
  },
  {
    id: "xm",
    broker: "XM Global",
    category: "Forex / ECN",
    domain: "xm.com",
    logoUrl: faviconUrl("xm.com"),
    brandColor: "#E31E24",
    shortMark: "XM",
    popular: true,
    servers: [
      ...buildNumberedServers({
        firstName: "XMGlobal-MT5",
        numberedPrefix: "XMGlobal-MT5 ",
        start: 2,
        end: 22,
        env: "REAL",
        descriptionPrefix: "XM Global MT5 Real / Demo"
      }),
      { name: "XM.COM-MT5", env: "REAL", description: "XM.COM Official MT5 Server" },
      { name: "XMMena-MT5", env: "REAL", description: "XM MENA Regional MT5 Server" }
    ]
  },
  {
    id: "icmarkets",
    broker: "IC Markets",
    category: "Forex / ECN",
    domain: "icmarkets.com",
    logoUrl: faviconUrl("icmarkets.com"),
    brandColor: "#22C55E",
    shortMark: "IC",
    popular: true,
    servers: [
      { name: "ICMarketsSC-Demo", env: "DEMO", description: "IC Markets Global (SC) Demo" },
      { name: "ICMarketsSC-MT5", env: "REAL", description: "IC Markets Global (SC) Real 1" },
      { name: "ICMarketsSC-MT5-2", env: "REAL", description: "IC Markets Global (SC) Real 2" },
      { name: "ICMarketsSC-MT5-3", env: "REAL", description: "IC Markets Global (SC) Real 3" },
      { name: "ICMarketsSC-MT5-4", env: "REAL", description: "IC Markets Global (SC) Real 4" },
      { name: "ICMarketsSC-MT5-5", env: "REAL", description: "IC Markets Global (SC) Real 5" },
      { name: "ICMarketsSC-MT5-6", env: "REAL", description: "IC Markets Global (SC) Real 6" },
      { name: "ICMarketsEU-Demo", env: "DEMO", description: "IC Markets EU Demo" },
      { name: "ICMarketsEU-MT5", env: "REAL", description: "IC Markets EU Real 1" },
      { name: "ICMarketsEU-MT5-2", env: "REAL", description: "IC Markets EU Real 2" },
      { name: "ICMarketsAU-Demo", env: "DEMO", description: "IC Markets Australia Demo" },
      { name: "ICMarketsAU-MT5", env: "REAL", description: "IC Markets Australia Real 1" },
      { name: "ICMarketsAU-MT5-2", env: "REAL", description: "IC Markets Australia Real 2" }
    ]
  },
  {
    id: "pepperstone",
    broker: "Pepperstone",
    category: "Forex / ECN",
    domain: "pepperstone.com",
    logoUrl: faviconUrl("pepperstone.com"),
    brandColor: "#FF5722",
    shortMark: "PS",
    popular: true,
    servers: [
      { name: "Pepperstone-Demo", env: "DEMO", description: "Pepperstone Global Demo" },
      { name: "Pepperstone-MT5-Live01", env: "REAL", description: "Pepperstone Global Live 01" },
      { name: "Pepperstone-MT5-Live02", env: "REAL", description: "Pepperstone Global Live 02" },
      { name: "Pepperstone-MT5-Live03", env: "REAL", description: "Pepperstone Global Live 03" },
      { name: "PepperstoneUK-Demo", env: "DEMO", description: "Pepperstone UK Demo" },
      { name: "PepperstoneUK-Live", env: "REAL", description: "Pepperstone UK Live" },
      { name: "PepperstoneEU-Demo", env: "DEMO", description: "Pepperstone EU Demo" },
      { name: "PepperstoneEU-Live", env: "REAL", description: "Pepperstone EU Live" },
      { name: "PepperstoneAU-Demo", env: "DEMO", description: "Pepperstone Australia Demo" },
      { name: "PepperstoneAU-Live", env: "REAL", description: "Pepperstone Australia Live" }
    ]
  },
  {
    id: "vantage",
    broker: "Vantage Markets",
    category: "Forex / ECN",
    domain: "vantagemarkets.com",
    logoUrl: faviconUrl("vantagemarkets.com"),
    brandColor: "#E11D48",
    shortMark: "VM",
    popular: true,
    servers: [
      { name: "VantageInternational-Demo", env: "DEMO", description: "Vantage International Demo" },
      { name: "VantageInternational-Live", env: "REAL", description: "Vantage International Live 1" },
      { name: "VantageInternational-Live 2", env: "REAL", description: "Vantage International Live 2" },
      { name: "VantageInternational-Live 3", env: "REAL", description: "Vantage International Live 3" },
      { name: "VantageInternational-Live 4", env: "REAL", description: "Vantage International Live 4" },
      { name: "VantageInternational-Live 5", env: "REAL", description: "Vantage International Live 5" },
      { name: "VantageGlobalPrime-Demo", env: "DEMO", description: "Vantage Global Prime Demo" },
      { name: "VantageGlobalPrime-Live", env: "REAL", description: "Vantage Global Prime Live" }
    ]
  },
  {
    id: "hfm",
    broker: "HFM (HF Markets / HotForex)",
    category: "Forex / ECN",
    domain: "hfm.com",
    logoUrl: faviconUrl("hfm.com"),
    brandColor: "#DC2626",
    shortMark: "HF",
    popular: true,
    servers: [
      { name: "HFMarketsGlobal-Demo", env: "DEMO", description: "HFM Global MT5 Demo" },
      ...buildNumberedServers({
        firstName: "HFMarketsGlobal-Live1",
        numberedPrefix: "HFMarketsGlobal-Live",
        start: 1,
        end: 20,
        env: "REAL",
        descriptionPrefix: "HFM Global Live",
        includeUnnumberedFirst: false
      }),
      { name: "HFMarketsSV-Demo", env: "DEMO", description: "HFM (SV) Demo" },
      { name: "HFMarketsSV-Live", env: "REAL", description: "HFM (SV) Live 1" },
      { name: "HFMarketsSV-Live2", env: "REAL", description: "HFM (SV) Live 2" },
      { name: "HFMarketsSA-Demo", env: "DEMO", description: "HFM South Africa Demo" },
      { name: "HFMarketsSA-Live", env: "REAL", description: "HFM South Africa Live 1" },
      { name: "HFMarketsSA-Live2", env: "REAL", description: "HFM South Africa Live 2" },
      { name: "HFMarketsKE-Demo", env: "DEMO", description: "HFM Kenya Demo" },
      { name: "HFMarketsKE-Live", env: "REAL", description: "HFM Kenya Live" }
    ]
  },
  {
    id: "fbs",
    broker: "FBS",
    category: "Forex / ECN",
    domain: "fbs.com",
    logoUrl: faviconUrl("fbs.com"),
    brandColor: "#16A34A",
    shortMark: "FB",
    popular: true,
    servers: [
      { name: "FBS-Demo", env: "DEMO", description: "FBS MT5 Demo" },
      { name: "FBS-Real", env: "REAL", description: "FBS MT5 Real 1" },
      { name: "FBS-Real-2", env: "REAL", description: "FBS Real 2" },
      { name: "FBS-Real-3", env: "REAL", description: "FBS Real 3" },
      { name: "FBS-Real-4", env: "REAL", description: "FBS Real 4" },
      { name: "FBS-Real-5", env: "REAL", description: "FBS Real 5" }
    ]
  },
  {
    id: "justmarkets",
    broker: "JustMarkets",
    category: "Forex / ECN",
    domain: "justmarkets.com",
    logoUrl: faviconUrl("justmarkets.com"),
    brandColor: "#2563EB",
    shortMark: "JM",
    popular: true,
    servers: [
      { name: "JustMarkets-Demo", env: "DEMO", description: "JustMarkets Demo 1" },
      { name: "JustMarkets-Demo2", env: "DEMO", description: "JustMarkets Demo 2" },
      { name: "JustMarkets-Demo3", env: "DEMO", description: "JustMarkets Demo 3" },
      { name: "JustMarkets-Live", env: "REAL", description: "JustMarkets Live 1" },
      { name: "JustMarkets-Live2", env: "REAL", description: "JustMarkets Live 2" },
      { name: "JustMarkets-Live3", env: "REAL", description: "JustMarkets Live 3" },
      { name: "JustMarkets-Live4", env: "REAL", description: "JustMarkets Live 4" },
      { name: "JustMarkets-Live5", env: "REAL", description: "JustMarkets Live 5" }
    ]
  },
  {
    id: "octafx",
    broker: "Octa (OctaFX)",
    category: "Forex / ECN",
    domain: "octafx.com",
    logoUrl: faviconUrl("octafx.com"),
    brandColor: "#3B82F6",
    shortMark: "OC",
    popular: true,
    servers: [
      { name: "OctaFX-Demo", env: "DEMO", description: "OctaFX MT5 Demo" },
      { name: "OctaFX-Real", env: "REAL", description: "OctaFX MT5 Real 1" },
      { name: "OctaFX-Real2", env: "REAL", description: "OctaFX MT5 Real 2" },
      { name: "OctaFX-Real3", env: "REAL", description: "OctaFX MT5 Real 3" },
      { name: "OctaMarkets-Demo", env: "DEMO", description: "Octa Markets MT5 Demo" },
      { name: "OctaMarkets-Real", env: "REAL", description: "Octa Markets MT5 Real" }
    ]
  },
  {
    id: "tickmill",
    broker: "Tickmill",
    category: "Forex / ECN",
    domain: "tickmill.com",
    logoUrl: faviconUrl("tickmill.com"),
    brandColor: "#EF4444",
    shortMark: "TM",
    popular: true,
    servers: [
      { name: "Tickmill-Demo", env: "DEMO", description: "Tickmill Global Demo" },
      { name: "Tickmill-Live", env: "REAL", description: "Tickmill Global Live 1" },
      { name: "Tickmill-Live02", env: "REAL", description: "Tickmill Global Live 02" },
      { name: "TickmillUK-Demo", env: "DEMO", description: "Tickmill UK Demo" },
      { name: "TickmillUK-Live", env: "REAL", description: "Tickmill UK Live" },
      { name: "TickmillEU-Demo", env: "DEMO", description: "Tickmill EU Demo" },
      { name: "TickmillEU-Live", env: "REAL", description: "Tickmill EU Live" },
      { name: "TickmillSA-Demo", env: "DEMO", description: "Tickmill South Africa Demo" },
      { name: "TickmillSA-Live", env: "REAL", description: "Tickmill South Africa Live" }
    ]
  },
  {
    id: "roboforex",
    broker: "RoboForex",
    category: "Forex / ECN",
    domain: "roboforex.com",
    logoUrl: faviconUrl("roboforex.com"),
    brandColor: "#0284C7",
    shortMark: "RF",
    servers: [
      { name: "RoboForex-Demo", env: "DEMO", description: "RoboForex MT5 Demo" },
      { name: "RoboForex-DemoPro", env: "DEMO", description: "RoboForex MT5 Demo Pro" },
      { name: "RoboForex-ECN", env: "REAL", description: "RoboForex ECN / Prime" },
      { name: "RoboForex-Pro", env: "REAL", description: "RoboForex Pro / Standard" },
      { name: "RoboForex-Prime", env: "REAL", description: "RoboForex Prime Account" }
    ]
  },
  {
    id: "eightcap",
    broker: "Eightcap",
    category: "Forex / ECN",
    domain: "eightcap.com",
    logoUrl: faviconUrl("eightcap.com"),
    brandColor: "#10B981",
    shortMark: "8C",
    servers: [
      { name: "Eightcap-Demo", env: "DEMO", description: "Eightcap Global Demo" },
      { name: "Eightcap-Real", env: "REAL", description: "Eightcap Global Real 1" },
      { name: "Eightcap-Real-2", env: "REAL", description: "Eightcap Global Real 2" },
      { name: "Eightcap-Live", env: "REAL", description: "Eightcap MT5 Live" },
      { name: "EightcapGlobal-Demo", env: "DEMO", description: "Eightcap Global SCB Demo" },
      { name: "EightcapGlobal-Live", env: "REAL", description: "Eightcap Global SCB Live" }
    ]
  },
  {
    id: "fusionmarkets",
    broker: "Fusion Markets",
    category: "Forex / ECN",
    domain: "fusionmarkets.com",
    logoUrl: faviconUrl("fusionmarkets.com"),
    brandColor: "#0EA5E9",
    shortMark: "FM",
    popular: true,
    servers: [
      { name: "FusionMarkets-Demo", env: "DEMO", description: "Fusion Markets MT5 Demo 1" },
      { name: "FusionMarkets-Demo 2", env: "DEMO", description: "Fusion Markets MT5 Demo 2" },
      { name: "FusionMarkets-Live", env: "REAL", description: "Fusion Markets MT5 Live 1" },
      { name: "FusionMarkets-Live 2", env: "REAL", description: "Fusion Markets MT5 Live 2" },
      { name: "FusionMarkets-Live 3", env: "REAL", description: "Fusion Markets MT5 Live 3" }
    ]
  },
  {
    id: "fxtm",
    broker: "FXTM (ForexTime)",
    category: "Forex / ECN",
    domain: "forextime.com",
    logoUrl: faviconUrl("forextime.com"),
    brandColor: "#F97316",
    shortMark: "FXT",
    popular: true,
    servers: [
      { name: "ForexTimeFXTM-Demo01", env: "DEMO", description: "FXTM MT5 Demo 01" },
      { name: "ForexTimeFXTM-Demo02", env: "DEMO", description: "FXTM MT5 Demo 02" },
      { name: "ForexTimeFXTM-Live01", env: "REAL", description: "FXTM MT5 Live 01" },
      { name: "ForexTimeFXTM-Live02", env: "REAL", description: "FXTM MT5 Live 02" }
    ]
  },
  {
    id: "startrader",
    broker: "STARTRADER",
    category: "Forex / ECN",
    domain: "startrader.com",
    logoUrl: faviconUrl("startrader.com"),
    brandColor: "#1D4ED8",
    shortMark: "ST",
    servers: [
      { name: "STARTRADER-Demo", env: "DEMO", description: "STARTRADER MT5 Demo" },
      { name: "STARTRADER-Live", env: "REAL", description: "STARTRADER MT5 Live 1" },
      { name: "STARTRADER-Live2", env: "REAL", description: "STARTRADER MT5 Live 2" },
      { name: "STARTRADER-Live3", env: "REAL", description: "STARTRADER MT5 Live 3" },
      { name: "STARTRADER-Live4", env: "REAL", description: "STARTRADER MT5 Live 4" },
      { name: "STARTRADERFinancial-Demo", env: "DEMO", description: "STARTRADER Financial Demo" },
      { name: "STARTRADERFinancial-Live", env: "REAL", description: "STARTRADER Financial Live" }
    ]
  },
  {
    id: "dooprime",
    broker: "Doo Prime",
    category: "Forex / ECN",
    domain: "dooprime.com",
    logoUrl: faviconUrl("dooprime.com"),
    brandColor: "#DC2626",
    shortMark: "DP",
    servers: [
      { name: "DooPrime-Demo", env: "DEMO", description: "Doo Prime Global Demo" },
      { name: "DPrimeVU-Demo", env: "DEMO", description: "Doo Prime Vanuatu Demo" },
      ...buildNumberedServers({
        firstName: "DooPrime-Live",
        numberedPrefix: "DooPrime-Live ",
        start: 2,
        end: 7,
        env: "REAL",
        descriptionPrefix: "Doo Prime Live"
      })
    ]
  },
  {
    id: "monetamarkets",
    broker: "Moneta Markets",
    category: "Forex / ECN",
    domain: "monetamarkets.com",
    logoUrl: faviconUrl("monetamarkets.com"),
    brandColor: "#2563EB",
    shortMark: "MM",
    servers: [
      { name: "MonetaMarkets-Demo", env: "DEMO", description: "Moneta Markets MT5 Demo" },
      { name: "MonetaMarkets-Live", env: "REAL", description: "Moneta Markets MT5 Live 1" },
      { name: "MonetaMarkets-Live 2", env: "REAL", description: "Moneta Markets MT5 Live 2" }
    ]
  },
  {
    id: "activtrades",
    broker: "ActivTrades",
    category: "Forex / ECN",
    domain: "activtrades.com",
    logoUrl: faviconUrl("activtrades.com"),
    brandColor: "#0284C7",
    shortMark: "AT",
    servers: [
      { name: "ActivTrades-Demo", env: "DEMO", description: "ActivTrades UK / EU Demo" },
      { name: "ActivTrades-Live", env: "REAL", description: "ActivTrades UK / EU Live" },
      { name: "ActivTradesCorp-Demo", env: "DEMO", description: "ActivTrades Global Corp Demo" },
      { name: "ActivTradesCorp-Live", env: "REAL", description: "ActivTrades Global Corp Live" }
    ]
  },
  {
    id: "blackbull",
    broker: "BlackBull Markets",
    category: "Forex / ECN",
    domain: "blackbull.com",
    logoUrl: faviconUrl("blackbull.com"),
    brandColor: "#3B82F6",
    shortMark: "BB",
    servers: [
      { name: "BlackBullMarkets-Demo", env: "DEMO", description: "BlackBull Markets MT5 Demo" },
      { name: "BlackBullMarkets-Live", env: "REAL", description: "BlackBull Markets MT5 Live 1" },
      { name: "BlackBullMarkets-Live2", env: "REAL", description: "BlackBull Markets MT5 Live 2" },
      { name: "BlackBullMarkets-Live3", env: "REAL", description: "BlackBull Markets MT5 Live 3" }
    ]
  },
  {
    id: "thinkmarkets",
    broker: "ThinkMarkets",
    category: "Forex / ECN",
    domain: "thinkmarkets.com",
    logoUrl: faviconUrl("thinkmarkets.com"),
    brandColor: "#22C55E",
    shortMark: "TMK",
    servers: [
      { name: "ThinkMarkets-Demo", env: "DEMO", description: "ThinkMarkets MT5 Demo" },
      { name: "ThinkMarkets-Live", env: "REAL", description: "ThinkMarkets MT5 Live 1" },
      { name: "ThinkMarkets-Live2", env: "REAL", description: "ThinkMarkets MT5 Live 2" },
      { name: "ThinkMarketsUK-Live", env: "REAL", description: "ThinkMarkets UK Live" },
      { name: "ThinkMarketsAU-Live", env: "REAL", description: "ThinkMarkets Australia Live" }
    ]
  },
  {
    id: "axi",
    broker: "Axi",
    category: "Forex / ECN",
    domain: "axi.com",
    logoUrl: faviconUrl("axi.com"),
    brandColor: "#EF4444",
    shortMark: "AXI",
    servers: [
      { name: "Axi-Demo", env: "DEMO", description: "Axi Global MT5 Demo" },
      { name: "Axi-Live", env: "REAL", description: "Axi Global MT5 Live" },
      { name: "Axi-US02-Demo", env: "DEMO", description: "Axi US02 MT5 Demo" },
      { name: "Axi-US02-Live", env: "REAL", description: "Axi US02 MT5 Live" },
      { name: "Axi-US03-Demo", env: "DEMO", description: "Axi US03 MT5 Demo" },
      { name: "Axi-US03-Live", env: "REAL", description: "Axi US03 MT5 Live" }
    ]
  },
  {
    id: "tmgm",
    broker: "TMGM",
    category: "Forex / ECN",
    domain: "tmgm.com",
    logoUrl: faviconUrl("tmgm.com"),
    brandColor: "#0284C7",
    shortMark: "TMG",
    servers: [
      { name: "TMGM-Demo", env: "DEMO", description: "TMGM MT5 Demo" },
      { name: "TMGM-Live", env: "REAL", description: "TMGM MT5 Live 1" },
      { name: "TMGM-Live2", env: "REAL", description: "TMGM MT5 Live 2" },
      { name: "TMGM-Live3", env: "REAL", description: "TMGM MT5 Live 3" },
      { name: "TMGM-Live4", env: "REAL", description: "TMGM MT5 Live 4" }
    ]
  },
  {
    id: "vtmarkets",
    broker: "VT Markets",
    category: "Forex / ECN",
    domain: "vtmarkets.com",
    logoUrl: faviconUrl("vtmarkets.com"),
    brandColor: "#0EA5E9",
    shortMark: "VT",
    servers: [
      { name: "VTMarkets-Demo", env: "DEMO", description: "VT Markets MT5 Demo" },
      { name: "VTMarkets-Live", env: "REAL", description: "VT Markets MT5 Live 1" },
      { name: "VTMarkets-Live 2", env: "REAL", description: "VT Markets MT5 Live 2" },
      { name: "VTMarkets-Live 3", env: "REAL", description: "VT Markets MT5 Live 3" },
      { name: "VTMarkets-Live 4", env: "REAL", description: "VT Markets MT5 Live 4" }
    ]
  },
  {
    id: "fxgt",
    broker: "FXGT",
    category: "Forex / ECN",
    domain: "fxgt.com",
    logoUrl: faviconUrl("fxgt.com"),
    brandColor: "#10B981",
    shortMark: "GT",
    servers: [
      { name: "FXGT-Demo", env: "DEMO", description: "FXGT MT5 Demo" },
      ...buildNumberedServers({
        firstName: "FXGT-Live",
        numberedPrefix: "FXGT-Live",
        start: 2,
        end: 6,
        env: "REAL",
        descriptionPrefix: "FXGT MT5 Live"
      })
    ]
  },
  {
    id: "fxpro",
    broker: "FxPro",
    category: "Forex / ECN",
    domain: "fxpro.com",
    logoUrl: faviconUrl("fxpro.com"),
    brandColor: "#E11D48",
    shortMark: "FX",
    servers: [
      { name: "FxPro-MT5 Demo", env: "DEMO", description: "FxPro MT5 Demo" },
      { name: "FxPro-MT5", env: "REAL", description: "FxPro MT5 Live 1" },
      { name: "FxPro-MT5 Live02", env: "REAL", description: "FxPro MT5 Live 02" },
      { name: "FxPro-MT5 Live03", env: "REAL", description: "FxPro MT5 Live 03" }
    ]
  },
  {
    id: "avatrade",
    broker: "AvaTrade",
    category: "Forex / ECN",
    domain: "avatrade.com",
    logoUrl: faviconUrl("avatrade.com"),
    brandColor: "#2563EB",
    shortMark: "AV",
    servers: [
      { name: "AvaTrade-Demo", env: "DEMO", description: "AvaTrade MT5 Demo" },
      { name: "AvaTrade-Real", env: "REAL", description: "AvaTrade MT5 Real 1" },
      { name: "AvaTrade-Real 2", env: "REAL", description: "AvaTrade MT5 Real 2" },
      { name: "AvaTrade-Real 3", env: "REAL", description: "AvaTrade MT5 Real 3" }
    ]
  },
  {
    id: "oanda",
    broker: "OANDA",
    category: "Forex / ECN",
    domain: "oanda.com",
    logoUrl: faviconUrl("oanda.com"),
    brandColor: "#14B8A6",
    shortMark: "OA",
    servers: [
      { name: "OANDA-Demo-1", env: "DEMO", description: "OANDA MT5 Demo 1" },
      { name: "OANDA-Demo-2", env: "DEMO", description: "OANDA MT5 Demo 2" },
      { name: "OANDA-Live-1", env: "REAL", description: "OANDA MT5 Live 1" },
      { name: "OANDA-Live-2", env: "REAL", description: "OANDA MT5 Live 2" },
      { name: "OGM-MT5-Demo", env: "DEMO", description: "OANDA Global Markets Demo" },
      { name: "OGM-MT5-1", env: "REAL", description: "OANDA Global Markets MT5 Live" }
    ]
  },
  {
    id: "fpmarkets",
    broker: "FP Markets",
    category: "Forex / ECN",
    domain: "fpmarkets.com",
    logoUrl: faviconUrl("fpmarkets.com"),
    brandColor: "#0EA5E9",
    shortMark: "FP",
    servers: [
      { name: "FPMarketsLLC-Demo", env: "DEMO", description: "FP Markets LLC Demo" },
      { name: "FPMarketsLLC-Live", env: "REAL", description: "FP Markets LLC Live 1" },
      { name: "FPMarketsLLC-Live2", env: "REAL", description: "FP Markets LLC Live 2" },
      { name: "FPMarkets-Demo", env: "DEMO", description: "FP Markets AU / EU Demo" },
      { name: "FPMarkets-Live", env: "REAL", description: "FP Markets AU / EU Live" }
    ]
  },
  {
    id: "puprime",
    broker: "PU Prime",
    category: "Forex / ECN",
    domain: "puprime.com",
    logoUrl: faviconUrl("puprime.com"),
    brandColor: "#6366F1",
    shortMark: "PU",
    servers: [
      { name: "PUPrime-Demo", env: "DEMO", description: "PU Prime Demo" },
      ...buildNumberedServers({
        firstName: "PUPrime-Live",
        numberedPrefix: "PUPrime-Live",
        start: 2,
        end: 5,
        env: "REAL",
        descriptionPrefix: "PU Prime Live"
      })
    ]
  },
  {
    id: "weltrade",
    broker: "Weltrade",
    category: "Forex / ECN",
    domain: "weltrade.com",
    logoUrl: faviconUrl("weltrade.com"),
    brandColor: "#F97316",
    shortMark: "WT",
    servers: [
      { name: "Weltrade-Demo", env: "DEMO", description: "Weltrade MT5 Demo (SyntX & Forex)" },
      { name: "Weltrade-Real", env: "REAL", description: "Weltrade MT5 Real 1" },
      { name: "Weltrade-Real2", env: "REAL", description: "Weltrade MT5 Real 2" },
      { name: "Weltrade-Live", env: "REAL", description: "Weltrade MT5 Live" }
    ]
  },
  {
    id: "litefinance",
    broker: "LiteFinance",
    category: "Forex / ECN",
    domain: "litefinance.org",
    logoUrl: faviconUrl("litefinance.org"),
    brandColor: "#3B82F6",
    shortMark: "LF",
    servers: [
      { name: "LiteFinance-MT5-Demo", env: "DEMO", description: "LiteFinance MT5 Demo" },
      { name: "LiteFinance-MT5-Live", env: "REAL", description: "LiteFinance MT5 Live 1" },
      { name: "LiteFinance-MT5-Live2", env: "REAL", description: "LiteFinance MT5 Live 2" },
      { name: "LiteFinance-MT5-Live3", env: "REAL", description: "LiteFinance MT5 Live 3" }
    ]
  },
  {
    id: "headway",
    broker: "Headway",
    category: "Forex / ECN",
    domain: "hw.site",
    logoUrl: faviconUrl("hw.site"),
    brandColor: "#F97316",
    shortMark: "HW",
    servers: [
      { name: "Headway-Demo", env: "DEMO", description: "Headway MT5 Demo" },
      { name: "Headway-Real", env: "REAL", description: "Headway MT5 Real 1" },
      { name: "Headway-Real2", env: "REAL", description: "Headway MT5 Real 2" },
      { name: "Headway-Live", env: "REAL", description: "Headway MT5 Live" }
    ]
  },
  {
    id: "admirals",
    broker: "Admirals (Admiral Markets)",
    category: "Forex / ECN",
    domain: "admiralmarkets.com",
    logoUrl: faviconUrl("admiralmarkets.com"),
    brandColor: "#2563EB",
    shortMark: "AD",
    servers: [
      { name: "AdmiralsGroup-Demo", env: "DEMO", description: "Admirals Group MT5 Demo" },
      { name: "AdmiralsGroup-Live", env: "REAL", description: "Admirals Group MT5 Live 1" },
      { name: "AdmiralsGroup-Live2", env: "REAL", description: "Admirals Group MT5 Live 2" },
      { name: "AdmiralMarkets-Demo", env: "DEMO", description: "Admiral Markets Legacy Demo" },
      { name: "AdmiralMarkets-Live", env: "REAL", description: "Admiral Markets Legacy Live" }
    ]
  },
  {
    id: "equiti",
    broker: "Equiti",
    category: "Forex / ECN",
    domain: "equiti.com",
    logoUrl: faviconUrl("equiti.com"),
    brandColor: "#0EA5E9",
    shortMark: "EQ",
    servers: [
      { name: "EquitiBrokerageSC-Demo", env: "DEMO", description: "Equiti Seychelles Demo" },
      { name: "EquitiBrokerageSC-Live", env: "REAL", description: "Equiti Seychelles Live" },
      { name: "EquitiGroupLtd-Live", env: "REAL", description: "Equiti Group Global Live" }
    ]
  },
  {
    id: "multibank",
    broker: "MultiBank Group (MEX)",
    category: "Forex / ECN",
    domain: "multibankfx.com",
    logoUrl: faviconUrl("multibankfx.com"),
    brandColor: "#F59E0B",
    shortMark: "MB",
    servers: [
      { name: "MEXAtlantic-Demo", env: "DEMO", description: "MultiBank / MEX Atlantic Demo" },
      { name: "MEXAtlantic-Real", env: "REAL", description: "MultiBank / MEX Atlantic Real 1" },
      { name: "MEXAtlantic-Real-2", env: "REAL", description: "MultiBank / MEX Atlantic Real 2" },
      { name: "MEXGroup-Demo", env: "DEMO", description: "MultiBank / MEX Group Demo" },
      { name: "MEXGroup-Live", env: "REAL", description: "MultiBank / MEX Group Live" }
    ]
  },
  {
    id: "atfx",
    broker: "ATFX",
    category: "Forex / ECN",
    domain: "atfx.com",
    logoUrl: faviconUrl("atfx.com"),
    brandColor: "#F97316",
    shortMark: "ATFX",
    servers: [
      { name: "ATFX-Demo", env: "DEMO", description: "ATFX Global MT5 Demo" },
      { name: "ATFX-Live", env: "REAL", description: "ATFX Global MT5 Live" },
      { name: "ATFXGM-Demo", env: "DEMO", description: "ATFX Global Markets Demo" },
      { name: "ATFXGM-Live", env: "REAL", description: "ATFX Global Markets Live" }
    ]
  },
  {
    id: "alpari",
    broker: "Alpari",
    category: "Forex / ECN",
    domain: "alpari.com",
    logoUrl: faviconUrl("alpari.com"),
    brandColor: "#2563EB",
    shortMark: "AL",
    servers: [
      { name: "Alpari-MT5-Demo", env: "DEMO", description: "Alpari MT5 Demo" },
      { name: "Alpari-MT5", env: "REAL", description: "Alpari MT5 Live" }
    ]
  },
  {
    id: "amarkets",
    broker: "AMarkets",
    category: "Forex / ECN",
    domain: "amarkets.com",
    logoUrl: faviconUrl("amarkets.com"),
    brandColor: "#F97316",
    shortMark: "AM",
    servers: [
      { name: "AMarkets-Demo", env: "DEMO", description: "AMarkets MT5 Demo" },
      { name: "AMarkets-Real", env: "REAL", description: "AMarkets MT5 Real" }
    ]
  },
  {
    id: "infinox",
    broker: "INFINOX",
    category: "Forex / ECN",
    domain: "infinox.com",
    logoUrl: faviconUrl("infinox.com"),
    brandColor: "#0EA5E9",
    shortMark: "IX",
    servers: [
      { name: "InfinoxLimited-MT5Demo", env: "DEMO", description: "INFINOX MT5 Demo" },
      { name: "InfinoxLimited-MT5Live", env: "REAL", description: "INFINOX MT5 Live" }
    ]
  },
  {
    id: "swissquote",
    broker: "Swissquote",
    category: "Forex / ECN",
    domain: "swissquote.com",
    logoUrl: faviconUrl("swissquote.com"),
    brandColor: "#F97316",
    shortMark: "SQ",
    servers: [
      { name: "Swissquote-Demo", env: "DEMO", description: "Swissquote MT5 Demo" },
      { name: "Swissquote-Server", env: "REAL", description: "Swissquote Main MT5 Server" },
      { name: "Swissquote-Real", env: "REAL", description: "Swissquote Real Server" },
      ...buildNumberedServers({
        firstName: "Swissquote-Live1",
        numberedPrefix: "Swissquote-Live",
        start: 1,
        end: 6,
        env: "REAL",
        descriptionPrefix: "Swissquote Live",
        includeUnnumberedFirst: false
      }),
      { name: "SwissquoteBankEU-Server", env: "REAL", description: "Swissquote Bank Europe MT5" }
    ]
  },
  {
    id: "darwinex",
    broker: "Darwinex",
    category: "Forex / ECN",
    domain: "darwinex.com",
    logoUrl: faviconUrl("darwinex.com"),
    brandColor: "#14B8A6",
    shortMark: "DX",
    servers: [
      { name: "Darwinex-Demo", env: "DEMO", description: "Darwinex MT5 Demo" },
      { name: "Darwinex-Live", env: "REAL", description: "Darwinex MT5 Live" }
    ]
  },
  {
    id: "globalprime",
    broker: "Global Prime (Afterprime)",
    category: "Forex / ECN",
    domain: "globalprime.com",
    logoUrl: faviconUrl("globalprime.com"),
    brandColor: "#06B6D4",
    shortMark: "GP",
    servers: [
      { name: "GlobalPrime-Demo", env: "DEMO", description: "Global Prime MT5 Demo" },
      { name: "GlobalPrime-Trade", env: "REAL", description: "Global Prime MT5 Live Trade" }
    ]
  },
  {
    id: "gomarkets",
    broker: "GO Markets",
    category: "Forex / ECN",
    domain: "gomarkets.com",
    logoUrl: faviconUrl("gomarkets.com"),
    brandColor: "#16A34A",
    shortMark: "GO",
    servers: [
      { name: "GOMarkets-Demo", env: "DEMO", description: "GO Markets MT5 Demo" },
      { name: "GOMarkets-Live", env: "REAL", description: "GO Markets MT5 Live" }
    ]
  },
  {
    id: "cptmarkets",
    broker: "CPT Markets",
    category: "Forex / ECN",
    domain: "cptmarkets.com",
    logoUrl: faviconUrl("cptmarkets.com"),
    brandColor: "#2563EB",
    shortMark: "CPT",
    servers: [
      { name: "CPTMarkets-Demo", env: "DEMO", description: "CPT Markets MT5 Demo" },
      ...buildNumberedServers({
        firstName: "CPTMarkets-Live01",
        numberedPrefix: "CPTMarkets-Live",
        start: 1,
        end: 4,
        env: "REAL",
        descriptionPrefix: "CPT Markets Live",
        padWidth: 2,
        includeUnnumberedFirst: false
      }),
      { name: "CPTMarketsUKLimited-Trading-Live", env: "REAL", description: "CPT Markets UK Live" }
    ]
  },
  {
    id: "scopemarkets",
    broker: "Scope Markets",
    category: "Forex / ECN",
    domain: "scopemarkets.com",
    logoUrl: faviconUrl("scopemarkets.com"),
    brandColor: "#10B981",
    shortMark: "SM",
    servers: [
      { name: "ScopeMarkets-Demo", env: "DEMO", description: "Scope Markets MT5 Demo" },
      { name: "ScopeMarkets-Live", env: "REAL", description: "Scope Markets MT5 Live" }
    ]
  },
  {
    id: "ictrading",
    broker: "IC Trading",
    category: "Forex / ECN",
    domain: "ictrading.com",
    logoUrl: faviconUrl("ictrading.com"),
    brandColor: "#22C55E",
    shortMark: "ICT",
    servers: [
      { name: "CapitalPointTrading-Demo", env: "DEMO", description: "IC Trading (Capital Point) Demo" },
      { name: "CapitalPointTrading-MT5", env: "REAL", description: "IC Trading (Capital Point) Real 1" },
      { name: "CapitalPointTrading-MT5-6", env: "REAL", description: "IC Trading (Capital Point) Real 6" }
    ]
  },
  {
    id: "valetax",
    broker: "Valetax",
    category: "Forex / ECN",
    domain: "valetax.com",
    logoUrl: faviconUrl("valetax.com"),
    brandColor: "#6366F1",
    shortMark: "VX",
    servers: [
      { name: "ValetaxIntl-Demo", env: "DEMO", description: "Valetax International Demo" },
      { name: "ValetaxIntl-Live", env: "REAL", description: "Valetax International Live 1" },
      { name: "ValetaxIntl-Live2", env: "REAL", description: "Valetax International Live 2" },
      { name: "ValetaxIntl-Live5", env: "REAL", description: "Valetax International Live 5" },
      { name: "ValetaxIntl-Live7", env: "REAL", description: "Valetax International Live 7" },
      { name: "ValetaxIntl-Live8", env: "REAL", description: "Valetax International Live 8" },
      { name: "ValetaxIntl-Live9", env: "REAL", description: "Valetax International Live 9" }
    ]
  },
  {
    id: "libertex",
    broker: "Libertex",
    category: "Forex / ECN",
    domain: "libertex.com",
    logoUrl: faviconUrl("libertex.com"),
    brandColor: "#F59E0B",
    shortMark: "LX",
    servers: [
      { name: "Libertex-Demo", env: "DEMO", description: "Libertex MT5 Demo" },
      { name: "Libertex-Real", env: "REAL", description: "Libertex MT5 Real" }
    ]
  },
  {
    id: "instaforex",
    broker: "InstaForex",
    category: "Forex / ECN",
    domain: "instaforex.com",
    logoUrl: faviconUrl("instaforex.com"),
    brandColor: "#DC2626",
    shortMark: "IFX",
    servers: [
      { name: "InstaForex-Demo", env: "DEMO", description: "InstaForex MT5 Demo" },
      { name: "InstaForex-Server", env: "REAL", description: "InstaForex MT5 Main Server" },
      { name: "InstaForex-Europe", env: "REAL", description: "InstaForex Europe Server" },
      { name: "InstaForex-Asia", env: "REAL", description: "InstaForex Asia Server" }
    ]
  },
  {
    id: "freshforex",
    broker: "FreshForex",
    category: "Forex / ECN",
    domain: "freshforex.com",
    logoUrl: faviconUrl("freshforex.com"),
    brandColor: "#22C55E",
    shortMark: "FF",
    servers: [
      { name: "FreshForex-MT5-Demo", env: "DEMO", description: "FreshForex MT5 Demo" },
      { name: "FreshForex-MT5", env: "REAL", description: "FreshForex MT5 Live" }
    ]
  },
  {
    id: "nordfx",
    broker: "NordFX",
    category: "Forex / ECN",
    domain: "nordfx.com",
    logoUrl: faviconUrl("nordfx.com"),
    brandColor: "#0284C7",
    shortMark: "NFX",
    servers: [
      { name: "NordFX-Demo", env: "DEMO", description: "NordFX MT5 Demo" },
      { name: "NordFX-Real", env: "REAL", description: "NordFX MT5 Real" }
    ]
  },
  {
    id: "cmtrading",
    broker: "CMTrading",
    category: "Forex / ECN",
    domain: "cmtrading.com",
    logoUrl: faviconUrl("cmtrading.com"),
    brandColor: "#1D4ED8",
    shortMark: "CMT",
    servers: [
      { name: "CMTrading-Demo", env: "DEMO", description: "CMTrading MT5 Demo" },
      { name: "CMTrading-Live", env: "REAL", description: "CMTrading MT5 Live" }
    ]
  },
  {
    id: "bdswiss",
    broker: "BDSwiss",
    category: "Forex / ECN",
    domain: "bdswiss.com",
    logoUrl: faviconUrl("bdswiss.com"),
    brandColor: "#2563EB",
    shortMark: "BDS",
    servers: [
      { name: "BDSwissGlobal-Demo", env: "DEMO", description: "BDSwiss Global MT5 Demo" },
      { name: "BDSwissGlobal-Live", env: "REAL", description: "BDSwiss Global MT5 Live" }
    ]
  },
  {
    id: "cfifinancial",
    broker: "CFI Financial",
    category: "Forex / ECN",
    domain: "cfi.trade",
    logoUrl: faviconUrl("cfi.trade"),
    brandColor: "#DC2626",
    shortMark: "CFI",
    servers: [
      { name: "CFIFinancial-Demo", env: "DEMO", description: "CFI Financial MT5 Demo" },
      { name: "CFIFinancial-Live", env: "REAL", description: "CFI Financial MT5 Live" }
    ]
  },
  {
    id: "btgpactual",
    broker: "BTG Pactual (B3)",
    category: "Forex / ECN",
    domain: "btgpactual.com",
    logoUrl: faviconUrl("btgpactual.com"),
    brandColor: "#1E3A8A",
    shortMark: "BTG",
    countryOrRegion: "BR",
    servers: [
      { name: "BTGPactual-Demo", env: "DEMO", description: "BTG Pactual B3 MT5 Demo" },
      { name: "BTGPactual-PRD", env: "REAL", description: "BTG Pactual B3 MT5 Produ\xE7\xE3o" }
    ]
  },
  {
    id: "xpinvestimentos",
    broker: "XP Investimentos (B3)",
    category: "Forex / ECN",
    domain: "xpi.com.br",
    logoUrl: faviconUrl("xpi.com.br"),
    brandColor: "#EAB308",
    shortMark: "XP",
    countryOrRegion: "BR",
    servers: [
      { name: "XPInvestimentos-Demo", env: "DEMO", description: "XP Investimentos B3 MT5 Demo" },
      { name: "XPInvestimentos-PRD", env: "REAL", description: "XP Investimentos B3 MT5 Produ\xE7\xE3o" }
    ]
  },
  {
    id: "metaquotes",
    broker: "MetaQuotes (Oficial MT5)",
    category: "MetaQuotes",
    domain: "metatrader5.com",
    logoUrl: faviconUrl("metatrader5.com"),
    brandColor: "#3B82F6",
    shortMark: "MT5",
    popular: true,
    servers: [
      { name: "MetaQuotes-Demo", env: "DEMO", description: "Servidor Demo Nativo MetaQuotes Software Corp." }
    ]
  }
];
function matchesBrokerServerQuery(group, server, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const haystack = `${group.broker} ${group.id} ${group.category} ${server.name} ${server.description || ""}`.toLowerCase();
  if (haystack.includes(q)) return true;
  const tokens = q.split(/[\s_-]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((tok) => haystack.includes(tok));
}

// tests/mt5ServersCatalog.spec.ts
test("MT5_BROKERS_CATALOG contains full Exness MT5Trial (1..20), MT5Real (1..45), and regional servers without duplicates", () => {
  const exness = MT5_BROKERS_CATALOG.find((b) => b.id === "exness");
  assert.ok(exness);
  const names = exness.servers.map((s) => s.name);
  for (const expected of [
    "Exness-MT5Trial",
    "Exness-MT5Trial15",
    "Exness-MT5Trial20",
    "Exness-MT5Real",
    "Exness-MT5Real13",
    "Exness-MT5Real19",
    "Exness-MT5Real37",
    "Exness-MT5Real45",
    "ExnessKE-MT5Real",
    "ExnessZA-MT5Real",
    "ExnessEU-MT5Real",
    "ExnessUK-MT5Real"
  ]) {
    assert.equal(names.includes(expected), true, `Missing Exness server ${expected}`);
  }
  assert.equal(new Set(names).size, names.length);
});
test("MT5_BROKERS_CATALOG has unique broker IDs, unique servers per broker, and expanded major brokers & prop firms", () => {
  assert.equal(MT5_BROKERS_CATALOG.length >= 70, true);
  const ids = MT5_BROKERS_CATALOG.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const group of MT5_BROKERS_CATALOG) {
    assert.equal(group.servers.length > 0, true, `Empty servers for ${group.id}`);
    const names = group.servers.map((s) => s.name);
    assert.equal(new Set(names).size, names.length, `Duplicate server in ${group.id}`);
  }
  for (const expectedId of [
    "exness",
    "xm",
    "hfm",
    "icmarkets",
    "pepperstone",
    "fusionmarkets",
    "fxtm",
    "startrader",
    "dooprime",
    "monetamarkets",
    "activtrades",
    "equiti",
    "multibank",
    "swissquote",
    "darwinex",
    "cptmarkets",
    "valetax",
    "btgpactual",
    "xpinvestimentos",
    "fundedtradingplus",
    "fortraders",
    "fundingtraders",
    "dnafunded",
    "oandaproptrader"
  ]) {
    assert.equal(ids.includes(expectedId), true, `Missing broker ${expectedId}`);
  }
});
test("matchesBrokerServerQuery supports multi-token queries across broker name, server name, and description", () => {
  const exness = MT5_BROKERS_CATALOG.find((b) => b.id === "exness");
  const real37 = exness.servers.find((s) => s.name === "Exness-MT5Real37");
  const trial15 = exness.servers.find((s) => s.name === "Exness-MT5Trial15");
  assert.equal(matchesBrokerServerQuery(exness, real37, "exness real 37"), true);
  assert.equal(matchesBrokerServerQuery(exness, real37, "exness 37"), true);
  assert.equal(matchesBrokerServerQuery(exness, real37, "exness trial 15"), false);
  assert.equal(matchesBrokerServerQuery(exness, trial15, "exness trial 15"), true);
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vdGVzdHMvbXQ1U2VydmVyc0NhdGFsb2cuc3BlYy50cyIsICIuLi9zcmMvY29uc3RhbnRzL210NVNlcnZlcnNDYXRhbG9nLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdGVzdCBmcm9tICdub2RlOnRlc3QnO1xuaW1wb3J0IGFzc2VydCBmcm9tICdub2RlOmFzc2VydC9zdHJpY3QnO1xuaW1wb3J0IHsgTVQ1X0JST0tFUlNfQ0FUQUxPRywgbWF0Y2hlc0Jyb2tlclNlcnZlclF1ZXJ5IH0gZnJvbSAnLi4vc3JjL2NvbnN0YW50cy9tdDVTZXJ2ZXJzQ2F0YWxvZy50cyc7XG5cbnRlc3QoJ01UNV9CUk9LRVJTX0NBVEFMT0cgY29udGFpbnMgZnVsbCBFeG5lc3MgTVQ1VHJpYWwgKDEuLjIwKSwgTVQ1UmVhbCAoMS4uNDUpLCBhbmQgcmVnaW9uYWwgc2VydmVycyB3aXRob3V0IGR1cGxpY2F0ZXMnLCAoKSA9PiB7XG4gICAgY29uc3QgZXhuZXNzID0gTVQ1X0JST0tFUlNfQ0FUQUxPRy5maW5kKChiKSA9PiBiLmlkID09PSAnZXhuZXNzJyk7XG4gICAgYXNzZXJ0Lm9rKGV4bmVzcyk7XG4gICAgY29uc3QgbmFtZXMgPSBleG5lc3Muc2VydmVycy5tYXAoKHMpID0+IHMubmFtZSk7XG5cbiAgICBmb3IgKGNvbnN0IGV4cGVjdGVkIG9mIFtcbiAgICAgICAgJ0V4bmVzcy1NVDVUcmlhbCcsXG4gICAgICAgICdFeG5lc3MtTVQ1VHJpYWwxNScsXG4gICAgICAgICdFeG5lc3MtTVQ1VHJpYWwyMCcsXG4gICAgICAgICdFeG5lc3MtTVQ1UmVhbCcsXG4gICAgICAgICdFeG5lc3MtTVQ1UmVhbDEzJyxcbiAgICAgICAgJ0V4bmVzcy1NVDVSZWFsMTknLFxuICAgICAgICAnRXhuZXNzLU1UNVJlYWwzNycsXG4gICAgICAgICdFeG5lc3MtTVQ1UmVhbDQ1JyxcbiAgICAgICAgJ0V4bmVzc0tFLU1UNVJlYWwnLFxuICAgICAgICAnRXhuZXNzWkEtTVQ1UmVhbCcsXG4gICAgICAgICdFeG5lc3NFVS1NVDVSZWFsJyxcbiAgICAgICAgJ0V4bmVzc1VLLU1UNVJlYWwnLFxuICAgIF0pIHtcbiAgICAgICAgYXNzZXJ0LmVxdWFsKG5hbWVzLmluY2x1ZGVzKGV4cGVjdGVkKSwgdHJ1ZSwgYE1pc3NpbmcgRXhuZXNzIHNlcnZlciAke2V4cGVjdGVkfWApO1xuICAgIH1cbiAgICBhc3NlcnQuZXF1YWwobmV3IFNldChuYW1lcykuc2l6ZSwgbmFtZXMubGVuZ3RoKTtcbn0pO1xuXG50ZXN0KCdNVDVfQlJPS0VSU19DQVRBTE9HIGhhcyB1bmlxdWUgYnJva2VyIElEcywgdW5pcXVlIHNlcnZlcnMgcGVyIGJyb2tlciwgYW5kIGV4cGFuZGVkIG1ham9yIGJyb2tlcnMgJiBwcm9wIGZpcm1zJywgKCkgPT4ge1xuICAgIGFzc2VydC5lcXVhbChNVDVfQlJPS0VSU19DQVRBTE9HLmxlbmd0aCA+PSA3MCwgdHJ1ZSk7XG4gICAgY29uc3QgaWRzID0gTVQ1X0JST0tFUlNfQ0FUQUxPRy5tYXAoKGIpID0+IGIuaWQpO1xuICAgIGFzc2VydC5lcXVhbChuZXcgU2V0KGlkcykuc2l6ZSwgaWRzLmxlbmd0aCk7XG5cbiAgICBmb3IgKGNvbnN0IGdyb3VwIG9mIE1UNV9CUk9LRVJTX0NBVEFMT0cpIHtcbiAgICAgICAgYXNzZXJ0LmVxdWFsKGdyb3VwLnNlcnZlcnMubGVuZ3RoID4gMCwgdHJ1ZSwgYEVtcHR5IHNlcnZlcnMgZm9yICR7Z3JvdXAuaWR9YCk7XG4gICAgICAgIGNvbnN0IG5hbWVzID0gZ3JvdXAuc2VydmVycy5tYXAoKHMpID0+IHMubmFtZSk7XG4gICAgICAgIGFzc2VydC5lcXVhbChuZXcgU2V0KG5hbWVzKS5zaXplLCBuYW1lcy5sZW5ndGgsIGBEdXBsaWNhdGUgc2VydmVyIGluICR7Z3JvdXAuaWR9YCk7XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBleHBlY3RlZElkIG9mIFtcbiAgICAgICAgJ2V4bmVzcycsXG4gICAgICAgICd4bScsXG4gICAgICAgICdoZm0nLFxuICAgICAgICAnaWNtYXJrZXRzJyxcbiAgICAgICAgJ3BlcHBlcnN0b25lJyxcbiAgICAgICAgJ2Z1c2lvbm1hcmtldHMnLFxuICAgICAgICAnZnh0bScsXG4gICAgICAgICdzdGFydHJhZGVyJyxcbiAgICAgICAgJ2Rvb3ByaW1lJyxcbiAgICAgICAgJ21vbmV0YW1hcmtldHMnLFxuICAgICAgICAnYWN0aXZ0cmFkZXMnLFxuICAgICAgICAnZXF1aXRpJyxcbiAgICAgICAgJ211bHRpYmFuaycsXG4gICAgICAgICdzd2lzc3F1b3RlJyxcbiAgICAgICAgJ2RhcndpbmV4JyxcbiAgICAgICAgJ2NwdG1hcmtldHMnLFxuICAgICAgICAndmFsZXRheCcsXG4gICAgICAgICdidGdwYWN0dWFsJyxcbiAgICAgICAgJ3hwaW52ZXN0aW1lbnRvcycsXG4gICAgICAgICdmdW5kZWR0cmFkaW5ncGx1cycsXG4gICAgICAgICdmb3J0cmFkZXJzJyxcbiAgICAgICAgJ2Z1bmRpbmd0cmFkZXJzJyxcbiAgICAgICAgJ2RuYWZ1bmRlZCcsXG4gICAgICAgICdvYW5kYXByb3B0cmFkZXInLFxuICAgIF0pIHtcbiAgICAgICAgYXNzZXJ0LmVxdWFsKGlkcy5pbmNsdWRlcyhleHBlY3RlZElkKSwgdHJ1ZSwgYE1pc3NpbmcgYnJva2VyICR7ZXhwZWN0ZWRJZH1gKTtcbiAgICB9XG59KTtcblxudGVzdCgnbWF0Y2hlc0Jyb2tlclNlcnZlclF1ZXJ5IHN1cHBvcnRzIG11bHRpLXRva2VuIHF1ZXJpZXMgYWNyb3NzIGJyb2tlciBuYW1lLCBzZXJ2ZXIgbmFtZSwgYW5kIGRlc2NyaXB0aW9uJywgKCkgPT4ge1xuICAgIGNvbnN0IGV4bmVzcyA9IE1UNV9CUk9LRVJTX0NBVEFMT0cuZmluZCgoYikgPT4gYi5pZCA9PT0gJ2V4bmVzcycpITtcbiAgICBjb25zdCByZWFsMzcgPSBleG5lc3Muc2VydmVycy5maW5kKChzKSA9PiBzLm5hbWUgPT09ICdFeG5lc3MtTVQ1UmVhbDM3JykhO1xuICAgIGNvbnN0IHRyaWFsMTUgPSBleG5lc3Muc2VydmVycy5maW5kKChzKSA9PiBzLm5hbWUgPT09ICdFeG5lc3MtTVQ1VHJpYWwxNScpITtcblxuICAgIGFzc2VydC5lcXVhbChtYXRjaGVzQnJva2VyU2VydmVyUXVlcnkoZXhuZXNzLCByZWFsMzcsICdleG5lc3MgcmVhbCAzNycpLCB0cnVlKTtcbiAgICBhc3NlcnQuZXF1YWwobWF0Y2hlc0Jyb2tlclNlcnZlclF1ZXJ5KGV4bmVzcywgcmVhbDM3LCAnZXhuZXNzIDM3JyksIHRydWUpO1xuICAgIGFzc2VydC5lcXVhbChtYXRjaGVzQnJva2VyU2VydmVyUXVlcnkoZXhuZXNzLCByZWFsMzcsICdleG5lc3MgdHJpYWwgMTUnKSwgZmFsc2UpO1xuICAgIGFzc2VydC5lcXVhbChtYXRjaGVzQnJva2VyU2VydmVyUXVlcnkoZXhuZXNzLCB0cmlhbDE1LCAnZXhuZXNzIHRyaWFsIDE1JyksIHRydWUpO1xufSk7XG4iLCAiZXhwb3J0IGludGVyZmFjZSBNdDVTZXJ2ZXJPcHRpb24ge1xuICAgIG5hbWU6IHN0cmluZztcbiAgICBlbnY6ICdERU1PJyB8ICdSRUFMJztcbiAgICBkZXNjcmlwdGlvbj86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBNdDVCcm9rZXJHcm91cCB7XG4gICAgaWQ6IHN0cmluZztcbiAgICBicm9rZXI6IHN0cmluZztcbiAgICBjYXRlZ29yeTogJ0Rlcml2JyB8ICdQcm9wIEZpcm0nIHwgJ0ZvcmV4IC8gRUNOJyB8ICdNZXRhUXVvdGVzJztcbiAgICBkb21haW46IHN0cmluZztcbiAgICBsb2dvVXJsOiBzdHJpbmc7XG4gICAgYnJhbmRDb2xvcjogc3RyaW5nO1xuICAgIHNob3J0TWFyazogc3RyaW5nO1xuICAgIGNvdW50cnlPclJlZ2lvbj86IHN0cmluZztcbiAgICBwb3B1bGFyPzogYm9vbGVhbjtcbiAgICBzZXJ2ZXJzOiBNdDVTZXJ2ZXJPcHRpb25bXTtcbn1cblxuZnVuY3Rpb24gZmF2aWNvblVybChkb21haW46IHN0cmluZyk6IHN0cmluZyB7XG4gICAgcmV0dXJuIGBodHRwczovL3d3dy5nb29nbGUuY29tL3MyL2Zhdmljb25zP2RvbWFpbj0ke2RvbWFpbn0mc3o9MTI4YDtcbn1cblxuZnVuY3Rpb24gYnVpbGROdW1iZXJlZFNlcnZlcnMob3B0czoge1xuICAgIGZpcnN0TmFtZTogc3RyaW5nO1xuICAgIG51bWJlcmVkUHJlZml4OiBzdHJpbmc7XG4gICAgc3RhcnQ/OiBudW1iZXI7XG4gICAgZW5kOiBudW1iZXI7XG4gICAgZW52OiAnREVNTycgfCAnUkVBTCc7XG4gICAgZGVzY3JpcHRpb25QcmVmaXg6IHN0cmluZztcbiAgICBwYWRXaWR0aD86IG51bWJlcjtcbiAgICBpbmNsdWRlVW5udW1iZXJlZEZpcnN0PzogYm9vbGVhbjtcbn0pOiBNdDVTZXJ2ZXJPcHRpb25bXSB7XG4gICAgY29uc3Qgb3V0OiBNdDVTZXJ2ZXJPcHRpb25bXSA9IFtdO1xuICAgIGNvbnN0IHN0YXJ0ID0gb3B0cy5zdGFydCA/PyAyO1xuICAgIGNvbnN0IGZtdCA9IChuOiBudW1iZXIpID0+IChvcHRzLnBhZFdpZHRoID8gU3RyaW5nKG4pLnBhZFN0YXJ0KG9wdHMucGFkV2lkdGgsICcwJykgOiBTdHJpbmcobikpO1xuXG4gICAgaWYgKG9wdHMuaW5jbHVkZVVubnVtYmVyZWRGaXJzdCAhPT0gZmFsc2UpIHtcbiAgICAgICAgb3V0LnB1c2goe1xuICAgICAgICAgICAgbmFtZTogb3B0cy5maXJzdE5hbWUsXG4gICAgICAgICAgICBlbnY6IG9wdHMuZW52LFxuICAgICAgICAgICAgZGVzY3JpcHRpb246IGAke29wdHMuZGVzY3JpcHRpb25QcmVmaXh9IDFgLFxuICAgICAgICB9KTtcbiAgICB9XG4gICAgZm9yIChsZXQgbiA9IHN0YXJ0OyBuIDw9IG9wdHMuZW5kOyBuICs9IDEpIHtcbiAgICAgICAgb3V0LnB1c2goe1xuICAgICAgICAgICAgbmFtZTogYCR7b3B0cy5udW1iZXJlZFByZWZpeH0ke2ZtdChuKX1gLFxuICAgICAgICAgICAgZW52OiBvcHRzLmVudixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBgJHtvcHRzLmRlc2NyaXB0aW9uUHJlZml4fSAke259YCxcbiAgICAgICAgfSk7XG4gICAgfVxuICAgIHJldHVybiBvdXQ7XG59XG5cbmV4cG9ydCBjb25zdCBNVDVfQlJPS0VSU19DQVRBTE9HOiBNdDVCcm9rZXJHcm91cFtdID0gW1xuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIDEuIERFUklWXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAge1xuICAgICAgICBpZDogJ2Rlcml2JyxcbiAgICAgICAgYnJva2VyOiAnRGVyaXYnLFxuICAgICAgICBjYXRlZ29yeTogJ0Rlcml2JyxcbiAgICAgICAgZG9tYWluOiAnZGVyaXYuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZGVyaXYuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRkY0NDRGJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRCcsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdTZXJ2aWRvciBEZW1vIEdsb2JhbCBEZXJpdiAoU2ludFx1MDBFOXRpY29zICYgRm9yZXgpJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXYtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU2Vydmlkb3IgUmVhbCBQcmluY2lwYWwgRGVyaXYgKENsdXN0ZXIgMDEpJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXYtU2VydmVyLTAyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU2Vydmlkb3IgUmVhbCBEZXJpdiAoQ2x1c3RlciAwMiknIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdEZXJpdi1TZXJ2ZXItMDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdTZXJ2aWRvciBSZWFsIERlcml2IChDbHVzdGVyIDAzKScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2U1ZHLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdEZXJpdiAoU1ZHKSBMTEMgLSBDb250YSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXZTVkctU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRGVyaXYgKFNWRykgTExDIC0gU2Vydmlkb3IgUmVhbCAwMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2U1ZHLVNlcnZlci0wMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Rlcml2IChTVkcpIExMQyAtIFNlcnZpZG9yIFJlYWwgMDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdEZXJpdlNWRy1TZXJ2ZXItMDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdEZXJpdiAoU1ZHKSBMTEMgLSBTZXJ2aWRvciBSZWFsIDAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXZCVkktRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Rlcml2IChCVkkpIEx0ZCAtIENvbnRhIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdEZXJpdkJWSS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdEZXJpdiAoQlZJKSBMdGQgLSBTZXJ2aWRvciBSZWFsJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXZCVkktU2VydmVyLTAyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRGVyaXYgKEJWSSkgTHRkIC0gU2Vydmlkb3IgUmVhbCAwMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2VlUtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Rlcml2IChWKSBMdGQgKFZhbnVhdHUpIC0gQ29udGEgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2VlUtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRGVyaXYgKFYpIEx0ZCAoVmFudWF0dSkgLSBTZXJ2aWRvciBSZWFsJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXZGWC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRGVyaXYgKEZYKSBMdGQgKExhYnVhbikgLSBDb250YSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRGVyaXZGWC1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdEZXJpdiAoRlgpIEx0ZCAoTGFidWFuKSAtIFNlcnZpZG9yIFJlYWwnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdEZXJpdk1hdXJpdGl1cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRGVyaXYgKE1hdXJpdGl1cykgTHRkIC0gQ29udGEgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rlcml2TWF1cml0aXVzLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Rlcml2IChNYXVyaXRpdXMpIEx0ZCAtIFNlcnZpZG9yIFJlYWwnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcblxuICAgIC8vID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PVxuICAgIC8vIDIuIE1FU0FTIFBST1BSSUVUXHUwMEMxUklBUyAoUFJPUCBGSVJNUylcbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICB7XG4gICAgICAgIGlkOiAnZ29hdGZ1bmRlZCcsXG4gICAgICAgIGJyb2tlcjogJ0dvYXQgRnVuZGVkIFRyYWRlciAoR0ZUKScsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnZ29hdGZ1bmRlZHRyYWRlci5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdnb2F0ZnVuZGVkdHJhZGVyLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzEwQjk4MScsXG4gICAgICAgIHNob3J0TWFyazogJ0dGVCcsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0dvYXRGdW5kZWQtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnR29hdCBGdW5kZWQgVHJhZGVyIC0gU2Vydmlkb3IgUHJpbmNpcGFsIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdHb2F0RnVuZGVkLVNlcnZlcjInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdHb2F0IEZ1bmRlZCBUcmFkZXIgLSBTZXJ2aWRvciAyIChDaGFsbGVuZ2VzICYgRnVuZGVkKScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0dvYXRGdW5kZWQtU2VydmVyMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0dvYXQgRnVuZGVkIFRyYWRlciAtIFNlcnZpZG9yIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdHb2F0RnVuZGVkLVNlcnZlcjQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdHb2F0IEZ1bmRlZCBUcmFkZXIgLSBTZXJ2aWRvciA0JyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnR29hdEZ1bmRlZC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnR29hdCBGdW5kZWQgVHJhZGVyIC0gQ29udGEgZGUgQXZhbGlhXHUwMEU3XHUwMEUzbyAvIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdHb2F0RnVuZGVkVHJhZGVyLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0dvYXRGdW5kZWRUcmFkZXIgT2ZmaWNpYWwgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0dvYXRGdW5kZWRUcmFkZXItU2VydmVyMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0dvYXRGdW5kZWRUcmFkZXIgT2ZmaWNpYWwgTVQ1IFNlcnZlciAyJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2Z0bW8nLFxuICAgICAgICBicm9rZXI6ICdGVE1PJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdmdG1vLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2Z0bW8uY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMDBDMkZGJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRlQnLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdGVE1PLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGVE1PIENoYWxsZW5nZSAvIFZlcmlmaWNhdGlvbiAvIEZyZWUgVHJpYWwgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZUTU8tRGVtbzInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGVE1PIENoYWxsZW5nZSAvIFZlcmlmaWNhdGlvbiAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlRNTy1EZW1vMycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZUTU8gQ2hhbGxlbmdlIC8gVmVyaWZpY2F0aW9uIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGVE1PLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0ZUTU8gRnVuZGVkIEFjY291bnQgU2VydmVyIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGVE1PLVNlcnZlcjInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGVE1PIEZ1bmRlZCBBY2NvdW50IFNlcnZlciAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlRNTy1TZXJ2ZXIzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRlRNTyBGdW5kZWQgQWNjb3VudCBTZXJ2ZXIgMycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZUTU8tU2VydmVyNCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0ZUTU8gRnVuZGVkIEFjY291bnQgU2VydmVyIDQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGVE1PLVNlcnZlcjUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGVE1PIEZ1bmRlZCBBY2NvdW50IFNlcnZlciA1JyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlRNTy1TZXJ2ZXI2JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRlRNTyBGdW5kZWQgQWNjb3VudCBTZXJ2ZXIgNicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmdW5kZWRuZXh0JyxcbiAgICAgICAgYnJva2VyOiAnRnVuZGVkTmV4dCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnZnVuZGVkbmV4dC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdmdW5kZWRuZXh0LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzYzNUJGRicsXG4gICAgICAgIHNob3J0TWFyazogJ0ZOJyxcbiAgICAgICAgcG9wdWxhcjogdHJ1ZSxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGVkTmV4dC1UcmlhbCcsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Z1bmRlZE5leHQgQ2hhbGxlbmdlIC8gRXZhbHVhdGlvbiAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGVkTmV4dC1UcmlhbDInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGdW5kZWROZXh0IENoYWxsZW5nZSAvIEV2YWx1YXRpb24gMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRlZE5leHQtVHJpYWwzJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRnVuZGVkTmV4dCBDaGFsbGVuZ2UgLyBFdmFsdWF0aW9uIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kZWROZXh0LVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Z1bmRlZE5leHQgRnVuZGVkIC8gTGl2ZSBTZXJ2ZXIgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRlZE5leHQtU2VydmVyIDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdW5kZWROZXh0IEZ1bmRlZCAvIExpdmUgU2VydmVyIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kZWROZXh0LVNlcnZlciAzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnVuZGVkTmV4dCBGdW5kZWQgLyBMaXZlIFNlcnZlciAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGVkTmV4dC1TZXJ2ZXIgNCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Z1bmRlZE5leHQgRnVuZGVkIC8gTGl2ZSBTZXJ2ZXIgNCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRlZE5leHQtU2VydmVyIDUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdW5kZWROZXh0IEZ1bmRlZCAvIExpdmUgU2VydmVyIDUnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdHcm93dGhOZXh0LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdHcm93dGhOZXh0IC8gRnVuZGVkTmV4dCBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnR3Jvd3RoTmV4dC1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdHcm93dGhOZXh0IC8gRnVuZGVkTmV4dCBTZXJ2ZXInIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZnVuZGluZ3BpcHMnLFxuICAgICAgICBicm9rZXI6ICdGdW5kaW5nUGlwcycsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnZnVuZGluZ3BpcHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZnVuZGluZ3BpcHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjM0I4MkY2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRlAnLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kaW5nUGlwcy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRnVuZGluZ1BpcHMgRXZhbHVhdGlvbiAvIENoYWxsZW5nZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGluZ1BpcHMtRGVtbzInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGdW5kaW5nUGlwcyBFdmFsdWF0aW9uIC8gQ2hhbGxlbmdlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kaW5nUGlwcy1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdW5kaW5nUGlwcyBNYXN0ZXIgLyBGdW5kZWQgU2VydmVyIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kaW5nUGlwcy1TZXJ2ZXIyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnVuZGluZ1BpcHMgTWFzdGVyIC8gRnVuZGVkIFNlcnZlciAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGluZ1BpcHMtU2VydmVyMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Z1bmRpbmdQaXBzIE1hc3RlciAvIEZ1bmRlZCBTZXJ2ZXIgMycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRpbmdQaXBzLVNlcnZlcjQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdW5kaW5nUGlwcyBNYXN0ZXIgLyBGdW5kZWQgU2VydmVyIDQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kaW5nUGlwczItU0lNJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRnVuZGluZ1BpcHMgU0lNIEV2YWx1YXRpb24gU2VydmVyJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3RoZTVlcnMnLFxuICAgICAgICBicm9rZXI6ICdUaGU1JWVycyAoRml2ZSBQZXJjZW50IE9ubGluZSknLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ3RoZTVlcnMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgndGhlNWVycy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNGNTlFMEInLFxuICAgICAgICBzaG9ydE1hcms6ICc1JScsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZpdmVQZXJjZW50T25saW5lLVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaGU1ZXJzIE9mZmljaWFsIE1UNSBTZXJ2ZXIgKEV2YWx1YXRpb24gJiBGdW5kZWQpJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRml2ZVBlcmNlbnRPbmxpbmUtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1RoZTVlcnMgRGVtbyAvIEJvb3RjYW1wIFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZpdmVQZXJjZW50T25saW5lLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1RoZTVlcnMgU2Vjb25kYXJ5IE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYWxwaGFjYXBpdGFsJyxcbiAgICAgICAgYnJva2VyOiAnQWxwaGEgQ2FwaXRhbCBHcm91cCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnYWxwaGFjYXBpdGFsZ3JvdXAudWsnLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdhbHBoYWNhcGl0YWxncm91cC51aycpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzA2QjZENCcsXG4gICAgICAgIHNob3J0TWFyazogJ0FDRycsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0FscGhhQ2FwaXRhbEdyb3VwLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0FscGhhIENhcGl0YWwgR3JvdXAgTVQ1IFNlcnZlciAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQWxwaGFDYXBpdGFsR3JvdXAtU2VydmVyMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0FscGhhIENhcGl0YWwgR3JvdXAgTVQ1IFNlcnZlciAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQWxwaGFDYXBpdGFsR3JvdXAtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0FscGhhIENhcGl0YWwgR3JvdXAgQXNzZXNzbWVudCAvIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBQ0dNYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBQ0cgTWFya2V0cyBPZmZpY2lhbCBNVDUgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQUNHTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQUNHIE1hcmtldHMgRGVtbyAvIEV2YWx1YXRpb24nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnbWF2ZW4nLFxuICAgICAgICBicm9rZXI6ICdNYXZlbiBUcmFkaW5nJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdtYXZlbnRyYWRpbmcuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnbWF2ZW50cmFkaW5nLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzhCNUNGNicsXG4gICAgICAgIHNob3J0TWFyazogJ01WJyxcbiAgICAgICAgcG9wdWxhcjogdHJ1ZSxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnTWF2ZW4tU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnTWF2ZW4gVHJhZGluZyBNVDUgU2VydmVyIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdNYXZlbi1TZXJ2ZXIyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnTWF2ZW4gVHJhZGluZyBNVDUgU2VydmVyIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdNYXZlbi1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnTWF2ZW4gVHJhZGluZyBDaGFsbGVuZ2UgLyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTWF2ZW5UcmFkZS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdNYXZlblRyYWRlIE9mZmljaWFsIE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZThtYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnRTggTWFya2V0cyAoRTggRnVuZGluZyknLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2U4bWFya2V0cy5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdlOG1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMzhCREY4JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRTgnLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdFOE1hcmtldHMtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRTggTWFya2V0cyBGdW5kZWQgLyBFdmFsdWF0aW9uIFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0U4TWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRTggTWFya2V0cyBUcmlhbCAvIEFzc2Vzc21lbnQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdFOEZ1bmRpbmctU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRTggRnVuZGluZyBMZWdhY3kgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdibHVlZ3VhcmRpYW4nLFxuICAgICAgICBicm9rZXI6ICdCbHVlIEd1YXJkaWFuJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdibHVlZ3VhcmRpYW4uY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYmx1ZWd1YXJkaWFuLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzI1NjNFQicsXG4gICAgICAgIHNob3J0TWFyazogJ0JHJyxcbiAgICAgICAgcG9wdWxhcjogdHJ1ZSxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQmx1ZUd1YXJkaWFuLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0JsdWUgR3VhcmRpYW4gT2ZmaWNpYWwgTVQ1IFNlcnZlciAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQmx1ZUd1YXJkaWFuLVNlcnZlcjInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdCbHVlIEd1YXJkaWFuIE9mZmljaWFsIE1UNSBTZXJ2ZXIgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0JsdWVHdWFyZGlhbi1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQmx1ZSBHdWFyZGlhbiBFdmFsdWF0aW9uIC8gRGVtbycgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmeGlmeScsXG4gICAgICAgIGJyb2tlcjogJ0ZYSUZZJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdmeGlmeS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdmeGlmeS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxNEI4QTYnLFxuICAgICAgICBzaG9ydE1hcms6ICdGWEknLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdGWElGWS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGWElGWSBPZmZpY2lhbCBNVDUgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlhJRlktRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZYSUZZIEFzc2Vzc21lbnQgLyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlhQSUctTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRlhJRlkgLyBGWFBJRyBMaXF1aWRpdHkgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmdW5kZWR0cmFkaW5ncGx1cycsXG4gICAgICAgIGJyb2tlcjogJ0Z1bmRlZCBUcmFkaW5nIFBsdXMnLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2Z1bmRlZHRyYWRpbmdwbHVzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2Z1bmRlZHRyYWRpbmdwbHVzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzEwQjk4MScsXG4gICAgICAgIHNob3J0TWFyazogJ0ZUUCcsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRlZFRyYWRpbmdQbHVzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdW5kZWQgVHJhZGluZyBQbHVzIExpdmUgLyBNYXN0ZXIgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVuZGVkVHJhZGluZ1BsdXMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Z1bmRlZCBUcmFkaW5nIFBsdXMgRXZhbHVhdGlvbiAvIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZm9ydHJhZGVycycsXG4gICAgICAgIGJyb2tlcjogJ0ZvciBUcmFkZXJzJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdmb3J0cmFkZXJzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2ZvcnRyYWRlcnMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjNjM2NkYxJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnNFQnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdmdHRyYWRpbmctc2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRm9yIFRyYWRlcnMgT2ZmaWNpYWwgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZvclRyYWRlcnMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZvciBUcmFkZXJzIENoYWxsZW5nZSAvIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZnVuZGluZ3RyYWRlcnMnLFxuICAgICAgICBicm9rZXI6ICdGdW5kaW5nIFRyYWRlcnMnLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2Z1bmRpbmd0cmFkZXJzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2Z1bmRpbmd0cmFkZXJzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzhCNUNGNicsXG4gICAgICAgIHNob3J0TWFyazogJ0ZUUicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1bmRpbmdUcmFkZXJzR3JvdXAtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnVuZGluZyBUcmFkZXJzIE9mZmljaWFsIE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdW5kaW5nVHJhZGVycy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRnVuZGluZyBUcmFkZXJzIEV2YWx1YXRpb24gLyBEZW1vJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3RoZWZ1bmRlZHRyYWRlcicsXG4gICAgICAgIGJyb2tlcjogJ1RoZSBGdW5kZWQgVHJhZGVyJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICd0aGVmdW5kZWR0cmFkZXJwcm9ncmFtLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3RoZWZ1bmRlZHRyYWRlcnByb2dyYW0uY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjU5RTBCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnVEZUJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnVGhlRnVuZGVkVHJhZGVyLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1RoZSBGdW5kZWQgVHJhZGVyIE9mZmljaWFsIE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaGVGdW5kZWRUcmFkZXItRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1RoZSBGdW5kZWQgVHJhZGVyIENoYWxsZW5nZSAvIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZG5hZnVuZGVkJyxcbiAgICAgICAgYnJva2VyOiAnRE5BIEZ1bmRlZCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnZG5hZnVuZGVkLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2RuYWZ1bmRlZC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwRUE1RTknLFxuICAgICAgICBzaG9ydE1hcms6ICdETkEnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdETkFGdW5kZWQtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0ROQSBGdW5kZWQgTGl2ZSAvIE1hc3RlciBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdETkFGdW5kZWQtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ROQSBGdW5kZWQgQ2hhbGxlbmdlIC8gRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ROQU1hcmtldHMtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0ROQSBNYXJrZXRzIE1UNSBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRE5BTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRE5BIE1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnb2FuZGFwcm9wdHJhZGVyJyxcbiAgICAgICAgYnJva2VyOiAnT0FOREEgUHJvcCBUcmFkZXInLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ3Byb3B0cmFkZXIub2FuZGEuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnb2FuZGEuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMTRCOEE2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnT1BUJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnT0FOREFQcm9wVHJhZGVyLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdPQU5EQSBQcm9wIFRyYWRlciBGdW5kZWQgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnT0FOREFQcm9wVHJhZGVyLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdPQU5EQSBQcm9wIFRyYWRlciBDaGFsbGVuZ2UgLyBEZW1vJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2JyaWdodGZ1bmRlZCcsXG4gICAgICAgIGJyb2tlcjogJ0JyaWdodEZ1bmRlZCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnYnJpZ2h0ZnVuZGVkLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2JyaWdodGZ1bmRlZC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNGQkJGMjQnLFxuICAgICAgICBzaG9ydE1hcms6ICdCRicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0JyaWdodEZ1bmRlZC1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdCcmlnaHRGdW5kZWQgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0JyaWdodEZ1bmRlZC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQnJpZ2h0RnVuZGVkIEV2YWx1YXRpb24gLyBDaGFsbGVuZ2UnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnaW5zdGFudGZ1bmRpbmcnLFxuICAgICAgICBicm9rZXI6ICdJbnN0YW50IEZ1bmRpbmcnLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2luc3RhbnRmdW5kaW5nLmlvJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnaW5zdGFudGZ1bmRpbmcuaW8nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNBODU1RjcnLFxuICAgICAgICBzaG9ydE1hcms6ICdJRicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0luc3RhbnRGdW5kaW5nLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0luc3RhbnQgRnVuZGluZyBPZmZpY2lhbCBNVDUgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSW5zdGFudEZ1bmRpbmctU2VydmVyMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0luc3RhbnQgRnVuZGluZyBNVDUgU2VydmVyIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdJbnN0YW50RnVuZGluZy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnSW5zdGFudCBGdW5kaW5nIENoYWxsZW5nZSAvIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYXF1YWZ1bmRlZCcsXG4gICAgICAgIGJyb2tlcjogJ0FxdWFGdW5kZWQnLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2FxdWFmdW5kZWQuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYXF1YWZ1bmRlZC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwRUE1RTknLFxuICAgICAgICBzaG9ydE1hcms6ICdBUScsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0FxdWFGdW5kZWQtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQXF1YUZ1bmRlZCBNVDUgU2VydmVyIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBcXVhRnVuZGVkLVNlcnZlcjInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBcXVhRnVuZGVkIE1UNSBTZXJ2ZXIgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FxdWFGdW5kZWQtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0FxdWFGdW5kZWQgRXZhbHVhdGlvbiAvIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnbXlmdW5kZWRmeCcsXG4gICAgICAgIGJyb2tlcjogJ015RnVuZGVkRlggKFNlYWNyZXN0RnVuZGVkKScsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnbXlmdW5kZWRmeC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdteWZ1bmRlZGZ4LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzNCODJGNicsXG4gICAgICAgIHNob3J0TWFyazogJ01GRlgnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdTZWFjcmVzdE1hcmtldHMtTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnTXlGdW5kZWRGWCAvIFNlYWNyZXN0IE1hcmtldHMgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1NlYWNyZXN0TWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnTXlGdW5kZWRGWCAvIFNlYWNyZXN0IE1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdNeUZ1bmRlZEZYLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ015RnVuZGVkRlggT2ZmaWNpYWwgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTXlGdW5kZWRGWC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnTXlGdW5kZWRGWCBDaGFsbGVuZ2UgLyBEZW1vJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3RoaW5rY2FwaXRhbCcsXG4gICAgICAgIGJyb2tlcjogJ1RoaW5rQ2FwaXRhbCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAndGhpbmtjYXBpdGFsLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3RoaW5rY2FwaXRhbC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxMEI5ODEnLFxuICAgICAgICBzaG9ydE1hcms6ICdUQycsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1RoaW5rQ2FwaXRhbC1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaGlua0NhcGl0YWwgTVQ1IExpdmUgLyBGdW5kZWQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaGlua0NhcGl0YWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1RoaW5rQ2FwaXRhbCBFdmFsdWF0aW9uIC8gRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RoaW5rTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnVGhpbmtNYXJrZXRzIC8gVGhpbmtDYXBpdGFsIERlbW8nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZmludG9rZWknLFxuICAgICAgICBicm9rZXI6ICdGaW50b2tlaScsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnZmludG9rZWkuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZmludG9rZWkuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjNjM2NkYxJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRksnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdGaW50b2tlaS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGaW50b2tlaSBQcm9UcmFkZXIgLyBGdW5kZWQgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRmludG9rZWktRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZpbnRva2VpIEV2YWx1YXRpb24gLyBUcmlhbCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1B1cnBsZVRyYWRpbmctTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRmludG9rZWkgLyBQdXJwbGUgVHJhZGluZyBNVDUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnY3RpJyxcbiAgICAgICAgYnJva2VyOiAnQ2l0eSBUcmFkZXJzIEltcGVyaXVtIChDVEkpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICdjaXR5dHJhZGVyc2ltcGVyaXVtLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2NpdHl0cmFkZXJzaW1wZXJpdW0uY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjU5RTBCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQ1RJJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQ2l0eVRyYWRlcnNJbXBlcml1bS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdDVEkgRnVuZGVkIE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdDaXR5VHJhZGVyc0ltcGVyaXVtLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdDVEkgRXZhbHVhdGlvbiAvIENoYWxsZW5nZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdsYXJrZnVuZGluZycsXG4gICAgICAgIGJyb2tlcjogJ0xhcmsgRnVuZGluZycsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnbGFya2Z1bmRpbmcuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnbGFya2Z1bmRpbmcuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRUM0ODk5JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnTEYnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdMYXJrRnVuZGluZy1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdMYXJrIEZ1bmRpbmcgTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0xhcmtGdW5kaW5nLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdMYXJrIEZ1bmRpbmcgRXZhbHVhdGlvbicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdhdWRhY2l0eScsXG4gICAgICAgIGJyb2tlcjogJ0F1ZGFjaXR5IENhcGl0YWwnLFxuICAgICAgICBjYXRlZ29yeTogJ1Byb3AgRmlybScsXG4gICAgICAgIGRvbWFpbjogJ2F1ZGFjaXR5Y2FwaXRhbC5jby51aycsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2F1ZGFjaXR5Y2FwaXRhbC5jby51aycpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzBFQTVFOScsXG4gICAgICAgIHNob3J0TWFyazogJ0FVJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQXVkYWNpdHlDYXBpdGFsLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0F1ZGFjaXR5IENhcGl0YWwgRnVuZGVkIFRyYWRlciBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBdWRhY2l0eUNhcGl0YWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0F1ZGFjaXR5IENhcGl0YWwgQWJpbGl0eSBDaGFsbGVuZ2UnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAndG9wdGllcicsXG4gICAgICAgIGJyb2tlcjogJ1RvcFRpZXIgVHJhZGVyJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdQcm9wIEZpcm0nLFxuICAgICAgICBkb21haW46ICd0b3B0aWVydHJhZGVyLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3RvcHRpZXJ0cmFkZXIuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRUY0NDQ0JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnVFQnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdUb3BUaWVyVHJhZGVyLVNlcnZlcicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1RvcFRpZXIgVHJhZGVyIEZ1bmRlZCBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUb3BUaWVyVHJhZGVyLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdUb3BUaWVyIFRyYWRlciBDaGFsbGVuZ2UnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYmx1ZWJlcnJ5ZnVuZGVkJyxcbiAgICAgICAgYnJva2VyOiAnQmx1ZWJlcnJ5IEZ1bmRlZCcsXG4gICAgICAgIGNhdGVnb3J5OiAnUHJvcCBGaXJtJyxcbiAgICAgICAgZG9tYWluOiAnYmx1ZWJlcnJ5ZnVuZGVkLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2JsdWViZXJyeWZ1bmRlZC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMzQjgyRjYnLFxuICAgICAgICBzaG9ydE1hcms6ICdCQkYnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdCbHVlYmVycnlGdW5kZWQtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQmx1ZWJlcnJ5IEZ1bmRlZCBMaXZlIC8gTWFzdGVyIFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0JsdWViZXJyeUZ1bmRlZC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQmx1ZWJlcnJ5IEZ1bmRlZCBDaGFsbGVuZ2UnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdCbHVlYmVycnlNYXJrZXRzLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdCbHVlYmVycnkgTWFya2V0cyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0JsdWViZXJyeU1hcmtldHMtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0JsdWViZXJyeSBNYXJrZXRzIE1UNSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG5cbiAgICAvLyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT1cbiAgICAvLyAzLiBDT1JSRVRPUkFTIEZPUkVYIC8gRUNOIC8gTVVMVElNRVJDQURPXG4gICAgLy8gPT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09XG4gICAge1xuICAgICAgICBpZDogJ2V4bmVzcycsXG4gICAgICAgIGJyb2tlcjogJ0V4bmVzcycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdleG5lc3MuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZXhuZXNzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnI0ZGQ0YwMScsXG4gICAgICAgIHNob3J0TWFyazogJ0VYJyxcbiAgICAgICAgcG9wdWxhcjogdHJ1ZSxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgLi4uYnVpbGROdW1iZXJlZFNlcnZlcnMoe1xuICAgICAgICAgICAgICAgIGZpcnN0TmFtZTogJ0V4bmVzcy1NVDVUcmlhbCcsXG4gICAgICAgICAgICAgICAgbnVtYmVyZWRQcmVmaXg6ICdFeG5lc3MtTVQ1VHJpYWwnLFxuICAgICAgICAgICAgICAgIHN0YXJ0OiAyLFxuICAgICAgICAgICAgICAgIGVuZDogMjAsXG4gICAgICAgICAgICAgICAgZW52OiAnREVNTycsXG4gICAgICAgICAgICAgICAgZGVzY3JpcHRpb25QcmVmaXg6ICdFeG5lc3MgVHJpYWwgLyBEZW1vJyxcbiAgICAgICAgICAgIH0pLFxuICAgICAgICAgICAgLi4uYnVpbGROdW1iZXJlZFNlcnZlcnMoe1xuICAgICAgICAgICAgICAgIGZpcnN0TmFtZTogJ0V4bmVzcy1NVDVSZWFsJyxcbiAgICAgICAgICAgICAgICBudW1iZXJlZFByZWZpeDogJ0V4bmVzcy1NVDVSZWFsJyxcbiAgICAgICAgICAgICAgICBzdGFydDogMixcbiAgICAgICAgICAgICAgICBlbmQ6IDQ1LFxuICAgICAgICAgICAgICAgIGVudjogJ1JFQUwnLFxuICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uUHJlZml4OiAnRXhuZXNzIFJlYWwnLFxuICAgICAgICAgICAgfSksXG4gICAgICAgICAgICB7IG5hbWU6ICdFeG5lc3NLRS1NVDVUcmlhbCcsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0V4bmVzcyBLZW55YSAoQ01BKSAtIFRyaWFsIC8gRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0V4bmVzc0tFLU1UNVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFeG5lc3MgS2VueWEgKENNQSkgLSBSZWFsJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRXhuZXNzWkEtTVQ1VHJpYWwnLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdFeG5lc3MgU291dGggQWZyaWNhIChGU0NBKSAtIFRyaWFsIC8gRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0V4bmVzc1pBLU1UNVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFeG5lc3MgU291dGggQWZyaWNhIChGU0NBKSAtIFJlYWwnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdFeG5lc3NFVS1NVDVUcmlhbCcsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0V4bmVzcyBFdXJvcGUgKEN5U0VDKSAtIFRyaWFsIC8gRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0V4bmVzc0VVLU1UNVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFeG5lc3MgRXVyb3BlIChDeVNFQykgLSBSZWFsJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRXhuZXNzVUstTVQ1VHJpYWwnLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdFeG5lc3MgVUsgKEZDQSkgLSBUcmlhbCAvIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdFeG5lc3NVSy1NVDVSZWFsJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRXhuZXNzIFVLIChGQ0EpIC0gUmVhbCcgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICd4bScsXG4gICAgICAgIGJyb2tlcjogJ1hNIEdsb2JhbCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICd4bS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCd4bS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNFMzFFMjQnLFxuICAgICAgICBzaG9ydE1hcms6ICdYTScsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIC4uLmJ1aWxkTnVtYmVyZWRTZXJ2ZXJzKHtcbiAgICAgICAgICAgICAgICBmaXJzdE5hbWU6ICdYTUdsb2JhbC1NVDUnLFxuICAgICAgICAgICAgICAgIG51bWJlcmVkUHJlZml4OiAnWE1HbG9iYWwtTVQ1ICcsXG4gICAgICAgICAgICAgICAgc3RhcnQ6IDIsXG4gICAgICAgICAgICAgICAgZW5kOiAyMixcbiAgICAgICAgICAgICAgICBlbnY6ICdSRUFMJyxcbiAgICAgICAgICAgICAgICBkZXNjcmlwdGlvblByZWZpeDogJ1hNIEdsb2JhbCBNVDUgUmVhbCAvIERlbW8nLFxuICAgICAgICAgICAgfSksXG4gICAgICAgICAgICB7IG5hbWU6ICdYTS5DT00tTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnWE0uQ09NIE9mZmljaWFsIE1UNSBTZXJ2ZXInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdYTU1lbmEtTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnWE0gTUVOQSBSZWdpb25hbCBNVDUgU2VydmVyJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2ljbWFya2V0cycsXG4gICAgICAgIGJyb2tlcjogJ0lDIE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnaWNtYXJrZXRzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2ljbWFya2V0cy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMyMkM1NUUnLFxuICAgICAgICBzaG9ydE1hcms6ICdJQycsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0lDTWFya2V0c1NDLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEdsb2JhbCAoU0MpIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdJQ01hcmtldHNTQy1NVDUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEdsb2JhbCAoU0MpIFJlYWwgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0lDTWFya2V0c1NDLU1UNS0yJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSUMgTWFya2V0cyBHbG9iYWwgKFNDKSBSZWFsIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdJQ01hcmtldHNTQy1NVDUtMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0lDIE1hcmtldHMgR2xvYmFsIChTQykgUmVhbCAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSUNNYXJrZXRzU0MtTVQ1LTQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEdsb2JhbCAoU0MpIFJlYWwgNCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0lDTWFya2V0c1NDLU1UNS01JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSUMgTWFya2V0cyBHbG9iYWwgKFNDKSBSZWFsIDUnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdJQ01hcmtldHNTQy1NVDUtNicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0lDIE1hcmtldHMgR2xvYmFsIChTQykgUmVhbCA2JyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSUNNYXJrZXRzRVUtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0lDIE1hcmtldHMgRVUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0lDTWFya2V0c0VVLU1UNScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0lDIE1hcmtldHMgRVUgUmVhbCAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSUNNYXJrZXRzRVUtTVQ1LTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEVVIFJlYWwgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0lDTWFya2V0c0FVLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEF1c3RyYWxpYSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSUNNYXJrZXRzQVUtTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSUMgTWFya2V0cyBBdXN0cmFsaWEgUmVhbCAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSUNNYXJrZXRzQVUtTVQ1LTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdJQyBNYXJrZXRzIEF1c3RyYWxpYSBSZWFsIDInIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAncGVwcGVyc3RvbmUnLFxuICAgICAgICBicm9rZXI6ICdQZXBwZXJzdG9uZScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdwZXBwZXJzdG9uZS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdwZXBwZXJzdG9uZS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNGRjU3MjInLFxuICAgICAgICBzaG9ydE1hcms6ICdQUycsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBHbG9iYWwgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lLU1UNS1MaXZlMDEnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBHbG9iYWwgTGl2ZSAwMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lLU1UNS1MaXZlMDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBHbG9iYWwgTGl2ZSAwMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lLU1UNS1MaXZlMDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBHbG9iYWwgTGl2ZSAwMycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lVUstRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1BlcHBlcnN0b25lIFVLIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdQZXBwZXJzdG9uZVVLLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBVSyBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnUGVwcGVyc3RvbmVFVS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnUGVwcGVyc3RvbmUgRVUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lRVUtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1BlcHBlcnN0b25lIEVVIExpdmUnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdQZXBwZXJzdG9uZUFVLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdQZXBwZXJzdG9uZSBBdXN0cmFsaWEgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1BlcHBlcnN0b25lQVUtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1BlcHBlcnN0b25lIEF1c3RyYWxpYSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3ZhbnRhZ2UnLFxuICAgICAgICBicm9rZXI6ICdWYW50YWdlIE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAndmFudGFnZW1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgndmFudGFnZW1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRTExRDQ4JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnVk0nLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdWYW50YWdlSW50ZXJuYXRpb25hbC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnVmFudGFnZSBJbnRlcm5hdGlvbmFsIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWYW50YWdlSW50ZXJuYXRpb25hbC1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFudGFnZSBJbnRlcm5hdGlvbmFsIExpdmUgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbnRhZ2VJbnRlcm5hdGlvbmFsLUxpdmUgMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1ZhbnRhZ2UgSW50ZXJuYXRpb25hbCBMaXZlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWYW50YWdlSW50ZXJuYXRpb25hbC1MaXZlIDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdWYW50YWdlIEludGVybmF0aW9uYWwgTGl2ZSAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVmFudGFnZUludGVybmF0aW9uYWwtTGl2ZSA0JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFudGFnZSBJbnRlcm5hdGlvbmFsIExpdmUgNCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbnRhZ2VJbnRlcm5hdGlvbmFsLUxpdmUgNScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1ZhbnRhZ2UgSW50ZXJuYXRpb25hbCBMaXZlIDUnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWYW50YWdlR2xvYmFsUHJpbWUtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1ZhbnRhZ2UgR2xvYmFsIFByaW1lIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWYW50YWdlR2xvYmFsUHJpbWUtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1ZhbnRhZ2UgR2xvYmFsIFByaW1lIExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnaGZtJyxcbiAgICAgICAgYnJva2VyOiAnSEZNIChIRiBNYXJrZXRzIC8gSG90Rm9yZXgpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2hmbS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdoZm0uY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjREMyNjI2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnSEYnLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdIRk1hcmtldHNHbG9iYWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0hGTSBHbG9iYWwgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICAuLi5idWlsZE51bWJlcmVkU2VydmVycyh7XG4gICAgICAgICAgICAgICAgZmlyc3ROYW1lOiAnSEZNYXJrZXRzR2xvYmFsLUxpdmUxJyxcbiAgICAgICAgICAgICAgICBudW1iZXJlZFByZWZpeDogJ0hGTWFya2V0c0dsb2JhbC1MaXZlJyxcbiAgICAgICAgICAgICAgICBzdGFydDogMSxcbiAgICAgICAgICAgICAgICBlbmQ6IDIwLFxuICAgICAgICAgICAgICAgIGVudjogJ1JFQUwnLFxuICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uUHJlZml4OiAnSEZNIEdsb2JhbCBMaXZlJyxcbiAgICAgICAgICAgICAgICBpbmNsdWRlVW5udW1iZXJlZEZpcnN0OiBmYWxzZSxcbiAgICAgICAgICAgIH0pLFxuICAgICAgICAgICAgeyBuYW1lOiAnSEZNYXJrZXRzU1YtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0hGTSAoU1YpIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdIRk1hcmtldHNTVi1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSEZNIChTVikgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSEZNYXJrZXRzU1YtTGl2ZTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdIRk0gKFNWKSBMaXZlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdIRk1hcmtldHNTQS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnSEZNIFNvdXRoIEFmcmljYSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSEZNYXJrZXRzU0EtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0hGTSBTb3V0aCBBZnJpY2EgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSEZNYXJrZXRzU0EtTGl2ZTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdIRk0gU291dGggQWZyaWNhIExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0hGTWFya2V0c0tFLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdIRk0gS2VueWEgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0hGTWFya2V0c0tFLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdIRk0gS2VueWEgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmYnMnLFxuICAgICAgICBicm9rZXI6ICdGQlMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnZmJzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2Zicy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxNkEzNEEnLFxuICAgICAgICBzaG9ydE1hcms6ICdGQicsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZCUy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRkJTIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRkJTLVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGQlMgTVQ1IFJlYWwgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZCUy1SZWFsLTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGQlMgUmVhbCAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRkJTLVJlYWwtMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0ZCUyBSZWFsIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGQlMtUmVhbC00JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRkJTIFJlYWwgNCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZCUy1SZWFsLTUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGQlMgUmVhbCA1JyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2p1c3RtYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnSnVzdE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnanVzdG1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnanVzdG1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjU2M0VCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnSk0nLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdKdXN0TWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnSnVzdE1hcmtldHMgRGVtbyAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSnVzdE1hcmtldHMtRGVtbzInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdKdXN0TWFya2V0cyBEZW1vIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdKdXN0TWFya2V0cy1EZW1vMycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0p1c3RNYXJrZXRzIERlbW8gMycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0p1c3RNYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdKdXN0TWFya2V0cyBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdKdXN0TWFya2V0cy1MaXZlMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0p1c3RNYXJrZXRzIExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0p1c3RNYXJrZXRzLUxpdmUzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSnVzdE1hcmtldHMgTGl2ZSAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSnVzdE1hcmtldHMtTGl2ZTQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdKdXN0TWFya2V0cyBMaXZlIDQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdKdXN0TWFya2V0cy1MaXZlNScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0p1c3RNYXJrZXRzIExpdmUgNScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdvY3RhZngnLFxuICAgICAgICBicm9rZXI6ICdPY3RhIChPY3RhRlgpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ29jdGFmeC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdvY3RhZnguY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjM0I4MkY2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnT0MnLFxuICAgICAgICBwb3B1bGFyOiB0cnVlLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdPY3RhRlgtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ09jdGFGWCBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ09jdGFGWC1SZWFsJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnT2N0YUZYIE1UNSBSZWFsIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdPY3RhRlgtUmVhbDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdPY3RhRlggTVQ1IFJlYWwgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ09jdGFGWC1SZWFsMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ09jdGFGWCBNVDUgUmVhbCAzJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnT2N0YU1hcmtldHMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ09jdGEgTWFya2V0cyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ09jdGFNYXJrZXRzLVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdPY3RhIE1hcmtldHMgTVQ1IFJlYWwnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAndGlja21pbGwnLFxuICAgICAgICBicm9rZXI6ICdUaWNrbWlsbCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICd0aWNrbWlsbC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCd0aWNrbWlsbC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNFRjQ0NDQnLFxuICAgICAgICBzaG9ydE1hcms6ICdUTScsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1RpY2ttaWxsLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdUaWNrbWlsbCBHbG9iYWwgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RpY2ttaWxsLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaWNrbWlsbCBHbG9iYWwgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVGlja21pbGwtTGl2ZTAyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVGlja21pbGwgR2xvYmFsIExpdmUgMDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaWNrbWlsbFVLLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdUaWNrbWlsbCBVSyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVGlja21pbGxVSy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVGlja21pbGwgVUsgTGl2ZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RpY2ttaWxsRVUtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1RpY2ttaWxsIEVVIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaWNrbWlsbEVVLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaWNrbWlsbCBFVSBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVGlja21pbGxTQS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnVGlja21pbGwgU291dGggQWZyaWNhIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaWNrbWlsbFNBLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaWNrbWlsbCBTb3V0aCBBZnJpY2EgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdyb2JvZm9yZXgnLFxuICAgICAgICBicm9rZXI6ICdSb2JvRm9yZXgnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAncm9ib2ZvcmV4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3JvYm9mb3JleC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwMjg0QzcnLFxuICAgICAgICBzaG9ydE1hcms6ICdSRicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1JvYm9Gb3JleC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnUm9ib0ZvcmV4IE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnUm9ib0ZvcmV4LURlbW9Qcm8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdSb2JvRm9yZXggTVQ1IERlbW8gUHJvJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnUm9ib0ZvcmV4LUVDTicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1JvYm9Gb3JleCBFQ04gLyBQcmltZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1JvYm9Gb3JleC1Qcm8nLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdSb2JvRm9yZXggUHJvIC8gU3RhbmRhcmQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdSb2JvRm9yZXgtUHJpbWUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdSb2JvRm9yZXggUHJpbWUgQWNjb3VudCcgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdlaWdodGNhcCcsXG4gICAgICAgIGJyb2tlcjogJ0VpZ2h0Y2FwJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2VpZ2h0Y2FwLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2VpZ2h0Y2FwLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzEwQjk4MScsXG4gICAgICAgIHNob3J0TWFyazogJzhDJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRWlnaHRjYXAtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0VpZ2h0Y2FwIEdsb2JhbCBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRWlnaHRjYXAtUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0VpZ2h0Y2FwIEdsb2JhbCBSZWFsIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdFaWdodGNhcC1SZWFsLTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFaWdodGNhcCBHbG9iYWwgUmVhbCAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRWlnaHRjYXAtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0VpZ2h0Y2FwIE1UNSBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRWlnaHRjYXBHbG9iYWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0VpZ2h0Y2FwIEdsb2JhbCBTQ0IgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0VpZ2h0Y2FwR2xvYmFsLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFaWdodGNhcCBHbG9iYWwgU0NCIExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZnVzaW9ubWFya2V0cycsXG4gICAgICAgIGJyb2tlcjogJ0Z1c2lvbiBNYXJrZXRzJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2Z1c2lvbm1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZnVzaW9ubWFya2V0cy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwRUE1RTknLFxuICAgICAgICBzaG9ydE1hcms6ICdGTScsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z1c2lvbk1hcmtldHMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Z1c2lvbiBNYXJrZXRzIE1UNSBEZW1vIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdXNpb25NYXJrZXRzLURlbW8gMicsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0Z1c2lvbiBNYXJrZXRzIE1UNSBEZW1vIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGdXNpb25NYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdXNpb24gTWFya2V0cyBNVDUgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVzaW9uTWFya2V0cy1MaXZlIDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdXNpb24gTWFya2V0cyBNVDUgTGl2ZSAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRnVzaW9uTWFya2V0cy1MaXZlIDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGdXNpb24gTWFya2V0cyBNVDUgTGl2ZSAzJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2Z4dG0nLFxuICAgICAgICBicm9rZXI6ICdGWFRNIChGb3JleFRpbWUpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2ZvcmV4dGltZS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdmb3JleHRpbWUuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjk3MzE2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRlhUJyxcbiAgICAgICAgcG9wdWxhcjogdHJ1ZSxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRm9yZXhUaW1lRlhUTS1EZW1vMDEnLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGWFRNIE1UNSBEZW1vIDAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRm9yZXhUaW1lRlhUTS1EZW1vMDInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGWFRNIE1UNSBEZW1vIDAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRm9yZXhUaW1lRlhUTS1MaXZlMDEnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGWFRNIE1UNSBMaXZlIDAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRm9yZXhUaW1lRlhUTS1MaXZlMDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGWFRNIE1UNSBMaXZlIDAyJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3N0YXJ0cmFkZXInLFxuICAgICAgICBicm9rZXI6ICdTVEFSVFJBREVSJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ3N0YXJ0cmFkZXIuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnc3RhcnRyYWRlci5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxRDRFRDgnLFxuICAgICAgICBzaG9ydE1hcms6ICdTVCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1NUQVJUUkFERVItRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1NUQVJUUkFERVIgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdTVEFSVFJBREVSLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdTVEFSVFJBREVSIE1UNSBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdTVEFSVFJBREVSLUxpdmUyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU1RBUlRSQURFUiBNVDUgTGl2ZSAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnU1RBUlRSQURFUi1MaXZlMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1NUQVJUUkFERVIgTVQ1IExpdmUgMycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1NUQVJUUkFERVItTGl2ZTQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdTVEFSVFJBREVSIE1UNSBMaXZlIDQnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdTVEFSVFJBREVSRmluYW5jaWFsLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdTVEFSVFJBREVSIEZpbmFuY2lhbCBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnU1RBUlRSQURFUkZpbmFuY2lhbC1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU1RBUlRSQURFUiBGaW5hbmNpYWwgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdkb29wcmltZScsXG4gICAgICAgIGJyb2tlcjogJ0RvbyBQcmltZScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdkb29wcmltZS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdkb29wcmltZS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNEQzI2MjYnLFxuICAgICAgICBzaG9ydE1hcms6ICdEUCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0Rvb1ByaW1lLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdEb28gUHJpbWUgR2xvYmFsIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdEUHJpbWVWVS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRG9vIFByaW1lIFZhbnVhdHUgRGVtbycgfSxcbiAgICAgICAgICAgIC4uLmJ1aWxkTnVtYmVyZWRTZXJ2ZXJzKHtcbiAgICAgICAgICAgICAgICBmaXJzdE5hbWU6ICdEb29QcmltZS1MaXZlJyxcbiAgICAgICAgICAgICAgICBudW1iZXJlZFByZWZpeDogJ0Rvb1ByaW1lLUxpdmUgJyxcbiAgICAgICAgICAgICAgICBzdGFydDogMixcbiAgICAgICAgICAgICAgICBlbmQ6IDcsXG4gICAgICAgICAgICAgICAgZW52OiAnUkVBTCcsXG4gICAgICAgICAgICAgICAgZGVzY3JpcHRpb25QcmVmaXg6ICdEb28gUHJpbWUgTGl2ZScsXG4gICAgICAgICAgICB9KSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdtb25ldGFtYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnTW9uZXRhIE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnbW9uZXRhbWFya2V0cy5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdtb25ldGFtYXJrZXRzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzI1NjNFQicsXG4gICAgICAgIHNob3J0TWFyazogJ01NJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnTW9uZXRhTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnTW9uZXRhIE1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdNb25ldGFNYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdNb25ldGEgTWFya2V0cyBNVDUgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTW9uZXRhTWFya2V0cy1MaXZlIDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdNb25ldGEgTWFya2V0cyBNVDUgTGl2ZSAyJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2FjdGl2dHJhZGVzJyxcbiAgICAgICAgYnJva2VyOiAnQWN0aXZUcmFkZXMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnYWN0aXZ0cmFkZXMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYWN0aXZ0cmFkZXMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMDI4NEM3JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQVQnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdBY3RpdlRyYWRlcy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQWN0aXZUcmFkZXMgVUsgLyBFVSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQWN0aXZUcmFkZXMtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0FjdGl2VHJhZGVzIFVLIC8gRVUgTGl2ZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FjdGl2VHJhZGVzQ29ycC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQWN0aXZUcmFkZXMgR2xvYmFsIENvcnAgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FjdGl2VHJhZGVzQ29ycC1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQWN0aXZUcmFkZXMgR2xvYmFsIENvcnAgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdibGFja2J1bGwnLFxuICAgICAgICBicm9rZXI6ICdCbGFja0J1bGwgTWFya2V0cycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdibGFja2J1bGwuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYmxhY2tidWxsLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzNCODJGNicsXG4gICAgICAgIHNob3J0TWFyazogJ0JCJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQmxhY2tCdWxsTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQmxhY2tCdWxsIE1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdCbGFja0J1bGxNYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdCbGFja0J1bGwgTWFya2V0cyBNVDUgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQmxhY2tCdWxsTWFya2V0cy1MaXZlMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0JsYWNrQnVsbCBNYXJrZXRzIE1UNSBMaXZlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdCbGFja0J1bGxNYXJrZXRzLUxpdmUzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQmxhY2tCdWxsIE1hcmtldHMgTVQ1IExpdmUgMycgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICd0aGlua21hcmtldHMnLFxuICAgICAgICBicm9rZXI6ICdUaGlua01hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAndGhpbmttYXJrZXRzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3RoaW5rbWFya2V0cy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMyMkM1NUUnLFxuICAgICAgICBzaG9ydE1hcms6ICdUTUsnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdUaGlua01hcmtldHMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1RoaW5rTWFya2V0cyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RoaW5rTWFya2V0cy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVGhpbmtNYXJrZXRzIE1UNSBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUaGlua01hcmtldHMtTGl2ZTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaGlua01hcmtldHMgTVQ1IExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RoaW5rTWFya2V0c1VLLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaGlua01hcmtldHMgVUsgTGl2ZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RoaW5rTWFya2V0c0FVLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUaGlua01hcmtldHMgQXVzdHJhbGlhIExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYXhpJyxcbiAgICAgICAgYnJva2VyOiAnQXhpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2F4aS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdheGkuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRUY0NDQ0JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQVhJJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdBeGkgR2xvYmFsIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBeGkgR2xvYmFsIE1UNSBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLVVTMDItRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0F4aSBVUzAyIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLVVTMDItTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0F4aSBVUzAyIE1UNSBMaXZlJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLVVTMDMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0F4aSBVUzAzIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXhpLVVTMDMtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0F4aSBVUzAzIE1UNSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3RtZ20nLFxuICAgICAgICBicm9rZXI6ICdUTUdNJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ3RtZ20uY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgndG1nbS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwMjg0QzcnLFxuICAgICAgICBzaG9ydE1hcms6ICdUTUcnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdUTUdNLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdUTUdNIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVE1HTS1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVE1HTSBNVDUgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVE1HTS1MaXZlMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1RNR00gTVQ1IExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1RNR00tTGl2ZTMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdUTUdNIE1UNSBMaXZlIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdUTUdNLUxpdmU0JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVE1HTSBNVDUgTGl2ZSA0JyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3Z0bWFya2V0cycsXG4gICAgICAgIGJyb2tlcjogJ1ZUIE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAndnRtYXJrZXRzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3Z0bWFya2V0cy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwRUE1RTknLFxuICAgICAgICBzaG9ydE1hcms6ICdWVCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZUTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnVlQgTWFya2V0cyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZUTWFya2V0cy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVlQgTWFya2V0cyBNVDUgTGl2ZSAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnVlRNYXJrZXRzLUxpdmUgMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1ZUIE1hcmtldHMgTVQ1IExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZUTWFya2V0cy1MaXZlIDMnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdWVCBNYXJrZXRzIE1UNSBMaXZlIDMnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWVE1hcmtldHMtTGl2ZSA0JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVlQgTWFya2V0cyBNVDUgTGl2ZSA0JyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2Z4Z3QnLFxuICAgICAgICBicm9rZXI6ICdGWEdUJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2Z4Z3QuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZnhndC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxMEI5ODEnLFxuICAgICAgICBzaG9ydE1hcms6ICdHVCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZYR1QtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZYR1QgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICAuLi5idWlsZE51bWJlcmVkU2VydmVycyh7XG4gICAgICAgICAgICAgICAgZmlyc3ROYW1lOiAnRlhHVC1MaXZlJyxcbiAgICAgICAgICAgICAgICBudW1iZXJlZFByZWZpeDogJ0ZYR1QtTGl2ZScsXG4gICAgICAgICAgICAgICAgc3RhcnQ6IDIsXG4gICAgICAgICAgICAgICAgZW5kOiA2LFxuICAgICAgICAgICAgICAgIGVudjogJ1JFQUwnLFxuICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uUHJlZml4OiAnRlhHVCBNVDUgTGl2ZScsXG4gICAgICAgICAgICB9KSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmeHBybycsXG4gICAgICAgIGJyb2tlcjogJ0Z4UHJvJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2Z4cHJvLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2Z4cHJvLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnI0UxMUQ0OCcsXG4gICAgICAgIHNob3J0TWFyazogJ0ZYJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRnhQcm8tTVQ1IERlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGeFBybyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0Z4UHJvLU1UNScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0Z4UHJvIE1UNSBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGeFByby1NVDUgTGl2ZTAyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnhQcm8gTVQ1IExpdmUgMDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGeFByby1NVDUgTGl2ZTAzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnhQcm8gTVQ1IExpdmUgMDMnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYXZhdHJhZGUnLFxuICAgICAgICBicm9rZXI6ICdBdmFUcmFkZScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdhdmF0cmFkZS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdhdmF0cmFkZS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMyNTYzRUInLFxuICAgICAgICBzaG9ydE1hcms6ICdBVicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0F2YVRyYWRlLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdBdmFUcmFkZSBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0F2YVRyYWRlLVJlYWwnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBdmFUcmFkZSBNVDUgUmVhbCAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQXZhVHJhZGUtUmVhbCAyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQXZhVHJhZGUgTVQ1IFJlYWwgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0F2YVRyYWRlLVJlYWwgMycsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0F2YVRyYWRlIE1UNSBSZWFsIDMnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnb2FuZGEnLFxuICAgICAgICBicm9rZXI6ICdPQU5EQScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdvYW5kYS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdvYW5kYS5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxNEI4QTYnLFxuICAgICAgICBzaG9ydE1hcms6ICdPQScsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ09BTkRBLURlbW8tMScsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ09BTkRBIE1UNSBEZW1vIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdPQU5EQS1EZW1vLTInLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdPQU5EQSBNVDUgRGVtbyAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnT0FOREEtTGl2ZS0xJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnT0FOREEgTVQ1IExpdmUgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ09BTkRBLUxpdmUtMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ09BTkRBIE1UNSBMaXZlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdPR00tTVQ1LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdPQU5EQSBHbG9iYWwgTWFya2V0cyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnT0dNLU1UNS0xJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnT0FOREEgR2xvYmFsIE1hcmtldHMgTVQ1IExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZnBtYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnRlAgTWFya2V0cycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdmcG1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZnBtYXJrZXRzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzBFQTVFOScsXG4gICAgICAgIHNob3J0TWFyazogJ0ZQJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRlBNYXJrZXRzTExDLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdGUCBNYXJrZXRzIExMQyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlBNYXJrZXRzTExDLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGUCBNYXJrZXRzIExMQyBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGUE1hcmtldHNMTEMtTGl2ZTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGUCBNYXJrZXRzIExMQyBMaXZlIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdGUE1hcmtldHMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0ZQIE1hcmtldHMgQVUgLyBFVSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnRlBNYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdGUCBNYXJrZXRzIEFVIC8gRVUgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdwdXByaW1lJyxcbiAgICAgICAgYnJva2VyOiAnUFUgUHJpbWUnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAncHVwcmltZS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdwdXByaW1lLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzYzNjZGMScsXG4gICAgICAgIHNob3J0TWFyazogJ1BVJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnUFVQcmltZS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnUFUgUHJpbWUgRGVtbycgfSxcbiAgICAgICAgICAgIC4uLmJ1aWxkTnVtYmVyZWRTZXJ2ZXJzKHtcbiAgICAgICAgICAgICAgICBmaXJzdE5hbWU6ICdQVVByaW1lLUxpdmUnLFxuICAgICAgICAgICAgICAgIG51bWJlcmVkUHJlZml4OiAnUFVQcmltZS1MaXZlJyxcbiAgICAgICAgICAgICAgICBzdGFydDogMixcbiAgICAgICAgICAgICAgICBlbmQ6IDUsXG4gICAgICAgICAgICAgICAgZW52OiAnUkVBTCcsXG4gICAgICAgICAgICAgICAgZGVzY3JpcHRpb25QcmVmaXg6ICdQVSBQcmltZSBMaXZlJyxcbiAgICAgICAgICAgIH0pLFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3dlbHRyYWRlJyxcbiAgICAgICAgYnJva2VyOiAnV2VsdHJhZGUnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnd2VsdHJhZGUuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnd2VsdHJhZGUuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjk3MzE2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnV1QnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdXZWx0cmFkZS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnV2VsdHJhZGUgTVQ1IERlbW8gKFN5bnRYICYgRm9yZXgpJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnV2VsdHJhZGUtUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1dlbHRyYWRlIE1UNSBSZWFsIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdXZWx0cmFkZS1SZWFsMicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1dlbHRyYWRlIE1UNSBSZWFsIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdXZWx0cmFkZS1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnV2VsdHJhZGUgTVQ1IExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnbGl0ZWZpbmFuY2UnLFxuICAgICAgICBicm9rZXI6ICdMaXRlRmluYW5jZScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdsaXRlZmluYW5jZS5vcmcnLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdsaXRlZmluYW5jZS5vcmcnKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMzQjgyRjYnLFxuICAgICAgICBzaG9ydE1hcms6ICdMRicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0xpdGVGaW5hbmNlLU1UNS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnTGl0ZUZpbmFuY2UgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdMaXRlRmluYW5jZS1NVDUtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0xpdGVGaW5hbmNlIE1UNSBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdMaXRlRmluYW5jZS1NVDUtTGl2ZTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdMaXRlRmluYW5jZSBNVDUgTGl2ZSAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTGl0ZUZpbmFuY2UtTVQ1LUxpdmUzJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnTGl0ZUZpbmFuY2UgTVQ1IExpdmUgMycgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdoZWFkd2F5JyxcbiAgICAgICAgYnJva2VyOiAnSGVhZHdheScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdody5zaXRlJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnaHcuc2l0ZScpLFxuICAgICAgICBicmFuZENvbG9yOiAnI0Y5NzMxNicsXG4gICAgICAgIHNob3J0TWFyazogJ0hXJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnSGVhZHdheS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnSGVhZHdheSBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0hlYWR3YXktUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0hlYWR3YXkgTVQ1IFJlYWwgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0hlYWR3YXktUmVhbDInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdIZWFkd2F5IE1UNSBSZWFsIDInIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdIZWFkd2F5LUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdIZWFkd2F5IE1UNSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2FkbWlyYWxzJyxcbiAgICAgICAgYnJva2VyOiAnQWRtaXJhbHMgKEFkbWlyYWwgTWFya2V0cyknLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnYWRtaXJhbG1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYWRtaXJhbG1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjU2M0VCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQUQnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdBZG1pcmFsc0dyb3VwLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdBZG1pcmFscyBHcm91cCBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FkbWlyYWxzR3JvdXAtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0FkbWlyYWxzIEdyb3VwIE1UNSBMaXZlIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBZG1pcmFsc0dyb3VwLUxpdmUyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQWRtaXJhbHMgR3JvdXAgTVQ1IExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FkbWlyYWxNYXJrZXRzLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdBZG1pcmFsIE1hcmtldHMgTGVnYWN5IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBZG1pcmFsTWFya2V0cy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQWRtaXJhbCBNYXJrZXRzIExlZ2FjeSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2VxdWl0aScsXG4gICAgICAgIGJyb2tlcjogJ0VxdWl0aScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdlcXVpdGkuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZXF1aXRpLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzBFQTVFOScsXG4gICAgICAgIHNob3J0TWFyazogJ0VRJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnRXF1aXRpQnJva2VyYWdlU0MtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0VxdWl0aSBTZXljaGVsbGVzIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdFcXVpdGlCcm9rZXJhZ2VTQy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRXF1aXRpIFNleWNoZWxsZXMgTGl2ZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0VxdWl0aUdyb3VwTHRkLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdFcXVpdGkgR3JvdXAgR2xvYmFsIExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnbXVsdGliYW5rJyxcbiAgICAgICAgYnJva2VyOiAnTXVsdGlCYW5rIEdyb3VwIChNRVgpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ211bHRpYmFua2Z4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ211bHRpYmFua2Z4LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnI0Y1OUUwQicsXG4gICAgICAgIHNob3J0TWFyazogJ01CJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnTUVYQXRsYW50aWMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ011bHRpQmFuayAvIE1FWCBBdGxhbnRpYyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTUVYQXRsYW50aWMtUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ011bHRpQmFuayAvIE1FWCBBdGxhbnRpYyBSZWFsIDEnIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdNRVhBdGxhbnRpYy1SZWFsLTInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdNdWx0aUJhbmsgLyBNRVggQXRsYW50aWMgUmVhbCAyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTUVYR3JvdXAtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ011bHRpQmFuayAvIE1FWCBHcm91cCBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTUVYR3JvdXAtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ011bHRpQmFuayAvIE1FWCBHcm91cCBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2F0ZngnLFxuICAgICAgICBicm9rZXI6ICdBVEZYJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2F0ZnguY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYXRmeC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNGOTczMTYnLFxuICAgICAgICBzaG9ydE1hcms6ICdBVEZYJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQVRGWC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQVRGWCBHbG9iYWwgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBVEZYLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBVEZYIEdsb2JhbCBNVDUgTGl2ZScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0FURlhHTS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQVRGWCBHbG9iYWwgTWFya2V0cyBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQVRGWEdNLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdBVEZYIEdsb2JhbCBNYXJrZXRzIExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYWxwYXJpJyxcbiAgICAgICAgYnJva2VyOiAnQWxwYXJpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2FscGFyaS5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdhbHBhcmkuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjU2M0VCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQUwnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdBbHBhcmktTVQ1LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdBbHBhcmkgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBbHBhcmktTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQWxwYXJpIE1UNSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2FtYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnQU1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnYW1hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnYW1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjk3MzE2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQU0nLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdBTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQU1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdBTWFya2V0cy1SZWFsJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQU1hcmtldHMgTVQ1IFJlYWwnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnaW5maW5veCcsXG4gICAgICAgIGJyb2tlcjogJ0lORklOT1gnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnaW5maW5veC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdpbmZpbm94LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzBFQTVFOScsXG4gICAgICAgIHNob3J0TWFyazogJ0lYJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnSW5maW5veExpbWl0ZWQtTVQ1RGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0lORklOT1ggTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdJbmZpbm94TGltaXRlZC1NVDVMaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSU5GSU5PWCBNVDUgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdzd2lzc3F1b3RlJyxcbiAgICAgICAgYnJva2VyOiAnU3dpc3NxdW90ZScsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdzd2lzc3F1b3RlLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3N3aXNzcXVvdGUuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRjk3MzE2JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnU1EnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdTd2lzc3F1b3RlLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdTd2lzc3F1b3RlIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnU3dpc3NxdW90ZS1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdTd2lzc3F1b3RlIE1haW4gTVQ1IFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1N3aXNzcXVvdGUtUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ1N3aXNzcXVvdGUgUmVhbCBTZXJ2ZXInIH0sXG4gICAgICAgICAgICAuLi5idWlsZE51bWJlcmVkU2VydmVycyh7XG4gICAgICAgICAgICAgICAgZmlyc3ROYW1lOiAnU3dpc3NxdW90ZS1MaXZlMScsXG4gICAgICAgICAgICAgICAgbnVtYmVyZWRQcmVmaXg6ICdTd2lzc3F1b3RlLUxpdmUnLFxuICAgICAgICAgICAgICAgIHN0YXJ0OiAxLFxuICAgICAgICAgICAgICAgIGVuZDogNixcbiAgICAgICAgICAgICAgICBlbnY6ICdSRUFMJyxcbiAgICAgICAgICAgICAgICBkZXNjcmlwdGlvblByZWZpeDogJ1N3aXNzcXVvdGUgTGl2ZScsXG4gICAgICAgICAgICAgICAgaW5jbHVkZVVubnVtYmVyZWRGaXJzdDogZmFsc2UsXG4gICAgICAgICAgICB9KSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1N3aXNzcXVvdGVCYW5rRVUtU2VydmVyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU3dpc3NxdW90ZSBCYW5rIEV1cm9wZSBNVDUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZGFyd2luZXgnLFxuICAgICAgICBicm9rZXI6ICdEYXJ3aW5leCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdkYXJ3aW5leC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdkYXJ3aW5leC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxNEI4QTYnLFxuICAgICAgICBzaG9ydE1hcms6ICdEWCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0RhcndpbmV4LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdEYXJ3aW5leCBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0RhcndpbmV4LUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdEYXJ3aW5leCBNVDUgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdnbG9iYWxwcmltZScsXG4gICAgICAgIGJyb2tlcjogJ0dsb2JhbCBQcmltZSAoQWZ0ZXJwcmltZSknLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnZ2xvYmFscHJpbWUuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZ2xvYmFscHJpbWUuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMDZCNkQ0JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnR1AnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdHbG9iYWxQcmltZS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnR2xvYmFsIFByaW1lIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnR2xvYmFsUHJpbWUtVHJhZGUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdHbG9iYWwgUHJpbWUgTVQ1IExpdmUgVHJhZGUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnZ29tYXJrZXRzJyxcbiAgICAgICAgYnJva2VyOiAnR08gTWFya2V0cycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdnb21hcmtldHMuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnZ29tYXJrZXRzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzE2QTM0QScsXG4gICAgICAgIHNob3J0TWFyazogJ0dPJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnR09NYXJrZXRzLURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdHTyBNYXJrZXRzIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnR09NYXJrZXRzLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdHTyBNYXJrZXRzIE1UNSBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2NwdG1hcmtldHMnLFxuICAgICAgICBicm9rZXI6ICdDUFQgTWFya2V0cycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdjcHRtYXJrZXRzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2NwdG1hcmtldHMuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjU2M0VCJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnQ1BUJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQ1BUTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQ1BUIE1hcmtldHMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICAuLi5idWlsZE51bWJlcmVkU2VydmVycyh7XG4gICAgICAgICAgICAgICAgZmlyc3ROYW1lOiAnQ1BUTWFya2V0cy1MaXZlMDEnLFxuICAgICAgICAgICAgICAgIG51bWJlcmVkUHJlZml4OiAnQ1BUTWFya2V0cy1MaXZlJyxcbiAgICAgICAgICAgICAgICBzdGFydDogMSxcbiAgICAgICAgICAgICAgICBlbmQ6IDQsXG4gICAgICAgICAgICAgICAgZW52OiAnUkVBTCcsXG4gICAgICAgICAgICAgICAgZGVzY3JpcHRpb25QcmVmaXg6ICdDUFQgTWFya2V0cyBMaXZlJyxcbiAgICAgICAgICAgICAgICBwYWRXaWR0aDogMixcbiAgICAgICAgICAgICAgICBpbmNsdWRlVW5udW1iZXJlZEZpcnN0OiBmYWxzZSxcbiAgICAgICAgICAgIH0pLFxuICAgICAgICAgICAgeyBuYW1lOiAnQ1BUTWFya2V0c1VLTGltaXRlZC1UcmFkaW5nLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdDUFQgTWFya2V0cyBVSyBMaXZlJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ3Njb3BlbWFya2V0cycsXG4gICAgICAgIGJyb2tlcjogJ1Njb3BlIE1hcmtldHMnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnc2NvcGVtYXJrZXRzLmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3Njb3BlbWFya2V0cy5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMxMEI5ODEnLFxuICAgICAgICBzaG9ydE1hcms6ICdTTScsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1Njb3BlTWFya2V0cy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnU2NvcGUgTWFya2V0cyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1Njb3BlTWFya2V0cy1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnU2NvcGUgTWFya2V0cyBNVDUgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdpY3RyYWRpbmcnLFxuICAgICAgICBicm9rZXI6ICdJQyBUcmFkaW5nJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2ljdHJhZGluZy5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdpY3RyYWRpbmcuY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjJDNTVFJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnSUNUJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQ2FwaXRhbFBvaW50VHJhZGluZy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnSUMgVHJhZGluZyAoQ2FwaXRhbCBQb2ludCkgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0NhcGl0YWxQb2ludFRyYWRpbmctTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSUMgVHJhZGluZyAoQ2FwaXRhbCBQb2ludCkgUmVhbCAxJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQ2FwaXRhbFBvaW50VHJhZGluZy1NVDUtNicsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0lDIFRyYWRpbmcgKENhcGl0YWwgUG9pbnQpIFJlYWwgNicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICd2YWxldGF4JyxcbiAgICAgICAgYnJva2VyOiAnVmFsZXRheCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICd2YWxldGF4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ3ZhbGV0YXguY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjNjM2NkYxJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnVlgnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdWYWxldGF4SW50bC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdWYWxldGF4SW50bC1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgMScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbGV0YXhJbnRsLUxpdmUyJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgMicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbGV0YXhJbnRsLUxpdmU1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgNScgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbGV0YXhJbnRsLUxpdmU3JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgNycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbGV0YXhJbnRsLUxpdmU4JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgOCcgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1ZhbGV0YXhJbnRsLUxpdmU5JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnVmFsZXRheCBJbnRlcm5hdGlvbmFsIExpdmUgOScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdsaWJlcnRleCcsXG4gICAgICAgIGJyb2tlcjogJ0xpYmVydGV4JyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2xpYmVydGV4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2xpYmVydGV4LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnI0Y1OUUwQicsXG4gICAgICAgIHNob3J0TWFyazogJ0xYJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnTGliZXJ0ZXgtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0xpYmVydGV4IE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnTGliZXJ0ZXgtUmVhbCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0xpYmVydGV4IE1UNSBSZWFsJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2luc3RhZm9yZXgnLFxuICAgICAgICBicm9rZXI6ICdJbnN0YUZvcmV4JyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ2luc3RhZm9yZXguY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnaW5zdGFmb3JleC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNEQzI2MjYnLFxuICAgICAgICBzaG9ydE1hcms6ICdJRlgnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdJbnN0YUZvcmV4LURlbW8nLCBlbnY6ICdERU1PJywgZGVzY3JpcHRpb246ICdJbnN0YUZvcmV4IE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSW5zdGFGb3JleC1TZXJ2ZXInLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdJbnN0YUZvcmV4IE1UNSBNYWluIFNlcnZlcicgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0luc3RhRm9yZXgtRXVyb3BlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSW5zdGFGb3JleCBFdXJvcGUgU2VydmVyJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnSW5zdGFGb3JleC1Bc2lhJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnSW5zdGFGb3JleCBBc2lhIFNlcnZlcicgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdmcmVzaGZvcmV4JyxcbiAgICAgICAgYnJva2VyOiAnRnJlc2hGb3JleCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdmcmVzaGZvcmV4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ2ZyZXNoZm9yZXguY29tJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjMjJDNTVFJyxcbiAgICAgICAgc2hvcnRNYXJrOiAnRkYnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdGcmVzaEZvcmV4LU1UNS1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnRnJlc2hGb3JleCBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ0ZyZXNoRm9yZXgtTVQ1JywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnRnJlc2hGb3JleCBNVDUgTGl2ZScgfSxcbiAgICAgICAgXSxcbiAgICB9LFxuICAgIHtcbiAgICAgICAgaWQ6ICdub3JkZngnLFxuICAgICAgICBicm9rZXI6ICdOb3JkRlgnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnbm9yZGZ4LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ25vcmRmeC5jb20nKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyMwMjg0QzcnLFxuICAgICAgICBzaG9ydE1hcms6ICdORlgnLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdOb3JkRlgtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ05vcmRGWCBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ05vcmRGWC1SZWFsJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnTm9yZEZYIE1UNSBSZWFsJyB9LFxuICAgICAgICBdLFxuICAgIH0sXG4gICAge1xuICAgICAgICBpZDogJ2NtdHJhZGluZycsXG4gICAgICAgIGJyb2tlcjogJ0NNVHJhZGluZycsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdjbXRyYWRpbmcuY29tJyxcbiAgICAgICAgbG9nb1VybDogZmF2aWNvblVybCgnY210cmFkaW5nLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzFENEVEOCcsXG4gICAgICAgIHNob3J0TWFyazogJ0NNVCcsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0NNVHJhZGluZy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQ01UcmFkaW5nIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQ01UcmFkaW5nLUxpdmUnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdDTVRyYWRpbmcgTVQ1IExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYmRzd2lzcycsXG4gICAgICAgIGJyb2tlcjogJ0JEU3dpc3MnLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnYmRzd2lzcy5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdiZHN3aXNzLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzI1NjNFQicsXG4gICAgICAgIHNob3J0TWFyazogJ0JEUycsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ0JEU3dpc3NHbG9iYWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0JEU3dpc3MgR2xvYmFsIE1UNSBEZW1vJyB9LFxuICAgICAgICAgICAgeyBuYW1lOiAnQkRTd2lzc0dsb2JhbC1MaXZlJywgZW52OiAnUkVBTCcsIGRlc2NyaXB0aW9uOiAnQkRTd2lzcyBHbG9iYWwgTVQ1IExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnY2ZpZmluYW5jaWFsJyxcbiAgICAgICAgYnJva2VyOiAnQ0ZJIEZpbmFuY2lhbCcsXG4gICAgICAgIGNhdGVnb3J5OiAnRm9yZXggLyBFQ04nLFxuICAgICAgICBkb21haW46ICdjZmkudHJhZGUnLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdjZmkudHJhZGUnKSxcbiAgICAgICAgYnJhbmRDb2xvcjogJyNEQzI2MjYnLFxuICAgICAgICBzaG9ydE1hcms6ICdDRkknLFxuICAgICAgICBzZXJ2ZXJzOiBbXG4gICAgICAgICAgICB7IG5hbWU6ICdDRklGaW5hbmNpYWwtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ0NGSSBGaW5hbmNpYWwgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdDRklGaW5hbmNpYWwtTGl2ZScsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0NGSSBGaW5hbmNpYWwgTVQ1IExpdmUnIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnYnRncGFjdHVhbCcsXG4gICAgICAgIGJyb2tlcjogJ0JURyBQYWN0dWFsIChCMyknLFxuICAgICAgICBjYXRlZ29yeTogJ0ZvcmV4IC8gRUNOJyxcbiAgICAgICAgZG9tYWluOiAnYnRncGFjdHVhbC5jb20nLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCdidGdwYWN0dWFsLmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzFFM0E4QScsXG4gICAgICAgIHNob3J0TWFyazogJ0JURycsXG4gICAgICAgIGNvdW50cnlPclJlZ2lvbjogJ0JSJyxcbiAgICAgICAgc2VydmVyczogW1xuICAgICAgICAgICAgeyBuYW1lOiAnQlRHUGFjdHVhbC1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnQlRHIFBhY3R1YWwgQjMgTVQ1IERlbW8nIH0sXG4gICAgICAgICAgICB7IG5hbWU6ICdCVEdQYWN0dWFsLVBSRCcsIGVudjogJ1JFQUwnLCBkZXNjcmlwdGlvbjogJ0JURyBQYWN0dWFsIEIzIE1UNSBQcm9kdVx1MDBFN1x1MDBFM28nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAneHBpbnZlc3RpbWVudG9zJyxcbiAgICAgICAgYnJva2VyOiAnWFAgSW52ZXN0aW1lbnRvcyAoQjMpJyxcbiAgICAgICAgY2F0ZWdvcnk6ICdGb3JleCAvIEVDTicsXG4gICAgICAgIGRvbWFpbjogJ3hwaS5jb20uYnInLFxuICAgICAgICBsb2dvVXJsOiBmYXZpY29uVXJsKCd4cGkuY29tLmJyJyksXG4gICAgICAgIGJyYW5kQ29sb3I6ICcjRUFCMzA4JyxcbiAgICAgICAgc2hvcnRNYXJrOiAnWFAnLFxuICAgICAgICBjb3VudHJ5T3JSZWdpb246ICdCUicsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ1hQSW52ZXN0aW1lbnRvcy1EZW1vJywgZW52OiAnREVNTycsIGRlc2NyaXB0aW9uOiAnWFAgSW52ZXN0aW1lbnRvcyBCMyBNVDUgRGVtbycgfSxcbiAgICAgICAgICAgIHsgbmFtZTogJ1hQSW52ZXN0aW1lbnRvcy1QUkQnLCBlbnY6ICdSRUFMJywgZGVzY3JpcHRpb246ICdYUCBJbnZlc3RpbWVudG9zIEIzIE1UNSBQcm9kdVx1MDBFN1x1MDBFM28nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbiAgICB7XG4gICAgICAgIGlkOiAnbWV0YXF1b3RlcycsXG4gICAgICAgIGJyb2tlcjogJ01ldGFRdW90ZXMgKE9maWNpYWwgTVQ1KScsXG4gICAgICAgIGNhdGVnb3J5OiAnTWV0YVF1b3RlcycsXG4gICAgICAgIGRvbWFpbjogJ21ldGF0cmFkZXI1LmNvbScsXG4gICAgICAgIGxvZ29Vcmw6IGZhdmljb25VcmwoJ21ldGF0cmFkZXI1LmNvbScpLFxuICAgICAgICBicmFuZENvbG9yOiAnIzNCODJGNicsXG4gICAgICAgIHNob3J0TWFyazogJ01UNScsXG4gICAgICAgIHBvcHVsYXI6IHRydWUsXG4gICAgICAgIHNlcnZlcnM6IFtcbiAgICAgICAgICAgIHsgbmFtZTogJ01ldGFRdW90ZXMtRGVtbycsIGVudjogJ0RFTU8nLCBkZXNjcmlwdGlvbjogJ1NlcnZpZG9yIERlbW8gTmF0aXZvIE1ldGFRdW90ZXMgU29mdHdhcmUgQ29ycC4nIH0sXG4gICAgICAgIF0sXG4gICAgfSxcbl07XG5cbmV4cG9ydCBmdW5jdGlvbiBtYXRjaGVzQnJva2VyU2VydmVyUXVlcnkoXG4gICAgZ3JvdXA6IFBpY2s8TXQ1QnJva2VyR3JvdXAsICdicm9rZXInIHwgJ2lkJyB8ICdjYXRlZ29yeSc+LFxuICAgIHNlcnZlcjogUGljazxNdDVTZXJ2ZXJPcHRpb24sICduYW1lJyB8ICdkZXNjcmlwdGlvbic+LFxuICAgIHJhd1F1ZXJ5OiBzdHJpbmcsXG4pOiBib29sZWFuIHtcbiAgICBjb25zdCBxID0gcmF3UXVlcnkudHJpbSgpLnRvTG93ZXJDYXNlKCk7XG4gICAgaWYgKCFxKSByZXR1cm4gdHJ1ZTtcbiAgICBjb25zdCBoYXlzdGFjayA9IGAke2dyb3VwLmJyb2tlcn0gJHtncm91cC5pZH0gJHtncm91cC5jYXRlZ29yeX0gJHtzZXJ2ZXIubmFtZX0gJHtzZXJ2ZXIuZGVzY3JpcHRpb24gfHwgJyd9YC50b0xvd2VyQ2FzZSgpO1xuICAgIGlmIChoYXlzdGFjay5pbmNsdWRlcyhxKSkgcmV0dXJuIHRydWU7XG4gICAgY29uc3QgdG9rZW5zID0gcS5zcGxpdCgvW1xcc18tXSsvKS5maWx0ZXIoQm9vbGVhbik7XG4gICAgcmV0dXJuIHRva2Vucy5sZW5ndGggPiAwICYmIHRva2Vucy5ldmVyeSgodG9rKSA9PiBoYXlzdGFjay5pbmNsdWRlcyh0b2spKTtcbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLFVBQVU7QUFDakIsT0FBTyxZQUFZOzs7QUNrQm5CLFNBQVMsV0FBVyxRQUF3QjtBQUN4QyxTQUFPLDZDQUE2QyxNQUFNO0FBQzlEO0FBRUEsU0FBUyxxQkFBcUIsTUFTUjtBQUNsQixRQUFNLE1BQXlCLENBQUM7QUFDaEMsUUFBTSxRQUFRLEtBQUssU0FBUztBQUM1QixRQUFNLE1BQU0sQ0FBQyxNQUFlLEtBQUssV0FBVyxPQUFPLENBQUMsRUFBRSxTQUFTLEtBQUssVUFBVSxHQUFHLElBQUksT0FBTyxDQUFDO0FBRTdGLE1BQUksS0FBSywyQkFBMkIsT0FBTztBQUN2QyxRQUFJLEtBQUs7QUFBQSxNQUNMLE1BQU0sS0FBSztBQUFBLE1BQ1gsS0FBSyxLQUFLO0FBQUEsTUFDVixhQUFhLEdBQUcsS0FBSyxpQkFBaUI7QUFBQSxJQUMxQyxDQUFDO0FBQUEsRUFDTDtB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
