// RescueSync: the page in English, हिन्दी or मराठी. Key labels only (menus, headings, buttons, the two
// questions, the four checks, the responder phone); long explanations stay in English. A text node whose whole
// text is a key below is swapped, and swapped back when English is chosen. Choice kept in localStorage.
(function () {
  const T = {
    // pages and menus
    'Home': ['होम', 'मुख्यपृष्ठ'], 'Command centre': ['कमांड सेंटर', 'नियंत्रण कक्ष'], '3D Simulation': ['3D सिमुलेशन', '3D सिम्युलेशन'],
    'World': ['दुनिया', 'जग'], 'Texts': ['संदेश', 'संदेश'], 'Incidents': ['घटनाएँ', 'घटना'], 'Teams': ['टीमें', 'पथके'],
    'Scenarios': ['परिदृश्य', 'प्रसंग'], 'Activity': ['गतिविधि', 'घडामोडी'], 'How it works': ['यह कैसे काम करता है', 'हे कसे चालते'],
    'Race': ['रेस', 'शर्यत'], 'Results': ['नतीजे', 'निकाल'], 'Downloads': ['डाउनलोड', 'डाउनलोड'], 'About': ['परिचय', 'माहिती'],
    'Responder screen': ['बचावकर्मी स्क्रीन', 'बचाव पथक स्क्रीन'], 'Tour': ['टूर', 'फेरफटका'],
    'Project overview and live summary': ['परियोजना और लाइव सारांश', 'प्रकल्प आणि थेट सारांश'],
    'Live map and what to do next': ['लाइव नक्शा और आगे क्या करें', 'थेट नकाशा आणि पुढे काय करायचे'],
    'Live earthquakes, disaster alerts and weather': ['लाइव भूकंप, आपदा चेतावनी और मौसम', 'थेट भूकंप, आपत्ती इशारे आणि हवामान'],
    'Messages from the public, read automatically': ['जनता के संदेश, अपने आप पढ़े गए', 'लोकांचे संदेश, आपोआप वाचलेले'],
    'Every emergency, and report a new one': ['हर आपात स्थिति, और नई रिपोर्ट करें', 'प्रत्येक आपत्कालीन घटना, आणि नवी नोंदवा'],
    'Rescue teams, ambulances and beds': ['बचाव दल, एम्बुलेंस और बेड', 'बचाव पथके, रुग्णवाहिका आणि खाटा'],
    'Fire, earthquake and flood in 9 real cities': ['9 असली शहरों में आग, भूकंप और बाढ़', '9 खऱ्या शहरांत आग, भूकंप आणि पूर'],
    'Pick a city, tap a spot, watch the rescue step by step': ['शहर चुनें, जगह छुएँ, बचाव क़दम-दर-क़दम देखें', 'शहर निवडा, जागा निवडा, बचाव टप्प्याटप्प्याने पाहा'],
    'Mock drill': ['मॉक ड्रिल', 'मॉक ड्रिल'],

    // home
    "Send help where it's needed first.": ['मदद वहाँ भेजें जहाँ सबसे पहले ज़रूरत है।', 'मदत आधी तिथे पाठवा जिथे सर्वात जास्त गरज आहे.'],
    'Open the command centre': ['कमांड सेंटर खोलें', 'नियंत्रण कक्ष उघडा'], 'Take the 1-minute tour': ['1 मिनट का टूर लें', '1 मिनिटाचा फेरफटका'],
    'Fires, earthquakes, floods, collapses and accidents': ['आग, भूकंप, बाढ़, इमारत गिरना और दुर्घटनाएँ', 'आग, भूकंप, पूर, इमारत कोसळणे आणि अपघात'],
    'Texts from the public, read automatically': ['जनता के संदेश, अपने आप पढ़े गए', 'लोकांचे संदेश, आपोआप वाचलेले'],
    'Routes on real roads, teams tracked by GPS': ['असली सड़कों पर रास्ते, GPS से टीमों पर नज़र', 'खऱ्या रस्त्यांवर मार्ग, GPS ने पथकांचा माग'],
    'Every score explained, factor by factor': ['हर स्कोर का कारण, एक-एक करके', 'प्रत्येक गुणाचे कारण, एकेक करून'],
    'The two questions every control room must answer': ['दो सवाल जिनका जवाब हर कंट्रोल रूम को देना होता है', 'दोन प्रश्न ज्यांचे उत्तर प्रत्येक नियंत्रण कक्षाला द्यावे लागते'],
    'How do we find out about an emergency?': ['हमें आपात स्थिति का पता कैसे चलता है?', 'आपत्कालीन घटनेची माहिती आम्हाला कशी मिळते?'],
    "How do we know it's over?": ['हमें कैसे पता चलता है कि काम पूरा हो गया?', 'काम पूर्ण झाले हे आम्हाला कसे कळते?'],
    'One emergency, a hundred messages': ['एक आपात स्थिति, सौ संदेश', 'एक घटना, शंभर संदेश'],
    'How RescueSync decides, in four steps': ['RescueSync चार कदमों में कैसे तय करता है', 'RescueSync चार टप्प्यांत कसे ठरवते'],
    'Right now in the simulation': ['अभी सिमुलेशन में', 'आत्ता सिम्युलेशनमध्ये'],

    // the four checks and the channels
    'Team reaches the scene': ['टीम मौके पर पहुँची', 'पथक घटनास्थळी पोहोचले'],
    'Crew says: job done': ['टीम ने कहा: काम पूरा', 'पथक म्हणते: काम पूर्ण'],
    'Hospital confirms patients': ['अस्पताल ने मरीज़ों की पुष्टि की', 'रुग्णालयाने रुग्णांची खात्री केली'],
    'Reporter says "I\'m safe"': ['सूचना देने वाले ने कहा "मैं सुरक्षित हूँ"', 'कळवणारी व्यक्ती म्हणते "मी सुरक्षित आहे"'],
    'Phone calls (112)': ['फ़ोन कॉल (112)', 'फोन कॉल (112)'], 'Text and WhatsApp': ['SMS और WhatsApp', 'SMS आणि WhatsApp'],
    'Alarms and sensors': ['अलार्म और सेंसर', 'अलार्म आणि सेन्सर'], 'Official alerts (USGS, GDACS, IMD)': ['सरकारी चेतावनी (USGS, GDACS, IMD)', 'अधिकृत इशारे (USGS, GDACS, IMD)'],
    'Social media': ['सोशल मीडिया', 'सोशल मीडिया'], 'Field teams and police': ['फ़ील्ड टीमें और पुलिस', 'क्षेत्रीय पथके आणि पोलीस'],
    'Calls': ['कॉल', 'कॉल'], 'Alarms': ['अलार्म', 'अलार्म'], 'Alerts': ['चेतावनी', 'इशारे'], 'Social': ['सोशल', 'सोशल'], 'Field': ['फ़ील्ड', 'क्षेत्र'],


    'Calls to 112': ['112 पर कॉल', '112 वर कॉल'], 'Field teams': ['फ़ील्ड टीमें', 'क्षेत्रीय पथके'], 'Official alerts': ['सरकारी चेतावनी', 'अधिकृत इशारे'],
    'Live operations': ['लाइव संचालन', 'थेट कामकाज'], 'Explore': ['देखें', 'पाहा'], 'Project': ['परियोजना', 'प्रकल्प'], 'Closed': ['बंद', 'बंद'],
    'GPS shows the vehicle there, or the crew taps Arrived': ['GPS गाड़ी को वहाँ दिखाता है, या टीम "पहुँच गए" दबाती है', 'GPS गाडी तिथे दाखवते, किंवा पथक "पोहोचलो" दाबते'],
    "Danger over and everyone out, tapped on the crew's phone": ['खतरा खत्म और सब बाहर, टीम के फ़ोन पर दबाया गया', 'धोका संपला आणि सर्व बाहर, पथकाच्या फोनवर दाबले'],
    'Every injured person handed over and counted': ['हर घायल व्यक्ति सौंपा और गिना गया', 'प्रत्येक जखमी व्यक्ती सोपवली आणि मोजली'],
    'A reply to our text, or the control room calls back': ['हमारे SMS का जवाब, या कंट्रोल रूम वापस कॉल करता है', 'आमच्या SMS ला उत्तर, किंवा नियंत्रण कक्ष परत फोन करतो'],
    'From every channel people already use. Each report is read automatically, placed on the map, and joined with other reports of the same emergency, so ten calls about one fire become one incident.': ['हर उस माध्यम से जो लोग पहले से इस्तेमाल करते हैं। हर रिपोर्ट अपने आप पढ़ी जाती है, नक्शे पर लगती है, और उसी घटना की दूसरी रिपोर्टों से जुड़ जाती है, इसलिए एक आग के दस कॉल एक ही घटना बनते हैं।', 'लोक आधीच वापरत असलेल्या प्रत्येक माध्यमातून. प्रत्येक माहिती आपोआप वाचली जाते, नकाशावर दिसते, आणि त्याच घटनेच्या इतर माहितीशी जोडली जाते, म्हणून एका आगीचे दहा कॉल एकच घटना बनतात.'],
    'A team saying "done" is not enough. An incident closes only when four separate checks agree, each one recorded with its time.': ['टीम का "हो गया" कहना काफ़ी नहीं। घटना तभी बंद होती है जब चार अलग जाँचें सहमत हों, हर एक समय के साथ दर्ज।', 'पथकाने "झाले" म्हणणे पुरेसे नाही. चार वेगळ्या तपासण्या जुळल्या तरच घटना बंद होते, प्रत्येक वेळेसह नोंदवलेली.'],


    'Ready for a real control room': ['असली कंट्रोल रूम के लिए तैयार', 'खऱ्या नियंत्रण कक्षासाठी तयार'], 'Comes in': ['आता है', 'येते'], 'Goes out': ['जाता है', 'जाते'],
    'Voice calls': ['वॉइस कॉल', 'व्हॉइस कॉल'], 'SMS and WhatsApp': ['SMS और WhatsApp', 'SMS आणि WhatsApp'], 'Crew phones': ['टीम के फ़ोन', 'पथकाचे फोन'],
    'Dispatch to crews': ['टीमों को भेजना', 'पथकांना पाठवणे'], 'Public alerts': ['जनता को चेतावनी', 'लोकांना इशारे'], 'GIS map data': ['GIS नक्शा डेटा', 'GIS नकाशा माहिती'],
    'real cities': ['असली शहर', 'खरी शहरे'], 'countries': ['देश', 'देश'], 'languages': ['भाषाएँ', 'भाषा'], 'roles': ['भूमिकाएँ', 'भूमिका'], 'container': ['कंटेनर', 'कंटेनर'],

    // command centre
    'Send help here next': ['अगली मदद यहाँ भेजें', 'पुढील मदत इथे पाठवा'], 'Approve all': ['सब मंज़ूर करें', 'सर्व मंजूर करा'],
    'Texts from the public': ['जनता के संदेश', 'लोकांचे संदेश'], 'Open messages': ['संदेश खोलें', 'संदेश उघडा'],
    'Radio': ['रेडियो', 'रेडिओ'], 'What the crews are saying': ['टीमें क्या कह रही हैं', 'पथके काय सांगत आहेत'],
    'Critical': ['गंभीर', 'गंभीर'], 'Serious': ['ज़्यादा', 'जास्त'], 'Lower': ['कम', 'कमी'],
    'Fire': ['आग', 'आग'], 'Rescue': ['बचाव', 'बचाव'], 'Medical': ['चिकित्सा', 'वैद्यकीय'], 'Boat': ['नाव', 'बोट'],
    'Road closed': ['सड़क बंद', 'रस्ता बंद'], 'Hospital beds': ['अस्पताल के बेड', 'रुग्णालयातील खाटा'],
    'Report an emergency': ['आपात स्थिति की रिपोर्ट करें', 'आपत्कालीन घटना नोंदवा'],
    'Latest alerts': ['ताज़ा चेतावनियाँ', 'ताजे इशारे'], 'Weather watch for our cities': ['हमारे शहरों का मौसम', 'आपल्या शहरांचे हवामान'],
    'The world right now': ['दुनिया इस समय', 'जग या क्षणी'], 'Real cities, real streets': ['असली शहर, असली सड़कें', 'खरी शहरे, खरे रस्ते'],
    'Practice town': ['अभ्यास शहर', 'सराव शहर'], 'Teams and resources': ['टीमें और संसाधन', 'पथके आणि साधने'],
    'Try it yourself': ['खुद आज़माएँ', 'स्वतः वापरून पाहा'],


    'People at risk': ['खतरे में लोग', 'धोक्यातील लोक'], 'Injured waiting': ['इंतज़ार में घायल', 'प्रतीक्षेतील जखमी'], 'Rescued': ['बचाए गए', 'वाचवले'],
    'Treated': ['इलाज हुआ', 'उपचार झाले'], 'Teams available': ['खाली टीमें', 'मोकळी पथके'], 'Avg. response': ['औसत पहुँच समय', 'सरासरी पोहोच वेळ'],
    'How we heard:': ['हमें कैसे पता चला:', 'आम्हाला कसे कळले:'], "How we know it's over:": ['कैसे पता कि काम पूरा:', 'काम पूर्ण झाले हे कसे कळते:'],
    'Reached': ['पहुँचे', 'पोहोचले'], 'Job done': ['काम पूरा', 'काम पूर्ण'], 'Hospital OK': ['अस्पताल ठीक', 'रुग्णालय ठीक'], 'Reporter safe': ['सूचक सुरक्षित', 'कळवणारा सुरक्षित'],
    'Next actions': ['अगले कदम', 'पुढील कृती'], 'Approve': ['मंज़ूर', 'मंजूर'], 'Routes': ['रास्ते', 'मार्ग'], 'GPS trails': ['GPS रास्ते', 'GPS माग'], 'Hazards': ['खतरे', 'धोके'],
    'Pause': ['रोकें', 'थांबवा'], 'Restart': ['फिर से शुरू', 'पुन्हा सुरू'], 'Auto-dispatch': ['अपने आप भेजें', 'आपोआप पाठवा'], 'Read': ['पढ़ें', 'वाचा'], 'Dismiss': ['हटाएँ', 'काढा'],
    'Only when all four agree. If the reporter says they still need help, the case reopens and a team goes back.': ['तभी जब चारों सहमत हों। अगर सूचक कहे कि अभी भी मदद चाहिए, तो मामला फिर खुलता है और टीम वापस जाती है।', 'चारही जुळल्या तरच. कळवणाऱ्याने अजून मदत हवी म्हटले, तर प्रकरण पुन्हा उघडते आणि पथक परत जाते.'],


    'Hospital desk': ['अस्पताल डेस्क', 'रुग्णालय कक्ष'], 'Your hospital': ['आपका अस्पताल', 'तुमचे रुग्णालय'], 'Free beds': ['खाली बेड', 'मोकळ्या खाटा'],
    'Patients coming to you': ['आपके पास आ रहे मरीज़', 'तुमच्याकडे येणारे रुग्ण'], 'Received': ['मिल गए', 'मिळाले'], 'Save': ['सेव करें', 'जतन करा'],
    'Open hospital desk': ['अस्पताल डेस्क खोलें', 'रुग्णालय कक्ष उघडा'], 'Sign in to RescueSync': ['RescueSync में साइन इन करें', 'RescueSync मध्ये साइन इन करा'], 'Sign in': ['साइन इन', 'साइन इन'],

    // responder phone
    'RescueSync responder': ['RescueSync बचावकर्मी', 'RescueSync बचाव पथक'], 'Your team': ['आपकी टीम', 'तुमचे पथक'],
    'Arrived on scene': ['मौके पर पहुँच गए', 'घटनास्थळी पोहोचलो'],
    'Job done: danger over, everyone out': ['काम पूरा: खतरा खत्म, सब बाहर', 'काम पूर्ण: धोका संपला, सर्व बाहर'],
    "We're available (leave this job)": ['हम खाली हैं (यह काम छोड़ें)', 'आम्ही मोकळे आहोत (हे काम सोडा)'],
    'Update from the scene': ['मौके से अपडेट', 'घटनास्थळावरून माहिती'], 'Send update': ['अपडेट भेजें', 'माहिती पाठवा'],
    'Location sharing': ['लोकेशन शेयरिंग', 'स्थान शेअरिंग'], 'Share my location': ['मेरी लोकेशन भेजें', 'माझे स्थान पाठवा'],
    'Stop sharing': ['शेयर करना बंद करें', 'शेअर करणे थांबवा'], 'At risk': ['खतरे में', 'धोक्यात'], 'Injured': ['घायल', 'जखमी'],
    'On site': ['मौके पर', 'घटनास्थळी'], 'Update sent.': ['अपडेट भेजा गया।', 'माहिती पाठवली.'],
  };
  const LANGS = { en: 'English', hi: 'हिन्दी', mr: 'मराठी' }, IX = { hi: 0, mr: 1 };
  const orig = new WeakMap();   // text node -> its English text
  let cur = 'en';
  try { cur = localStorage.getItem('rs-lang') || 'en'; } catch (e) {}
  if (!LANGS[cur]) cur = 'en';

  function swap(n) {
    const en = orig.has(n) ? orig.get(n) : n.nodeValue, key = en.trim(), tr = T[key];
    if (!tr) return;
    if (!orig.has(n)) orig.set(n, en);
    const want = cur === 'en' ? en : en.replace(key, tr[IX[cur]]);
    if (n.nodeValue !== want) n.nodeValue = want;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return swap(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) ? 2 : 1 });
    for (let n; (n = w.nextNode());) swap(n);
  }
  function set(l) {
    cur = LANGS[l] ? l : 'en';
    try { localStorage.setItem('rs-lang', cur); } catch (e) {}
    document.documentElement.lang = cur;
    document.querySelectorAll('select.langsel').forEach(s => { s.value = cur; });
    walk(document.body);
  }
  function picker() {
    const s = document.createElement('select');
    s.className = 'langsel'; s.title = 'Language / भाषा'; s.setAttribute('aria-label', 'Language');
    s.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    s.value = cur; s.onchange = () => set(s.value);
    return s;
  }
  function start() {
    const big = document.getElementById('bigBtn'), mode = document.getElementById('mode');
    if (!document.querySelector('select.langsel')) { const slot = document.getElementById('langSlot'); if (slot) slot.append(picker()); else if (big) big.parentNode.insertBefore(picker(), big); else if (mode) mode.after(picker()); }
    const dr = document.getElementById('drawer'); if (dr && !dr.querySelector('select.langsel')) { const l = document.createElement('label'); l.className = 'drawer-lang'; l.textContent = 'Language / भाषा '; l.append(picker()); dr.insertBefore(l, dr.children[1] || null); }
    let busy = false;
    new MutationObserver(ms => {
      if (busy || cur === 'en') return;
      busy = true;
      for (const m of ms) { if (m.type === 'characterData') swap(m.target); else m.addedNodes.forEach(walk); }
      busy = false;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    set(cur);
  }
  self.RSI18n = { set, get: () => cur, T };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
