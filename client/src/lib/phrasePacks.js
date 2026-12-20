/**
 * Offline Emergency Phrase Packs — pre-bundled inside the client bundle for zero-network readability
 * in English (en), Tamil (ta), Hindi (hi), and Telugu (te).
 */
export const PHRASE_PACKS = [
  {
    id: 'evacuate',
    severity: 'CRITICAL',
    label: {
      en: 'Evacuate immediately',
      ta: 'உடனடியாக வெளியேறுங்கள்',
      hi: 'तुरंत स्थान खाली करें',
      te: 'వెంటనే ఖాళీ చేయండి',
    },
    detail: {
      en: 'Move to higher ground or the nearest designated shelter now.',
      ta: 'உயரமான இடத்திற்கோ அருகிலுள்ள தங்குமிடத்திற்கோ உடனே செல்லுங்கள்.',
      hi: 'अभी ऊँचे स्थान या निकटतम निर्धारित आश्रय स्थल पर जाएँ।',
      te: 'వెంటనే ఎత్తైన ప్రదేశానికి లేదా సమీప ఆశ్రయ కేంద్రానికి వెళ్లండి.',
    },
  },
  {
    id: 'shelter',
    severity: 'HIGH',
    label: {
      en: 'Shelter in place',
      ta: 'உள்ளேயே பாதுகாப்பாக இருங்கள்',
      hi: 'सुरक्षित स्थान पर अंदर रहें',
      te: 'లోపల సురక్షితంగా ఉండండి',
    },
    detail: {
      en: 'Stay indoors away from windows and glass until official all-clear.',
      ta: 'அதிகாரப்பூர்வ அறிவிப்பு வரும் வரை ஜன்னல்களிலிருந்து விலகி உள்ளேயே இருங்கள்.',
      hi: 'आधिकारिक सूचना तक खिड़कियों और काँच से दूर घर के अंदर रहें।',
      te: 'అధికారిక ప్రకటన వచ్చే వరకు కిటికీలకు దూరంగా లోపలే ఉండండి.',
    },
  },
  {
    id: 'boil-water',
    severity: 'HIGH',
    label: {
      en: 'Boil water before drinking',
      ta: 'குடிப்பதற்கு முன் நீரை கொதிக்க வையுங்கள்',
      hi: 'पीने से पहले पानी उबालें',
      te: 'తాగే ముందు నీటిని మరిగించండి',
    },
    detail: {
      en: 'Tap water may be unsafe. Boil for at least 1 minute or use sealed bottles.',
      ta: 'குழாய் நீர் பாதுகாப்பற்றதாக இருக்கலாம். குறைந்தது 1 நிமிடம் கொதிக்க வையுங்கள்.',
      hi: 'नल का पानी असुरक्षित हो सकता है। कम से कम 1 मिनट उबालें या बोतलबंद पानी पिएँ।',
      te: 'కుళాయి నీరు సురక్షితం కాకపోవచ్చు. కనీసం 1 నిమిషం మరిగించండి లేదా సీల్ చేసిన బాటిళ్లను వాడండి.',
    },
  },
  {
    id: 'medical',
    severity: 'CRITICAL',
    label: {
      en: 'Medical aid required',
      ta: 'மருத்துவ உதவி தேவை',
      hi: 'चिकित्सा सहायता की आवश्यकता है',
      te: 'వైద్య సహాయం అవసరం',
    },
    detail: {
      en: 'Keep emergency lanes clear and notify the nearest responder team.',
      ta: 'அவசர வழித்தடங்களை திறந்த நிலையில் வைத்திருந்து மீட்பு குழுவிற்கு தெரிவியுங்கள்.',
      hi: 'आपातकालीन मार्ग खाली रखें और निकटतम बचाव दल को सूचित करें।',
      te: 'అత్యవసర మార్గాలను ఖాళీగా ఉంచి సమీప రెస్క్యూ బృందానికి తెలియజేయండి.',
    },
  },
  {
    id: 'battery',
    severity: 'NORMAL',
    label: {
      en: 'Conserve battery & use SMS/QR',
      ta: 'பேட்டரியை சேமியுங்கள் · SMS/QR பயன்படுத்துங்கள்',
      hi: 'बैटरी बचाएँ · SMS/QR उपयोग करें',
      te: 'బ్యాటరీని ఆదా చేయండి · SMS/QR వాడండి',
    },
    detail: {
      en: 'Switch on Survival Mode to lock text-only alerts and reduce power drain.',
      ta: 'உரை-மட்டும் எச்சரிக்கைகளுக்கு உயிர்வாழ் பயன்முறையை (Survival Mode) இயக்கவும்.',
      hi: 'केवल टेक्स्ट अलर्ट के लिए सर्वाइवल मोड चालू करें और बैटरी बचाएँ।',
      te: 'టెక్స్ట్-మాత్రమే అలర్ట్‌ల కోసం సర్వైవల్ మోడ్ ఆన్ చేసి బ్యాటరీని ఆదా చేయండి.',
    },
  },
];

export function getPhrasePack(lang = 'en') {
  const code = ['en', 'ta', 'hi', 'te'].includes(lang) ? lang : 'en';
  return PHRASE_PACKS.map((p) => ({
    id: p.id,
    severity: p.severity,
    label: p.label[code] ?? p.label.en,
    detail: p.detail[code] ?? p.detail.en,
    englishLabel: p.label.en,
  }));
}
