// Language handling for read-aloud: detect what language a text is in, and choose a matching voice.
// Plain JS with no React or native imports, so it can be tested on its own.

// Languages Rivulet knows by name: code -> [English name, name in the language itself].
export const LANGS = {
  af: ['Afrikaans', 'Afrikaans'], am: ['Amharic', 'አማርኛ'], ar: ['Arabic', 'العربية'], bg: ['Bulgarian', 'Български'],
  bn: ['Bengali', 'বাংলা'], ca: ['Catalan', 'Català'], cs: ['Czech', 'Čeština'], da: ['Danish', 'Dansk'],
  de: ['German', 'Deutsch'], el: ['Greek', 'Ελληνικά'], en: ['English', 'English'], es: ['Spanish', 'Español'],
  fa: ['Persian', 'فارسی'], fi: ['Finnish', 'Suomi'], fil: ['Filipino', 'Filipino'], fr: ['French', 'Français'],
  gu: ['Gujarati', 'ગુજરાતી'], he: ['Hebrew', 'עברית'], hi: ['Hindi', 'हिन्दी'], hr: ['Croatian', 'Hrvatski'],
  hu: ['Hungarian', 'Magyar'], hy: ['Armenian', 'Հայերեն'], id: ['Indonesian', 'Bahasa Indonesia'],
  it: ['Italian', 'Italiano'], ja: ['Japanese', '日本語'], ka: ['Georgian', 'ქართული'], km: ['Khmer', 'ខ្មែរ'],
  kn: ['Kannada', 'ಕನ್ನಡ'], ko: ['Korean', '한국어'], lo: ['Lao', 'ລາວ'], ml: ['Malayalam', 'മലയാളം'],
  mr: ['Marathi', 'मराठी'], ms: ['Malay', 'Bahasa Melayu'], my: ['Burmese', 'မြန်မာ'], nb: ['Norwegian', 'Norsk'],
  ne: ['Nepali', 'नेपाली'], nl: ['Dutch', 'Nederlands'], pa: ['Punjabi', 'ਪੰਜਾਬੀ'], pl: ['Polish', 'Polski'],
  pt: ['Portuguese', 'Português'], ro: ['Romanian', 'Română'], ru: ['Russian', 'Русский'], si: ['Sinhala', 'සිංහල'],
  sk: ['Slovak', 'Slovenčina'], sr: ['Serbian', 'Српски'], sv: ['Swedish', 'Svenska'], sw: ['Swahili', 'Kiswahili'],
  ta: ['Tamil', 'தமிழ்'], te: ['Telugu', 'తెలుగు'], th: ['Thai', 'ไทย'], tr: ['Turkish', 'Türkçe'],
  uk: ['Ukrainian', 'Українська'], ur: ['Urdu', 'اردو'], vi: ['Vietnamese', 'Tiếng Việt'], zh: ['Chinese', '中文'],
};

// Codes that Android or iOS report under another name.
const ALIAS = { no: 'nb', nn: 'nb', in: 'id', iw: 'he', tl: 'fil', cmn: 'zh', yue: 'zh', zho: 'zh' };

export function baseCode(tag) {
  const c = String(tag || '').split(/[-_]/)[0].toLowerCase();
  return ALIAS[c] || c;
}

export function langName(code) {
  const l = LANGS[code];
  return l ? { english: l[0], native: l[1] } : { english: String(code).toUpperCase(), native: String(code).toUpperCase() };
}

// ---------- Detection ----------

// Scripts that identify a language (or a small family) on their own: [regex, code].
const SCRIPTS = [
  [/[֐-׿]/g, 'he'], [/[ऀ-ॿ]/g, 'hi'], [/[ঀ-৿]/g, 'bn'], [/[਀-੿]/g, 'pa'],
  [/[઀-૿]/g, 'gu'], [/[஀-௿]/g, 'ta'], [/[ఀ-౿]/g, 'te'], [/[ಀ-೿]/g, 'kn'],
  [/[ഀ-ൿ]/g, 'ml'], [/[඀-෿]/g, 'si'], [/[฀-๿]/g, 'th'], [/[຀-໿]/g, 'lo'],
  [/[က-႟]/g, 'my'], [/[ក-៿]/g, 'km'], [/[Ⴀ-ჿ]/g, 'ka'], [/[԰-֏]/g, 'hy'],
  [/[ሀ-፿]/g, 'am'], [/[Ͱ-Ͽἀ-῿]/g, 'el'],
  [/[가-힯ᄀ-ᇿ]/g, 'ko'],
];
const KANA = /[぀-ヿ]/g;
const HAN = /[一-鿿㐀-䶿]/g;
const ARABIC = /[؀-ۿݐ-ݿ]/g;
const CYRILLIC = /[Ѐ-ӿ]/g;
const LATIN = /[A-Za-zÀ-ɏẠ-ỹ]/g;

const count = (s, re) => (s.match(re) || []).length;

// Frequent words that mark a Latin-script language. Words shared by several languages are left out on purpose.
const WORDS = {
  en: 'the and of to is that it for with was on are this be by at from have not but they you which we an can has will their one all about would there been who more when what your said also its than into only other some could them these then now people over such our out'.split(' '),
  es: 'de la que el en los se del las por un para con una su al es lo como más pero sus le ya este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros'.split(' '),
  fr: 'le la les des du de un une et est en que qui dans pour pas sur au avec ce il elle ne se plus par son sont ou mais nous vous ils leur cette ces comme aux été fait être tout sans aussi entre sous très bien où même ont avoir deux faire peut dont depuis alors après avant encore autres autre chez'.split(' '),
  de: 'der die das und ist nicht ein eine zu den dem mit von auf für auch sich im des dass sie es wir ich aber wie noch nach bei oder aus wenn nur über werden wird hat haben sind war kann diese einen einem einer mehr schon vor zum zur durch ihr man dann sein doch immer wurde sehr gegen unter bis'.split(' '),
  pt: 'de que o a os as do da dos das em um uma para com não por mais se na no nas nos é como mas foi ao ele ela seu sua ou ser quando muito há já está eu também só pelo pela até isso entre era depois sem mesmo aos ter seus quem nas me esse eles estão você tinha foram essa num nem suas meu às minha têm numa pelos elas havia seja qual será nós'.split(' '),
  it: 'di che è e la il un una per in con non le si da come più ma gli lo sono del della dei delle al alla anche io tutto ha ho questo questa suo sua loro essere stato fatto dove quando molto già solo ancora nel nella nei nelle perché cui può sul sulla senza dopo prima tra fra ogni altro altri tutti'.split(' '),
  nl: 'de het een van en in is dat op te zijn met voor niet aan er ook als maar om bij dan nog uit wordt werd naar door over heeft hebben deze wel zo kan nu geen meer andere tot of dit zich worden onder jaar hun al wat zou ze haar hij zij ik je we was waren veel tussen'.split(' '),
  id: 'yang dan di ke dari ini itu dengan untuk tidak akan pada adalah dalam juga atau saya kami mereka telah sudah oleh sebagai bisa dapat lebih karena ada tetapi namun jika kita anda banyak setelah hanya antara seperti harus belum masih sangat hingga bahwa para suatu tersebut'.split(' '),
  tr: 've bir bu için ile de da çok daha ama gibi olarak en var değil ne ben sen biz siz onlar olan kadar sonra ancak her şey bunu ya mı mi ki ise veya göre üzere yeni olduğu oldu olan edilen yapılan ayrıca çünkü hem hiç şu diye bunun böyle sadece zaman'.split(' '),
  pl: 'i w nie na się z do to że jest jak ale po co tak za od przez czy dla są był być już tylko jego jej ich tym ten tego który która które lub oraz także jeszcze bardzo gdy kiedy więc może przy pod nad bez między będzie było mnie nas was'.split(' '),
  sv: 'och att det som en är på av för med till den har de inte om ett men var jag sig så kan från vi man efter ska hade vid mycket också eller bara sedan nu denna dem där när blir blev över alla andra mot under finns hon han ut inom utan'.split(' '),
  da: 'og at det er en til på for med af som den har ikke de var jeg han hun der kan fra men vi om et sig man bliver skal også eller hvor efter ud over nu bare når blev hvad mange denne andre dem selv mod meget sin sit så'.split(' '),
  nb: 'og i det er en til på for med av som den har ikke de var jeg han hun kan fra men vi om et seg man blir skal også eller hvor etter ut over nå bare når ble hva mange denne andre dem selv mot veldig sin sitt så å ikke'.split(' '),
  fi: 'ja on ei että se oli hän mutta kun myös tai niin kuin olla ovat sen jos joka vain jo vielä tämä nämä kaikki ole sekä minä sinä me te he mitä missä miten koska mukaan ollut jotka sitä siitä tässä ovat voi paljon vuoden'.split(' '),
  cs: 'a je se na to že s v z do o k i by pro ale jako jsou který která které byl byla bylo být jeho jejich nebo tak když už ještě také pouze při podle může jen mezi ve po od jsem jsme jsi můj tento této'.split(' '),
  ro: 'și de în la cu pe care nu este un o din mai pentru sunt ce sau se a fost au dar prin dacă lui lor ei ea el noi voi acest această acești aceste foarte doar fie după între cum când unde fără sub peste către'.split(' '),
  hu: 'a az és hogy nem egy is van volt meg de már csak ez azt mint még vagy ha el fel ki be mert után kell lesz lehet minden nagyon között által szerint pedig vagy ezt amely amit ahol amikor mi te ő ők'.split(' '),
  vi: 'và của là có không được cho một những các trong này với đã để người cũng khi từ như về đến nhưng sẽ tôi bạn chúng rất hơn nhiều còn thì nếu vì đó ra lên theo sau trên năm hay làm vào'.split(' '),
};

// Letters that point to one language more than the rest.
const HINTS = [
  [/[ñ¿¡]/g, 'es', 3], [/ß/g, 'de', 3], [/[ãõ]/g, 'pt', 3], [/[ąęłśźż]/g, 'pl', 3], [/[ğşı]/g, 'tr', 3],
  [/[ěřů]/g, 'cs', 3], [/[ășț]/g, 'ro', 3], [/[őű]/g, 'hu', 3], [/[øæ]/g, 'da', 2], [/[œ]/g, 'fr', 3],
  [/[ạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹơưđ]/g, 'vi', 2],
];

const DA_ONLY = new Set(['efter', 'blev', 'nu', 'hvad', 'sig', 'bliver', 'ud', 'af', 'meget']);
const NB_ONLY = new Set(['etter', 'ble', 'nå', 'hva', 'seg', 'blir', 'ut', 'av', 'veldig', 'å', 'noen', 'mye']);
const SETS = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new Set(v)]));

// Returns an ISO code ('en', 'es', 'ja', ...) or null when the text is too short or too mixed to tell.
export function detectLanguage(text) {
  const s = String(text || '').slice(0, 4000);
  if (s.replace(/\s/g, '').length < 12) return null;

  // 1. Non-Latin scripts: whichever script has the most letters wins, if it makes up a real share of the text.
  const counts = SCRIPTS.map(([re, code]) => [code, count(s, re)]);
  counts.push(['ar', count(s, ARABIC)], ['cy', count(s, CYRILLIC)], ['han', count(s, HAN)]);
  const kana = count(s, KANA);
  const latin = count(s, LATIN);
  counts.sort((a, b) => b[1] - a[1]);
  const [topCode, topN] = counts[0];
  if (topN >= 6 && topN >= latin * 0.6) {
    if (topCode === 'han') return kana >= 2 ? 'ja' : 'zh';
    if (topCode === 'ar') {
      if (/[ٹڈڑںےہھ]/.test(s)) return 'ur'; // letters only Urdu uses
      if (/[پچژگ]/.test(s)) return 'fa'; // shared with Urdu, so checked after it
      return 'ar';
    }
    if (topCode === 'cy') return /[іїєґ]/i.test(s) ? 'uk' : 'ru';
    return topCode;
  }
  if (kana >= 4) return 'ja';

  // 2. Latin-script languages: score by frequent words plus a few telltale letters.
  const tokens = (s.toLowerCase().match(/[a-zà-ɏẠ-ỹ']+/g) || []).slice(0, 400);
  if (tokens.length < 6) return null;
  const score = {};
  for (const [code, set] of Object.entries(SETS)) {
    let n = 0;
    for (const t of tokens) if (set.has(t)) n++;
    score[code] = n / tokens.length;
  }
  for (const [re, code, w] of HINTS) score[code] = (score[code] || 0) + (count(s, re) * w) / tokens.length;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = ranked[0];
  const second = ranked[1] ? ranked[1][1] : 0;
  if (bestScore < 0.12) return null;
  if (bestScore < second * 1.25) {
    // Danish and Norwegian share most words: settle it with the few that differ.
    if (ranked[1] && ['da', 'nb'].includes(best) && ['da', 'nb'].includes(ranked[1][0])) {
      let da = 0;
      let nb = 0;
      for (const t of tokens) {
        if (DA_ONLY.has(t)) da++;
        if (NB_ONLY.has(t)) nb++;
      }
      return da === nb ? null : da > nb ? 'da' : 'nb';
    }
    return null;
  }
  return best;
}

// ---------- Voices ----------

// Group the phone's voices by language: [{ code, english, native, voices: [...] }], sorted by name.
export function groupVoices(voices) {
  const map = new Map();
  for (const v of voices || []) {
    const code = baseCode(v && v.language);
    if (!code) continue;
    if (!map.has(code)) map.set(code, []);
    map.get(code).push(v);
  }
  const out = [];
  for (const [code, list] of map) {
    list.sort((a, b) => voiceRank(b) - voiceRank(a) || String(a.name).localeCompare(String(b.name)));
    out.push({ code, ...langName(code), voices: list });
  }
  out.sort((a, b) => a.english.localeCompare(b.english));
  return out;
}

// Higher is better: enhanced quality first, then voices that work offline.
function voiceRank(v) {
  let r = 0;
  if (v && v.quality === 'Enhanced') r += 2;
  if (!/network/i.test(String((v && (v.identifier || v.name)) || ''))) r += 1;
  return r;
}

// The voice to use for a language: the one the user picked, else the best one available. null if none.
export function pickVoice(voices, code, preferredId) {
  const list = (voices || []).filter((v) => baseCode(v.language) === code);
  if (!list.length) return null;
  if (preferredId) {
    const hit = list.find((v) => v.identifier === preferredId);
    if (hit) return hit;
  }
  return list.slice().sort((a, b) => voiceRank(b) - voiceRank(a) || String(a.name).localeCompare(String(b.name)))[0];
}

// Decide how to speak a text. setting: 'auto' or a language code. voiceByLang: { code: voiceId } the user picked.
// Returns { language, voice, missing }: `missing` is set when the language is known but this phone has no voice for it.
export function resolveSpeech({ text, setting, voiceByLang, voices }) {
  const code = !setting || setting === 'auto' ? detectLanguage(text) : setting;
  if (!code) return {};
  const v = pickVoice(voices, code, voiceByLang && voiceByLang[code]);
  if (v) return { language: code, voice: v.identifier };
  const haveAny = Array.isArray(voices) && voices.length > 0;
  return haveAny ? { language: code, missing: code } : { language: code };
}

// A short sentence to try a voice with (falls back to the language's own name).
const SAMPLES = {
  en: 'Hello, this is how Rivulet will read your articles.',
  es: 'Hola, así es como Rivulet leerá tus artículos.',
  fr: 'Bonjour, voici comment Rivulet lira vos articles.',
  de: 'Hallo, so liest Rivulet Ihre Artikel vor.',
  pt: 'Olá, é assim que o Rivulet vai ler os seus artigos.',
  it: 'Ciao, ecco come Rivulet leggerà i tuoi articoli.',
  nl: 'Hallo, zo leest Rivulet je artikelen voor.',
  ru: 'Здравствуйте, так Rivulet будет читать ваши статьи.',
  uk: 'Вітаю, так Rivulet читатиме ваші статті.',
  pl: 'Cześć, tak Rivulet będzie czytać Twoje artykuły.',
  tr: 'Merhaba, Rivulet makalelerinizi böyle okuyacak.',
  id: 'Halo, beginilah Rivulet akan membacakan artikel Anda.',
  hi: 'नमस्ते, रिवुलेट इस तरह आपके लेख पढ़ेगा।',
  ar: 'مرحباً، هكذا سيقرأ ريفوليت مقالاتك.',
  ja: 'こんにちは。Rivuletはこのように記事を読み上げます。',
  ko: '안녕하세요. Rivulet이 기사를 이렇게 읽어 드립니다.',
  zh: '你好，Rivulet 会这样为你朗读文章。',
  sv: 'Hej, så här läser Rivulet upp dina artiklar.',
  vi: 'Xin chào, đây là cách Rivulet đọc bài viết của bạn.',
  ta: 'வணக்கம், ரிவுலெட் உங்கள் கட்டுரைகளை இப்படி வாசிக்கும்.',
};
export const sampleFor = (code) => SAMPLES[code] || langName(code).native;
