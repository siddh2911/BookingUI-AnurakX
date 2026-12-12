export const translations = {
    en: {
        
        dashboard: "Dashboard",
        calendar: "Calendar",
        bookings: "Bookings",
        rooms: "Rooms",
        guests: "Guests",
        dining: "Dining",
        finance: "Finance",
        marketing: "Marketing",
        channels: "Channels",
        logout: "Sign Out",
        adminDashboard: "Admin Dashboard",

        
        searchPlaceholder: "Search bookings, guests, rooms...",

        
        totalCheckIns: "Total Check-ins",
        occupancyRate: "Occupancy Rate",
        totalRevenue: "Total Revenue",
        activeBookings: "Active Bookings",

        
        recentBookings: "recent bookings",
        viewAll: "View All",
        status: "Status",
        amount: "Amount",

        
        welcomeBack: "Welcome Back",
        loading: "Loading...",
        
        priorityCheckIns: "Check-ins",
        prioritySubtitle: "Guests arriving within 24 hours",
        priorityBadge: "Guests",
        today: "Today",
        tomorrow: "Tomorrow",
        pending: "Pending",
        due: "Due",
        paid: "Paid",
        priorityCheckOuts: "Check-outs",
        priorityCheckOutSubtitle: "Guests departing within 24 hours",
    },
    hi: {
        
        dashboard: "डैशबोर्ड",
        calendar: "कैलेंडर",
        bookings: "बुकिंग्स",
        rooms: "कमरे",
        guests: "अतिथि",
        dining: "भोजन",
        finance: "वित्त",
        logout: "साइन आउट",
        adminDashboard: "एडमिन डैशबोर्ड",

        
        searchPlaceholder: "बुकिंग, अतिथि, कमरे खोजें...",

        
        totalCheckIns: "कुल चेक-इन",
        occupancyRate: "उपस्थिति दर",
        totalRevenue: "कुल राजस्व",
        activeBookings: "सक्रिय बुकिंग",

        
        recentBookings: "हाल की बुकिंग",
        viewAll: "सभी देखें",
        status: "स्थिति",
        amount: "राशि",

        
        welcomeBack: "वापसी पर स्वागत है",
        loading: "लोड हो रहा है...",

        
        priorityCheckIns: "चेक-इन्स",
        prioritySubtitle: "24 घंटे में आने वाले अतिथि",
        priorityBadge: "अतिथि",
        today: "आज",
        tomorrow: "कल",
        pending: "लंबित",
        due: "बकाया",
        paid: "भुगतान",
        priorityCheckOuts: "चेक-आउट",
        priorityCheckOutSubtitle: "24 घंटे में जाने वाले अतिथि",
    }
};

export type Language = 'en' | 'hi';
export type TranslationKey = keyof typeof translations.en;

export type TvLanguage = 'en' | 'hi' | 'bn' | 'te' | 'ta' | 'mr' | 'gu';

export const GUEST_LANGUAGE_OPTIONS: { code: TvLanguage; label: string; shortLabel: string }[] = [
    { code: 'en', label: 'English', shortLabel: 'EN' },
    { code: 'hi', label: 'Hindi (हिन्दी)', shortLabel: 'हिं' },
    { code: 'bn', label: 'Bengali (বাংলা)', shortLabel: 'বাংলা' },
    { code: 'te', label: 'Telugu (తెలుగు)', shortLabel: 'తెలుగు' },
    { code: 'ta', label: 'Tamil (தமிழ்)', shortLabel: 'தமிழ்' },
    { code: 'mr', label: 'Marathi (मराठी)', shortLabel: 'मराठी' },
    { code: 'gu', label: 'Gujarati (ગુજરાતી)', shortLabel: 'ગુજરાતી' },
];

export interface TvStrings {
    joinWifi: string;
    password: string;
    scanWifiHint: string;
    checkout: string;
    checkoutTodayBy: string;
    checkoutBy: string;
    checkInFrom: string;
    nights: string;
    to: string;
    amenities: string;
    houseRules: string;
    yourHost: string;
    whatsapp: string;
    scanWhatsapp: string;
    safeTravels: string;
    kashiToday: string;
    gangaAarti: string;
    aartiShort: string;
    sunrise: string;
    bestBoatTime: string;
    boatShort: string;
    fogBanner: string;
    fogAdvisory: string;
    fullscreen: string;
    nowPlaying: string;
    tapToPlay: string;
    muted: string;
    boatsRunning: string;
    boatsSuspended: string;
    aartiOnGhat: string;
    aartiOnRooftop: string;
    riverNormal: string;
    riverHigh: string;
    riverFlood: string;
    aqiPoorTip: string;
}

export const TV_TRANSLATIONS: Record<TvLanguage, TvStrings> = {
    en: {
        joinWifi: 'Join the Wi-Fi',
        password: 'Password',
        scanWifiHint: 'Point your phone camera at the code',
        checkout: 'Checkout',
        checkoutTodayBy: 'Checkout today by',
        checkoutBy: 'Checkout by',
        checkInFrom: 'Check-in from',
        nights: 'nights',
        to: 'to',
        amenities: 'Amenities',
        houseRules: 'House Rules',
        yourHost: 'Your Host',
        whatsapp: 'WhatsApp',
        scanWhatsapp: 'Scan to message {host} on WhatsApp',
        safeTravels: 'Safe travels!',
        kashiToday: 'Kashi Today',
        gangaAarti: 'Ganga Aarti',
        aartiShort: 'Aarti',
        sunrise: 'Sunrise',
        bestBoatTime: 'best boat time',
        boatShort: 'boat',
        fogBanner: 'Morning fog expected — allow extra time for sunrise boat',
        fogAdvisory: 'Fog advisory',
        fullscreen: 'Fullscreen',
        nowPlaying: 'Now Playing',
        tapToPlay: 'Tap to Play',
        muted: 'Muted',
        boatsRunning: 'Boats running',
        boatsSuspended: 'Boats suspended',
        aartiOnGhat: 'Aarti on the ghat',
        aartiOnRooftop: 'Aarti on rooftops',
        riverNormal: 'Ganga Normal',
        riverHigh: 'Ganga High',
        riverFlood: 'Ganga Flood',
        aqiPoorTip: 'Air is poor today — masks available at reception; evening rooftop is clearer',
    },
    hi: {
        joinWifi: 'वाई-फ़ाई से जुड़ें',
        password: 'पासवर्ड',
        scanWifiHint: 'कोड पर अपने फ़ोन का कैमरा दिखाएँ',
        checkout: 'चेक-आउट',
        checkoutTodayBy: 'आज चेक-आउट समय',
        checkoutBy: 'चेक-आउट समय',
        checkInFrom: 'चेक-इन समय',
        nights: 'रातें',
        to: 'से',
        amenities: 'सुविधाएँ',
        houseRules: 'गृह नियम',
        yourHost: 'आपके मेज़बान',
        whatsapp: 'व्हाट्सएप',
        scanWhatsapp: '{host} को व्हाट्सएप करने के लिए स्कैन करें',
        safeTravels: 'शुभ यात्रा!',
        kashiToday: 'आज की काशी',
        gangaAarti: 'गंगा आरती',
        aartiShort: 'आरती',
        sunrise: 'सूर्योदय',
        bestBoatTime: 'नौका विहार का उत्तम समय',
        boatShort: 'नौका',
        fogBanner: 'सुबह कोहरे की संभावना — सूर्योदय नौका के लिए अतिरिक्त समय रखें',
        fogAdvisory: 'कोहरा सूचना',
        fullscreen: 'फ़ुलस्क्रीन',
        nowPlaying: 'चल रहा है',
        tapToPlay: 'चलाने के लिए दबाएँ',
        muted: 'म्यूट',
        boatsRunning: 'नौका चल रही हैं',
        boatsSuspended: 'नौका सेवा स्थगित',
        aartiOnGhat: 'घाट पर आरती',
        aartiOnRooftop: 'छत पर आरती',
        riverNormal: 'गंगा सामान्य',
        riverHigh: 'गंगा जलस्तर ऊँचा',
        riverFlood: 'गंगा बाढ़ स्तर',
        aqiPoorTip: 'आज हवा की गुणवत्ता ख़राब है — रिसेप्शन पर मास्क उपलब्ध हैं; शाम को छत पर हवा साफ़ है',
    },
    bn: {
        joinWifi: 'ওয়াই-ফাই সংযোগ',
        password: 'পাসওয়ার্ড',
        scanWifiHint: 'ফোনের ক্যামেরা এই কোডে ধরুন',
        checkout: 'চেক-আউট',
        checkoutTodayBy: 'আজ চেক-আউট সময়',
        checkoutBy: 'চেক-আউট সময়',
        checkInFrom: 'চেক-ইন সময়',
        nights: 'রাত',
        to: 'থেকে',
        amenities: 'সুবিধাসমূহ',
        houseRules: 'আবাসনের নিয়মাবলী',
        yourHost: 'আপনার হোস্ট',
        whatsapp: 'হোয়াটসঅ্যাপ',
        scanWhatsapp: '{host}-কে হোয়াটসঅ্যাপ করতে স্ক্যান করুন',
        safeTravels: 'শুভ যাত্রা!',
        kashiToday: 'আজকের কাশী',
        gangaAarti: 'গঙ্গা আরতি',
        aartiShort: 'আরতি',
        sunrise: 'সূর্যোদয়',
        bestBoatTime: 'নৌকা ভ্রমণের সেরা সময়',
        boatShort: 'নৌকা',
        fogBanner: 'সকালে কুয়াশার সম্ভাবনা — সূর্যোদয় নৌকার জন্য একটু আগে বেরোন',
        fogAdvisory: 'কুয়াশা সতর্কতা',
        fullscreen: 'ফুলস্ক্রিন',
        nowPlaying: 'চলছে',
        tapToPlay: 'চালু করতে চাপুন',
        muted: 'মিউট',
        boatsRunning: 'নৌকা চলছে',
        boatsSuspended: 'নৌকা বন্ধ',
        aartiOnGhat: 'ঘাটে আরতি',
        aartiOnRooftop: 'ছাদে আরতি',
        riverNormal: 'গঙ্গা স্বাভাবিক',
        riverHigh: 'গঙ্গার জল বেশি',
        riverFlood: 'গঙ্গা বন্যার স্তরে',
        aqiPoorTip: 'আজ বাতাসের মান খারাপ — রিসেপশনে মাস্ক আছে; সন্ধ্যায় ছাদে বাতাস পরিষ্কার',
    },
    te: {
        joinWifi: 'వై-ఫై కనెక్ట్ చేయండి',
        password: 'పాస్‌వర్డ్',
        scanWifiHint: 'మీ ఫోన్ కెమెరాను ఈ కోడ్ వైపు చూపండి',
        checkout: 'చెక్-అవుట్',
        checkoutTodayBy: 'ఈరోజు చెక్-అవుట్ సమయం',
        checkoutBy: 'చెక్-అవుట్ సమయం',
        checkInFrom: 'చెక్-ఇన్ సమయం',
        nights: 'రాత్రులు',
        to: 'నుండి',
        amenities: 'సౌకర్యాలు',
        houseRules: 'నియమాలు',
        yourHost: 'మీ హోస్ట్',
        whatsapp: 'వాట్సాప్',
        scanWhatsapp: '{host} కు వాట్సాప్ చేయడానికి స్కాన్ చేయండి',
        safeTravels: 'శుభ ప్రయాణం!',
        kashiToday: 'నేటి కాశీ',
        gangaAarti: 'గంగా హారతి',
        aartiShort: 'హారతి',
        sunrise: 'సూర్యోదయం',
        bestBoatTime: 'పడవ ప్రయాణానికి ఉత్తమ సమయం',
        boatShort: 'పడవ',
        fogBanner: 'ఉదయం పొగమంచు ఉండవచ్చు — సూర్యోదయ పడవకు ముందుగా బయలుదేరండి',
        fogAdvisory: 'పొగమంచు సూచన',
        fullscreen: 'ఫుల్‌స్క్రీన్',
        nowPlaying: 'ప్లే అవుతోంది',
        tapToPlay: 'ప్లే చేయడానికి నొక్కండి',
        muted: 'మ్యూట్',
        boatsRunning: 'పడవలు నడుస్తున్నాయి',
        boatsSuspended: 'పడవలు నిలిపివేయబడ్డాయి',
        aartiOnGhat: 'ఘాట్ వద్ద హారతి',
        aartiOnRooftop: 'పైకప్పుపై హారతి',
        riverNormal: 'గంగ సాధారణం',
        riverHigh: 'గంగ నీటిమట్టం ఎక్కువ',
        riverFlood: 'గంగ వరద స్థాయి',
        aqiPoorTip: 'ఈరోజు గాలి నాణ్యత తక్కువగా ఉంది — రిసెప్షన్‌లో మాస్కులు అందుబాటులో ఉన్నాయి',
    },
    ta: {
        joinWifi: 'வை-ஃபை இணைப்பு',
        password: 'கடவுச்சொல்',
        scanWifiHint: 'உங்கள் போன் கேமராவை குறியீட்டில் காட்டுங்கள்',
        checkout: 'செக்-அவுட்',
        checkoutTodayBy: 'இன்று செக்-அவுட் நேரம்',
        checkoutBy: 'செக்-அவுட் நேரம்',
        checkInFrom: 'செக்-இன் நேரம்',
        nights: 'இரவுகள்',
        to: 'முதல்',
        amenities: 'வசதிகள்',
        houseRules: 'விதிமுறைகள்',
        yourHost: 'உங்கள் விருந்தோம்பாளர்',
        whatsapp: 'வாட்ஸ்அப்',
        scanWhatsapp: '{host}-க்கு வாட்ஸ்அப் செய்ய ஸ்கேன் செய்யவும்',
        safeTravels: 'இனிய பயணம்!',
        kashiToday: 'இன்றைய காசி',
        gangaAarti: 'கங்கா ஆரத்தி',
        aartiShort: 'ஆரத்தி',
        sunrise: 'சூரிய உதயம்',
        bestBoatTime: 'படகு பயணத்திற்கு சிறந்த நேரம்',
        boatShort: 'படகு',
        fogBanner: 'காலை பனிமூட்டம் இருக்கலாம் — படகு பயணத்திற்கு முன்கூட்டியே கிளம்புங்கள்',
        fogAdvisory: 'பனிமூட்ட அறிவிப்பு',
        fullscreen: 'முழுத்திரை',
        nowPlaying: 'இசைக்கிறது',
        tapToPlay: 'இயக்க அழுத்தவும்',
        muted: 'ஒலியடக்கம்',
        boatsRunning: 'படகுகள் இயங்குகின்றன',
        boatsSuspended: 'படகு சேவை நிறுத்தம்',
        aartiOnGhat: 'படித்துறையில் ஆரத்தி',
        aartiOnRooftop: 'மொட்டைமாடியில் ஆரத்தி',
        riverNormal: 'கங்கை சாதாரணம்',
        riverHigh: 'கங்கை நீர்மட்டம் அதிகம்',
        riverFlood: 'கங்கை வெள்ள நிலை',
        aqiPoorTip: 'இன்று காற்றின் தரம் குறைவு — வரவேற்பறையில் முகக்கவசம் உள்ளது',
    },
    mr: {
        joinWifi: 'वाय-फाय जोडा',
        password: 'पासवर्ड',
        scanWifiHint: 'तुमच्या फोनचा कॅमेरा कोडवर धरा',
        checkout: 'चेक-आउट',
        checkoutTodayBy: 'आज चेक-आउट वेळ',
        checkoutBy: 'चेक-आउट वेळ',
        checkInFrom: 'चेक-इन वेळ',
        nights: 'रात्री',
        to: 'ते',
        amenities: 'सुविधा',
        houseRules: 'नियमावली',
        yourHost: 'तुमचे यजमान',
        whatsapp: 'व्हॉट्सॲप',
        scanWhatsapp: '{host} यांना व्हॉट्सॲप करण्यासाठी स्कॅन करा',
        safeTravels: 'शुभ प्रवास!',
        kashiToday: 'आजची काशी',
        gangaAarti: 'गंगा आरती',
        aartiShort: 'आरती',
        sunrise: 'सूर्योदय',
        bestBoatTime: 'बोट सफरीसाठी उत्तम वेळ',
        boatShort: 'बोट',
        fogBanner: 'सकाळी धुक्याची शक्यता — सूर्योदय बोटीसाठी थोडा अतिरिक्त वेळ ठेवा',
        fogAdvisory: 'धुके सूचना',
        fullscreen: 'फुलस्क्रीन',
        nowPlaying: 'सुरू आहे',
        tapToPlay: 'सुरू करण्यासाठी दाबा',
        muted: 'म्यूट',
        boatsRunning: 'बोट सुरू आहे',
        boatsSuspended: 'बोट सेवा बंद',
        aartiOnGhat: 'घाटावर आरती',
        aartiOnRooftop: 'छतावर आरती',
        riverNormal: 'गंगा सामान्य',
        riverHigh: 'गंगा पातळी जास्त',
        riverFlood: 'गंगा पूर पातळी',
        aqiPoorTip: 'आज हवेची गुणवत्ता खराब आहे — रिसेप्शनवर मास्क उपलब्ध आहेत; संध्याकाळी छतावर हवा स्वच्छ असते',
    },
    gu: {
        joinWifi: 'વાઇ-ફાઇ જોડો',
        password: 'પાસવર્ડ',
        scanWifiHint: 'તમારા ફોનનો કેમેરા કોડ પર રાખો',
        checkout: 'ચેક-આઉટ',
        checkoutTodayBy: 'આજે ચેક-આઉટ સમય',
        checkoutBy: 'ચેક-આઉટ સમય',
        checkInFrom: 'ચેક-ઇન સમય',
        nights: 'રાત્રિ',
        to: 'થી',
        amenities: 'સુવિધાઓ',
        houseRules: 'નિયમો',
        yourHost: 'તમારા યજમાન',
        whatsapp: 'વોટ્સએપ',
        scanWhatsapp: '{host} ને વોટ્સએપ કરવા સ્કેન કરો',
        safeTravels: 'શુભ યાત્રા!',
        kashiToday: 'આજની કાશી',
        gangaAarti: 'ગંગા આરતી',
        aartiShort: 'આરતી',
        sunrise: 'સૂર્યોદય',
        bestBoatTime: 'બોટ માટે શ્રેષ્ઠ સમય',
        boatShort: 'બોટ',
        fogBanner: 'સવારે ધુમ્મસની શક્યતા — સૂર્યોદય બોટ માટે થોડો વધારાનો સમય રાખો',
        fogAdvisory: 'ધુમ્મસ સૂચના',
        fullscreen: 'ફુલસ્ક્રીન',
        nowPlaying: 'ચાલી રહ્યું છે',
        tapToPlay: 'ચલાવવા માટે દબાવો',
        muted: 'મ્યૂટ',
        boatsRunning: 'બોટ ચાલુ છે',
        boatsSuspended: 'બોટ સેવા બંધ',
        aartiOnGhat: 'ઘાટ પર આરતી',
        aartiOnRooftop: 'છત પર આરતી',
        riverNormal: 'ગંગા સામાન્ય',
        riverHigh: 'ગંગા સ્તર ઊંચું',
        riverFlood: 'ગંગા પૂર સ્તર',
        aqiPoorTip: 'આજે હવાની ગુણવત્તા નબળી છે — રિસેપ્શન પર માસ્ક ઉપલબ્ધ છે; સાંજે છત પર હવા સ્વચ્છ છે',
    },
};

export function normalizeTvLanguage(raw?: string | null): TvLanguage {
    const v = String(raw || '').trim().toLowerCase();
    if (v.startsWith('hi') || v.includes('hindi')) return 'hi';
    if (v.startsWith('bn') || v.includes('bengali') || v.includes('bangla')) return 'bn';
    if (v.startsWith('te') || v.includes('telugu')) return 'te';
    if (v.startsWith('ta') || v.includes('tamil')) return 'ta';
    if (v.startsWith('mr') || v.includes('marathi')) return 'mr';
    if (v.startsWith('gu') || v.includes('gujarati')) return 'gu';
    return 'en';
}
