// Hindi, Marathi, Gujarati, Tamil, Bengali and Telugu for RescueSync's message reader and replies.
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
  // The same holds for Bengali (0x80 above), Tamil (0x280) and Telugu (0x300): Unicode laid these scripts out on one
  // pattern, so ক, க and క all become क. Each of these languages then has its own dictionary below.
  const GU = /[\u0A80-\u0AFF]/, BN = /[\u0980-\u09FF]/, TA = /[\u0B80-\u0BFF]/, TE = /[\u0C00-\u0C7F]/;
  const OFFSET = c => c >= 0x0C00 ? 0x300 : c >= 0x0B80 ? 0x280 : c >= 0x0B00 ? 0 : c >= 0x0A80 ? 0x180 : c >= 0x0A00 ? 0 : 0x80;
  const toDev = t => String(t || '').replace(/[\u200C\u200D]/g, '').replace(/\u09CE/g, '\u0924\u094D')
    .replace(/[\u0980-\u0C7F]/g, c => { const n = c.charCodeAt(0), o = OFFSET(n); return o ? String.fromCharCode(n - o) : c; });
  const lang = t => TA.test(t) ? 'ta' : TE.test(t) ? 'te' : BN.test(t) ? 'bn' : GU.test(t) ? 'gu' : !DEV.test(t) ? 'en' : MARATHI.test(t) ? 'mr' : 'hi';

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
  const V = { 'ऎ': 'e', 'ऒ': 'o', 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ॲ': 'e' };
  const M = { 'ॆ': 'e', 'ॊ': 'o', 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
  const C = { 'ऱ': 'r', 'ऴ': 'l', 'ऩ': 'n', 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f' };
  function roman(w) {
    let out = '';
    const ch = [...w.normalize('NFC')];
    for (let k = 0; k < ch.length; k++) {
      const c = ch[k], nx = ch[k + 1];
      if (V[c]) out += V[c];
      else if (C[c] != null || (c + (nx === '़' ? nx : '')) in C) {
        const key = nx === '़' && C[c + nx] ? c + nx : c; if (nx === '़') k++;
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
  // ---------- Tamil, Bengali and Telugu: their own words, written here in their own scripts ----------
  const LEX_TA = [
    ['தீப்பிடித்து', 'fire'], ['தீ பிடித்து', 'fire'], ['தீ', 'fire'], ['நெருப்பு', 'fire'], ['புகை', 'smoke'], ['எரிகிறது', 'burning'], ['எரிவாயு கசிவு', 'gas leak'],
    ['சிக்கியுள்ளனர்', 'trapped'], ['சிக்கியுள்ளார்', 'trapped'], ['சிக்கியுள்ளோம்', 'trapped'], ['சிக்கிக்கொண்டோம்', 'trapped'], ['சிக்கிக்கொண்டனர்', 'trapped'], ['சிக்கி', 'trapped'],
    ['மாட்டிக்கொண்டோம்', 'trapped'], ['மாட்டிக்கொண்டனர்', 'trapped'], ['மாட்டிக்கொண்டார்', 'trapped'],
    // spoken Tamil, as people text it
    ['மாட்டிக்கிட்டாங்க', 'trapped'], ['மாட்டிக்கிட்டோம்', 'trapped'], ['மாட்டிக்கிட்டார்', 'trapped'], ['மாட்டிக்கிட்டான்', 'trapped'], ['சிக்கிட்டாங்க', 'trapped'], ['குழந்தைங்க', 'children'], ['உள்ள', 'inside'], ['வீட்ல', 'house'], ['ரோட்ல', 'road'], ['தெருவுல', 'street'], ['வெளியேற முடியவில்லை', 'cant get out'],
    ['இடிந்து விழுந்தது', 'collapsed'], ['இடிந்து விழுந்தன', 'collapsed'], ['இடிந்தது', 'collapsed'], ['இடிந்து', 'collapsed'], ['கட்டிடம்', 'building'], ['சுவர்', 'wall'], ['இடிபாடுகள்', 'debris'], ['நிலநடுக்கம்', 'earthquake'],
    ['வெள்ளம்', 'flood'], ['வெள்ள நீர்', 'flood water'], ['தண்ணீர்', 'water'], ['நீர்', 'water'], ['கடல் நீர்', 'sea water'], ['மூழ்கி', 'drowning'], ['மூழ்குகிறது', 'drowning'], ['மூழ்குகிறார்', 'drowning'], ['மூழ்குகிறான்', 'drowning'], ['மூழ்குகிறாள்', 'drowning'], ['மூழ்கினார்', 'drowning'], ['ஆற்றில்', 'river'],
    ['விபத்து', 'accident'], ['மோதின', 'crash'], ['மோதியது', 'crash'], ['மோதல்', 'crash'], ['கவிழ்ந்தது', 'overturned'], ['பேருந்து', 'bus'], ['பேருந்தும்', 'bus'], ['லாரி', 'truck'], ['கார்', 'car'], ['பைக்', 'bike'], ['பைக்கும்', 'bike'],
    ['படுகாயம்', 'badly injured'], ['காயமடைந்தனர்', 'injured'], ['காயமடைந்தார்', 'injured'], ['காயம்', 'injured'], ['இரத்தம்', 'bleeding'], ['ரத்தம்', 'bleeding'], ['மயங்கி', 'fainted'], ['மயக்கம்', 'unconscious'],
    ['மூச்சு விட முடியவில்லை', 'cant breathe'], ['மூச்சுத் திணறல்', 'cant breathe'], ['மாரடைப்பு', 'heart attack'], ['பாம்பு கடித்தது', 'snake bite'],
    ['யாருக்கும் காயம் இல்லை', 'no one injured'], ['யாருக்கும் அடிபடவில்லை', 'no one hurt'],
    ['பேர்', 'people'], ['பேரும்', 'people'], ['மக்கள்', 'people'], ['நாங்கள்', 'we'], ['எங்களை', 'us'], ['ஒருவர்', 'one person'], ['குழந்தை', 'child'], ['குழந்தைகள்', 'children'], ['முதியவர்', 'old man'], ['பெண்', 'woman'], ['ஓட்டுநர்', 'driver'],
    ['உள்ளே', 'inside'], ['மாடியில்', 'terrace'], ['மாடி', 'floor'], ['கூரை', 'roof'], ['வீடு', 'house'], ['வீட்டில்', 'house'], ['கடை', 'shop'], ['கடையில்', 'shop'], ['அருகே', 'near'], ['அருகில்', 'near'], ['பக்கத்தில்', 'near'],
    ['சாலை', 'road'], ['ரோடு', 'road'], ['ரோட்டில்', 'road'], ['தெரு', 'street'], ['தெருவில்', 'street'], ['ஹை ரோடு', 'high road'], ['ஹை ரோட்டில்', 'high road'],
    ['ஸ்டேஷன்', 'station'], ['நிலையம்', 'station'], ['பாலம்', 'bridge'], ['மேம்பாலம்', 'flyover'], ['சுரங்கப்பாதை', 'subway'], ['சந்திப்பு', 'junction'], ['ரயில் நிலையம்', 'railway station'], ['காலேஜ்', 'college'], ['கல்லூரி', 'college'],
    // areas whose Tamil name is not the English one: Thiruvallikeni is Triplicane, Ezhumbur is Egmore
    ['திருவல்லிக்கேணி', 'triplicane'], ['எழும்பூர்', 'egmore'], ['கீழ்ப்பாக்கம்', 'kilpauk'], ['வண்ணாரப்பேட்டை', 'washermanpet'], ['தண்டையார்பேட்டை', 'tondiarpet'],
    ['மயிலாப்பூர்', 'mylapore'], ['பாரிமுனை', 'parrys'], ['சேப்பாக்கம்', 'chepauk'], ['புரசைவாக்கம்', 'purasawalkam'], ['சென்ட்ரல்', 'central'], ['ஆயிரம் விளக்கு', 'thousand lights'],
    ['உதவி', 'help'], ['காப்பாற்றுங்கள்', 'bachao'], ['சீக்கிரம்', 'jaldi'], ['பாதுகாப்பாக', 'safe now'], ['நன்றி', 'thanks'], ['ஆம்', 'yes'], ['இல்லை', 'no'],
    ['ஒரு', 'one'], ['ஒன்று', 'one'], ['இரண்டு', 'two'], ['மூன்று', 'three'], ['நான்கு', 'four'], ['ஐந்து', 'five'], ['ஆறு', 'six'], ['ஏழு', 'seven'], ['எட்டு', 'eight'], ['பத்து', 'ten'],
  ];
  const LEX_BN = [
    ['আগুন লেগেছে', 'aag lagi'], ['আগুন', 'fire'], ['ধোঁয়া', 'smoke'], ['পুড়ছে', 'burning'], ['গ্যাস লিক', 'gas leak'],
    ['আটকে আছি', 'trapped'], ['আটকে আছে', 'trapped'], ['আটকে পড়েছে', 'trapped'], ['আটকে পড়েছি', 'trapped'], ['আটকে', 'trapped'], ['বেরোতে পারছি না', 'cant get out'],
    ['ভেঙে পড়েছে', 'collapsed'], ['ভেঙে পড়ল', 'collapsed'], ['ধসে পড়েছে', 'collapsed'], ['বাড়ি', 'building'], ['দেওয়াল', 'wall'], ['ধ্বংসস্তূপ', 'debris'], ['ভূমিকম্প', 'earthquake'],
    ['বন্যা', 'flood'], ['জল জমেছে', 'water logging'], ['জল', 'water'], ['পানি', 'water'], ['ডুবে', 'drowning'], ['ডুবছে', 'drowning'],
    ['দুর্ঘটনা', 'accident'], ['ধাক্কা', 'crash'], ['উল্টে গেছে', 'overturned'], ['বাস', 'bus'], ['ট্যাক্সি', 'taxi'], ['ট্যাক্সির', 'taxi'], ['বাইক', 'bike'], ['গাড়ি', 'car'], ['গাড়িতে', 'car'], ['লরি', 'truck'],
    ['আহত', 'injured'], ['জখম', 'injured'], ['রক্ত', 'bleeding'], ['অজ্ঞান', 'unconscious'], ['শ্বাসকষ্ট', 'cant breathe'], ['হার্ট অ্যাটাক', 'heart attack'], ['সাপে কেটেছে', 'snake bite'],
    ['কেউ আহত হয়নি', 'no one injured'], ['কেউ আহত নয়', 'no one injured'], ['কারও আঘাত লাগেনি', 'no one hurt'],
    ['জন', 'people'], ['লোক', 'person'], ['মানুষ', 'people'], ['আমরা', 'we'], ['আমাদের', 'us'], ['একজন', 'one person'], ['দুজন', 'two people'], ['তিনজন', 'three people'], ['চারজন', 'four people'], ['পাঁচজন', 'five people'],
    ['শিশু', 'child'], ['শিশুর', 'child'], ['বাচ্চা', 'child'], ['বয়স্ক', 'old'], ['মহিলা', 'woman'], ['চালক', 'driver'],
    ['ভিতরে', 'inside'], ['ভেতরে', 'inside'], ['ছাদে', 'roof'], ['দোতলায়', '2nd floor'], ['তিনতলায়', '3rd floor'], ['চারতলায়', '4th floor'], ['তলায়', 'floor'], ['দোকানে', 'shop'], ['দোকান', 'shop'], ['কাছে', 'near'], ['পাশে', 'near'],
    ['রাস্তা', 'road'], ['রোড', 'road'], ['স্ট্রিট', 'street'], ['সরণি', 'sarani'], ['অ্যাভিনিউ', 'avenue'], ['লেন', 'lane'], ['স্টেশন', 'station'], ['কলেজ', 'college'], ['ব্রিজ', 'bridge'], ['সেতু', 'bridge'], ['উড়ালপুল', 'flyover'],
    ['সাহায্য', 'help'], ['বাঁচান', 'bachao'], ['তাড়াতাড়ি', 'jaldi'], ['নিরাপদ', 'safe now'], ['ধন্যবাদ', 'thanks'], ['হ্যাঁ', 'yes'], ['না', 'no'],
    ['এক', 'one'], ['একটা', 'one'], ['একটি', 'one'], ['দুই', 'two'], ['তিন', 'three'], ['চার', 'four'], ['পাঁচ', 'five'], ['ছয়', 'six'], ['সাত', 'seven'], ['আট', 'eight'], ['দশ', 'ten'],
  ];
  const LEX_TE = [
    ['మంటలు చెలరేగాయి', 'fire'], ['మంటలు', 'fire'], ['మంట', 'fire'], ['అగ్ని ప్రమాదం', 'fire'], ['పొగ', 'smoke'], ['కాలిపోతోంది', 'burning'], ['గ్యాస్ లీక్', 'gas leak'],
    ['చిక్కుకున్నారు', 'trapped'], ['చిక్కుకున్నాం', 'trapped'], ['చిక్కుకున్నాడు', 'trapped'], ['చిక్కుకుపోయారు', 'trapped'], ['ఇరుక్కుపోయారు', 'trapped'], ['బయటకు రాలేకపోతున్నాం', 'cant get out'],
    ['కూలిపోయింది', 'collapsed'], ['కూలిపోయాయి', 'collapsed'], ['కూలింది', 'collapsed'], ['కూలాయి', 'collapsed'], ['కూలి', 'collapsed'], ['భవనం', 'building'], ['గోడ', 'wall'], ['శిథిలాల', 'debris'], ['శిథిలాలు', 'debris'], ['కింద', 'under'], ['భూకంపం', 'earthquake'],
    ['వరద', 'flood'], ['వరదలు', 'flood'], ['నీరు', 'water'], ['నీళ్లు', 'water'], ['మునిగి', 'drowning'], ['మునిగిపోతున్నారు', 'drowning'], ['మునిగిపోతున్నాడు', 'drowning'], ['మునిగిపోతోంది', 'drowning'], ['మునిగిపోయాడు', 'drowning'], ['మునిగిపోయింది', 'drowning'], ['నదిలో', 'river'], ['నది', 'river'],
    ['ప్రమాదం', 'accident'], ['ఢీకొన్నాయి', 'crash'], ['ఢీకొంది', 'crash'], ['బోల్తా పడింది', 'overturned'], ['బోల్తా', 'overturned'], ['బస్సు', 'bus'], ['బైక్', 'bike'], ['కారు', 'car'], ['లారీ', 'truck'],
    ['గాయపడ్డారు', 'injured'], ['గాయపడ్డాడు', 'injured'], ['గాయాలు', 'injured'], ['గాయం', 'injured'], ['రక్తం', 'bleeding'], ['స్పృహ తప్పి', 'unconscious'], ['స్పృహ కోల్పోయాడు', 'unconscious'],
    ['ఊపిరి ఆడటం లేదు', 'cant breathe'], ['ఊపిరి', 'breathing'], ['గుండెపోటు', 'heart attack'], ['పాము కాటు', 'snake bite'],
    ['ఎవరికీ గాయాలు కాలేదు', 'no one injured'], ['ఎవరికీ ఏమీ కాలేదు', 'no one hurt'],
    ['మంది', 'people'], ['మనుషులు', 'people'], ['ఒక వ్యక్తి', 'one person'], ['వ్యక్తి', 'person'], ['వ్యక్తికి', 'person'], ['జనం', 'people'], ['మేము', 'we'], ['మమ్మల్ని', 'us'], ['ఒకరు', 'one person'], ['ఒకరికి', 'one person'], ['ఇద్దరు', 'two people'], ['ఇద్దరికి', 'two people'], ['ముగ్గురికి', 'three people'], ['నలుగురికి', 'four people'], ['ముగ్గురు', 'three people'], ['నలుగురు', 'four people'],
    ['పిల్లవాడు', 'child'], ['పిల్లవాడికి', 'child'], ['పిల్లలు', 'children'], ['వృద్ధుడు', 'old man'], ['మహిళ', 'woman'], ['డ్రైవర్', 'driver'],
    ['లోపల', 'inside'], ['ఇంట్లో', 'house'], ['ఇల్లు', 'house'], ['షాపులో', 'shop'], ['దుకాణం', 'shop'], ['దగ్గర', 'near'], ['పక్కన', 'near'], ['అంతస్తులో', 'floor'], ['రెండో అంతస్తు', '2nd floor'], ['మూడో అంతస్తు', '3rd floor'], ['నాలుగో అంతస్తు', '4th floor'], ['పైకప్పు', 'roof'],
    ['రోడ్డు', 'road'], ['రోడ్', 'road'], ['వీధి', 'street'], ['స్ట్రీట్', 'street'], ['మార్గ్', 'marg'], ['స్టేషన్', 'station'], ['రైల్వే స్టేషన్', 'railway station'], ['బ్రిడ్జి', 'bridge'], ['బ్రిడ్జ్', 'bridge'], ['వంతెన', 'bridge'], ['ఫ్లైఓవర్', 'flyover'], ['కూడలి', 'junction'], ['చౌరస్తా', 'junction'], ['కాలేజీ', 'college'], ['కాలేజ్', 'college'], ['కళాశాల', 'college'],
    ['సహాయం', 'help'], ['కాపాడండి', 'bachao'], ['త్వరగా', 'jaldi'], ['సురక్షితంగా', 'safe now'], ['ధన్యవాదాలు', 'thanks'], ['అవును', 'yes'], ['లేదు', 'no'],
    ['ఒక', 'one'], ['రెండు', 'two'], ['మూడు', 'three'], ['నాలుగు', 'four'], ['ఐదు', 'five'], ['ఆరు', 'six'], ['ఏడు', 'seven'], ['ఎనిమిది', 'eight'], ['పది', 'ten'],
  ];
  // case endings and postpositions that stick to a word ("சாலையில்" on the road, "সরণিতে" on the sarani, "రోడ్డులో" on the road)
  const ENDS = {
    ta: ['யில்', 'இல்', 'ில்', 'க்கு', 'ுக்கு', 'ிற்கு', 'ின்', 'ும்', 'ை', 'ில', 'ிலிருந்து', 'த்தில்', 'த்தை', 'த்துக்கு', 'த்தின்', 'த்தில', 'த்துல'],
    bn: ['তে', 'ের', 'য়ে', 'য়', 'কে', 'র', 'ে'],
    te: ['లో', 'కి', 'కు', 'ని', 'ను', 'పై', 'లోని'],
  };
  const prepLex = (list, ends, back = []) => {
    const L = list.map(([a, b]) => [toDev(a).normalize('NFC'), b]).sort((x, y) => y[0].length - x[0].length);
    return { PH: L.filter(([a]) => a.includes(' ')), W: new Map(L.filter(([a]) => !a.includes(' '))), E: ends.map(e => toDev(e).normalize('NFC')).sort((x, y) => y.length - x.length), B: back.map(e => toDev(e).normalize('NFC')) };
  };
  // what an ending took off the word: Tamil -u before a vowel (சந்திப்பு → சந்திப்பில்), -am before -att- (பாலம் → பாலத்தில்)
  const LEXS = { dev: { PH: PHRASES, W: WORDS, E: ENDINGS, B: [] }, ta: prepLex(LEX_TA, ENDS.ta, ['ு', 'ம்']), bn: prepLex(LEX_BN, ENDS.bn), te: prepLex(LEX_TE, ENDS.te) };
  function word(w, lx = LEXS.dev) {
    if (lx.W.has(w)) return lx.W.get(w);
    for (const e of lx.E) if (w.endsWith(e) && w.length - e.length >= 2) { const s = w.slice(0, -e.length); for (const x of [s, ...lx.B.map(b => s + b)]) if (lx.W.has(x)) return lx.W.get(x); }
    return null;
  }
  function normalize(text) {
    let t = String(text || '');
    const lg = lang(t), lx = LEXS[lg] || LEXS.dev;
    if (lg !== 'en' && !DEV.test(t)) t = toDev(t);
    if (!DEV.test(t)) return t;
    t = t.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)).replace(/।/g, '. ').normalize('NFC');
    for (const [a, b] of lx.PH) t = t.split(a).join(' ' + b + ' ');
    return t.replace(/[\u0900-\u097F]+/g, w => { const x = word(w, lx); return x != null ? ' ' + x + ' ' : roman(w); }).replace(/\s+/g, ' ').trim();
  }
  // a loose spelling key for matching names typed in another script: consonants only, common swaps merged. m and n
  // are one sound here, as vowels are dropped: these scripts write both with one sign (బేగం is Begum, ముకరంజాహి is
  // Mukharam Jahi), and a vowel one spelling keeps and the other drops moves them ("jimakhana" is Gymkhana)
  const skel = (s, lg) => String(s).toLowerCase().replace(/tch/g, 'ch').replace(lg === 'ta' ? /g|d|b|ch/g : /$^/g, m => ({ g: 'k', d: 't', b: 'p', ch: 's' })[m] || m).replace(/[mn]/g, 'N').replace(/gy/g, 'j').replace(/ck|c(?!h)/g, 'k').replace(/x/g, 'ksh').replace(/ph/g, 'f').replace(/[aeiouvwyh.\-']/g, '').replace(/(.)\1+/g, '$1').replace(/q/g, 'k').replace(/z/g, 'j');

  // ---------- replies ----------
  const TYPE = {
    hi: { fire: 'आग', trapped: 'लोग फंसे हैं', collapse: 'इमारत गिरी', flood: 'बाढ़', accident: 'सड़क दुर्घटना', medical: 'चिकित्सा आपातकाल' },
    mr: { fire: 'आग', trapped: 'लोक अडकले आहेत', collapse: 'इमारत कोसळली', flood: 'पूर', accident: 'रस्ते अपघात', medical: 'वैद्यकीय आणीबाणी' },
    gu: { fire: 'આગ', trapped: 'લોકો ફસાયેલા છે', collapse: 'ઇમારત તૂટી પડી', flood: 'પૂર', accident: 'રસ્તા અકસ્માત', medical: 'તબીબી કટોકટી' },
    ta: { fire: 'தீ விபத்து', trapped: 'மக்கள் சிக்கியுள்ளனர்', collapse: 'கட்டிடம் இடிந்தது', flood: 'வெள்ளம்', accident: 'சாலை விபத்து', medical: 'மருத்துவ அவசரம்' },
    bn: { fire: 'আগুন', trapped: 'মানুষ আটকে আছে', collapse: 'বাড়ি ভেঙে পড়েছে', flood: 'বন্যা', accident: 'সড়ক দুর্ঘটনা', medical: 'চিকিৎসা জরুরি অবস্থা' },
    te: { fire: 'అగ్ని ప్రమాదం', trapped: 'మనుషులు చిక్కుకున్నారు', collapse: 'భవనం కూలింది', flood: 'వరద', accident: 'రోడ్డు ప్రమాదం', medical: 'వైద్య అత్యవసరం' },
  };
  const TIP = {
    hi: { fire: 'रास्ता साफ़ हो तो बाहर निकलें, लिफ्ट का इस्तेमाल न करें। धुएँ में नीचे झुककर रहें।', trapped: 'दरवाज़ा बंद रखें और नीचे गीला कपड़ा लगाएँ। खिड़की या बालकनी के पास रहें और कुछ चमकीला हिलाएँ।', collapse: 'टूटी इमारत में न जाएँ और दरार वाली दीवारों से दूर रहें। मलबे में फंसे लोगों से बात करते रहें, पर मलबा खुद न हटाएँ।', flood: 'सबसे ऊँची मंज़िल या छत पर जाएँ। बहते पानी में चलने या गाड़ी चलाने की कोशिश न करें।', accident: 'गर्दन या पीठ में चोट वाले व्यक्ति को न हिलाएँ। खून बह रहा हो तो साफ़ कपड़े से दबाकर रखें।', medical: 'उनके साथ रहें और उन्हें शांत रखें। साँस लेने में तकलीफ़ हो तो बैठाकर रखें।' },
    mr: { fire: 'मार्ग मोकळा असल्यास बाहेर पडा, लिफ्ट वापरू नका. धुरात खाली वाकून राहा.', trapped: 'दार बंद ठेवा आणि खाली ओले कापड लावा. खिडकी किंवा बाल्कनीजवळ राहा आणि काहीतरी चमकदार हलवा.', collapse: 'खराब झालेल्या इमारतीत जाऊ नका आणि तडे गेलेल्या भिंतींपासून दूर राहा. ढिगाऱ्याखाली अडकलेल्यांशी बोलत राहा, पण ढिगारा स्वतः हलवू नका.', flood: 'सर्वात वरच्या मजल्यावर किंवा गच्चीवर जा. वाहत्या पाण्यातून चालू नका किंवा गाडी चालवू नका.', accident: 'मान किंवा पाठीला इजा झालेल्या व्यक्तीला हलवू नका. रक्त येत असल्यास स्वच्छ कापडाने दाबून धरा.', medical: 'त्यांच्यासोबत राहा आणि त्यांना शांत ठेवा. श्वास घ्यायला त्रास होत असल्यास बसवून ठेवा.' },
    gu: { fire: 'રસ્તો ખુલ્લો હોય તો બહાર નીકળો, લિફ્ટ ન વાપરો. ધુમાડામાં નીચા નમીને રહો.', trapped: 'દરવાજો બંધ રાખો અને નીચે ભીનું કપડું મૂકો. બારી કે બાલ્કની પાસે રહો અને કંઈક ચમકતું હલાવો.', collapse: 'તૂટેલી ઇમારતમાં ન જાઓ અને તિરાડવાળી દીવાલોથી દૂર રહો. કાટમાળમાં ફસાયેલા લોકો સાથે વાત કરતા રહો.', flood: 'સૌથી ઉપરના માળે કે છત પર જાઓ. વહેતા પાણીમાં ચાલવાનો કે ગાડી ચલાવવાનો પ્રયત્ન ન કરો.', accident: 'ગરદન કે પીઠમાં ઈજાવાળી વ્યક્તિને ન હલાવો. લોહી વહેતું હોય તો ચોખ્ખા કપડાથી દબાવી રાખો.', medical: 'તેમની સાથે રહો અને તેમને શાંત રાખો. શ્વાસ લેવામાં તકલીફ હોય તો બેસાડી રાખો.' },
    ta: { fire: 'வழி இருந்தால் வெளியே வாருங்கள், லிஃப்டைப் பயன்படுத்த வேண்டாம். புகையில் குனிந்து இருங்கள்.', trapped: 'கதவை மூடி வைத்து கீழே ஈரத் துணியை வையுங்கள். ஜன்னல் அல்லது பால்கனி அருகே இருந்து பளபளப்பான ஒன்றை அசையுங்கள்.', collapse: 'இடிந்த கட்டிடத்திற்குள் செல்லாதீர்கள், விரிசல் உள்ள சுவர்களிலிருந்து விலகி இருங்கள்.', flood: 'மிக உயரமான தளத்திற்கோ கூரைக்கோ செல்லுங்கள். ஓடும் நீரில் நடக்கவோ வண்டி ஓட்டவோ வேண்டாம்.', accident: 'கழுத்து அல்லது முதுகில் அடிபட்டவரை நகர்த்தாதீர்கள். இரத்தம் வந்தால் சுத்தமான துணியால் அழுத்திப் பிடியுங்கள்.', medical: 'அவருடன் இருந்து அமைதியாக வையுங்கள். மூச்சு விட சிரமம் என்றால் உட்கார வையுங்கள்.' },
    bn: { fire: 'রাস্তা খোলা থাকলে বেরিয়ে আসুন, লিফট ব্যবহার করবেন না। ধোঁয়ায় নিচু হয়ে থাকুন।', trapped: 'দরজা বন্ধ রেখে নিচে ভেজা কাপড় দিন। জানালা বা বারান্দার কাছে থাকুন আর উজ্জ্বল কিছু নাড়ান।', collapse: 'ভাঙা বাড়িতে ঢুকবেন না, ফাটল ধরা দেওয়াল থেকে দূরে থাকুন।', flood: 'সবচেয়ে উঁচু তলায় বা ছাদে যান। স্রোতের জলে হাঁটবেন না বা গাড়ি চালাবেন না।', accident: 'ঘাড়ে বা পিঠে চোট পাওয়া কাউকে নাড়াবেন না। রক্ত পড়লে পরিষ্কার কাপড় দিয়ে চেপে ধরুন।', medical: 'ওনার সঙ্গে থাকুন আর শান্ত রাখুন। শ্বাসকষ্ট হলে বসিয়ে রাখুন।' },
    te: { fire: 'దారి ఉంటే బయటకు రండి, లిఫ్ట్ వాడకండి. పొగలో కిందకు వంగి ఉండండి.', trapped: 'తలుపు మూసి కింద తడి గుడ్డ పెట్టండి. కిటికీ లేదా బాల్కనీ దగ్గర ఉండి మెరిసే వస్తువు ఊపండి.', collapse: 'కూలిన భవనంలోకి వెళ్లకండి, పగుళ్లు ఉన్న గోడలకు దూరంగా ఉండండి.', flood: 'అన్నిటికన్నా పై అంతస్తుకు లేదా డాబా పైకి వెళ్లండి. ప్రవహించే నీటిలో నడవకండి, వాహనం నడపకండి.', accident: 'మెడ లేదా వీపుకు గాయమైన వారిని కదిలించకండి. రక్తం కారుతుంటే శుభ్రమైన గుడ్డతో గట్టిగా నొక్కి పట్టండి.', medical: 'వారి దగ్గరే ఉండి ప్రశాంతంగా ఉంచండి. ఊపిరి ఆడకపోతే కూర్చోబెట్టండి.' },
  };
  const R = {
    hi: {
      head: 'RescueSync नियंत्रण कक्ष: ',
      askWhere: 'आपका संदेश मिल गया है। आप ठीक-ठीक कहाँ हैं? पास की सड़क, इमारत या कोई पहचान की जगह बताइए।',
      askWhat: 'आपकी जगह मिल गई है। वहाँ क्या हो रहा है, और आपके साथ कितने लोग हैं?',
      logged: (what, where) => `हमने दर्ज कर लिया है: ${what}${where ? ', ' + where : ''}। मदद भेजी जा रही है।`,
      merged: 'हमें इसकी जानकारी है और मदद भेजी जा रही है। आपकी बात जोड़ दी गई है।',
      askCount: ' आपके साथ कितने लोग हैं?',
      check: 'अगर जगह या घटना गलत समझी गई है, तो सही जानकारी लिखकर भेजें।',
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
      check: 'જો જગ્યા કે ઘટના ખોટી સમજાઈ હોય, તો સાચી માહિતી લખીને મોકલો.',
      updated: 'સમજાયું, ટીમને જણાવી દીધું છે. સુરક્ષિત હો તો ત્યાં જ રહો.',
      onTheWay: (team, eta) => `${team} રસ્તામાં છે, લગભગ ${eta} મિનિટમાં પહોંચશે.`,
      dispatched: (team, eta) => `અપડેટ: ${team} તમારી તરફ નીકળી ગઈ છે, લગભગ ${eta} મિનિટમાં પહોંચશે.`,
      arrived: team => `${team} ઘટનાસ્થળે પહોંચી ગઈ છે. ટીમની સૂચનાઓનું પાલન કરો.`,
      confirm: 'અમારી ટીમ મુજબ તમે જણાવેલી કટોકટી હવે પૂરી થઈ ગઈ છે. શું તમે અને તમારી સાથેના બધા સુરક્ષિત છો? હા અથવા ના લખીને જવાબ આપો.',
      thanks: 'આભાર. ધ્યાન રાખજો.',
      reopened: 'માફ કરશો. તમારો કેસ ફરી ખોલવામાં આવ્યો છે અને ટીમ પાછી મોકલાઈ રહી છે. સુરક્ષિત જગ્યાએ રહો.',
      safe: 'હા, અમે બધા સુરક્ષિત છીએ. આભાર',
    },
    ta: {
      head: 'RescueSync கட்டுப்பாட்டு அறை: ',
      askWhere: 'உங்கள் செய்தி கிடைத்தது. நீங்கள் சரியாக எங்கே இருக்கிறீர்கள்? அருகில் உள்ள சாலை, கட்டிடம் அல்லது அடையாளம் சொல்லுங்கள்.',
      askWhat: 'உங்கள் இடம் கிடைத்தது. அங்கே என்ன நடக்கிறது, உங்களுடன் எத்தனை பேர் உள்ளனர்?',
      logged: (what, where) => `பதிவு செய்தோம்: ${what}${where ? ', ' + where : ''}. உதவி அனுப்பப்படுகிறது.`,
      merged: 'இது எங்களுக்குத் தெரியும், உதவி அனுப்பப்படுகிறது. உங்கள் தகவல் சேர்க்கப்பட்டது.',
      askCount: ' உங்களுடன் எத்தனை பேர் உள்ளனர்?',
      check: 'இடமோ நடந்ததோ தவறாகப் புரிந்திருந்தால், சரியான தகவலை அனுப்புங்கள்.',
      updated: 'புரிந்தது, குழுவிடம் சொல்லிவிட்டோம். பாதுகாப்பாக இருந்தால் அங்கேயே இருங்கள்.',
      onTheWay: (team, eta) => `${team} வழியில் உள்ளது, சுமார் ${eta} நிமிடத்தில் வரும்.`,
      dispatched: (team, eta) => `புதிய தகவல்: ${team} உங்களை நோக்கி புறப்பட்டது, சுமார் ${eta} நிமிடத்தில் வரும்.`,
      arrived: team => `${team} இடத்திற்கு வந்துவிட்டது. குழுவின் அறிவுரைகளைப் பின்பற்றுங்கள்.`,
      confirm: 'எங்கள் குழுவின்படி நீங்கள் சொன்ன அவசரநிலை முடிந்துவிட்டது. நீங்களும் உங்களுடன் இருப்பவர்களும் பாதுகாப்பாக இருக்கிறீர்களா? ஆம் அல்லது இல்லை என்று பதில் அனுப்புங்கள்.',
      thanks: 'நன்றி. கவனமாக இருங்கள்.',
      reopened: 'மன்னிக்கவும். உங்கள் புகார் மீண்டும் திறக்கப்பட்டது, குழு திரும்ப அனுப்பப்படுகிறது. பாதுகாப்பான இடத்தில் இருங்கள்.',
      safe: 'ஆம், நாங்கள் அனைவரும் பாதுகாப்பாக இருக்கிறோம். நன்றி',
    },
    bn: {
      head: 'RescueSync নিয়ন্ত্রণ কক্ষ: ',
      askWhere: 'আপনার বার্তা পেয়েছি। আপনি ঠিক কোথায় আছেন? কাছের রাস্তা, বাড়ি বা চেনা কোনো জায়গার নাম বলুন।',
      askWhat: 'আপনার জায়গা পেয়েছি। সেখানে কী হচ্ছে, আর আপনার সঙ্গে কতজন আছেন?',
      logged: (what, where) => `আমরা নথিভুক্ত করেছি: ${what}${where ? ', ' + where : ''}। সাহায্য পাঠানো হচ্ছে।`,
      merged: 'আমরা এটা জানি এবং সাহায্য পাঠানো হচ্ছে। আপনার তথ্য যোগ করা হয়েছে।',
      askCount: ' আপনার সঙ্গে কতজন আছেন?',
      check: 'জায়গা বা ঘটনা ভুল বোঝা হলে, সঠিক তথ্য লিখে পাঠান।',
      updated: 'বুঝেছি, দলকে জানিয়ে দিয়েছি। নিরাপদ থাকলে সেখানেই থাকুন।',
      onTheWay: (team, eta) => `${team} পথে আছে, প্রায় ${eta} মিনিটে পৌঁছাবে।`,
      dispatched: (team, eta) => `খবর: ${team} আপনার দিকে রওনা হয়েছে, প্রায় ${eta} মিনিটে পৌঁছাবে।`,
      arrived: team => `${team} ঘটনাস্থলে পৌঁছে গেছে। দলের নির্দেশ মেনে চলুন।`,
      confirm: 'আমাদের দল জানিয়েছে আপনার জানানো জরুরি অবস্থা শেষ হয়েছে। আপনি আর আপনার সঙ্গের সবাই কি নিরাপদ? হ্যাঁ বা না লিখে উত্তর দিন।',
      thanks: 'ধন্যবাদ। সাবধানে থাকবেন।',
      reopened: 'দুঃখিত। আপনার ঘটনাটি আবার খোলা হয়েছে এবং দল ফেরত পাঠানো হচ্ছে। নিরাপদ জায়গায় থাকুন।',
      safe: 'হ্যাঁ, আমরা সবাই নিরাপদ। ধন্যবাদ',
    },
    te: {
      head: 'RescueSync నియంత్రణ కేంద్రం: ',
      askWhere: 'మీ సందేశం అందింది. మీరు సరిగ్గా ఎక్కడ ఉన్నారు? దగ్గరి రోడ్డు, భవనం లేదా గుర్తు చెప్పండి.',
      askWhat: 'మీ స్థలం తెలిసింది. అక్కడ ఏం జరుగుతోంది, మీతో ఎంత మంది ఉన్నారు?',
      logged: (what, where) => `నమోదు చేశాం: ${what}${where ? ', ' + where : ''}. సహాయం పంపుతున్నాం.`,
      merged: 'ఇది మాకు తెలుసు, సహాయం పంపుతున్నాం. మీ సమాచారం జోడించాం.',
      askCount: ' మీతో ఎంత మంది ఉన్నారు?',
      check: 'స్థలం లేదా జరిగింది తప్పుగా అర్థమైతే, సరైన వివరాలు రాసి పంపండి.',
      updated: 'అర్థమైంది, బృందానికి చెప్పాం. సురక్షితంగా ఉంటే అక్కడే ఉండండి.',
      onTheWay: (team, eta) => `${team} దారిలో ఉంది, సుమారు ${eta} నిమిషాల్లో చేరుకుంటుంది.`,
      dispatched: (team, eta) => `తాజా సమాచారం: ${team} మీ వైపు బయలుదేరింది, సుమారు ${eta} నిమిషాల్లో చేరుకుంటుంది.`,
      arrived: team => `${team} సంఘటన స్థలానికి చేరుకుంది. బృందం సూచనలు పాటించండి.`,
      confirm: 'మా బృందం ప్రకారం మీరు చెప్పిన అత్యవసర పరిస్థితి ముగిసింది. మీరు, మీతో ఉన్నవారు అందరూ సురక్షితంగా ఉన్నారా? అవును లేదా లేదు అని జవాబు ఇవ్వండి.',
      thanks: 'ధన్యవాదాలు. జాగ్రత్తగా ఉండండి.',
      reopened: 'క్షమించండి. మీ కేసు మళ్లీ తెరిచాం, బృందాన్ని తిరిగి పంపుతున్నాం. సురక్షిత ప్రదేశంలో ఉండండి.',
      safe: 'అవును, మేమంతా సురక్షితంగా ఉన్నాం. ధన్యవాదాలు',
    },
    mr: {
      head: 'RescueSync नियंत्रण कक्ष: ',
      askWhere: 'तुमचा संदेश मिळाला. तुम्ही नेमके कुठे आहात? जवळचा रस्ता, इमारत किंवा ओळखीची खूण सांगा.',
      askWhat: 'तुमचे ठिकाण मिळाले. तिथे काय घडत आहे, आणि तुमच्यासोबत किती लोक आहेत?',
      logged: (what, where) => `आम्ही नोंद केली आहे: ${what}${where ? ', ' + where : ''}. मदत पाठवली जात आहे.`,
      merged: 'याची माहिती आम्हाला आहे आणि मदत पाठवली जात आहे. तुमची माहिती जोडली आहे.',
      askCount: ' तुमच्यासोबत किती लोक आहेत?',
      check: 'ठिकाण किंवा घटना चुकीची समजली असल्यास, योग्य माहिती लिहून पाठवा.',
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
  // Tamil, Bengali and Telugu yes / no, in their own scripts
  const YES_X = { ta: /^\s*(ஆம்|ஆமாம்|சரி)|பாதுகாப்பாக|நன்றி/, bn: /^\s*(হ্যাঁ|হাঁ|ঠিক)|নিরাপদ|ধন্যবাদ/, te: /^\s*(అవును|సరే)|సురక్షితం|ధన్యవాదాలు/ };
  const NO_X = { ta: /இல்லை|இன்னும்|உதவி|மீண்டும்/, bn: /^\s*না(\s|$|[,.!।])|এখনও|এখনো|সাহায্য|আবার/, te: /లేదు|ఇంకా|సహాయం|మళ్లీ/ };
  const YES = { test: t => { const l = lang(t); return YES_X[l] ? YES_X[l].test(t) : GU.test(t) ? YES_GU.test(toDev(t)) : YES_.test(t); } };
  const NO = { test: t => { const l = lang(t); return NO_X[l] ? NO_X[l].test(t) : GU.test(t) ? NO_GU.test(toDev(t)) : NO_.test(t); } };

  return { DEV, GU, BN, TA, TE, toDev, lang, normalize, roman, skel, TYPE, TIP, R, YES, NO };
});
