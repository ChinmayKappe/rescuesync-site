// Hindi and Marathi for RescueSync's message reader and replies.
// A message in Devanagari is first turned into the Hinglish the reader already understands: emergency words
// are translated through a small dictionary, numbers become digits, and names are spelled out in Latin letters
// ("शिवाजी रोड" → "shivaji road"). Place names are then matched loosely, so "लक्ष्मी रोड" finds Laxmi Road.
// Replies go back in the language the person wrote in.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RSLang = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DEV = /[\u0900-\u097F]/;
  // words that only Marathi uses (Hindi is the default for Devanagari)
  const MARATHI = /(आहे|आहेत|आहोत|आम्ही|नाही|लागली|लागलीय|अडकले|अडकलो|अडकलोय|मदत|पाणी|झाले|झाली|कोसळ|वाचवा|लवकर|आमच्या|आमचे|इथे|तिथे|मध्ये|जवळ|मजल्या|मजला|होय|शाळा|घरात|जखमी|बेशुद्ध|माणसे|मुलं|कृपया लवकर|च्या |ला आग|पूर आला|रोडवर|वाहून|गेली|उलटली|पडली|आहोत|झाला|रस्त्या|मार्गावर|चावला|पाठवा)/;
  // Gujarati letters sit 0x180 above the matching Devanagari ones, so a Gujarati message is read by mapping it
  // across and using the same dictionary (Gujarati words are listed below in that mapped spelling)
  const GU = /[\u0A80-\u0AFF]/;
  const toDev = t => String(t || '').replace(/[\u0A80-\u0AFF]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x180));
  const lang = t => GU.test(t) ? 'gu' : !DEV.test(t) ? 'en' : MARATHI.test(t) ? 'mr' : 'hi';

  // longest phrases first; values are words the English/Hinglish reader knows
  const LEX = [
    // fire
    ['आग लगी', 'aag lagi'], ['आग लागली', 'aag lagi'], ['आग', 'aag'], ['धुआँ', 'smoke'], ['धुआं', 'smoke'], ['धुर', 'smoke'], ['धूर', 'smoke'], ['जल रहा', 'jal raha'], ['जल रही', 'jal rahi'], ['जळत', 'burning'], ['स्फोट', 'blast'], ['धमाका', 'blast'], ['सिलेंडर', 'cylinder'], ['सिलिंडर', 'cylinder'], ['गैस', 'gas leak'], ['गॅस', 'gas leak'],
    // trapped
    ['फंसे', 'fase'], ['फँसे', 'fase'], ['फसे', 'fase'], ['फंस', 'fase'], ['फंसा', 'fasa'], ['फंसी', 'fasi'], ['अडकलोय', 'adakle'], ['अडकलो', 'adakle'], ['अडकले', 'adakle'], ['अडकली', 'adakle'], ['अडकला', 'adakle'], ['निकल नहीं', 'cant get out'], ['बाहेर पडू शकत नाही', 'cant get out'], ['छत', 'roof top'], ['गच्ची', 'terrace'], ['टेरेस', 'terrace'], ['बालकनी', 'balcony'], ['बाल्कनी', 'balcony'], ['लिफ्ट', 'lift'],
    // collapse and earthquake
    ['गिर गया', 'gir gaya'], ['गिर गई', 'gir gayi'], ['गिर गयी', 'gir gayi'], ['ढह गई', 'collapsed'], ['ढह गया', 'collapsed'], ['कोसळली', 'collapsed'], ['कोसळले', 'collapsed'], ['कोसळला', 'collapsed'], ['मलबे', 'debris'], ['मलबा', 'debris'], ['ढिगाऱ्या', 'debris'], ['ढिगारा', 'debris'], ['भूकंप', 'earthquake'], ['इमारत', 'building'], ['बिल्डिंग', 'building'], ['दीवार', 'wall'], ['भिंत', 'wall'], ['भिंती', 'wall'], ['घर', 'house'], ['दरार', 'crack'], ['तडा', 'crack'], ['तडे', 'crack'],
    // flood
    ['बाढ़', 'flood'], ['बाढ', 'flood'], ['पूर', 'flood'], ['पानी', 'paani'], ['पाणी', 'paani'], ['डूब', 'drowning'], ['बुडत', 'drowning'], ['बुडाले', 'drowning'], ['नदी', 'river'], ['नाला', 'nala'], ['नाले', 'nala'], ['नाव', 'boat'], ['बोट', 'boat'], ['बह गई', 'swept'], ['बह गया', 'swept'], ['वाहून', 'swept'],
    // accident
    ['दुर्घटना', 'accident'], ['अपघात', 'accident'], ['एक्सीडेंट', 'accident'], ['ऍक्सिडेंट', 'accident'], ['टक्कर', 'crash'], ['धडक', 'crash'], ['पलट गई', 'overturned'], ['पलट गया', 'overturned'], ['उलटली', 'overturned'], ['ट्रक', 'truck'], ['बस', 'bus'], ['गाड़ी', 'car'], ['गाडी', 'car'], ['कार', 'car'], ['रिक्शा', 'rickshaw'], ['रिक्षा', 'rickshaw'], ['बाइक', 'bike'], ['दुचाकी', 'bike'],
    // medical
    ['घायल', 'injured'], ['जख्मी', 'injured'], ['जखमी', 'injured'], ['ज़ख़्मी', 'injured'], ['चोट', 'hurt'], ['इजा', 'hurt'], ['खून', 'bleeding'], ['रक्त', 'bleeding'], ['बेहोश', 'unconscious'], ['बेशुद्ध', 'unconscious'], ['सांस', 'breathing'], ['साँस', 'breathing'], ['श्वास', 'breathing'],  ['हृदयविकार', 'heart'], ['बुखार', 'fever'], ['ताप', 'fever'], ['चक्कर', 'faint'], ['जल गए', 'injured burns'], ['जल गई', 'injured burns'], ['भाजले', 'injured burns'],
    // people
    ['लोग', 'people'], ['लोक', 'people'], ['जण', 'people'], ['व्यक्ति', 'people'], ['बच्चे', 'children'], ['बच्चा', 'child'], ['मुले', 'children'], ['मुलं', 'children'], ['लहान मुले', 'children'], ['बुजुर्ग', 'elderly'], ['वृद्ध', 'elderly'], ['म्हातारे', 'elderly'], ['आजी', 'elderly'], ['दादी', 'elderly'], ['महिला', 'women'], ['बायका', 'women'], ['परिवार', 'family'], ['कुटुंब', 'family'], ['मरीज़', 'patients'], ['मरीज', 'patients'], ['रुग्ण', 'patients'], ['विद्यार्थी', 'students'], ['छात्र', 'students'],
    ['हम', 'we'], ['आम्ही', 'we'], ['हमें', 'us'], ['आम्हाला', 'us'], ['मैं', 'i am'], ['मी', 'i am'], ['मेरी माँ', 'my mother'], ['माझी आई', 'my mother'], ['अंदर', 'inside'], ['आत', 'inside'], ['और', 'and'], ['आणि', 'and'], ['आणखी', 'more'], ['अजून', 'still'], ['अभी भी', 'still'], ['कोई नहीं', 'nobody'], ['कोणी नाही', 'nobody'],
    // floors
    ['पहली मंजिल', '1st floor'], ['दूसरी मंजिल', '2nd floor'], ['तीसरी मंजिल', '3rd floor'], ['चौथी मंजिल', '4th floor'], ['पांचवीं मंजिल', '5th floor'], ['पाँचवीं मंजिल', '5th floor'],
    ['पहिल्या मजल्यावर', '1st floor'], ['दुसऱ्या मजल्यावर', '2nd floor'], ['तिसऱ्या मजल्यावर', '3rd floor'], ['चौथ्या मजल्यावर', '4th floor'], ['पाचव्या मजल्यावर', '5th floor'], ['मंजिल', 'floor'], ['मजल्यावर', 'floor'], ['मजला', 'floor'],
    // urgency and calm
    ['बचाओ', 'bachao'], ['वाचवा', 'bachao'], ['मदद', 'help'], ['मदत', 'help'], ['जल्दी', 'jaldi'], ['लवकर', 'jaldi'], ['बढ़ रहा', 'badh raha'], ['बढ़ रही', 'badh rahi'], ['वाढत', 'rising'], ['तेज़', 'tez'], ['तेज', 'tez'], ['कृपया', 'please'], ['प्लीज', 'please'], ['तुरंत', 'urgent'], ['ताबडतोब', 'urgent'],
    ['काबू में', 'under control'], ['नियंत्रणात', 'under control'], ['बुझ गई', 'bujh gayi'], ['विझली', 'bujh gayi'], ['सुरक्षित', 'safe now'], ['पाणी ओसरत', 'receding'], ['पानी उतर', 'receding'],
    // places
    ['रोड', 'road'], ['रस्ता', 'road'], ['रस्त्यावर', 'road'], ['सड़क', 'road'], ['मार्ग', 'marg'], ['पथ', 'path'], ['पेठ', 'peth'], ['चौक', 'chowk'], ['गली', 'galli'], ['गल्ली', 'galli'], ['स्ट्रीट', 'street'], ['नगर', 'nagar'], ['स्टेशन', 'station'], ['अस्पताल', 'hospital'], ['हॉस्पिटल', 'hospital'], ['रुग्णालय', 'hospital'], ['दवाखाना', 'hospital'], ['स्कूल', 'school'], ['शाळा', 'school'], ['विद्यालय', 'school'], ['कॉलेज', 'college'], ['मंदिर', 'mandir'], ['बाजार', 'market'], ['मार्केट', 'market'], ['पुल', 'bridge'], ['पूल', 'bridge'], ['ब्रिज', 'bridge'], ['के पास', 'near'], ['जवळ', 'near'], ['पास', 'near'], ['पर', 'at'], ['वर', 'at'], ['में', 'in'], ['मध्ये', 'in'],
    // yes, no, thanks
    ['धन्यवाद', 'thanks'], ['शुक्रिया', 'thanks'], ['हाँ', 'yes'], ['हां', 'yes'], ['होय', 'yes'], ['नहीं', 'no'], ['नाही', 'no'],
    // more medical words, people, negations (no one hurt), and Gujarati (in its Devanagari spelling)
    ['दिल का दौरा', 'heart attack'], ['हार्ट अटैक', 'heart attack'], ['हृदयविकाराचा झटका', 'heart attack'], ['चक्कर', 'dizzy'], ['बेहोश', 'unconscious'],
    ['सांप ने काटा', 'snake bite'], ['सांप ने डसा', 'snake bite'], ['साप चावला', 'snake bite'], ['सापाने चावले', 'snake bite'], ['सांप', 'snake'], ['साप', 'snake'], ['काटा', 'bitten'], ['चावला', 'bitten'],
    ['किसी को चोट नहीं', 'no one hurt'], ['कोई घायल नहीं', 'no one injured'], ['कोई जख्मी नहीं', 'no one injured'], ['किसी को कुछ नहीं हुआ', 'no one hurt'],
    ['कोणीही जखमी नाही', 'no one injured'], ['कोणी जखमी नाही', 'no one injured'], ['कोणाला इजा नाही', 'no one hurt'], ['कोणालाही इजा नाही', 'no one hurt'],
    ['कोई घायल नथी', 'no one injured'], ['कोई इजा नथी', 'no one hurt'], ['कोईने इजा नथी', 'no one hurt'],
    ['आदमी', 'man'], ['औरत', 'woman'], ['महिला', 'woman'], ['लड़का', 'boy'], ['लड़की', 'girl'], ['लड़के', 'boys'], ['बुजुर्ग', 'old man'], ['यात्री', 'passengers'], ['मजदूर', 'workers'],
    ['प्रवासी', 'passengers'], ['माणूस', 'man'], ['माणसाला', 'man'], ['माणसे', 'people'], ['मुलगा', 'boy'], ['मुलगी', 'girl'], ['मुलीला', 'girl'], ['बाई', 'woman'], ['वृद्ध', 'old'], ['कामगार', 'workers'],
    ['रुग्णवाहिका', 'ambulance'], ['एम्बुलेंस', 'ambulance'], ['ऍम्ब्युलन्स', 'ambulance'],
    ['छाती में दर्द', 'chest pain'], ['सीने में दर्द', 'chest pain'], ['छातीत दुखत', 'chest pain'], ['छातीमां दुखावो', 'chest pain'], ['छातीमां दुखाव', 'chest pain'],
    ['दबाया', 'buried'], ['दबायेला', 'buried'], ['दबाई', 'buried'], ['काटमाळ', 'debris'], ['स्ट्रीट', 'street'], ['सर्कल', 'circle'], ['रिक्षा', 'rickshaw'], ['दुकान', 'shop'], ['दुकानमां', 'shop'],
    // Gujarati
    ['आग लागी', 'aag lagi'], ['आग लागी छे', 'aag lagi'], ['धुमाडो', 'smoke'], ['फसाया', 'fase'], ['फसायेला', 'fase'], ['फसाई', 'fase'], ['फसायो', 'fasa'],
    ['तूटी पडी', 'collapsed'], ['तूटी पड्यो', 'collapsed'], ['पडी गयुं', 'gir gaya'], ['पडी गई', 'gir gayi'], ['धसी पडी', 'collapsed'], ['भूकंप', 'earthquake'],
    ['पाणी भराई', 'paani bhar gaya'], ['पाणी भरायुं', 'paani bhar gaya'], ['तणाई गयो', 'drowning'], ['तणाई गया', 'drowning'], ['डूबी', 'drowning'],
    ['अकस्मात', 'accident'], ['उथली', 'overturned'], ['उथलाई', 'overturned'], ['घायल', 'injured'], ['इजा', 'hurt'], ['लोही', 'bleeding'], ['बेभान', 'unconscious'], ['श्वास', 'breathing'],
    ['लोको', 'people'], ['माणसो', 'people'], ['बाळक', 'child'], ['बाळको', 'children'], ['छोकरो', 'boy'], ['छोकरी', 'girl'], ['वडील', 'old man'], ['अमे', 'we'], ['अमने', 'us'], ['हुं', 'i am'],
    ['पहेला माळे', '1st floor'], ['बीजा माळे', '2nd floor'], ['त्रीजा माळे', '3rd floor'], ['चोथा माळे', '4th floor'], ['माळे', 'floor'],
    ['बचावो', 'bachao'], ['जलदी', 'jaldi'], ['मदद', 'help'], ['मोकलो', 'send'], ['पासे', 'near'], ['नजीक', 'near'], ['पर', 'on'], ['चोक', 'chowk'], ['रस्तो', 'road'], ['रस्ता पर', 'road'],
    ['छे', ''], ['छीए', ''], ['आभार', 'thanks'], ['हा', 'yes'], ['ना', 'no'], ['नथी', 'no'],
    ['बे', 'two'], ['त्रण', 'three'], ['छ', 'six'], ['आठ', 'eight'], ['नव', 'nine'], ['दस', 'ten'], ['दश', 'ten'], ['वीस', 'twenty'],
    // numbers
    ['एक', 'one'], ['दो', 'two'], ['दोन', 'two'], ['तीन', 'three'], ['चार', 'four'], ['पांच', 'five'], ['पाँच', 'five'], ['पाच', 'five'], ['छह', 'six'], ['सहा', 'six'], ['सात', 'seven'], ['आठ', 'eight'], ['नौ', 'nine'], ['नऊ', 'nine'], ['दस', 'ten'], ['दहा', 'ten'], ['बारह', 'twelve'], ['बारा', 'twelve'], ['पंद्रह', 'fifteen'], ['पंधरा', 'fifteen'], ['बीस', 'twenty'], ['वीस', 'twenty'],
  ].sort((a, b) => b[0].length - a[0].length);

  // Devanagari to Latin letters for names, with the final silent "a" dropped (शिवाजी → shivaji, पेठ → peth)
  const V = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ॲ': 'e' };
  const M = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
  const C = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f' };
  function roman(w) {
    let out = '';
    const ch = [...w.normalize('NFC')];
    for (let k = 0; k < ch.length; k++) {
      const c = ch[k], nx = ch[k + 1];
      if (V[c]) out += V[c];
      else if (C[c] != null || (c + (nx === '़' ? nx : '')) in C) {
        const key = nx === '़' && C[c + nx] ? c + nx : c; if (key.length > 1) k++;
        out += C[key];
        const after = ch[k + 1];
        if (after === '्') { k++; continue; }            // half letter: no vowel
        if (M[after]) { out += M[after]; k++; continue; }
        const last = k + 1 >= ch.length || /[\s,.!?]/.test(after);
        if (!last) out += 'a';                           // the inherent vowel, except at the end of a word
      } else if (c === 'ं' || c === 'ँ') out += 'n';
      else if (c === 'ः') out += 'h';
      else if (/[०-९]/.test(c)) out += String(c.charCodeAt(0) - 0x966);
      else if (c === '्' || c === '़') continue;
      else out += c;
    }
    return out;
  }
  // whole words only, so "मी" (Marathi "I") is not found inside "लक्ष्मी"; a word may carry a case ending
  // ("इमारतीत" in the building, "आगीमुळे" because of the fire)
  const PHRASES = LEX.filter(([a]) => a.includes(' ')), WORDS = new Map(LEX.filter(([a]) => !a.includes(' ')));
  const ENDINGS = ['ाजवळ', 'जवळ', 'ाकडे', 'ापाशी', 'मां', 'ेमां', 'नी', 'ना', 'नो', 'थी', 'ेमध्ये', 'ेच्या', 'ेत', 'ेला', 'ेवर', 'ीमुळे', 'ामुळे', 'मुळे', 'मध्ये', 'च्या', 'ाच्या', 'ीच्या', 'ाला', 'ीला', 'ला', 'ात', 'ीत', 'त', 'ाने', 'ने', 'ची', 'चे', 'चा', 'ों', 'ें', 'ी', 'े', 'ा', 'ां', 'वर', 'ावर', 'ीवर', 'ून', 'ुन', 'ही', 'च'];
  function word(w) {
    if (WORDS.has(w)) return WORDS.get(w);
    for (const e of ENDINGS) if (w.endsWith(e) && WORDS.has(w.slice(0, -e.length)) && w.length - e.length >= 2) return WORDS.get(w.slice(0, -e.length));
    return null;
  }
  function normalize(text) {
    let t = String(text || '');
    if (GU.test(t)) t = toDev(t);
    if (!DEV.test(t)) return t;
    t = t.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)).replace(/।/g, '. ').normalize('NFC');
    for (const [a, b] of PHRASES) t = t.split(a).join(' ' + b + ' ');
    return t.replace(/[\u0900-\u097F]+/g, w => { const x = word(w); return x != null ? ' ' + x + ' ' : roman(w); }).replace(/\s+/g, ' ').trim();
  }
  // a loose spelling key for matching names typed in another script: consonants only, common swaps merged
  const skel = s => String(s).toLowerCase().replace(/n(?=[bp])/g, 'm').replace(/gy/g, 'j').replace(/ck|c(?!h)/g, 'k').replace(/x/g, 'ksh').replace(/ph/g, 'f').replace(/[aeiouvwyh.\-']/g, '').replace(/(.)\1+/g, '$1').replace(/q/g, 'k').replace(/z/g, 'j');

  // ---------- replies ----------
  const TYPE = {
    hi: { fire: 'आग', trapped: 'लोग फंसे हैं', collapse: 'इमारत गिरी', flood: 'बाढ़', accident: 'सड़क दुर्घटना', medical: 'चिकित्सा आपातकाल' },
    mr: { fire: 'आग', trapped: 'लोक अडकले आहेत', collapse: 'इमारत कोसळली', flood: 'पूर', accident: 'रस्ते अपघात', medical: 'वैद्यकीय आणीबाणी' },
    gu: { fire: 'આગ', trapped: 'લોકો ફસાયેલા છે', collapse: 'ઇમારત તૂટી પડી', flood: 'પૂર', accident: 'રસ્તા અકસ્માત', medical: 'તબીબી કટોકટી' },
  };
  const TIP = {
    hi: { fire: 'रास्ता साफ़ हो तो बाहर निकलें, लिफ्ट का इस्तेमाल न करें। धुएँ में नीचे झुककर रहें।', trapped: 'दरवाज़ा बंद रखें और नीचे गीला कपड़ा लगाएँ। खिड़की या बालकनी के पास रहें और कुछ चमकीला हिलाएँ।', collapse: 'टूटी इमारत में न जाएँ और दरार वाली दीवारों से दूर रहें। मलबे में फंसे लोगों से बात करते रहें, पर मलबा खुद न हटाएँ।', flood: 'सबसे ऊँची मंज़िल या छत पर जाएँ। बहते पानी में चलने या गाड़ी चलाने की कोशिश न करें।', accident: 'गर्दन या पीठ में चोट वाले व्यक्ति को न हिलाएँ। खून बह रहा हो तो साफ़ कपड़े से दबाकर रखें।', medical: 'उनके साथ रहें और उन्हें शांत रखें। साँस लेने में तकलीफ़ हो तो बैठाकर रखें।' },
    mr: { fire: 'मार्ग मोकळा असल्यास बाहेर पडा, लिफ्ट वापरू नका. धुरात खाली वाकून राहा.', trapped: 'दार बंद ठेवा आणि खाली ओले कापड लावा. खिडकी किंवा बाल्कनीजवळ राहा आणि काहीतरी चमकदार हलवा.', collapse: 'खराब झालेल्या इमारतीत जाऊ नका आणि तडे गेलेल्या भिंतींपासून दूर राहा. ढिगाऱ्याखाली अडकलेल्यांशी बोलत राहा, पण ढिगारा स्वतः हलवू नका.', flood: 'सर्वात वरच्या मजल्यावर किंवा गच्चीवर जा. वाहत्या पाण्यातून चालू नका किंवा गाडी चालवू नका.', accident: 'मान किंवा पाठीला इजा झालेल्या व्यक्तीला हलवू नका. रक्त येत असल्यास स्वच्छ कापडाने दाबून धरा.', medical: 'त्यांच्यासोबत राहा आणि त्यांना शांत ठेवा. श्वास घ्यायला त्रास होत असल्यास बसवून ठेवा.' },
    gu: { fire: 'રસ્તો ખુલ્લો હોય તો બહાર નીકળો, લિફ્ટ ન વાપરો. ધુમાડામાં નીચા નમીને રહો.', trapped: 'દરવાજો બંધ રાખો અને નીચે ભીનું કપડું મૂકો. બારી કે બાલ્કની પાસે રહો અને કંઈક ચમકતું હલાવો.', collapse: 'તૂટેલી ઇમારતમાં ન જાઓ અને તિરાડવાળી દીવાલોથી દૂર રહો. કાટમાળમાં ફસાયેલા લોકો સાથે વાત કરતા રહો.', flood: 'સૌથી ઉપરના માળે કે છત પર જાઓ. વહેતા પાણીમાં ચાલવાનો કે ગાડી ચલાવવાનો પ્રયત્ન ન કરો.', accident: 'ગરદન કે પીઠમાં ઈજાવાળી વ્યક્તિને ન હલાવો. લોહી વહેતું હોય તો ચોખ્ખા કપડાથી દબાવી રાખો.', medical: 'તેમની સાથે રહો અને તેમને શાંત રાખો. શ્વાસ લેવામાં તકલીફ હોય તો બેસાડી રાખો.' },
  };
  const R = {
    hi: {
      head: 'RescueSync नियंत्रण कक्ष: ',
      askWhere: 'आपका संदेश मिल गया है। आप ठीक-ठीक कहाँ हैं? पास की सड़क, इमारत या कोई पहचान की जगह बताइए।',
      askWhat: 'आपकी जगह मिल गई है। वहाँ क्या हो रहा है, और आपके साथ कितने लोग हैं?',
      logged: (what, where) => `हमने दर्ज कर लिया है: ${what}${where ? ', ' + where : ''}। मदद भेजी जा रही है।`,
      merged: 'हमें इसकी जानकारी है और मदद भेजी जा रही है। आपकी बात जोड़ दी गई है।',
      askCount: ' आपके साथ कितने लोग हैं?',
      updated: 'समझ गए, टीम को बता दिया है। सुरक्षित हों तो वहीं रहें।',
      onTheWay: (team, eta) => `${team} रास्ते में है, लगभग ${eta} मिनट में पहुँचेगी।`,
      dispatched: (team, eta) => `अपडेट: ${team} आपकी ओर रवाना हो गई है, लगभग ${eta} मिनट में पहुँचेगी।`,
      arrived: team => `${team} घटनास्थल पर पहुँच गई है। टीम के निर्देशों का पालन करें।`,
      confirm: 'हमारी टीम के अनुसार आपकी बताई आपात स्थिति अब खत्म हो गई है। क्या आप और आपके साथ के सभी लोग सुरक्षित हैं? "हाँ" लिखें, या बताएँ कि अभी भी क्या चाहिए। – RescueSync',
      thanks: 'आपका धन्यवाद। सुरक्षित रहें।',
      reopened: 'क्षमा करें। आपका मामला फिर से खोल दिया गया है और टीम वापस भेजी जा रही है। सुरक्षित हों तो वहीं रहें।',
      safe: 'हाँ, सब सुरक्षित हैं। धन्यवाद',
    },
    gu: {
      head: 'RescueSync નિયંત્રણ કક્ષ: ',
      askWhere: 'તમારો સંદેશ મળી ગયો છે. તમે બરાબર ક્યાં છો? નજીકનો રસ્તો, ઇમારત કે કોઈ જાણીતી જગ્યા જણાવો.',
      askWhat: 'તમારી જગ્યા મળી ગઈ છે. ત્યાં શું થઈ રહ્યું છે, અને તમારી સાથે કેટલા લોકો છે?',
      logged: (what, where) => `અમે નોંધ કરી છે: ${what}${where ? ', ' + where : ''}. મદદ મોકલાઈ રહી છે.`,
      merged: 'અમને આની જાણ છે અને મદદ મોકલાઈ રહી છે. તમારી માહિતી ઉમેરી દીધી છે.',
      askCount: ' તમારી સાથે કેટલા લોકો છે?',
      updated: 'સમજાયું, ટીમને જણાવી દીધું છે. સુરક્ષિત હો તો ત્યાં જ રહો.',
      onTheWay: (team, eta) => `${team} રસ્તામાં છે, લગભગ ${eta} મિનિટમાં પહોંચશે.`,
      dispatched: (team, eta) => `અપડેટ: ${team} તમારી તરફ નીકળી ગઈ છે, લગભગ ${eta} મિનિટમાં પહોંચશે.`,
      arrived: team => `${team} ઘટનાસ્થળે પહોંચી ગઈ છે. ટીમની સૂચનાઓનું પાલન કરો.`,
      confirm: 'અમારી ટીમ મુજબ તમે જણાવેલી કટોકટી હવે પૂરી થઈ ગઈ છે. શું તમે અને તમારી સાથેના બધા સુરક્ષિત છો? હા અથવા ના લખીને જવાબ આપો.',
      thanks: 'આભાર. ધ્યાન રાખજો.',
      reopened: 'માફ કરશો. તમારો કેસ ફરી ખોલવામાં આવ્યો છે અને ટીમ પાછી મોકલાઈ રહી છે. સુરક્ષિત જગ્યાએ રહો.',
      safe: 'હા, અમે બધા સુરક્ષિત છીએ. આભાર',
    },
    mr: {
      head: 'RescueSync नियंत्रण कक्ष: ',
      askWhere: 'तुमचा संदेश मिळाला. तुम्ही नेमके कुठे आहात? जवळचा रस्ता, इमारत किंवा ओळखीची खूण सांगा.',
      askWhat: 'तुमचे ठिकाण मिळाले. तिथे काय घडत आहे, आणि तुमच्यासोबत किती लोक आहेत?',
      logged: (what, where) => `आम्ही नोंद केली आहे: ${what}${where ? ', ' + where : ''}. मदत पाठवली जात आहे.`,
      merged: 'याची माहिती आम्हाला आहे आणि मदत पाठवली जात आहे. तुमची माहिती जोडली आहे.',
      askCount: ' तुमच्यासोबत किती लोक आहेत?',
      updated: 'समजले, टीमला कळवले आहे. सुरक्षित असाल तर तिथेच थांबा.',
      onTheWay: (team, eta) => `${team} मार्गावर आहे, सुमारे ${eta} मिनिटांत पोहोचेल.`,
      dispatched: (team, eta) => `अपडेट: ${team} तुमच्याकडे निघाली आहे, सुमारे ${eta} मिनिटांत पोहोचेल.`,
      arrived: team => `${team} घटनास्थळी पोहोचली आहे. टीमच्या सूचनांचे पालन करा.`,
      confirm: 'आमच्या टीमनुसार तुम्ही कळवलेली आणीबाणी आता संपली आहे. तुम्ही आणि तुमच्यासोबतचे सर्वजण सुरक्षित आहात का? "होय" लिहा, किंवा अजून काय हवे ते सांगा. – RescueSync',
      thanks: 'धन्यवाद. काळजी घ्या.',
      reopened: 'क्षमस्व. तुमचे प्रकरण पुन्हा उघडले आहे आणि टीम परत पाठवली जात आहे. सुरक्षित असाल तर तिथेच थांबा.',
      safe: 'होय, आम्ही सगळे सुरक्षित आहोत. धन्यवाद',
    },
  };
  // yes / no in Devanagari (\b does not work around Devanagari letters, so these are plain patterns)
  const YES_ = /^\s*(हाँ|हां|हो|होय|जी|ठीक)|सुरक्षित|सब ठीक|सगळे ठीक|धन्यवाद|शुक्रिया/, YES_GU = /^\s*(हा|हाजी|बराबर)|सुरक्षित|बधा ठीक|आभार/;
  const NO_ = /नहीं|नाही|अभी भी|अजून|मदद|मदत|फिर से|पुन्हा/, NO_GU = /^\s*ना(\s|$|[,.!])|नथी|हजु|मदद|फरी/;
  // Gujarati replies are mapped to Devanagari first, then checked with their own words
  const YES = { test: t => GU.test(t) ? YES_GU.test(toDev(t)) : YES_.test(t) };
  const NO = { test: t => GU.test(t) ? NO_GU.test(toDev(t)) : NO_.test(t) };

  return { DEV, GU, toDev, lang, normalize, roman, skel, TYPE, TIP, R, YES, NO };
});
