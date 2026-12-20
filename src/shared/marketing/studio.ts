import type { Campaign, Platform } from "./domain";

export const STUDIO_PLATFORMS = ["instagram", "facebook", "linkedin"] as const satisfies readonly Platform[];
export type StudioImageMode = "chatgpt" | "template";
export const STUDIO_IMAGE_MODE_FIELD = "studioImageMode";

export const STUDIO_SAMPLE_EVENT = {
  title: "Campus Innovation Workshop (sample)",
  date: "2027-01-12",
  venue: "BVCITS Campus, Amalapuram",
  description: "This is a sample event for testing Marketing Studio. In this example, students work in teams to sketch and test ideas for improving campus life.",
  photo: "/assets/images/l1-scaled.jpg",
};
export const STUDIO_PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", whatsapp: "WhatsApp", website: "Website",
};

export const STUDIO_BRAND_REFERENCE = "https://bvcits.edu.in/wp-content/uploads/2025/05/2024-25-CSE-NEWS-LETTER-JULY-DEC.pdf#page=8";
export const STUDIO_BRAND_PROMPT = "Use the real event photograph as the focal image. Place the official BVCITS crest on a clear ivory masthead without altering it. Use charcoal for the event title and a gold accent to separate it from the photo. Keep the event title dominant. Place the confirmed date and venue beneath it with generous margins. Fit the same content to each platform’s aspect ratio. Keep faces recognizable, and never add sponsor marks, attendance figures, awards or names that are missing from the brief.";

export function studioStatus(campaign: Campaign) {
  if (campaign.status === "READY_FOR_REVIEW") {
    return campaign.studioReviewVersion === 0 ? "Preview ready" : "Awaiting approval";
  }
  return {
    DRAFT: "Draft", NEEDS_INFORMATION: "Needs details", GENERATING: "Generating preview",
    CHANGES_REQUESTED: "Changes requested", APPROVED: "Approved", SCHEDULED: "Scheduled",
    PUBLISHING: "Publishing", PUBLISHED: "Published", GENERATION_FAILED: "Generation failed",
    PUBLISH_FAILED: "Publish failed", SCHEDULE_FAILED: "Scheduling failed",
  }[campaign.status];
}
