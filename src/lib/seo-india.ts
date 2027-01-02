import { BRAND_CONFIG } from "@/lib/brand";

export interface SeoCategory {
  slug: string;
  code: string;
  name: string;
  shortName: string;
  headline: string;
  tagline: string;
  description: string;
  hsnSample: string;
  gstNote: string;
  keyFeatures: string[];
  billTypes: string[];
  keywords: string[];
  searchAliases: string[];
}

export interface SeoState {
  slug: string;
  name: string;
  type: "State" | "Union Territory";
  code: string;
  capital: string;
  majorHubs: string[];
  languageHint: string;
}

export interface SeoCity {
  slug: string;
  name: string;
  stateSlug: string;
  stateName: string;
  tier: "Metro" | "Tier-2" | "Tier-3";
  businessFocus: string;
}

export const SEO_CATEGORIES: SeoCategory[] = [
  {
    slug: "gst-billing-software-india",
    code: "GST_BILLING",
    name: "GST Billing & Barcode POS Software",
    shortName: "GST Billing Software",
    headline: "All-in-One GST Billing, Barcode & Mobile POS Software",
    tagline: "Vyapar & Petpooja style fast billing for every Indian shop & service",
    description:
      "Create 80mm thermal receipts, A4 GST tax invoices, GSTR-1 slab summaries, dynamic UPI QR codes, Udhaar Khata tracking, and offline bills in seconds.",
    hsnSample: "HSN / SAC Ready (0%, 5%, 12%, 18%, 28%)",
    gstNote: "Automatic CGST/SGST & IGST split with HSN summary",
    keyFeatures: [
      "Thermal 80mm & A4 GST Tax Invoice Printing",
      "Wireless Phone Camera Barcode Scanner & USB Scanner",
      "Direct Merchant UPI QR Payment & Auto Bill Print",
      "Offline Mode with Local SQLite/IndexedDB & Cron Sync",
      "Customer Udhaar / Khata Ledger & Due Date Reminders",
      "Voice Billing in Hinglish (Loose Weight + GST)",
    ],
    billTypes: ["Tax Invoice (B2B/B2C)", "Thermal POS Slip", "Estimate / Quotation", "Credit Udhaar Bill"],
    keywords: [
      "gst billing software india",
      "free gst billing software",
      "billing software for retail shop",
      "pos billing software india",
      "barcode billing software",
      "vyapar alternative india",
      "offline billing software india",
      "upi qr billing pos",
    ],
    searchAliases: ["GST Bill", "B2B Tax Invoice", "POS Counter", "E-Bill"],
  },
  {
    slug: "grocery-kirana-pos-software",
    code: "GROCERY",
    name: "Grocery, Kirana & Supermarket Billing POS",
    shortName: "Kirana & Grocery POS",
    headline: "Superfast Kirana, Supermarket & Loose-Weight Billing POS",
    tagline: "Bill ₹20/₹30 loose sugar/rice, MRP savings & EAN barcodes in seconds",
    description:
      "Built for Indian Kirana stores, mini-supermarkets, dairy booths, and provisional stores with loose weight (gm/kg) auto-deduction, MRP customer savings highlight, batch expiry alerts 25 days early, and barcode scan.",
    hsnSample: "1006 / 1701 / 0401 (0%, 5%, 12% GST)",
    gstNote: "Mixed zero-rated essentials & GST packaged FMCG billing",
    keyFeatures: [
      "Loose Weight & Amount-Based Billing (e.g. ₹20 or 250g Sugar)",
      "25-Day Early Expiry Alert & Slow-Moving Stock Report",
      "Auto Product Photo & EAN Barcode Lookup",
      "Weighing Scale & Thermal Printer Compatible",
      "Voice Item Entry (Chawal 5kg, Tel 1L + GST)",
      "Monthly Customer Udhaar Khata & WhatsApp Reminders",
    ],
    billTypes: ["Kirana Slip", "MRP Savings Receipt", "Loose Weight Bill", "Monthly Khata Statement"],
    keywords: [
      "kirana store billing software",
      "grocery billing software india",
      "supermarket pos software",
      "kirana dukan bill app",
      "loose weight billing pos",
      "departmental store billing software",
    ],
    searchAliases: ["Kirana Dukan POS", "Supermarket", "Provisional Store", "Ration Shop"],
  },
  {
    slug: "clothing-garment-billing-software",
    code: "CLOTH_RETAIL",
    name: "Clothing, Garment, Saree & Boutique Billing POS",
    shortName: "Clothing & Garment POS",
    headline: "Garment Showroom, Boutique & Footwear Billing Software",
    tagline: "Size/Color matrix, Hang-Tag barcode printing & easy Exchange counter",
    description:
      "Tailored for garment showrooms, saree centres, kids wear shops, tailors, and footwear stores with S/M/L/XL size-color tracking, printable hang-tag barcode stickers, and scan-based return/exchange.",
    hsnSample: "6205 / 6204 / 6403 (5% & 12% Apparel GST)",
    gstNote: "Apparel value-based 5% / 12% GST calculation",
    keyFeatures: [
      "Size, Color & Brand Variant Inventory",
      "Custom Barcode Hang-Tag & Sticker Label Generator",
      "Barcode Scan Return, Exchange & Credit Note Desk",
      "Festival Offer Coupons, Loyalty Points & VIP CRM",
      "Custom Store Logo, Tagline & Signature on A4 Bills",
      "Mobile Camera Tag Scanner (Zero Extra Hardware Needed)",
    ],
    billTypes: ["Garment Tax Invoice", "Hang-Tag Barcode Label", "Exchange / Return Slip", "Boutique Estimate"],
    keywords: [
      "garment billing software india",
      "clothing store pos software",
      "boutique billing software",
      "saree shop billing software",
      "footwear billing software",
      "hang tag barcode software",
    ],
    searchAliases: ["Kapda Dukan POS", "Boutique", "Saree Showroom", "Footwear POS"],
  },
  {
    slug: "restaurant-kot-pos-software",
    code: "RESTAURANT_CAFE",
    name: "Restaurant, Cafe, Dhaba & Cloud Kitchen KOT POS",
    shortName: "Restaurant & KOT POS",
    headline: "Restaurant, Cafe, Dhaba & Cloud Kitchen KOT Billing POS",
    tagline: "Table management, Live Kitchen Display (KDS), Recipes & Online Orders",
    description:
      "Complete Petpooja-class restaurant POS for cafes, dhabas, QSR counters, cloud kitchens, and food courts featuring table occupancy, KOT printing, live Kitchen Display System, Swiggy/Zomato/WhatsApp order queue, and recipe inventory.",
    hsnSample: "996331 (5% Restaurant GST SAC)",
    gstNote: "Dine-in, Takeaway & Parcel 5% SAC billing ready",
    keyFeatures: [
      "Live Dine-In Table Floor Map & One-Tap KOT Print",
      "Kitchen Display System (KDS: Preparing -> Ready -> Served)",
      "Swiggy, Zomato & Direct Online Order Desk",
      "Recipe & Raw Material Auto-Stock Deduction",
      "Split Bill, Captain Order App & Day Shift Close (Z-Report)",
      "QR Dine-In Menu & Instant UPI Counter Settlement",
    ],
    billTypes: ["KOT Kitchen Ticket", "Table Dine-In Bill", "Takeaway / Parcel Bill", "Delivery Invoice"],
    keywords: [
      "restaurant pos software india",
      "kot billing software",
      "cafe billing software",
      "cloud kitchen pos india",
      "petpooja alternative",
      "dhaba billing app",
      "hotel restaurant billing software",
    ],
    searchAliases: ["Cafe POS", "Dhaba Billing", "Cloud Kitchen", "Food Court QSR"],
  },
  {
    slug: "hotel-resort-billing-software",
    code: "HOTEL_RESORT",
    name: "Hotel, Lodge, Homestay & Resort Billing Software",
    shortName: "Hotel & Room Billing",
    headline: "Hotel, Guest House, Lodge & Resort Room + Food Billing",
    tagline: "Room check-in folios, room-service KOTs & GST luxury tariff slabs",
    description:
      "Designed for hotels, lodges, resorts, dharamshalas, and homestays across India to bill room nights, room-service dining KOTs, laundry add-ons, advance deposits, and GST invoices cleanly.",
    hsnSample: "996311 / 996332 (12% / 18% Hotel SAC)",
    gstNote: "Room tariff-based GST slab & food service invoice split",
    keyFeatures: [
      "Room / Suite Folio & Check-In Billing",
      "Integrated Room-Service KOT & Restaurant Charge",
      "Corporate & Travel Agent GST B2B Billing",
      "Advance Booking Receipt & Balance Settlement",
      "Guest Contact Directory & Automated Check-Out Bill",
    ],
    billTypes: ["Hotel Room Folio", "Guest GST Invoice", "Room Service KOT", "Advance Receipt"],
    keywords: [
      "hotel billing software india",
      "lodge billing software",
      "resort pos system",
      "homestay gst invoice software",
      "guest house billing app",
    ],
    searchAliases: ["Hotel Folio", "Lodge & PG", "Resort Billing", "Banquet Bill"],
  },
  {
    slug: "sweet-shop-bakery-billing-software",
    code: "SWEET_SHOP",
    name: "Sweet Shop, Mithai & Bakery Billing POS",
    shortName: "Mithai & Bakery POS",
    headline: "Fast Mithai, Namkeen, Cake & Bakery Counter Billing POS",
    tagline: "Weight box billing, festival pre-orders, expiry batches & quick touch menu",
    description:
      "Built for Indian Halwai, sweet marts, cake shops, and bakeries with 250g/500g/1kg box quick-weights, festive hamper billing, shelf-life expiry tracking, and fast festival rush checkout.",
    hsnSample: "2106 / 1905 (5% / 18% Mithai & Bakery GST)",
    gstNote: "Mithai 5% & Cakes/Chocolates 18% HSN split",
    keyFeatures: [
      "Quick 250g / 500g / 1kg Weight Presets & Box Tare",
      "Custom Cake Pre-Order Advance & Delivery Slip",
      "Short Shelf-Life & Fresh Batch Expiry Alerts",
      "Rush-Hour One-Tap Grid + Voice Billing",
      "Bulk Corporate Diwali/Wedding Order Invoices",
    ],
    billTypes: ["Mithai Box Receipt", "Cake Order Slip", "GST Catering Bill", "Hamper Estimate"],
    keywords: [
      "sweet shop billing software",
      "bakery pos software india",
      "mithai dukan billing app",
      "cake shop billing software",
      "halwai billing pos",
    ],
    searchAliases: ["Mithai Mart", "Cake Bakery", "Farsan & Namkeen", "Dairy & Sweets"],
  },
  {
    slug: "medical-pharmacy-billing-software",
    code: "MEDICAL_PHARMA",
    name: "Medical Store, Pharmacy & Chemist Billing Software",
    shortName: "Medical & Pharmacy POS",
    headline: "Chemist, Medical Store & Pharmacy Batch-Expiry Billing POS",
    tagline: "Batch & expiry tracking, 25-day near-expiry alerts & strip/tablet billing",
    description:
      "Reliable billing software for retail chemists, pharmacies, surgical shops, and veterinary medicals featuring batch numbers, expiry alerts 25 days ahead, doctor/patient info on bills, and purchase bill inward stock.",
    hsnSample: "3004 (5% & 12% Pharma GST)",
    gstNote: "Medicine batch-wise GST & Purchase ITC inward tracking",
    keyFeatures: [
      "Medicine Batch & 25-Day Advance Expiry Alert Dashboard",
      "Strip, Box & Loose Tablet Quantity Conversion",
      "Barcode Scan Medicine Lookup & Auto Image Fetch",
      "Distributor Purchase Invoice & Dead Stock Report",
      "Customer Prescription / Mobile Number Bill History",
    ],
    billTypes: ["Chemist Cash Memo", "GST Pharma Invoice", "Distributor Return Note", "Patient Bill History"],
    keywords: [
      "medical store billing software",
      "pharmacy billing software india",
      "chemist shop pos software",
      "medicine expiry billing software",
      "pharma gst billing app",
    ],
    searchAliases: ["Chemist Shop", "Pharmacy POS", "Dawai Dukan", "Surgical Store"],
  },
  {
    slug: "electronics-mobile-billing-software",
    code: "ELECTRONICS",
    name: "Electronics, Mobile Shop & IMEI Billing Software",
    shortName: "Electronics & Mobile POS",
    headline: "Mobile Showroom, Computer & Electronics IMEI Billing POS",
    tagline: "IMEI/Serial tracking, warranty GST invoices & customer EMI/Udhaar records",
    description:
      "Built for mobile shops, laptop showrooms, home appliance dealers, and CCTV installers with barcode/IMEI serial capture, B2B GST input credit bills, and customer balance reminders.",
    hsnSample: "8517 / 8471 / 8528 (18% & 28% Electronics GST)",
    gstNote: "High-value 18%/28% GST with B2B customer GSTIN support",
    keyFeatures: [
      "IMEI / Serial Number Capture on Tax Invoice",
      "B2B & B2C A4 GST Invoice with Store Stamp & Signature",
      "Accessories Barcode Scan & Bundled Billing",
      "Customer Credit / EMI Part-Payment & Due Reminders",
      "Repair Job-Sheet & Spare Parts Billing",
    ],
    billTypes: ["IMEI Warranty Invoice", "B2B GST Tax Bill", "Repair Job Receipt", "EMI Khata Ledger"],
    keywords: [
      "mobile shop billing software",
      "electronics store pos software",
      "imei billing software india",
      "computer shop gst billing",
      "appliance showroom billing",
    ],
    searchAliases: ["Mobile Dukan", "Laptop & IT", "TV & Appliances", "CCTV Dealer"],
  },
  {
    slug: "salon-spa-billing-software",
    code: "SALON_SPA",
    name: "Salon, Spa, Parlour & Beauty Studio Billing Software",
    shortName: "Salon & Spa Billing",
    headline: "Unisex Salon, Beauty Parlour & Spa Service + Package POS",
    tagline: "Zero-inventory service billing, stylist tracking, memberships & digital receipts",
    description:
      "Clean service-first POS built for hair salons, beauty parlours, nail studios, and wellness spas with service menus (haircut, facial, bridal), appointment/bay tracking, loyalty rewards, and instant WhatsApp/PDF bills.",
    hsnSample: "999722 (18% Beauty & Wellness SAC)",
    gstNote: "SAC 999722 beauty & personal grooming billing",
    keyFeatures: [
      "Service-Mode UI (No Unwanted Grocery Stock Clutter)",
      "Package Deals, Coupons & Customer Loyalty Points",
      "Stylist / Staff Commission & Daily Cashbook",
      "Bridal Booking Advance & Balance Payment Tracking",
      "Customer App Portal for Past Visits & Digital Bills",
    ],
    billTypes: ["Service Bill", "Bridal Advance Receipt", "Membership Package Bill", "GST Tax Invoice"],
    keywords: [
      "salon billing software india",
      "beauty parlour billing app",
      "spa pos software",
      "unisex salon software",
      "parlour bill software",
    ],
    searchAliases: ["Beauty Parlour", "Hair Studio", "Bridal Makeup", "Wellness Spa"],
  },
  {
    slug: "clinic-pathology-billing-software",
    code: "CLINIC_LAB",
    name: "Clinic, Doctor OPD & Pathology Lab Billing Software",
    shortName: "Clinic & Lab Billing",
    headline: "Doctor OPD, Dental Clinic, Physiotherapy & Diagnostic Lab Billing",
    tagline: "OPD consultation receipts, pathology test packages & digital patient portal",
    description:
      "Dedicated healthcare billing software for doctors, dental clinics, eye hospitals, and diagnostic pathology labs with OPD visit charges, lab test rate lists, zero-GST healthcare exemptions, and mobile receipt access.",
    hsnSample: "999312 (Exempt Healthcare / Diagnostic SAC)",
    gstNote: "Exempt healthcare services + taxable pharmacy items",
    keyFeatures: [
      "OPD Consultation & Lab Test Service Catalog",
      "Patient Mobile Number Linked Digital Receipt History",
      "Zero-Tax Healthcare & Taxable Diagnostic Split",
      "Daily Collection & Doctor Shift Register",
      "Instant A4 & Thermal Receipt Print + PDF Share",
    ],
    billTypes: ["OPD Consultation Slip", "Lab Test Receipt", "Dental Package Bill", "Patient Statement"],
    keywords: [
      "clinic billing software india",
      "pathology lab billing software",
      "doctor opd receipt software",
      "dental clinic billing app",
      "diagnostic center billing pos",
    ],
    searchAliases: ["Doctor OPD", "Pathology Lab", "Dental Clinic", "Physiotherapy"],
  },
  {
    slug: "repair-garage-service-billing-software",
    code: "REPAIR_SERVICE",
    name: "Auto Garage, Mobile Repair & Service Center Billing",
    shortName: "Repair & Garage POS",
    headline: "Automobile Garage, Bike/Car Servicing & Electronics Repair POS",
    tagline: "Job bays, spare parts + labour charge combo bills & customer credit ledger",
    description:
      "All-in-one workshop billing for two-wheeler/car service centers, AC repair technicians, and mobile repair shops combining labour/service charges with spare-part stock deduction on one invoice.",
    hsnSample: "9987 / 8708 (18% Repair SAC & Spares)",
    gstNote: "Combined Labour SAC + Spare Parts HSN GST invoice",
    keyFeatures: [
      "Service Bay / Job Card Queue Tracking",
      "Combined Spare Parts Stock + Labour Service Billing",
      "Estimate Quotation -> Final GST Invoice Flow",
      "Customer Vehicle / Device History by Mobile Number",
      "Udhaar Credit & Pending Due Reminder Alerts",
    ],
    billTypes: ["Garage Job Bill", "Spare Parts + Labour GST", "Repair Estimate", "Service Receipt"],
    keywords: [
      "garage billing software india",
      "automobile workshop pos",
      "mobile repair billing app",
      "service center billing software",
      "ac repair invoice app",
    ],
    searchAliases: ["Car & Bike Garage", "Mobile Repair", "AC/Fridge Service", "Workshop POS"],
  },
  {
    slug: "hardware-paint-billing-software",
    code: "HARDWARE_PAINT",
    name: "Hardware, Paint, Sanitary, Tiles & Electrical Billing POS",
    shortName: "Hardware & Paint POS",
    headline: "Hardware, Paints, Sanitaryware, Plywood & Electrical Billing Software",
    tagline: "Contractor Udhaar Khata, bulk GST B2B bills, sq.ft/mtr/box units & price edit",
    description:
      "Engineered for building material suppliers, paint dealers, sanitary stores, plywood shops, and electrical wholesalers with flexible unit billing (box, sq.ft, mtr, kg), contractor Udhaar ledgers, and B2B GST bills.",
    hsnSample: "3208 / 7318 / 8536 (18% & 28% Construction GST)",
    gstNote: "B2B Contractor GSTIN invoices & bulk quotation support",
    keyFeatures: [
      "Contractor & Mistri Udhaar Khata with Due Dates",
      "Multi-Unit Pricing (Piece, Box, Kg, Litre, Meter, Sq.ft)",
      "Manual Rate Override & Bulk Discount Negotiation",
      "Purchase Bills, Supplier Payables & Profit Margins",
      "Fast Barcode Search + A4 Tax Invoice PDF",
    ],
    billTypes: ["Contractor GST Bill", "Estimate / Chalan", "Udhaar Khata Bill", "Wholesale Tax Invoice"],
    keywords: [
      "hardware store billing software",
      "paint shop billing software india",
      "sanitaryware gst billing",
      "plywood tiles billing software",
      "electrical shop pos india",
    ],
    searchAliases: ["Hardware & Tools", "Paint & Putty", "Tiles & Sanitary", "Electrical Shop"],
  },
  {
    slug: "stationery-book-store-billing-software",
    code: "STATIONERY",
    name: "Stationery, Book Depot & Office Supplies Billing Software",
    shortName: "Stationery & Book POS",
    headline: "Complete Stationery, Book Store & Paper Supply POS Software",
    tagline: "0% GST books, A4 ream-to-sheet breakup, box-to-piece pens/pencils, staplers & school sets",
    description:
      "Tailored billing and inventory software for Indian stationery shops and book depots—handling 0% GST printed books (HSN 4901), 12% notebooks/A4 paper reams with loose sheet billing, 18% pens/staplers/files, barcode tag printing, and school/office credit ledgers.",
    hsnSample: "4901 (0% Books) · 4820 (12% Notebooks) · 9608 (18% Pens)",
    gstNote: "Mixed 0% Exempt Books + 12% Paper/Notebooks + 18% Desk Hardware",
    keyFeatures: [
      "Ream-to-Sheet & Box-to-Piece Auto Loose Billing",
      "Multi-Slab Stationery HSN Directory (0%, 12%, 18%)",
      "Fast Barcode Scanning for Individual Pens, Pencils & Boxes",
      "School Book-Set Estimations & Institute Credit Khata",
      "Inline Rate/Qty/Unit Editing & Branded Thermal/A4 Receipts",
    ],
    billTypes: ["Stationery GST Invoice", "School Book-Set Estimate", "Office Credit Bill", "Barcode Tag Print"],
    keywords: [
      "stationery billing software india",
      "book store pos software",
      "office supplies gst invoice software",
      "notebook shop billing app",
    ],
    searchAliases: ["Book Depot", "Stationery Mart", "School Books", "Office Supplies"],
  },
  {
    slug: "jewellery-billing-software",
    code: "JEWELLERY",
    name: "Jewellery, Gold, Silver & Imitation Billing Software",
    shortName: "Jewellery Billing POS",
    headline: "Gold, Silver, Diamond & Imitation Jewellery Billing Software",
    tagline: "HUID/Purity tags, making charges, 3% GST jewellery invoice & custom branding",
    description:
      "Clean billing software for jewellers, bullion shops, and imitation jewellery showrooms with custom 3% GST support, barcode tag printing, hallmark/weight notes, and premium branded A4 invoices.",
    hsnSample: "7113 (3% Gold/Silver Jewellery GST)",
    gstNote: "3% Jewellery HSN 7113 + making charges flexibility",
    keyFeatures: [
      "Custom 3% Jewellery GST Rate Support",
      "Small Jewellery Tag Barcode Printing & Scan",
      "Gold / Silver Weight & Purity Notes in Bill",
      "Store Seal, Logo & Authorized Signatory A4 Invoice",
      "Old Exchange / Return Adjustment & Advance Booking",
    ],
    billTypes: ["Jewellery Tax Invoice", "Tag Barcode Label", "Advance / Order Slip", "Exchange Note"],
    keywords: [
      "jewellery billing software india",
      "gold shop gst billing",
      "imitation jewellery pos",
      "3 percent gst jewellery bill",
      "sarafa billing software",
    ],
    searchAliases: ["Gold & Silver", "Imitation Jewellery", "Sarafa Showroom", "Hallmark Tagging"],
  },
  {
    slug: "gym-fitness-billing-software",
    code: "FITNESS_GYM",
    name: "Gym, Fitness Studio & Yoga Membership Billing Software",
    shortName: "Gym & Fitness Billing",
    headline: "Gym, CrossFit, Yoga & Zumba Membership Fee Billing App",
    tagline: "Monthly/annual passes, renewal due reminders & zero-clutter fee receipts",
    description:
      "Manage gym memberships, personal training sessions, supplement sales, and renewal fee reminders effortlessly with mobile number lookup and automated UPI QR fee collection.",
    hsnSample: "999723 (18% Fitness & Coaching SAC)",
    gstNote: "Membership pass + supplement combo billing",
    keyFeatures: [
      "Monthly / Quarterly / Annual Pass & PT Billing",
      "Membership Due Date & Renewal Reminder Alerts",
      "UPI QR Fee Collection & Digital WhatsApp Receipt",
      "Supplement / Merchandise Stock Support",
      "Member Mobile App Portal for Fee History",
    ],
    billTypes: ["Membership Fee Receipt", "PT Package Bill", "Supplement Invoice", "Renewal Notice"],
    keywords: [
      "gym billing software india",
      "fitness studio membership billing",
      "yoga class fee receipt app",
      "gym management billing pos",
    ],
    searchAliases: ["Fitness Club", "Yoga Studio", "Zumba & Dance", "Sports Academy"],
  },
  {
    slug: "laundry-dryclean-billing-software",
    code: "LAUNDRY_DRYCLEAN",
    name: "Laundry, Dry Cleaning & Steam Ironing Billing POS",
    shortName: "Laundry & Dryclean POS",
    headline: "Laundry, Dry Clean & Steam Press Per-Garment Billing App",
    tagline: "Order pickup/delivery status, garment tags, per-piece/kg rates & customer alerts",
    description:
      "Fast laundry POS for dry cleaners, laundromats, and steam press shops with order status queues (Wash -> Iron -> Ready), garment tag barcodes, and customer notification portal.",
    hsnSample: "999712 (18% Dry Cleaning & Laundry SAC)",
    gstNote: "Per-piece & per-kg laundry service billing",
    keyFeatures: [
      "Garment Intake Tags & Ready Order Status",
      "Per-Garment or Per-Kg Laundry Rate Billing",
      "UPI QR & Cash-on-Delivery Settlement",
      "Customer App Order Status & Bill History",
      "Monthly Corporate / Hostel Laundry Khata",
    ],
    billTypes: ["Laundry Tag Slip", "Dry Clean Receipt", "Monthly Ledger Bill", "Pickup Order Slip"],
    keywords: [
      "laundry billing software india",
      "dry cleaning pos software",
      "dhobi laundry shop billing app",
      "steam press billing software",
    ],
    searchAliases: ["Dry Cleaners", "Steam Iron", "Laundromat", "Hotel Laundry"],
  },
  {
    slug: "service-billing-software-india",
    code: "SERVICE_BILLING",
    name: "All-Service Billing, Consultancy, Coaching & Agency Software",
    shortName: "Service Billing Software",
    headline: "Complete Service Business Billing Software for India",
    tagline: "For Agencies, Coaching Centers, Tutors, CAs, Events, Salons, Clinics & Technicians",
    description:
      "Bill any service cleanly without retail stock friction—covering digital agencies, coaching institutes, photographers, catering, event planners, CA/legal firms, plumbers, electricians, and home-service providers.",
    hsnSample: "SAC 9983 / 9992 / 9985 / 9997 (GST Service Codes)",
    gstNote: "Custom SAC codes, CGST/SGST/IGST & zero-tax service bills",
    keyFeatures: [
      "Pure Service Mode (Hide Unwanted Inventory Screens)",
      "Hourly / Session / Project / Appointment Billing",
      "Branded A4 PDF Invoices with Custom Seal & Signature",
      "Client Balance Tracking & Scheduled Payment Reminders",
      "Instant UPI QR & Payment Link Receipts",
    ],
    billTypes: ["Service Tax Invoice", "Retainer Fee Bill", "Coaching Receipt", "Project Quotation"],
    keywords: [
      "service billing software india",
      "service invoice generator india",
      "coaching institute fee billing software",
      "agency gst billing software",
      "consultant invoice app india",
      "all type service bill app",
    ],
    searchAliases: ["Agency & Freelance", "Coaching & Tuition", "Event & Photography", "Consultancy"],
  },
];

export const SEO_STATES: SeoState[] = [
  { slug: "andhra-pradesh", name: "Andhra Pradesh", type: "State", code: "AP", capital: "Amaravati / Vijayawada", majorHubs: ["Vijayawada", "Visakhapatnam", "Tirupati", "Guntur", "Rajahmundry", "Kakinada", "Kurnool", "Nellore"], languageHint: "English & Telugu merchant friendly" },
  { slug: "arunachal-pradesh", name: "Arunachal Pradesh", type: "State", code: "AR", capital: "Itanagar", majorHubs: ["Itanagar", "Naharlagun", "Pasighat", "Tawang"], languageHint: "Offline-ready North-East billing" },
  { slug: "assam", name: "Assam", type: "State", code: "AS", capital: "Dispur / Guwahati", majorHubs: ["Guwahati", "Silchar", "Dibrugarh", "Jorhat", "Tezpur", "Nagaon"], languageHint: "Fast tea, wholesale & retail POS" },
  { slug: "bihar", name: "Bihar", type: "State", code: "BR", capital: "Patna", majorHubs: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Darbhanga", "Purnia", "Arrah", "Begusarai"], languageHint: "Kirana, medical & clothing billing" },
  { slug: "chhattisgarh", name: "Chhattisgarh", type: "State", code: "CG", capital: "Raipur", majorHubs: ["Raipur", "Bhilai", "Bilaspur", "Korba", "Durg", "Rajnandgaon"], languageHint: "Hardware, grain & retail POS" },
  { slug: "goa", name: "Goa", type: "State", code: "GA", capital: "Panaji", majorHubs: ["Panaji", "Margao", "Mapusa", "Vasco da Gama", "Ponda"], languageHint: "Hotel, shack, cafe & resort KOT" },
  { slug: "gujarat", name: "Gujarat", type: "State", code: "GJ", capital: "Gandhinagar", majorHubs: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar", "Jamnagar", "Junagadh", "Gandhinagar", "Anand", "Bharuch", "Vapi", "Navsari", "Mehsana", "Morbi"], languageHint: "Textile, diamond, mithai, hardware & kirana powerhouse" },
  { slug: "haryana", name: "Haryana", type: "State", code: "HR", capital: "Chandigarh", majorHubs: ["Gurugram", "Faridabad", "Panipat", "Ambala", "Karnal", "Hisar", "Rohtak", "Sonipat"], languageHint: "Handloom, auto parts, mall & restaurant POS" },
  { slug: "himachal-pradesh", name: "Himachal Pradesh", type: "State", code: "HP", capital: "Shimla", majorHubs: ["Shimla", "Dharamshala", "Solan", "Mandi", "Manali", "Kullu"], languageHint: "Offline mountain hotel, cafe & pharma billing" },
  { slug: "jharkhand", name: "Jharkhand", type: "State", code: "JH", capital: "Ranchi", majorHubs: ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Deoghar", "Hazaribagh"], languageHint: "Hardware, retail, medical & eatery POS" },
  { slug: "karnataka", name: "Karnataka", type: "State", code: "KA", capital: "Bengaluru", majorHubs: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Belagavi", "Kalaburagi", "Davanagere", "Shivamogga", "Udupi"], languageHint: "Tech-hub cafes, supermarkets, clinics & apparel POS" },
  { slug: "kerala", name: "Kerala", type: "State", code: "KL", capital: "Thiruvananthapuram", majorHubs: ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur", "Kollam", "Kannur", "Palakkad", "Kottayam"], languageHint: "Jewellery, bakery, homestay & medical GST" },
  { slug: "madhya-pradesh", name: "Madhya Pradesh", type: "State", code: "MP", capital: "Bhopal", majorHubs: ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain", "Sagar", "Rewa", "Satna", "Ratlam", "Dewas"], languageHint: "Namkeen, kirana, apparel & mandi billing" },
  { slug: "maharashtra", name: "Maharashtra", type: "State", code: "MH", capital: "Mumbai", majorHubs: ["Mumbai", "Pune", "Nagpur", "Nashik", "Thane", "Navi Mumbai", "Aurangabad", "Solapur", "Kolhapur", "Sangli", "Satara", "Amravati", "Jalgaon"], languageHint: "Supermarkets, restaurants, textiles, medicals & services" },
  { slug: "manipur", name: "Manipur", type: "State", code: "MN", capital: "Imphal", majorHubs: ["Imphal", "Thoubal", "Churachandpur"], languageHint: "Offline-first retail & pharmacy billing" },
  { slug: "meghalaya", name: "Meghalaya", type: "State", code: "ML", capital: "Shillong", majorHubs: ["Shillong", "Tura", "Jowai"], languageHint: "Cafe, homestay, boutique & store POS" },
  { slug: "mizoram", name: "Mizoram", type: "State", code: "MZ", capital: "Aizawl", majorHubs: ["Aizawl", "Lunglei"], languageHint: "Boutique, grocery & service billing" },
  { slug: "nagaland", name: "Nagaland", type: "State", code: "NL", capital: "Kohima", majorHubs: ["Dimapur", "Kohima", "Mokokchung"], languageHint: "Fast mobile & desktop billing" },
  { slug: "odisha", name: "Odisha", type: "State", code: "OD", capital: "Bhubaneswar", majorHubs: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri", "Sambalpur", "Berhampur"], languageHint: "Temple town hotels, sweets & retail GST" },
  { slug: "punjab", name: "Punjab", type: "State", code: "PB", capital: "Chandigarh", majorHubs: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Mohali", "Pathankot", "Hoshiarpur"], languageHint: "Hosiery, dhaba KOT, dairy & hardware POS" },
  { slug: "rajasthan", name: "Rajasthan", type: "State", code: "RJ", capital: "Jaipur", majorHubs: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner", "Alwar", "Bhilwara", "Sikar", "Pali"], languageHint: "Textiles, marble/hardware, heritage hotels & sweets" },
  { slug: "sikkim", name: "Sikkim", type: "State", code: "SK", capital: "Gangtok", majorHubs: ["Gangtok", "Namchi", "Gyalshing"], languageHint: "Tourism hotels, cafes & craft billing" },
  { slug: "tamil-nadu", name: "Tamil Nadu", type: "State", code: "TN", capital: "Chennai", majorHubs: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Erode", "Vellore", "Thoothukudi", "Thanjavur", "Hosur"], languageHint: "Silk textiles, jewellery, tiffin centers & pharma" },
  { slug: "telangana", name: "Telangana", type: "State", code: "TS", capital: "Hyderabad", majorHubs: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Khammam", "Secunderabad"], languageHint: "QSR, IT-corridor retail, medical & services" },
  { slug: "tripura", name: "Tripura", type: "State", code: "TR", capital: "Agartala", majorHubs: ["Agartala", "Udaipur", "Dharmanagar"], languageHint: "Grocery, garment & clinic POS" },
  { slug: "uttar-pradesh", name: "Uttar Pradesh", type: "State", code: "UP", capital: "Lucknow", majorHubs: ["Lucknow", "Kanpur", "Varanasi", "Agra", "Prayagraj", "Meerut", "Ghaziabad", "Noida", "Bareilly", "Aligarh", "Moradabad", "Gorakhpur", "Jhansi", "Mathura"], languageHint: "India's largest retail, mithai, medical & electronics market" },
  { slug: "uttarakhand", name: "Uttarakhand", type: "State", code: "UK", capital: "Dehradun", majorHubs: ["Dehradun", "Haridwar", "Rishikesh", "Haldwani", "Roorkee", "Nainital"], languageHint: "Yatra hotels, cafes, pharma & grocery" },
  { slug: "west-bengal", name: "West Bengal", type: "State", code: "WB", capital: "Kolkata", majorHubs: ["Kolkata", "Siliguri", "Howrah", "Durgapur", "Asansol", "Kharagpur", "Bardhaman"], languageHint: "Sweets, garments, pharmacies & wholesalers" },
  { slug: "delhi", name: "Delhi NCR", type: "Union Territory", code: "DL", capital: "New Delhi", majorHubs: ["New Delhi", "Delhi", "Karol Bagh", "Chandni Chowk", "Rohini", "Dwarka", "Lajpat Nagar"], languageHint: "Wholesale, electronics, boutiques & cloud kitchens" },
  { slug: "chandigarh", name: "Chandigarh", type: "Union Territory", code: "CH", capital: "Chandigarh", majorHubs: ["Chandigarh"], languageHint: "Cafes, salons, clinics & boutiques" },
  { slug: "jammu-and-kashmir", name: "Jammu & Kashmir", type: "Union Territory", code: "JK", capital: "Srinagar / Jammu", majorHubs: ["Srinagar", "Jammu", "Anantnag", "Katra"], languageHint: "Offline-resilient hotels, dry fruits & garments" },
  { slug: "ladakh", name: "Ladakh", type: "Union Territory", code: "LA", capital: "Leh", majorHubs: ["Leh", "Kargil"], languageHint: "100% offline hotel, cafe & travel gear billing" },
  { slug: "puducherry", name: "Puducherry", type: "Union Territory", code: "PY", capital: "Puducherry", majorHubs: ["Puducherry", "Karaikal"], languageHint: "Cafes, boutiques, hotels & pharmacies" },
  { slug: "dadra-nagar-haveli-daman-diu", name: "Dadra & Nagar Haveli and Daman & Diu", type: "Union Territory", code: "DN", capital: "Daman", majorHubs: ["Silvassa", "Daman", "Vapi Border"], languageHint: "Industrial traders, hotels & retail" },
  { slug: "andaman-nicobar-islands", name: "Andaman & Nicobar Islands", type: "Union Territory", code: "AN", capital: "Port Blair", majorHubs: ["Port Blair"], languageHint: "Offline-first resorts, diving services & stores" },
  { slug: "lakshadweep", name: "Lakshadweep", type: "Union Territory", code: "LD", capital: "Kavaratti", majorHubs: ["Kavaratti"], languageHint: "Offline island tourism & grocery billing" },
];

function toCitySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const CITY_FOCUS_HINTS: Record<string, string> = {
  mumbai: "Supermarkets, Garments, Cafes, Salons & Finance Services",
  delhi: "Wholesale Electronics, Fashion, Cloud Kitchens & Clinics",
  bengaluru: "Cafes, Tech Retail, Clinics, Gyms & Startups",
  hyderabad: "QSR Restaurants, Pharmacies, Kirana & Electronics",
  ahmedabad: "Textiles, Mithai, Pharma, Hardware & Garment Showrooms",
  surat: "Saree & Textile Mandis, Diamond Jewellers & Food Counters",
  chennai: "Silk Apparel, Tiffin KOT, Medicals & Hardware",
  kolkata: "Sweet Shops, Garments, Diagnostics & Book/Retail",
  pune: "Cafes, Salons, Coaching, Auto Workshops & Grocery",
  jaipur: "Ethnic Apparel, Jewellery, Heritage Hotels & Mithai",
  lucknow: "Chikankari Apparel, Restaurants, Pharma & Kirana",
  indore: "Sarafa Food, Namkeen, Coaching & Wholesale Kirana",
  patna: "Kirana, Coaching Institutes, Medical Stores & Garments",
  bhopal: "Retail Markets, Clinics, Restaurants & Hardware",
  vadodara: "Industries, Bakeries, Medicals & Fashion Retail",
  rajkot: "Hardware, Engineering Spares, Jewellers & Mithai",
  nagpur: "Wholesale Markets, Restaurants, Clinics & Electronics",
  kochi: "Tourism Hotels, Bakeries, Jewellery & Marine Suppliers",
  coimbatore: "Textiles, Pumps/Hardware, Bakeries & Hospitals",
  guwahati: "North-East Wholesale, Tea, Pharmacies & Cafes",
};

export const SEO_CITIES: SeoCity[] = (() => {
  const seen = new Set<string>();
  const list: SeoCity[] = [];
  const metros = new Set([
    "mumbai",
    "delhi",
    "new-delhi",
    "bengaluru",
    "hyderabad",
    "ahmedabad",
    "chennai",
    "kolkata",
    "pune",
    "surat",
  ]);
  for (const st of SEO_STATES) {
    for (const hub of st.majorHubs) {
      const slug = toCitySlug(hub);
      if (seen.has(slug)) continue;
      seen.add(slug);
      const tier: SeoCity["tier"] = metros.has(slug)
        ? "Metro"
        : st.majorHubs.indexOf(hub) < 4
        ? "Tier-2"
        : "Tier-3";
      list.push({
        slug,
        name: hub,
        stateSlug: st.slug,
        stateName: st.name,
        tier,
        businessFocus:
          CITY_FOCUS_HINTS[slug] ??
          `${st.name} Retail, Kirana, Restaurants, Medicals & Services`,
      });
    }
  }
  return list;
})();

export const TOP_SEO_CITY_SLUGS = [
  "mumbai",
  "delhi",
  "bengaluru",
  "hyderabad",
  "ahmedabad",
  "surat",
  "chennai",
  "kolkata",
  "pune",
  "jaipur",
  "lucknow",
  "kanpur",
  "nagpur",
  "indore",
  "bhopal",
  "patna",
  "vadodara",
  "rajkot",
  "nashik",
  "thane",
  "ludhiana",
  "amritsar",
  "chandigarh",
  "gurugram",
  "noida",
  "varanasi",
  "agra",
  "coimbatore",
  "madurai",
  "kochi",
  "thiruvananthapuram",
  "visakhapatnam",
  "vijayawada",
  "bhubaneswar",
  "raipur",
  "ranchi",
  "guwahati",
  "dehradun",
  "jodhpur",
  "udaipur",
];

export function findSeoCategory(slug: string): SeoCategory | undefined {
  return SEO_CATEGORIES.find((c) => c.slug === slug);
}

export function findSeoState(slug: string): SeoState | undefined {
  return SEO_STATES.find((s) => s.slug === slug);
}

export function findSeoCity(slug: string): SeoCity | undefined {
  return SEO_CITIES.find((c) => c.slug === slug);
}

export function getCitiesForState(stateSlug: string): SeoCity[] {
  return SEO_CITIES.filter((c) => c.stateSlug === stateSlug);
}

export const GLOBAL_INDIA_SEO_KEYWORDS = [
  "BillBadshah",
  "BillBadshah POS",
  "billbadshah.in",
  "GST billing software India",
  "best billing software in India",
  "retail POS software India",
  "free billing app India",
  "offline POS billing software",
  "kirana store billing software",
  "grocery supermarket POS India",
  "clothing showroom billing software",
  "garment hang tag barcode software",
  "restaurant KOT billing POS India",
  "Petpooja alternative India",
  "Vyapar alternative POS",
  "medical pharmacy billing software",
  "salon parlour billing software",
  "clinic OPD pathology billing",
  "service billing software India",
  "mobile barcode scanner POS app",
  "UPI QR billing software",
  "Udhaar Khata ledger billing app",
  "80mm thermal printer billing app",
  "voice billing software India",
];

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: BRAND_CONFIG.appName,
    alternateName: "BillBadshah",
    url: BRAND_CONFIG.websiteUrl,
    logo: `${BRAND_CONFIG.websiteUrl}/icons/icon-512.png`,
    email: BRAND_CONFIG.supportEmail,
    telephone: BRAND_CONFIG.supportPhoneTel,
    areaServed: {
      "@type": "Country",
      name: "India",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: BRAND_CONFIG.supportPhoneTel,
        email: BRAND_CONFIG.supportEmail,
        contactType: "customer support",
        areaServed: "IN",
        availableLanguage: ["English", "Hindi", "Gujarati", "Marathi", "Tamil", "Telugu"],
      },
    ],
  };
}

export function buildSoftwareJsonLd(options?: {
  title?: string;
  description?: string;
  url?: string;
  areaName?: string;
  categoryLabel?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: options?.title ?? `${BRAND_CONFIG.appName} — Pan-India Billing & POS Software`,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: options?.categoryLabel ?? "POS & GST Billing Software",
    operatingSystem: "Web, PWA, Android, Windows, macOS",
    url: options?.url ?? BRAND_CONFIG.websiteUrl,
    description:
      options?.description ??
      "Fast multi-category GST billing, barcode scanning, restaurant KOT, inventory expiry alerts, UPI QR, Khata ledger and offline mobile POS software across India.",
    image: `${BRAND_CONFIG.websiteUrl}/icons/icon-512.png`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
    },
    areaServed: {
      "@type": "Place",
      name: options?.areaName ?? "India (All 28 States & 8 Union Territories)",
    },
    publisher: {
      "@type": "Organization",
      name: BRAND_CONFIG.name,
      url: BRAND_CONFIG.websiteUrl,
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: { name: string; url: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqJsonLd(
  faqs: { question: string; answer: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
}
