import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { z } from "npm:zod@3.25.76";
import { getClientIp, getCorsHeaders, isOriginAllowed, jsonResponse } from "../_shared/http.ts";
import { hasPdfMagicBytes, sanitizePdfFileName } from "../_shared/pdf.ts";
import { enforceRateLimit } from "../_shared/rate-limit.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const RATE_LIMIT_PER_WINDOW = 10;
const RATE_WINDOW_SECONDS = 60;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const STORAGE_BUCKET = "research-pdfs";

const requestSchema = z.object({
  pdfPath: z.string().min(1).max(1000),
  fileName: z.string().min(1).max(256).optional(),
});

const numOrNull = (v: unknown) => (v === null || v === undefined || v === "" ? v : Number(v));

const extractedSchema = z
  .object({
    doi: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    abstract: z.string().nullable().optional(),
    study_id: z.string().nullable().optional(),
    author: z.string().nullable().optional(),
    first_author: z.string().nullable().optional(),
    last_author: z.string().nullable().optional(),
    universities: z.string().nullable().optional(),
    publication_place: z.string().nullable().optional(),
    year: z.preprocess(numOrNull, z.number().int().nullable().optional()),
    country: z.string().nullable().optional(),
    publication_type: z.string().nullable().optional(),
    study_design: z.string().nullable().optional(),
    has_pediatric_participants: z.preprocess(
      (v) => (typeof v === "boolean" ? (v ? "Yes" : "No") : v),
      z.string().nullable().optional(),
    ),
    sample_size: z.preprocess(numOrNull, z.number().int().nullable().optional()),
    age_range: z.string().nullable().optional(),
    amputation_cause: z.array(z.string()).optional(),
    amputation_level: z.array(z.string()).optional(),
    pediatric_approach: z.string().nullable().optional(),
    prosthesis_name: z.string().nullable().optional(),
    prosthesis_level: z.string().nullable().optional(),
    dof: z.string().nullable().optional(),
    control_strategy: z.array(z.string()).optional(),
    sensors: z.array(z.string()).optional(),
    feedback_modalities: z.array(z.string()).optional(),
    manufacturing_method: z.string().nullable().optional(),
    growth_accommodation: z.string().nullable().optional(),
    technical_innovation: z.string().nullable().optional(),
    technical_challenges: z.string().nullable().optional(),
    setting: z.array(z.string()).optional(),
    functional_tests: z.array(z.string()).optional(),
    statistical_tests_performed: z.string().nullable().optional(),
    statistical_tests_specified: z.string().nullable().optional(),
    quantitative_results: z.string().nullable().optional(),
    usage_outcomes: z.string().nullable().optional(),
    gaps: z.string().nullable().optional(),
    primary_research_question: z.string().nullable().optional(),
    research_questions: z.array(z.string()).optional(),
    q1: z.string().nullable().optional(),
  })
  .passthrough();

function parseJsonFromModelResponse(content: string) {
  const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) return JSON.parse(fenceMatch[1].trim());
  const objectMatch = content.match(/\{[\s\S]*\}/);
  if (objectMatch) return JSON.parse(objectMatch[0]);
  return JSON.parse(content.trim());
}

async function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    throw new Response(JSON.stringify({ error: "Missing Authorization header." }), {
      status: 401,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY");
  }

  const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data, error } = await supabaseClient.auth.getUser();
  if (error || !data.user) {
    throw new Response(JSON.stringify({ error: "Invalid or expired token." }), {
      status: 401,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    });
  }
  return data.user;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    doi: { type: "string", nullable: true },
    title: { type: "string", nullable: true },
    abstract: { type: "string", nullable: true },
    study_id: { type: "string", nullable: true },
    author: { type: "string", nullable: true },
    first_author: { type: "string", nullable: true },
    last_author: { type: "string", nullable: true },
    universities: { type: "string", nullable: true },
    publication_place: { type: "string", nullable: true },
    year: { type: "integer", nullable: true },
    country: { type: "string", nullable: true },
    publication_type: { type: "string", nullable: true },
    study_design: { type: "string", nullable: true },
    has_pediatric_participants: { type: "string", nullable: true },
    sample_size: { type: "integer", nullable: true },
    age_range: { type: "string", nullable: true },
    amputation_cause: { type: "array", items: { type: "string" } },
    amputation_level: { type: "array", items: { type: "string" } },
    pediatric_approach: { type: "string", nullable: true },
    prosthesis_name: { type: "string", nullable: true },
    prosthesis_level: { type: "string", nullable: true },
    dof: { type: "string", nullable: true },
    control_strategy: { type: "array", items: { type: "string" } },
    sensors: { type: "array", items: { type: "string" } },
    feedback_modalities: { type: "array", items: { type: "string" } },
    manufacturing_method: { type: "string", nullable: true },
    growth_accommodation: { type: "string", nullable: true },
    technical_innovation: { type: "string", nullable: true },
    technical_challenges: { type: "string", nullable: true },
    setting: { type: "array", items: { type: "string" } },
    functional_tests: { type: "array", items: { type: "string" } },
    statistical_tests_performed: { type: "string", nullable: true },
    statistical_tests_specified: { type: "string", nullable: true },
    quantitative_results: { type: "string", nullable: true },
    usage_outcomes: { type: "string", nullable: true },
    gaps: { type: "string", nullable: true },
    primary_research_question: { type: "string", nullable: true },
    research_questions: { type: "array", items: { type: "string" } },
    q1: { type: "string", nullable: true },
  },
};

function buildPrompt() {
  return `You are a research data extraction assistant for pediatric prosthetics systematic reviews.
Extract structured data from the PDF. Rules:
1) null for missing scalars, [] for missing arrays.
2) Copy title and abstract verbatim from the paper.
3) technical_challenges: "- Challenge: ... -> Solution: ..." format.
4) Ignore descriptive statistics for inferential statistics fields.
5) Use Q1..Q6 labels for research_questions entries (e.g. "Q1: What is the sample size?").
6) q1 must equal the text of the first research question without its label prefix.`;
}

serve(async (req) => {
  if (!isOriginAllowed(req)) {
    return jsonResponse(req, { error: "Origin not allowed." }, 403);
  }
  if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const user = await getAuthenticatedUser(req);
    const clientIp = getClientIp(req);
    const withinLimit = await enforceRateLimit({
      endpoint: "extract-pdf",
      userId: user.id,
      ipAddress: clientIp,
      limit: RATE_LIMIT_PER_WINDOW,
      windowSeconds: RATE_WINDOW_SECONDS,
    });
    if (!withinLimit) {
      return jsonResponse(req, { error: "Rate limit exceeded. Please wait before trying again." }, 429);
    }

    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(req, { error: parsed.error.issues[0]?.message || "Invalid request payload." }, 400);
    }

    const { pdfPath, fileName } = parsed.data;
    const normalizedFileName = sanitizePdfFileName(fileName ?? pdfPath.split("/").pop() ?? "article.pdf");

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(req, { error: "Server misconfiguration." }, 500);
    }

    const pdfFetch = await fetch(
      `${supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}/${pdfPath}`,
      { headers: { Authorization: `Bearer ${serviceRoleKey}` } },
    );
    if (!pdfFetch.ok) {
      return jsonResponse(req, { error: "Could not access the PDF file." }, 404);
    }
    const pdfArrayBuffer = await pdfFetch.arrayBuffer();
    const pdfBytes = new Uint8Array(pdfArrayBuffer);

    if (pdfBytes.byteLength > MAX_PDF_BYTES) {
      return jsonResponse(req, { error: "PDF too large for extraction." }, 413);
    }
    if (!hasPdfMagicBytes(pdfBytes)) {
      return jsonResponse(req, { error: "Invalid PDF file signature." }, 400);
    }

    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < pdfBytes.byteLength; i += chunkSize) {
      binary += String.fromCharCode(...pdfBytes.subarray(i, i + chunkSize));
    }
    const pdfBase64 = btoa(binary);

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) {
      return jsonResponse(req, { error: "GEMINI_API_KEY is not configured" }, 500);
    }

    const systemPrompt = buildPrompt();
    const userMessage = `Extract structured data from this PDF: ${normalizedFileName}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60_000);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            {
              role: "user",
              parts: [
                { text: userMessage },
                { inline_data: { mime_type: "application/pdf", data: pdfBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
      },
    );
    clearTimeout(timeoutId);

    if (!response.ok) {
      if (response.status === 429) return jsonResponse(req, { error: "Rate limit exceeded, please try again later." }, 429);
      if (response.status === 401 || response.status === 403) {
        return jsonResponse(req, { error: "Gemini authorization/quota error. Verify key and billing." }, 403);
      }
      if (response.status === 404) {
        const errorText = await response.text();
        console.error("Gemini 404 error body:", errorText);
        return jsonResponse(req, { error: "Configured Gemini model is unavailable.", detail: errorText.slice(0, 300) }, 502);
      }
      const errorText = await response.text();
      console.error("Gemini API error:", response.status, errorText);
      return jsonResponse(req, { error: `Gemini ${response.status}: ${errorText.slice(0, 500)}` }, 502);
    }

    const aiData = await response.json();
    const content = aiData?.candidates?.[0]?.content?.parts
      ?.filter((part: { thought?: boolean }) => !part.thought)
      ?.map((part: { text?: string }) => part.text ?? "")
      .join("\n").trim() ?? "";
    if (!content) return jsonResponse(req, { error: "Empty response from model." }, 502);

    let extractedUnknown: unknown;
    try {
      extractedUnknown = parseJsonFromModelResponse(content);
    } catch {
      console.error("Failed to parse model output:", content);
      return jsonResponse(req, { error: "Could not parse extracted data. Please try again." }, 502);
    }

    const validated = extractedSchema.safeParse(extractedUnknown);
    if (!validated.success) {
      return jsonResponse(req, { error: "Model output failed schema validation." }, 502);
    }

    return jsonResponse(req, { extracted: validated.data });
  } catch (error) {
    if (error instanceof Response) return error;
    console.error("extract-pdf error:", error);
    return jsonResponse(req, { error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

