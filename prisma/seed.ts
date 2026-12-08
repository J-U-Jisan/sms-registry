import "dotenv/config";
import { Prisma } from "@/generated/prisma/client";
import { classificationFor } from "@/lib/assessments";
import { db } from "@/lib/db";
import { academicYearFor, addUtcDays, currentYearStart, utcToday } from "@/lib/format";
import { allocateStudentId } from "@/lib/registry";
import { removeFile, saveFile } from "@/lib/storage";

const now = new Date();
const today = utcToday(now);
const currentYear = academicYearFor(currentYearStart(now));
const previousYear = academicYearFor(currentYearStart(now) - 1);
const term = 3;
const marker = "demoSeededAt";
const database = db();
const files: string[] = [];

const roster = [
  { name: "Aisha Rahman", email: "aisha.rahman", dob: "2004-03-18", programme: "cs", status: "ENROLLED",
    daysEnrolled: 45, paid: "2400.00", returning: true },
  { name: "Daniel Okafor", email: "daniel.okafor", dob: "2005-07-22", programme: "business", status: "ENROLLED",
    daysEnrolled: 6, paid: null, returning: false },
  { name: "Maya Patel", email: "maya.patel", dob: "2004-12-04", programme: "cs", status: "DEFERRED",
    daysEnrolled: 52, paid: "800.00", returning: false },
  { name: "Noah Williams", email: "noah.williams", dob: "2003-09-16", programme: "business", status: "WITHDRAWN",
    daysEnrolled: 60, paid: "2000.00", returning: false },
  { name: "Sofia Chen", email: "sofia.chen", dob: "2005-01-27", programme: "cs", status: "ENROLLED",
    daysEnrolled: 41, paid: "4800.00", returning: false },
  { name: "Leila Ahmed", email: "leila.ahmed", dob: "2004-06-11", programme: "business", status: "ENROLLED",
    daysEnrolled: 9, paid: "1800.00", returning: true },
] as const;

function deadlineIn(days: number, hour: number) {
  const date = addUtcDays(today, days);
  date.setUTCHours(hour);
  return date;
}

function samplePdf(title: string) {
  const stream = `BT /F1 18 Tf 52 743 Td (${title}) Tj 0 -28 Td /F1 11 Tf (Sample submission for the Registry demo.) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

async function seed() {
  return database.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7292841)`;
    if (await tx.appConfig.findUnique({ where: { key: marker } })) return false;

    const programmes = {
      cs: await tx.programme.upsert({
        where: { code: "BSC-CS" }, update: {},
        create: { code: "BSC-CS", name: "BSc Computer Science", feeAmount: "4800.00" },
      }),
      business: await tx.programme.upsert({
        where: { code: "BA-BM" }, update: {},
        create: { code: "BA-BM", name: "BA Business Management", feeAmount: "3850.00" },
      }),
    };
    const ids = new Map<string, string>();
    for (const [index, demo] of roster.entries()) {
      const programme = programmes[demo.programme];
      const registeredYear = demo.returning ? previousYear : currentYear;
      const student = await tx.student.create({
        data: {
          studentId: await allocateStudentId(tx, registeredYear),
          fullName: demo.name,
          email: `${demo.email}@example.test`,
          dateOfBirth: new Date(demo.dob),
        },
      });
      ids.set(demo.name, student.id);

      if (demo.returning) {
        const enrolledAt = addUtcDays(today, -390);
        await tx.enrolment.create({
          data: {
            studentId: student.id, programmeId: programme.id,
            academicYear: previousYear, term: 0, status: "COMPLETED", enrolledAt,
            feeCharge: { create: { amount: programme.feeAmount, dueDate: addUtcDays(enrolledAt, 30) } },
            payments: { create: { amount: programme.feeAmount, paidAt: addUtcDays(enrolledAt, 10), reference: `DEMO-OLD-${index + 1}` } },
          },
        });
      }

      const enrolledAt = addUtcDays(today, -demo.daysEnrolled);
      await tx.enrolment.create({
        data: {
          studentId: student.id, programmeId: programme.id,
          academicYear: currentYear, term, status: demo.status, enrolledAt,
          feeCharge: { create: { amount: programme.feeAmount, dueDate: addUtcDays(enrolledAt, 30) } },
          payments: demo.paid ? {
            create: { amount: demo.paid, reference: `DEMO-${index + 1}`, paidAt: addUtcDays(enrolledAt, 3) },
          } : undefined,
        },
      });
    }

    const portfolio = await tx.assessment.create({
      data: { title: "Database design portfolio", module: "CS204 · Databases", deadline: deadlineIn(-5, 16), programmeId: programmes.cs.id },
    });
    const caseStudy = await tx.assessment.create({
      data: { title: "Systems analysis case study", module: "CS210 · Systems Analysis", deadline: deadlineIn(4, 16), programmeId: programmes.cs.id },
    });
    const exam = await tx.assessment.create({
      data: { title: "Quantitative methods exam", module: "BM112 · Quantitative Methods", deadline: deadlineIn(-1, 12), programmeId: programmes.business.id },
    });
    await tx.assessment.createMany({ data: [
      { title: "Business operations report", module: "BM206 · Operations", deadline: deadlineIn(10, 11), programmeId: programmes.business.id },
      { title: "Academic writing submission", module: "AC100 · Academic Practice", deadline: deadlineIn(18, 15) },
    ] });

    for (const [name, originalName, days] of [
      ["Aisha Rahman", "aisha-database-portfolio.pdf", -1],
      ["Sofia Chen", "sofia-database-portfolio.pdf", 2],
    ] as const) {
      const filePath = await saveFile(samplePdf(`${name} - database portfolio`), "pdf");
      files.push(filePath);
      const submittedAt = addUtcDays(portfolio.deadline, days);
      await tx.submission.create({
        data: {
          assessmentId: portfolio.id, studentId: ids.get(name)!,
          filePath, originalName, mimeType: "application/pdf", submittedAt, isLate: submittedAt > portfolio.deadline,
        },
      });
    }

    const results = [
      [portfolio.id, "Aisha Rahman", 74, true],
      [caseStudy.id, "Aisha Rahman", 65, false],
      [exam.id, "Daniel Okafor", 58, true],
      [portfolio.id, "Sofia Chen", 35, true],
      [exam.id, "Leila Ahmed", 68, false],
    ] as const;
    await tx.grade.createMany({
      data: results.map(([assessmentId, name, score, published]) => ({
        assessmentId, studentId: ids.get(name)!, score, published, classification: classificationFor(score),
      })),
    });

    await tx.appConfig.createMany({
      data: [
        { key: "currentAcademicYear", value: currentYear },
        { key: "currentTerm", value: String(term) },
        { key: marker, value: now.toISOString() },
      ],
      skipDuplicates: true,
    });
    return true;
  }, { timeout: 30_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

try {
  const created = await seed();
  console.log(created ? `Seeded ${roster.length} students for ${currentYear}, Term ${term}.` : "Demo data is already seeded.");
} catch (error) {
  await Promise.all(files.map(removeFile));
  throw error;
} finally {
  await database.$disconnect();
}
