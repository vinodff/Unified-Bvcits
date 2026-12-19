import { tri, type Lang } from "@/shared/bridge/shared";
import { TOPIC_FIELDS } from "@/backend/opportunities/preferences";

export function topicLabel(field: typeof TOPIC_FIELDS[number], lang: Lang) {
  const names = {
    skills: ["నైపుణ్యాలు", "कौशल"],
    interests: ["ఆసక్తులు", "रुचियाँ"],
    preferredRoles: ["ఇష్టమైన ఉద్యోగాలు", "पसंदीदा भूमिकाएँ"],
    preferredLocations: ["ఇష్టమైన ప్రాంతాలు", "पसंदीदा स्थान"],
  } as const;
  const [te, hi] = names[field.key];
  return tri(lang, field.label, te, hi);
}

// The shared parser reports validation errors in English. Keep its field limits
// and original messages intact while translating feedback for this form.
export function preferenceError(error: unknown, lang: Lang) {
  const message = error instanceof Error ? error.message : "";
  for (const field of TOPIC_FIELDS) {
    if (!message.includes(field.label.toLowerCase())) continue;
    const label = topicLabel(field, lang);
    return message.startsWith("Add up to")
      ? tri(lang, message, label + " కోసం గరిష్ఠంగా " + field.limit + " నమోదు చేయండి.",
        label + " के लिए अधिकतम " + field.limit + " प्रविष्टियाँ जोड़ें।")
      : tri(lang, message, label + " జాబితాలో ఒక్కో అంశానికి 48 అక్షరాల వరకు వాడండి.",
        label + " में हर प्रविष्टि 48 अक्षरों तक रखें।");
  }
  return tri(lang, "Please shorten your lists to focus on your top preferences.",
    "మీ ప్రధాన ప్రాధాన్యతలను మాత్రమే ఉంచి జాబితాలను కుదించండి.",
    "अपनी प्रमुख प्राथमिकताएँ रखकर सूचियाँ छोटी करें।");
}
