// Shared posting filters (relevance, seniority, visa/residency, language, region) for scan-web-leads.mjs and scan-api-jobs.mjs.
export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
export const REL = /\b(AI|IA|KI|LLM|RAG|GenAI|NLP|machine learning|ML engineer|data scientist|deep learning|computer vision|agentic|agents?|intelligence artificielle|inteligencia artificial)\b/i;
export const INTERN = /\b(intern|internship|stage|stagiaire|alternance|apprenti|werkstudent|pr[aá]cticas|graduate)\b/i;
export const SENIOR = /\b(senior|lead|principal|staff|head of|confirmé|confirmée|expérimenté|expérimentée|[5-9]\+? ?(years|ans|años|jahre))\b/i;
export const BADLOC = /\b(india|bengaluru|bangalore|gurugram|gurgaon|hyderabad|pune|chennai|mumbai|noida|delhi|karachi|lahore|manila|jakarta)\b/i;
export const US = /\b(US citizen|green card|H-?1B|security clearance|united states only)\b/i;

// Visa / residency conditions a non-EU candidate who needs sponsorship cannot meet. HARD blockers are removed
// always. SOFT blockers (generic work-permit wording) are removed unless the post also offers sponsorship.
const HARD_BLOCK = [
  /\b(UAE|Emirati|Saudi|Omani|Kuwaiti|Qatari|Bahraini)\s+nationals?\b/i,
  /\bno\s+(visa\s+)?sponsorship\b/i,
  /\b[A-Za-z]+\s+nationals?\s+only\b|\bnationals?\s+only\b|\bsaudi\s+nation(al)?\b|\bKSA[_\s-]*saudi\b|\bonly\s+open\s+to\s+[A-Za-z]+\s+nationals?\b/i,
  /\b(based|resident|residing|living)\s+(candidates?|applicants?)\b[^.\n]{0,60}\b(only|required)\b|\bcurrently\s+based\s+in\s+the\b/i,
  /\b(unable|not able|cannot|can't|won't|will not|do not|does not|don't|doesn't)\s+(to\s+)?(offer\s+|provide\s+)?(visa\s+)?sponsor/i,
  /\bsponsorship\s+(is\s+)?(not|unavailable)\b/i,
  /\bwithout\s+(visa\s+)?sponsorship\b/i,
  /\b(eu|european|uk|us|usa|french|german|spanish|dutch)\s+(citizens?|residents?|nationals?|passport)\s+(only|required)\b/i,
  /\b(local|resident)\s+(candidates?|applicants?)\s+only\b/i,
  /\bonly\s+(candidates|applicants)\s+(already\s+)?(based|residing|living|located)\s+in\b/i,
  /\bmust\s+(currently\s+)?(be\s+)?(reside|live|resident|living|based|located)\s+(currently\s+)?(in|within)\s+(the\s+)?(EU|Europe|European Union|UK|United Kingdom|US|USA|France|Germany|Spain|Netherlands|Ireland|Poland|Portugal|Italy|Belgium|Switzerland|UAE|Dubai|Saudi)/i,
  /\balready\s+(based|living|residing|located)\s+in\s+(the\s+)?(EU|Europe|France|Germany|Spain|UK|UAE|Dubai|Netherlands)/i,
  /\b(UAE|Dubai|Saudi)\s+(residents?|visa holders?)\s+(only|preferred)\b|\b(transferable|valid)\s+(UAE\s+)?(residence\s+)?visa\b|\bvisa\s+transfer\b/i,
  /\bpas de (prise en charge|sponsoring)\b|\bsans sponsoring\b|\b(visa|sponsoring)[^.]{0,30}\b(non|pas)\s+(disponible|assur|pris en charge)/i,
  /\b(r[ée]sidant|r[ée]sident|résider|habiter|install[ée]s?)\s+(en|dans l'|à)\s*(France|UE|Union europ[ée]enne|Europe)\b|\bcandidats?\s+(bas[ée]s?|r[ée]sidant)\s+(en|à)\s+(France|UE|Europe)\b/i,
  /\bnationalit[ée]\s+(fran[cç]aise|europ[ée]enne)\s+(requise|exig[ée]e)\b|\bcitoyens?\s+(europ[ée]ens?|fran[cç]ais)\b/i,
  /\bsin\s+(patrocinio|sponsor)\b|\bno\s+(ofrecemos|se ofrece)\s+(visado|patrocinio)\b|\bresidir\s+en\s+(Espa[nñ]a|la UE|Europa)\b|\bresidentes?\s+en\s+(Espa[nñ]a|la UE)\b/i,
  /\bkein(e)?\s+Visum|\bWohnsitz\s+in\s+(Deutschland|der EU)\b|\bEU-B[uü]rger\b|\bAufenthaltstitel\b/i,
];
const SOFT_BLOCK = [
  /\b(existing|valid|full)\s+(work\s+)?rights?(\s+to\s+work)?\b/i,
  /\b(valid\s+)?work\s+(permit|authori[sz]ation)\s+(is\s+)?(required|needed|mandatory)\b/i,
  /\b(must|need to|have to)\s+(already\s+)?(have|hold|possess)\s+(the\s+)?(legal\s+)?(right|authori[sz]ation|permit)\s+to\s+work\b/i,
  /\b(right|legally\s+(authori[sz]ed|entitled|allowed)|eligible)\s+to\s+work\s+in\b/i,
  /\b(autorisation|permis)\s+de\s+travail\s+(en|valide|requis)\b/i,
  /\bpermiso\s+de\s+trabajo\s+(en|vigente|requerido)\b|\bArbeitserlaubnis\s+(erforderlich|notwendig)\b|\bArbeitsgenehmigung\b/i,
];
const SPONSOR_POS = /\b(visa\s+sponsorship\s+(is\s+)?(available|provided|offered|included)|we\s+(can\s+)?sponsor|sponsorship\s+(available|provided|offered)|relocation\s+(provided|package|support|assistance)|visa\s+(support|assistance)|sponsoring\s+(de\s+)?visa)\b/i;
export function visaBlocked(text) {
  if (HARD_BLOCK.some((re) => re.test(text))) return 'hard';
  if (SOFT_BLOCK.some((re) => re.test(text)) && !SPONSOR_POS.test(text)) return 'soft';
  return '';
}
export const REGION = [
  ['France', /\b(france|paris|lyon|toulouse|nantes|lille|bordeaux|marseille|grenoble|nice|rennes)\b/i],
  ['Germany', /\b(germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|köln)\b/i],
  ['Spain', /\b(spain|españa|madrid|barcelona|valencia|bilbao)\b/i],
  ['Gulf', /\b(dubai|uae|abu dhabi|saudi|riyadh|qatar|doha|bahrain|kuwait|oman)\b/i],
  ['Other EU', /\b(netherlands|amsterdam|belgium|brussels|luxembourg|austria|vienna|ireland|dublin|portugal|lisbon|poland|warsaw|italy|milan|sweden|stockholm|denmark|copenhagen|finland|helsinki)\b/i],
  ['UK', /\b(united kingdom|london|uk)\b/i],
  ['EMEA remote', /\b(emea|remote)\b/i],
];

// Language rule (2026-10-26): a posting that asks for a language the user does not speak (anything besides English,
// French and Arabic in this setup) is removed at once. "Plus", "advantage" or "nice to have" wording is only noted, not removed.
const OTHER_LANGS = 'German|Deutsch|Dutch|Nederlands|Flemish|Italian|Italiano|Spanish|Español|Portuguese|Português|Polish|Polski|Czech|Čeština|Swedish|Svenska|Norwegian|Norsk|Danish|Dansk|Finnish|Suomi|Russian|Turkish|Greek|Hebrew|Japanese|Chinese|Mandarin|Korean|Hindi|Romanian|Hungarian|Ukrainian|Bulgarian|Croatian|Serbian';
const LANG_LEVEL = '(fluent|fluency|native|proficien\\w*|business[- ]level|working knowledge|C1|C2|B2|excellent|strong|very good|good command|mother tongue|sehr gute|verhandlungssicher|fließend|vloeiend|vloeiende|madrelingua|ottima|nativo|fluido|biegł\\w*)';
const LANG_SOFT = /(plus|advantage|nice[- ]to[- ]have|bonus|preferred|asset|beneficial|a benefit|desirable|is an? plus|von vorteil|pluspunt|vorteil)/i;
const LANG_RE = [
  new RegExp(`\\b${LANG_LEVEL}\\b[^.\\n]{0,45}\\b(${OTHER_LANGS})\\b`, 'i'),
  new RegExp(`\\b(${OTHER_LANGS})\\b[^.\\n]{0,30}\\b${LANG_LEVEL}\\b`, 'i'),
  new RegExp(`\\b(${OTHER_LANGS})[- ]speaking\\b`, 'i'),
  new RegExp(`\\b(${OTHER_LANGS})\\b[^.\\n]{0,25}\\b(required|mandatory|must|needed)\\b`, 'i'),
  new RegExp(`\\b(skills|knowledge|communication|proficiency|command|speak|speaking)\\b[^.\\n]{0,30}\\b(in|of)\\s+(${OTHER_LANGS})\\b`, 'i'),
  /\b(Deutschkenntnisse|Niederländischkenntnisse|kennis van het Nederlands|conocimientos de (español|alemán)|conoscenza (della lingua )?italiana)\b/i,
];
export function langBlocked(text) {
  for (const sent of text.split(/(?<=[.!?\n])\s*/)) {
    if (LANG_RE.some((re) => re.test(sent)) && !LANG_SOFT.test(sent)) return sent.trim().slice(0, 90);
  }
  return '';
}
