export type SupportedLanguage = "en" | "hi";

export type PatientCopy = {
  greetingTitle: (name: string) => string;
  modeTag: string;
  syncLive: string;
  syncOffline: string;
  caregiverUnlock: string;
  needHelp: string;
  todayRemindersTitle: string;
  todayRemindersSub: string;
  remindersEmpty: string;
  urgentBadge: string;
  dueSoonBadge: string;
  completedBadge: string;
  gotItBtn: string;
  snoozeBtn: string;
  snoozedBadge: (untilText: string) => string;
  dismissBtn: string;
  medicationDisclaimer: string;
  voiceDropInBadge: string;
  voiceMessageFrom: (sender: string) => string;
  playVoiceBtn: string;
  playingVoiceBtn: string;
  ignoreBtn: string;
  askAssistantTitle: string;
  askPlaceholder: string;
  askBtn: string;
  holdOrTapMic: string;
  listeningText: string;
  transcribingText: string;
  quickTapWho: string;
  quickTapWhoPrompt: string;
  quickTapNext: string;
  quickTapNextPrompt: string;
  quickTapHelp: string;
  quickTapHelpPrompt: string;
  whoIsThisTab: string;
  trustedPeopleTab: string;
  familiarVoicesTab: string;
  readAloudBtn: string;
  stopAudioBtn: string;
  playMessageBtn: string;
  scannerTitle: string;
  scannerHint: string;
  startCameraBtn: string;
  stopCameraBtn: string;
  scanFaceBtn: string;
  scanningFaceBtn: string;
  cameraPermissionHint: string;
  helpModalTitle: string;
  helpModalBody: string;
  confirmHelpBtn: string;
  cancelBtn: string;
  callNowBtn: string;
  primaryContactLabel: string;
  noContactSaved: string;
  unlockModalTitle: string;
  unlockModalBody: string;
  pinPlaceholder: string;
  unlockBtn: string;
  usePasskeyBtn: string;
  noPeopleYet: string;
  noVoicesYet: string;
  dayClockSafeNote: string;
  reassuranceCardTitle: string;
  reassurancePlayBtn: string;
  memoryMomentsTab: string;
  memoryMomentsSub: string;
  noMomentsYet: string;
  takeMeHomeTab: string;
  takeMeHomeSub: string;
  safePlacesTitle: string;
  noSafePlacesYet: string;
  openMapsBtn: string;
  locatingGpsText: string;
  walkingRouteTitle: string;
  anywhereSearchPlaceholder: string;
  anywhereSearchBtn: string;
};

const EN_COPY: PatientCopy = {
  greetingTitle: (name) => `Hello, ${name}`,
  modeTag: "Patient Mode",
  syncLive: "Live sync",
  syncOffline: "Offline cache",
  caregiverUnlock: "Caregiver Unlock",
  needHelp: "I Need Help",
  todayRemindersTitle: "Today's Reminders",
  todayRemindersSub: "Always visible · Red = urgent now",
  remindersEmpty: "No reminders scheduled for today.",
  urgentBadge: "URGENT NOW",
  dueSoonBadge: "UPCOMING",
  completedBadge: "ACKNOWLEDGED",
  gotItBtn: "Got it / Taken",
  snoozeBtn: "Snooze 10m",
  snoozedBadge: (untilText) => `Snoozed until ${untilText}`,
  dismissBtn: "Dismiss",
  medicationDisclaimer: "Marking Got it records acknowledgement only; check your pillbox to confirm dose.",
  voiceDropInBadge: "Urgent Voice Message",
  voiceMessageFrom: (sender) => `Voice message from ${sender}`,
  playVoiceBtn: "Play Voice Message",
  playingVoiceBtn: "Playing...",
  ignoreBtn: "Ignore",
  askAssistantTitle: "Familiar Assistant",
  askPlaceholder: "Ask about your day, a person, or a reminder...",
  askBtn: "Ask",
  holdOrTapMic: "Tap Mic & Speak",
  listeningText: "Listening... Tap again to stop",
  transcribingText: "Thinking...",
  quickTapWho: "Who is this person?",
  quickTapWhoPrompt: "Who are my family members?",
  quickTapNext: "What is my next reminder?",
  quickTapNextPrompt: "What is my next reminder today?",
  quickTapHelp: "Call my caregiver",
  quickTapHelpPrompt: "I need help calling my caregiver",
  whoIsThisTab: "Who is this?",
  trustedPeopleTab: "Trusted People",
  familiarVoicesTab: "Familiar Voices",
  readAloudBtn: "Read aloud",
  stopAudioBtn: "Stop",
  playMessageBtn: "Play message",
  scannerTitle: "Who Is This?",
  scannerHint: "Point the camera at someone near you and tap Scan Face.",
  startCameraBtn: "Start Camera",
  stopCameraBtn: "Stop Camera",
  scanFaceBtn: "Scan Face",
  scanningFaceBtn: "Checking...",
  cameraPermissionHint: "Allow camera access so Familiar can recognize trusted family and friends.",
  helpModalTitle: "Need Caregiver Help?",
  helpModalBody: "Tap Confirm to alert your caregiver and open one-tap calling.",
  confirmHelpBtn: "Confirm Help Request",
  cancelBtn: "Cancel",
  callNowBtn: "Call Now",
  primaryContactLabel: "Primary Caregiver Contact",
  noContactSaved: "No emergency phone number saved yet.",
  unlockModalTitle: "Caregiver Unlock",
  unlockModalBody: "Enter your 4-6 digit caregiver PIN or use your passkey to return to the dashboard.",
  pinPlaceholder: "Caregiver PIN",
  unlockBtn: "Unlock Caregiver Mode",
  usePasskeyBtn: "Unlock with Passkey",
  noPeopleYet: "No trusted people added yet.",
  noVoicesYet: "No voice recordings added yet.",
  dayClockSafeNote: "You are safe at home",
  reassuranceCardTitle: "Need a calm moment?",
  reassurancePlayBtn: "Hear calming message",
  memoryMomentsTab: "Memory Moments",
  memoryMomentsSub: "Warm family stories and joyful photos",
  noMomentsYet: "No memory moments added yet.",
  takeMeHomeTab: "Take Me Home",
  takeMeHomeSub: "GPS directions to Home or a Safe Place",
  safePlacesTitle: "Home & Safe Places",
  noSafePlacesYet: "No safe places marked yet. Ask your caregiver or search any place below.",
  openMapsBtn: "Open Turn-by-Turn Maps",
  locatingGpsText: "Finding your GPS location...",
  walkingRouteTitle: "Walking Directions",
  anywhereSearchPlaceholder: "Search any place or address...",
  anywhereSearchBtn: "Find Route",
};

const HI_COPY: PatientCopy = {
  greetingTitle: (name) => `नमस्ते, ${name}`,
  modeTag: "रोगी मोड",
  syncLive: "लाइव सिंक",
  syncOffline: "ऑफ़लाइन कैश",
  caregiverUnlock: "देखभालकर्ता अनलॉक",
  needHelp: "मुझे मदद चाहिए",
  todayRemindersTitle: "आज के रिमाइंडर",
  todayRemindersSub: "हमेशा दिखता है · लाल = अभी ज़रूरी",
  remindersEmpty: "आज के लिए कोई रिमाइंडर नहीं है।",
  urgentBadge: "अभी ज़रूरी",
  dueSoonBadge: "आगामी",
  completedBadge: "देख लिया",
  gotItBtn: "हो गया / समझ गया",
  snoozeBtn: "10 मिनट स्नूज़",
  snoozedBadge: (untilText) => `${untilText} तक स्नूज़`,
  dismissBtn: "हटाएँ",
  medicationDisclaimer: "हो गया दबाने से केवल सूचना दर्ज होती है; दवा की पुष्टि के लिए पिलबॉक्स देखें।",
  voiceDropInBadge: "ज़रूरी वॉइस संदेश",
  voiceMessageFrom: (sender) => `${sender} की तरफ़ से वॉइस संदेश`,
  playVoiceBtn: "वॉइस संदेश सुनें",
  playingVoiceBtn: "चल रहा है...",
  ignoreBtn: "नज़रअंदाज़ करें",
  askAssistantTitle: "फ़ैमिलियर सहायक",
  askPlaceholder: "अपने दिन, किसी व्यक्ति या रिमाइंडर के बारे में पूछें...",
  askBtn: "पूछें",
  holdOrTapMic: "माइक दबाएँ और बोलें",
  listeningText: "सुन रहा हूँ... रोकने के लिए फिर दबाएँ",
  transcribingText: "सोच रहा हूँ...",
  quickTapWho: "यह व्यक्ति कौन है?",
  quickTapWhoPrompt: "मेरे परिवार के लोग कौन हैं?",
  quickTapNext: "मेरा अगला रिमाइंडर क्या है?",
  quickTapNextPrompt: "आज मेरा अगला रिमाइंडर क्या है?",
  quickTapHelp: "देखभालकर्ता को कॉल करें",
  quickTapHelpPrompt: "मुझे देखभालकर्ता को कॉल करने में मदद चाहिए",
  whoIsThisTab: "यह कौन हैं?",
  trustedPeopleTab: "विश्वसनीय लोग",
  familiarVoicesTab: "अपनों की आवाज़ें",
  readAloudBtn: "पढ़कर सुनाएँ",
  stopAudioBtn: "रोकें",
  playMessageBtn: "संदेश सुनें",
  scannerTitle: "यह कौन हैं?",
  scannerHint: "पास खड़े व्यक्ति की तरफ़ कैमरा करें और चेहरा स्कैन करें दबाएँ।",
  startCameraBtn: "कैमरा चालू करें",
  stopCameraBtn: "कैमरा बंद करें",
  scanFaceBtn: "चेहरा स्कैन करें",
  scanningFaceBtn: "जाँच हो रही है...",
  cameraPermissionHint: "विश्वसनीय लोगों की पहचान के लिए कैमरा अनुमति दें।",
  helpModalTitle: "क्या देखभालकर्ता की मदद चाहिए?",
  helpModalBody: "अपने देखभालकर्ता को सूचना भेजने और एक-टैप कॉल के लिए पुष्टि करें।",
  confirmHelpBtn: "मदद अनुरोध की पुष्टि करें",
  cancelBtn: "रद्द करें",
  callNowBtn: "अभी कॉल करें",
  primaryContactLabel: "मुख्य देखभालकर्ता संपर्क",
  noContactSaved: "अभी कोई आपातकालीन फ़ोन नंबर सहेजा नहीं गया है।",
  unlockModalTitle: "देखभालकर्ता अनलॉक",
  unlockModalBody: "डैशबोर्ड पर लौटने के लिए 4-6 अंकों का पिन दर्ज करें या पासकी का उपयोग करें।",
  pinPlaceholder: "देखभालकर्ता पिन",
  unlockBtn: "अनलॉक करें",
  usePasskeyBtn: "पासकी से अनलॉक करें",
  noPeopleYet: "अभी कोई विश्वसनीय व्यक्ति नहीं जोड़ा गया है।",
  noVoicesYet: "अभी कोई वॉइस संदेश नहीं जोड़ा गया है।",
  dayClockSafeNote: "आप घर पर सुरक्षित हैं",
  reassuranceCardTitle: "मन शांत करने के लिए",
  reassurancePlayBtn: "सुखद संदेश सुनें",
  memoryMomentsTab: "सुखद यादें",
  memoryMomentsSub: "परिवार की प्यारी तस्वीरें और कहानियाँ",
  noMomentsYet: "अभी कोई सुखद याद नहीं जोड़ी गई है।",
  takeMeHomeTab: "मुझे घर ले चलें",
  takeMeHomeSub: "घर या सुरक्षित स्थान का GPS रास्ता देखें",
  safePlacesTitle: "घर और सुरक्षित स्थान",
  noSafePlacesYet: "अभी कोई सुरक्षित स्थान सहेजा नहीं गया है। नीचे कोई भी जगह खोजें।",
  openMapsBtn: "मैप्स में रास्ता खोलें",
  locatingGpsText: "आपकी GPS लोकेशन खोजी जा रही है...",
  walkingRouteTitle: "पैदल रास्ता",
  anywhereSearchPlaceholder: "कोई भी जगह या पता खोजें...",
  anywhereSearchBtn: "रास्ता खोजें",
};

export function getPatientCopy(lang?: string | null): PatientCopy {
  return lang === "hi" ? HI_COPY : EN_COPY;
}
