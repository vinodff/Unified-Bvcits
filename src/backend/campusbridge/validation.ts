// Input validation for every CampusBridge write endpoint (R4.2). Bounded
// lengths everywhere: no field accepts an unbounded string.

import { z } from "zod";
import { CIRCULAR_CATEGORIES } from "./circulars/drafter";
import { CB_DEPARTMENTS } from "@/shared/campusbridge/roles";

const isoDateTime = z
  .string()
  .max(40)
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid date-time.");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120),
  password: z.string().min(1, "Password is required.").max(200),
});

export const circularRequestSchema = z.object({
  category: z.enum(CIRCULAR_CATEGORIES),
  topic: z.string().trim().min(4, "Topic is too short.").max(140),
  details: z.string().trim().max(2000).default(""),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
    .nullable()
    .optional(),
  eventTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Use HH:MM.")
    .nullable()
    .optional(),
  venue: z.string().trim().max(120).nullable().optional(),
  audience: z.enum(["students", "staff", "all"]).default("students"),
  department: z.enum(CB_DEPARTMENTS),
  publishAt: isoDateTime.nullable().optional(),
  submit: z.boolean().optional(),
});

export const circularEditSchema = z.object({
  subject: z.string().trim().min(5).max(200).optional(),
  body: z.string().trim().min(20).max(6000).optional(),
  publishAt: isoDateTime.nullable().optional(),
  expectedVersion: z.number().int().min(1),
  note: z.string().trim().max(300).optional(),
});

export const approveSchema = z.object({
  expectedVersion: z.number().int().min(1),
  publishAt: isoDateTime.nullable().optional(),
  note: z.string().trim().max(300).optional(),
});

export const rejectSchema = z.object({
  expectedVersion: z.number().int().min(1),
  reason: z.string().trim().min(5, "Give the requester a reason (5+ characters).").max(500),
});

export const askSchema = z.object({
  question: z.string().trim().min(2, "Ask a question.").max(500),
  lang: z.enum(["en", "te", "hi"]).optional(),
});

export const resumeSchema = z.object({
  text: z.string().trim().min(80, "Paste your full resume (at least a few lines).").max(20_000),
  role: z.string().max(40).optional(),
  jobDescription: z.string().max(8_000).optional(),
});

export const saveSchema = z.object({ saved: z.boolean() });

export const emptySchema = z.object({}).passthrough();
