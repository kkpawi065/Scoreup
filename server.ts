import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { INITIAL_STUDENTS } from "./src/mockData";
import { getSchoolDateString } from "./src/lib/dateUtils";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up large sizes for base64 camera image transfer
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

interface ServerStudentRecord {
  id: string;
  studentId: string;
  email: string;
  name: string;
  className?: string;
  rollNo?: string | number;
  isHidden?: boolean;
}

const STUDENT_ID_REGEX = /^\d{5}$/;
const STUDENT_EMAIL_REGEX = /^s(\d{5})@cp\.ac\.th$/i;

function normalizeServerStudentEmail(email: string, studentId: string): string {
  const cleanId = (studentId || "").trim();
  const cleanEmail = (email || "").trim().toLowerCase();
  if (STUDENT_ID_REGEX.test(cleanId)) {
    return `s${cleanId}@cp.ac.th`;
  }
  const legacyMatch = cleanEmail.match(/^std(\d{5})@cp\.ac\.th$/i);
  return legacyMatch ? `s${legacyMatch[1]}@cp.ac.th` : cleanEmail;
}

// Server-side in-memory student roster keyed by studentId (primary key)
const serverStudentRegistry = new Map<string, ServerStudentRecord>();
INITIAL_STUDENTS.forEach((s) => {
  if (s.studentId) {
    const cleanId = s.studentId.trim();
    serverStudentRegistry.set(cleanId.toLowerCase(), {
      id: s.id,
      studentId: cleanId,
      email: normalizeServerStudentEmail(s.email || "", cleanId),
      name: s.name,
      className: s.className,
      rollNo: s.rollNo,
      isHidden: false,
    });
  }
});

// Serve health endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Safely check whether the AI Studio Shared Preview URL (ais-pre-*) is live (200) or unshared (404)
app.get("/api/qr-url-status", async (_req, res): Promise<any> => {
  const rawAppUrl = (process.env.APP_URL || "").trim();
  if (!rawAppUrl) {
    return res.json({ isDevHost: false, sharedOrigin: null, sharedOriginIsLive: false });
  }

  let parsedAppUrl: URL;
  try {
    parsedAppUrl = new URL(rawAppUrl);
  } catch {
    return res.json({ isDevHost: false, sharedOrigin: null, sharedOriginIsLive: false });
  }

  if (
    parsedAppUrl.protocol !== "https:" ||
    !parsedAppUrl.hostname.startsWith("ais-dev-") ||
    !parsedAppUrl.hostname.endsWith(".run.app")
  ) {
    return res.json({ isDevHost: false, sharedOrigin: null, sharedOriginIsLive: false });
  }

  const sharedHost = parsedAppUrl.host.replace(/^ais-dev-/, "ais-pre-");
  const sharedOrigin = `https://${sharedHost}`;
  const healthProbeUrl = `${sharedOrigin}/api/health`;

  let sharedOriginIsLive = false;
  let statusCode = 0;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const probeRes = await fetch(healthProbeUrl, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
    });
    clearTimeout(timer);
    statusCode = probeRes.status;
    if (probeRes.ok) {
      const ct = probeRes.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const body = await probeRes.json().catch(() => null);
        sharedOriginIsLive = body?.status === "ok";
      }
    }
  } catch {
    sharedOriginIsLive = false;
  }

  return res.json({
    isDevHost: true,
    sharedOrigin,
    sharedOriginIsLive,
    statusCode,
  });
});

// Keep server-side student verification registry aligned with teacher admin changes (add/move/hide/edit)
app.post("/api/students/registry-sync", (req, res): any => {
  const { students } = req.body || {};
  if (!Array.isArray(students)) {
    return res.status(400).json({ error: "Invalid roster payload" });
  }

  serverStudentRegistry.clear();
  let synced = 0;
  for (const item of students) {
    if (
      item &&
      typeof item.id === "string" &&
      typeof item.studentId === "string" &&
      typeof item.email === "string" &&
      typeof item.name === "string"
    ) {
      const cleanId = item.studentId.trim();
      const key = cleanId.toLowerCase();
      if (!key) continue;
      serverStudentRegistry.set(key, {
        id: item.id,
        studentId: cleanId,
        email: normalizeServerStudentEmail(item.email, cleanId),
        name: item.name,
        className: typeof item.className === "string" ? item.className : undefined,
        rollNo: item.rollNo,
        isHidden: Boolean(item.isHidden),
      });
      synced++;
    }
  }

  return res.json({ status: "ok", synced });
});

// Server-side Student School Email <-> Student ID verification (accepts only s + 5 digits + @cp.ac.th matching studentId)
app.post("/api/student/verify-access", (req, res): any => {
  const { email, studentId, inviteToken } = req.body || {};

  if (typeof inviteToken !== "string" || !inviteToken.trim().startsWith("SU-")) {
    return res.status(403).json({
      verified: false,
      code: "INVITE_REQUIRED",
      error: "เข้าใช้งานได้เฉพาะผ่านลิงก์หรือ QR Code ที่คุณครูแจกเท่านั้น",
    });
  }

  if (typeof email !== "string" || typeof studentId !== "string") {
    return res.status(400).json({
      verified: false,
      code: "INVALID_INPUT",
      error: "กรุณากรอกอีเมลโรงเรียนและรหัสนักเรียนให้ครบถ้วน",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedId = studentId.trim();

  if (!normalizedEmail || !normalizedId) {
    return res.status(400).json({
      verified: false,
      code: "MISSING_FIELDS",
      error: "กรุณากรอกอีเมลโรงเรียนและรหัสนักเรียนให้ครบถ้วน",
    });
  }

  const emailMatch = normalizedEmail.match(STUDENT_EMAIL_REGEX);
  if (!STUDENT_ID_REGEX.test(normalizedId) || !emailMatch || emailMatch[1] !== normalizedId) {
    return res.status(401).json({
      verified: false,
      code: "MISMATCH",
      error: "ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน กรุณาติดต่อคุณครู",
    });
  }

  const record = serverStudentRegistry.get(normalizedId.toLowerCase());
  if (!record || record.isHidden) {
    return res.status(401).json({
      verified: false,
      code: "MISMATCH",
      error: "ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน กรุณาติดต่อคุณครู",
    });
  }

  if (record.email !== normalizedEmail) {
    return res.status(401).json({
      verified: false,
      code: "MISMATCH",
      error: "ข้อมูลอีเมลโรงเรียนและรหัสนักเรียนไม่ตรงกัน กรุณาติดต่อคุณครู",
    });
  }

  return res.json({
    verified: true,
    student: {
      id: record.id,
      studentId: record.studentId,
      name: record.name,
      email: record.email,
      className: record.className,
      rollNo: record.rollNo,
    },
  });
});

interface ServerDailyQrRound {
  date: string;
  code: string;
  isOpen: boolean;
  openedAt: string;
  closedAt?: string;
}

interface ServerStudentEvent {
  id: string;
  type: "checkin" | "submission";
  studentId: string;
  studentCode: string;
  studentName: string;
  date?: string;
  status?: "present";
  assignmentId?: string;
  assignmentTitle?: string;
  submissionUrl?: string;
  enteredStudentName?: string;
  enteredAssignmentTitle?: string;
  timestamp: string;
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const serverQrRounds = new Map<string, ServerDailyQrRound>();
const serverStudentEvents: ServerStudentEvent[] = [];

function generateServerDailyQrCode(dateStr: string, salt = 0): string {
  const cleanDate = (dateStr || getSchoolDateString()).replace(/[^0-9]/g, "");
  const seedStr = `${cleanDate}-SCOREUP-${salt}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (Math.abs(hash) % 9000 + 1000).toString();
  return `SU-${cleanDate.slice(-4)}-${suffix}`;
}

function getOrCreateServerQrRound(dateStr: string): ServerDailyQrRound {
  const existing = serverQrRounds.get(dateStr);
  if (existing) return existing;
  const fresh: ServerDailyQrRound = {
    date: dateStr,
    code: generateServerDailyQrCode(dateStr, 0),
    isOpen: true,
    openedAt: new Date().toISOString(),
  };
  serverQrRounds.set(dateStr, fresh);
  return fresh;
}

function isSafeHttpUrlServer(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

app.get("/api/qr-round", (req, res): any => {
  const rawDate = typeof req.query.date === "string" ? req.query.date.trim() : "";
  const dateStr = DATE_REGEX.test(rawDate)
    ? rawDate
    : getSchoolDateString();
  const round = getOrCreateServerQrRound(dateStr);
  return res.json({ round });
});

app.post("/api/qr-round", (req, res): any => {
  const { date, code, isOpen, openedAt, closedAt } = req.body || {};
  if (typeof date !== "string" || !DATE_REGEX.test(date.trim())) {
    return res.status(400).json({ error: "Invalid date format (expected YYYY-MM-DD)" });
  }
  if (typeof code !== "string" || !code.trim().toUpperCase().startsWith("SU-")) {
    return res.status(400).json({ error: "Invalid QR round code" });
  }
  const cleanDate = date.trim();
  const round: ServerDailyQrRound = {
    date: cleanDate,
    code: code.trim().toUpperCase(),
    isOpen: Boolean(isOpen),
    openedAt: typeof openedAt === "string" ? openedAt : new Date().toISOString(),
    closedAt: typeof closedAt === "string" ? closedAt : undefined,
  };
  serverQrRounds.set(cleanDate, round);
  return res.json({ status: "ok", round });
});

app.post("/api/student/qr-checkin", (req, res): any => {
  const { studentId, email, date, code, inviteToken } = req.body || {};
  if (typeof inviteToken !== "string" || !inviteToken.trim().startsWith("SU-")) {
    return res.status(403).json({
      ok: false,
      error: "เข้าใช้งานได้เฉพาะผ่านลิงก์หรือ QR Code ที่คุณครูแจกเท่านั้น",
    });
  }
  if (typeof studentId !== "string" || typeof email !== "string") {
    return res.status(400).json({ ok: false, error: "ข้อมูลนักเรียนไม่ถูกต้อง" });
  }
  const cleanId = studentId.trim();
  const cleanEmail = email.trim().toLowerCase();
  const record = serverStudentRegistry.get(cleanId.toLowerCase());
  if (!record || record.isHidden || record.email !== cleanEmail) {
    return res.status(401).json({
      ok: false,
      error: "ไม่พบสิทธิ์การเช็กชื่อของรหัสนักเรียนนี้",
    });
  }

  const cleanDate = typeof date === "string" && DATE_REGEX.test(date.trim())
    ? date.trim()
    : getSchoolDateString();
  const round = getOrCreateServerQrRound(cleanDate);

  if (!round.isOpen) {
    return res.status(400).json({
      ok: false,
      code: "ROUND_CLOSED",
      error: "คุณครูปิดคาบเช็กชื่อแล้ว รหัส QR หมดอายุ กรุณาติดต่อคุณครู",
    });
  }

  const enteredCode = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!enteredCode || enteredCode !== round.code.toUpperCase()) {
    return res.status(400).json({
      ok: false,
      code: "INVALID_CODE",
      error: "รหัส QR ประจำวันไม่ถูกต้องหรือหมดอายุแล้ว กรุณาสแกนใหม่จากหน้าจอคุณครู",
    });
  }

  const event: ServerStudentEvent = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: "checkin",
    studentId: record.id,
    studentCode: record.studentId,
    studentName: record.name,
    date: cleanDate,
    status: "present",
    timestamp: new Date().toISOString(),
  };
  serverStudentEvents.push(event);
  if (serverStudentEvents.length > 200) {
    serverStudentEvents.splice(0, serverStudentEvents.length - 200);
  }

  return res.json({
    ok: true,
    status: "present",
    date: cleanDate,
    event,
  });
});

app.post("/api/student/submit-assignment", (req, res): any => {
  const {
    studentId,
    email,
    assignmentId,
    assignmentTitle,
    submissionUrl,
    enteredStudentName,
    enteredAssignmentTitle,
    inviteToken,
  } = req.body || {};

  if (typeof inviteToken !== "string" || !inviteToken.trim().startsWith("SU-")) {
    return res.status(403).json({
      ok: false,
      error: "เข้าใช้งานได้เฉพาะผ่านลิงก์หรือ QR Code ที่คุณครูแจกเท่านั้น",
    });
  }
  if (
    typeof studentId !== "string" ||
    typeof email !== "string" ||
    typeof assignmentId !== "string" ||
    typeof submissionUrl !== "string" ||
    !isSafeHttpUrlServer(submissionUrl.trim())
  ) {
    return res.status(400).json({
      ok: false,
      error: "ข้อมูลการส่งงานหรือลิงก์ไม่ถูกต้อง",
    });
  }

  const cleanId = studentId.trim();
  const cleanEmail = email.trim().toLowerCase();
  const record = serverStudentRegistry.get(cleanId.toLowerCase());
  if (!record || record.isHidden || record.email !== cleanEmail) {
    return res.status(401).json({
      ok: false,
      error: "ไม่พบสิทธิ์การส่งงานของรหัสนักเรียนนี้",
    });
  }

  const event: ServerStudentEvent = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: "submission",
    studentId: record.id,
    studentCode: record.studentId,
    studentName: record.name,
    assignmentId: assignmentId.trim(),
    assignmentTitle: typeof assignmentTitle === "string" ? assignmentTitle.trim() : "",
    submissionUrl: submissionUrl.trim(),
    enteredStudentName: typeof enteredStudentName === "string" ? enteredStudentName.trim() : record.name,
    enteredAssignmentTitle: typeof enteredAssignmentTitle === "string" ? enteredAssignmentTitle.trim() : "",
    timestamp: new Date().toISOString(),
  };
  serverStudentEvents.push(event);
  if (serverStudentEvents.length > 200) {
    serverStudentEvents.splice(0, serverStudentEvents.length - 200);
  }

  return res.json({ ok: true, event });
});

app.get("/api/teacher/student-events", (req, res): any => {
  const since = typeof req.query.since === "string" ? req.query.since.trim() : "";
  if (!since) {
    return res.json({ events: serverStudentEvents });
  }
  const filtered = serverStudentEvents.filter((ev) => ev.timestamp > since);
  return res.json({ events: filtered });
});

// Real Gemini API OMR grader
app.post("/api/grade-omr", async (req, res): Promise<any> => {
  const { image, numQuestions: rawNumQuestions = 10, answerKey } = req.body || {};

  if (typeof image !== "string" || !image) {
    return res.status(400).json({ error: "Missing image data" });
  }

  // Clamp to a sane whole number so a bad value cannot hang the padding loop
  // or send an oversized prompt to Gemini.
  const parsedNumQuestions = Math.floor(Number(rawNumQuestions));
  if (!Number.isFinite(parsedNumQuestions) || parsedNumQuestions < 1 || parsedNumQuestions > 200) {
    return res.status(400).json({ error: "จำนวนข้อต้องอยู่ระหว่าง 1 ถึง 200 ข้อ" });
  }
  const numQuestions = parsedNumQuestions;

  try {
    // 1. Clean the base64 string
    const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    let mimeType = "image/png";
    let base64Data = image;

    if (matches && matches.length === 3) {
      mimeType = matches[1];
      base64Data = matches[2];
    }

    // 2. Initialize Gemini SDK
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ 
        error: "GEMINI_API_KEY is not configured on the server. Please add it to your secrets." 
      });
    }

    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });

    const promptText = `Your task is to analyze the uploaded hand-filled OMR bubble sheet (กระดาษคำตอบฝน) of a student.
Please locate and carefully transcribe the chosen bubble options for questions numbered 1 to ${numQuestions}.
The options could be standard options like A, B, C, D, E or Thai consonants (ก, ข, ค, ง, จ). Please normalize them to standard capitals 'A', 'B', 'C', 'D' or 'E' (where ก=A, ข=B, ค=C, ง=D etc. if Thai, otherwise take actual letters or numbers 1=A, 2=B, 3=C, 4=D).

Also scan the text fields or bubbled segments on the page to extract:
1. Student name (if hand-written)
2. Student ID / เลขประจำตัว (either hand-written, bubbled, or barcode, if visible)
3. Roll Number / เลขที่ (if visible)

Provide a confidence level (0-100) based on image readability.
If a question is left blank or blurred, return null for its selectedOption.
Be very precise and accurate. If you are uncertain about a bubble, choose the most filled/dominant bubble or return null.`;

    // 3. Setup Gemini Multimodal request with structured JSON Schema Output
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: mimeType,
            data: base64Data
          }
        },
        promptText
      ],
      config: {
        systemInstruction: "You are an advanced Optical Mark Recognition (OMR) system specializing in auto-grading exam bubble sheets with extreme precision.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedStudentName: { 
              type: Type.STRING, 
              description: "The handwritten student name detected on the sheet, if any" 
            },
            detectedStudentId: { 
              type: Type.STRING, 
              description: "The student ID, barcode ID, or number found on the sheet, if any" 
            },
            detectedRollNo: { 
              type: Type.INTEGER, 
              description: "The roll number (เลขที่) of the student, if detected" 
            },
            answers: {
              type: Type.ARRAY,
              description: `Correctly parsed and ordered list of question numbers and their corresponding chosen option (A, B, C, D, or E). Up to ${numQuestions} elements.`,
              items: {
                type: Type.OBJECT,
                properties: {
                  questionNo: { type: Type.INTEGER },
                  selectedOption: { 
                    type: Type.STRING, 
                    description: "Capitalized letter chosen by the student (e.g. A, B, C, D, E) or null if multiple marked or blank" 
                  }
                },
                required: ["questionNo"]
              }
            },
            confidence: { 
              type: Type.INTEGER, 
              description: "Overall confidence score (0-100) of the detection" 
            },
            additionalNotes: { 
              type: Type.STRING, 
              description: "Any parsing warnings such as blurry image or double marked bubbles"
            }
          },
          required: ["answers", "confidence"]
        }
      }
    });

    let resultText = response.text || "{}";
    
    // Clean markdown wrappers if returned
    resultText = resultText.trim();
    if (resultText.startsWith("```")) {
      resultText = resultText.replace(/^```(?:json)?\n?/i, "");
      resultText = resultText.replace(/\n?```$/, "");
    }
    resultText = resultText.trim();

    const gradeData = JSON.parse(resultText);

    // Ensure answers array is present
    if (!gradeData.answers || !Array.isArray(gradeData.answers)) {
      gradeData.answers = [];
    }

    // If answers list is empty or shorter than expected, pad it with null answers
    if (gradeData.answers.length === 0) {
      for (let i = 1; i <= numQuestions; i++) {
        gradeData.answers.push({ questionNo: i, selectedOption: null });
      }
    }

    // If answer key is provided, pre-calculate scores on the backend for extra robustness
    if (answerKey && typeof answerKey === "object") {
      let score = 0;
      const gradedAnswers = gradeData.answers.map((ans: any) => {
        const correct = answerKey[String(ans.questionNo)];
        const isCorrect = correct && ans.selectedOption && String(ans.selectedOption).toUpperCase() === String(correct).toUpperCase();
        if (isCorrect) score++;
        return {
          ...ans,
          correctOption: correct,
          isCorrect: !!isCorrect
        };
      });

      return res.json({
        ...gradeData,
        answers: gradedAnswers,
        calculatedScore: score,
        maxPoints: numQuestions
      });
    }

    res.json(gradeData);

  } catch (error: any) {
    console.error("OMR Grading Error:", error);
    const status = Number(error?.status ?? error?.code);
    const message = String(error?.message || "");
    if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
      return res.status(429).json({
        error: "โควตา Gemini API เต็มชั่วคราว กรุณารอสักครู่แล้วลองตรวจใหม่",
        code: "QUOTA_EXCEEDED",
      });
    }
    res.status(500).json({ 
      error: "Failed to grade OMR sheet: " + (error.message || error) 
    });
  }
});

// Vite middleware setup for fullstack operation
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express server running on http://localhost:${PORT}`);
  });
}

setupVite();
