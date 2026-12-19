import { tri, type Lang } from "@/shared/bridge/shared";

// Static shell for the interactive scene. Search, GPS and URL parameters are handled separately.
export function campusMarkup(lang: Lang) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  return `
  <canvas id="map" tabindex="0" aria-label="${t("Campus map. Use arrows to pan, Shift and arrows to rotate or tilt, plus or minus to zoom, and Home to reset.", "క్యాంపస్ మ్యాప్. బాణాలతో కదలండి, Shift తో తిప్పండి, + / − తో జూమ్ చేయండి, Home తో రీసెట్ చేయండి.", "कैंपस नक्शा। तीरों से खिसकाएँ, Shift के साथ घुमाएँ, + / − से ज़ूम करें और Home से रीसेट करें।")}"></canvas>
  <div id="loading" role="status"><img src="/assets/logos/cropped-logo.png" width="56" alt="">${t("Loading BVCITS campus…", "BVCITS క్యాంపస్ లోడ్ అవుతోంది…", "BVCITS कैंपस लोड हो रहा है…")}</div>
  <svg id="line" aria-hidden="true">
    <polyline stroke="#fff" stroke-width="10"/>
    <polyline stroke="#2665ee" stroke-width="6"/>
    <circle id="startDot" r="7" stroke="white" stroke-width="3" fill="#2465ec"/>
    <circle id="endDot" r="7" stroke="white" stroke-width="3" fill="#0b0b0c"/>
  </svg>
  <div id="markers" aria-label="${t("Map destinations", "మ్యాప్ గమ్యస్థానాలు", "नक्शे के गंतव्य")}"></div>
  <span id="you" hidden aria-label="${t("Your reported location", "మీ ప్రస్తుత స్థానం", "आपका बताया गया स्थान")}"></span>
  <header>
    <div id="identity">
      <button id="back-map" class="square" title="${t("Back", "వెనక్కి", "पीछे")}" aria-label="${t("Back to BVCITS", "BVCITS కు తిరిగి వెళ్ళండి", "BVCITS पर वापस जाएँ")}"><i data-icon="ArrowLeft"></i></button>
      <button id="brand" title="${t("Campus overview", "క్యాంపస్ అవలోకనం", "कैंपस का अवलोकन")}" aria-label="${t("BVCITS campus overview", "BVCITS క్యాంపస్ అవలోకనం", "BVCITS कैंपस अवलोकन")}">
      <img src="/assets/logos/cropped-logo.png" alt="" width="42" height="42">
      <span><strong>BVCITS</strong><small>${t("Campus Map", "క్యాంపస్ మ్యాప్", "कैंपस नक्शा")}</small></span>
      </button>
    </div>
    <div id="searchbox">
      <div class="input-wrap">
        <i data-icon="Search"></i>
        <input type="text" id="query" autocomplete="off" spellcheck="false" placeholder="${t("Search campus, e.g. CSE or canteen", "CSE లేదా క్యాంటీన్ కోసం వెతకండి", "कैंपस में खोजें, जैसे CSE या कैंटीन")}" role="combobox" aria-label="${t("Search campus", "క్యాంపస్‌లో శోధించండి", "कैंपस में खोजें")}" aria-controls="matches" aria-autocomplete="list" aria-expanded="false">
        <kbd>/</kbd>
        <button id="clear" class="square" aria-label="${t("Clear search", "శోధనను క్లియర్ చేయండి", "खोज मिटाएँ")}" hidden><i data-icon="X"></i></button>
      </div>
      <div id="results" class="surface" hidden>
        <div class="eyebrow" id="resultheading">${t("Campus places", "క్యాంపస్ ప్రదేశాలు", "कैंपस के स्थान")}</div>
        <div id="matches" role="listbox" aria-label="${t("Search results", "శోధన ఫలితాలు", "खोज परिणाम")}"></div>
      </div>
    </div>
    <div id="actions">
      <button id="ask-map" title="${t("Ask the campus assistant", "క్యాంపస్ సహాయకుడిని అడగండి", "कैंपस सहायक से पूछें")}" aria-label="${t("Ask the campus assistant", "క్యాంపస్ సహాయకుడిని అడగండి", "कैंपस सहायक से पूछें")}"><i data-icon="Mic"></i><span>${t("Ask AI", "AIని అడగండి", "AI से पूछें")}</span></button>
      <button id="locate" class="primary" title="${t("Use my location", "నా స్థానాన్ని ఉపయోగించండి", "मेरी जगह का उपयोग करें")}" aria-label="${t("My location", "నా స్థానం", "मेरा स्थान")}"><i data-icon="LocateFixed"></i><span>${t("My location", "నా స్థానం", "मेरा स्थान")}</span></button>
      <button id="info" class="square" aria-label="${t("Map information", "మ్యాప్ సమాచారం", "नक्शे की जानकारी")}" title="${t("Map information", "మ్యాప్ సమాచారం", "नक्शे की जानकारी")}"><i data-icon="Info"></i></button>
    </div>
  </header>
  <nav id="filters" aria-label="${t("Filter places", "ప్రదేశాలను వడపోయండి", "स्थान फ़िल्टर करें")}"></nav>
  <section id="detail" class="surface" aria-label="${t("Walking directions", "నడక దిశలు", "पैदल चलने के निर्देश")}" hidden></section>
  <div id="controls">
    <button class="surface square" id="compass" title="${t("Align north", "ఉత్తరానికి అమర్చండి", "उत्तर की ओर करें")}" aria-label="${t("Align north", "ఉత్తరానికి అమర్చండి", "उत्तर की ओर करें")}">
      <svg width="38" height="38" viewBox="0 0 40 40"><g id="needle">
        <path d="M20 6 26 21 20 19 14 21Z" fill="#ee493f"/>
        <path d="M20 34 26 21 20 19 14 21Z" fill="#374346"/>
      </g></svg><span>N</span>
    </button>
    <button class="square surface" id="fit" aria-label="${t("Recenter map", "మ్యాప్‌ను మధ్యకు తీసుకురండి", "नक्शा केंद्रित करें")}" title="${t("Recenter map", "మ్యాప్‌ను మధ్యకు తీసుకురండి", "नक्शा केंद्रित करें")}"><i data-icon="Scan"></i></button>
    <button class="square surface" id="labels" aria-label="${t("Place labels", "ప్రదేశాల పేర్లు", "स्थानों के नाम")}" aria-pressed="true" title="${t("Toggle place labels", "ప్రదేశాల పేర్లు చూపించండి లేదా దాచండి", "स्थानों के नाम दिखाएँ या छिपाएँ")}"><i data-icon="Tags"></i></button>
    <div class="surface">
      <button class="square" aria-label="${t("Zoom in", "దగ్గరగా చూడండి", "ज़ूम इन")}" id="plus" title="${t("Zoom in", "దగ్గరగా చూడండి", "ज़ूम इन")}"><i data-icon="Plus"></i></button>
      <button class="square" aria-label="${t("Zoom out", "దూరంగా చూడండి", "ज़ूम आउट")}" id="minus" title="${t("Zoom out", "దూరంగా చూడండి", "ज़ूम आउट")}"><i data-icon="Minus"></i></button>
    </div>
  </div>
  <div id="bottom">
    <div id="mode" class="surface">
      <button id="three" aria-pressed="true"><i data-icon="Box"></i>3D</button>
      <button id="two" aria-pressed="false"><i data-icon="Map"></i>2D</button>
    </div>
    <div id="scale" aria-hidden="true"></div>
  </div>
  <div id="hints"><span><i data-icon="MousePointer2"></i>${t(" Drag to pan", " కదపడానికి లాగండి", " खिसकाने के लिए खींचें")}</span><span><i data-icon="Mouse"></i>${t(" Scroll to zoom", " జూమ్ కోసం స్క్రోల్ చేయండి", " ज़ूम के लिए स्क्रॉल करें")}</span><span id="rotateHint"><i data-icon="Rotate3d"></i>${t(" Right-drag to rotate", " తిప్పడానికి కుడి బటన్‌తో లాగండి", " घुमाने के लिए दाएँ बटन से खींचें")}</span></div>
  <button id="credit">${t("Estimated paths · BVCITS, Amalapuram", "అంచనా మార్గాలు · BVCITS, అమలాపురం", "अनुमानित रास्ते · BVCITS, अमलापुरम")}</button>
  <div id="toast" class="surface" role="status" hidden></div>
  <section id="player" class="surface" aria-label="${t("Walking preview", "నడక మార్గాన్ని చూడండి", "पैदल मार्ग का पूर्वावलोकन")}" hidden>
    <div class="row"><div><div class="eyebrow">${t("Walking preview", "నడక మార్గాన్ని చూడండి", "पैदल मार्ग का पूर्वावलोकन")}</div><strong id="walktitle"></strong></div><button id="exit" class="square" aria-label="${t("Exit preview", "ప్రివ్యూ నుండి నిష్క్రమించండి", "पूर्वावलोकन बंद करें")}"><i data-icon="X"></i></button></div>
    <div class="row"><button id="play" class="square primary" aria-label="${t("Play", "ప్లే చేయండి", "चलाएँ")}"></button><input id="seek" aria-label="${t("Distance along route", "మార్గంలో దూరం", "मार्ग पर दूरी")}" type="range" min="0" step=".05"><output id="progress" for="seek"></output></div>
    <div class="row"><button id="left" class="soft"><i data-icon="ChevronLeft"></i>${t("Look left", "ఎడమవైపు చూడండి", "बाएँ देखें")}</button><button id="ahead" class="soft">${t("Ahead", "ముందుకు", "सामने")}</button><button id="right" class="soft">${t("Look right", "కుడివైపు చూడండి", "दाएँ देखें")}<i data-icon="ChevronRight"></i></button></div>
  </section>
  <dialog id="about" class="surface">
    <div class="row"><h2>${t("About this map", "ఈ మ్యాప్ గురించి", "इस नक्शे के बारे में")}</h2><button class="square" id="dismiss" aria-label="${t("Close map information", "మ్యాప్ సమాచారాన్ని మూసివేయండి", "नक्शे की जानकारी बंद करें")}"><i data-icon="X"></i></button></div>
    <p>BVC Institute of Technology &amp; Science<br>Batlapalem, Amalapuram, Andhra Pradesh</p>
    <p>${t("This model covers outdoor routes only. Building shapes, doors and paths are estimates. Check signs and access on site.", "ఈ 3D నమూనా బహిరంగ మార్గాలను మాత్రమే చూపిస్తుంది. భవనాలు, ప్రవేశ ద్వారాలు, దారులు అంచనాలు. క్యాంపస్‌లోని సూచికలను చూడండి.", "यह 3D मॉडल बाहरी मार्ग दिखाता है। इमारतों, प्रवेश द्वारों और रास्तों का चित्रण अनुमानित है। परिसर में लगे संकेत देखें।")}</p>
    <p><a href="https://bvcits.edu.in/wp-content/uploads/2023/07/HR-Policy.pdf" rel="noopener" target="_blank">${t("Campus photos", "క్యాంపస్ ఫొటోలు", "कैंपस की तस्वीरें")}</a> ·
      <a href="https://www.collegebatch.com/static/clg-gallery/bvc-institute-of-technology-science-east-godavari-214272.jpg" rel="noopener" target="_blank">${t("Aerial view", "పై నుంచి దృశ్యం", "हवाई दृश्य")}</a> ·
      <a id="maplink" rel="noopener" target="_blank">Google Maps</a></p>
    <h3>${t("Explore the campus", "క్యాంపస్‌ను అన్వేషించండి", "कैंपस देखें")}</h3>
    <p>${t("Drag or use the arrow keys to move. Pinch or use + and − to zoom. Rotate with two fingers or right-drag. Shift and the arrow keys adjust the 3D view. Press / to search and Escape to close.", "కదలడానికి లాగండి లేదా బాణాలు నొక్కండి. జూమ్‌కు +, − ఉపయోగించండి. Shift, బాణాలతో 3D వీక్షణను మార్చండి. శోధనకు /, మూసివేయడానికి Escape నొక్కండి.", "खिसकाने के लिए खींचें या तीर दबाएँ। ज़ूम के लिए + और − दबाएँ। 3D दृश्य बदलने के लिए Shift और तीर दबाएँ। खोज के लिए / और बंद करने के लिए Escape दबाएँ।")}</p>
    <h3>${t("Location and privacy", "స్థానం, గోప్యత", "स्थान और गोपनीयता")}</h3>
    <p>${t("With permission, this page uses your device position locally to update directions from the nearest mapped path. Position accuracy varies. Stop sharing with the location button. Outside campus, open ", "అనుమతిస్తే, సమీప మార్గం నుంచి దిశలను నవీకరించడానికి మీ స్థానం ఈ పరికరంలోనే ఉపయోగిస్తాం. స్థానం బటన్‌తో ఆపవచ్చు. క్యాంపస్ బయట ఉంటే తెరవండి ", "अनुमति मिलने पर आपका स्थान इसी डिवाइस पर निकटतम रास्ते से निर्देश अपडेट करने के लिए इस्तेमाल होता है। स्थान बटन से इसे रोकें। कैंपस से बाहर हों तो खोलें ")}<a id="gatelink" rel="noopener" target="_blank">${t("Google Maps for the Main Gate", "ప్రధాన ద్వారం కోసం Google Maps", "मुख्य द्वार के लिए Google Maps")}</a>.</p>
  </dialog>
`;
}
