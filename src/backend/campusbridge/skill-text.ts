import { extractSkillsFromText } from "@/shared/resume/skills";

/**
 * The shared skills dictionary (src/lib/resume/skills.ts) matches whole tokens
 * bounded by spaces, so "HTML, CSS." would miss both skills. This turns list
 * punctuation into spaces while keeping dotted names such as node.js and .net.
 */
export function skillText(text: string): string {
  return text
    .replace(/[,;:()[\]{}|•]/g, " ")
    .replace(/\.(?=\s|$)/g, " ")
    .replace(/\s+/g, " ");
}

export function findSkills(text: string): string[] {
  return extractSkillsFromText(skillText(text));
}
