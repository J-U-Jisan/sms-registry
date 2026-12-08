# SMS Registry

A Next.js App Router application for student enrolment, fees and payments, assessment submissions, and published marks. PostgreSQL is the source of record. Prisma owns the schema and migration, and Tailwind styles the staff and student workspaces.

## Run locally

Use Node.js 24 and Docker Compose, or provide a dedicated PostgreSQL database.

```sh
npm ci
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run db:generate
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). The Compose service listens on port 5436 and creates the dedicated `registry_terms` database. For your own PostgreSQL instance, set `DATABASE_URL` in `.env` and skip the Compose step. `DIRECT_URL` is optional for Prisma CLI access when the application's connection uses a pooler.

## Try the workflows

- Use **Students** to register a new student or open an existing record. Set the active enrolment's status before creating another period for a returning student. The public student ID follows the student for life.
- The student directory shows 10 students per page by default. Use **Previous** and **Next** to move through the results. The compact **Per page** control sits beside the **Showing …** count and applies a new page size immediately while keeping active filters. The green **Apply filters** button applies the selected search filters; the amber **Clear filters** button resets them. Search and enrolment filters stay applied while paging. Applying filters or a new page size starts that list at page 1.
- Student marksheets and assessments, staff assessments and their student rosters, staff marksheets, and both staff fee sections use the same pagination controls. The page-size options are 10, 25, 50 and 100. Counts cover all filtered records. The two fee sections keep separate filters and page positions.
- Open **Fees & payments** or select an overdue account on the overview. Record partial or full payments against the individual enrolment.
- Students can open **My fees**, select their account, and use **Submit payment details** to report a payment they have already made. Staff review the pending queue under **Fees & payments** and approve the submission or reject it with a reason. Students can see the decision in their payment-submission history.
- Use **Assessments** to create an assessment, review uploads, and enter a score. Set the visibility to **Published** when the result is ready to release.
- Switch to **Student**, enter a public student ID such as `SMS-2026-0001`, and choose **Open student portal**. A valid ID opens that student's portal; an invalid or unknown ID shows an error. Leading/trailing spaces and lower-case letters are normalised. The entry page does not list other students.

List filters:

- **Student marksheet:** module and classification; only the student's published results are included.
- **Student assessments:** Not submitted, Submitted on time, or Submitted late. Existing programme/current-period eligibility and submitted history still apply.
- **Staff payment verification:** student name; the queue contains pending submissions.
- **Staff fee accounts:** student name, programme, and Due, Overdue, or Settled. These status options are mutually exclusive. Summary totals cover every matching account and use confirmed payments.
- **Staff assessments:** programme and an inclusive local deadline date range. **All programmes (shared)** selects assessments without a programme restriction.
- **Staff assessment details:** student name, submission status, and result classification or Awaiting mark.
- **Staff marksheet:** student name, assessment name, result classification, and Published/Withheld visibility.

Name searches ignore case. Filters and page size are preserved in navigation URLs. Applying filters resets that list to page 1; clearing one fee section preserves the other section. An out-of-range page resolves to the last page. Direct assessment links work regardless of the current list page.

The seed adds two programmes, six students, historical and current enrolments, overdue and settled fee accounts, working sample PDFs, and published and withheld grades. Deadlines and due dates are relative to the first seed run. Re-running the seed preserves existing demo records and period settings.

Aisha Rahman has two enrolments, a partly paid current balance, and both published and withheld grades. In a new database, her public ID ends in `0001`. Daniel Okafor ends in `0002`, Maya Patel in `0003`, Noah Williams in `0004`, Sofia Chen in `0005`, and Leila Ahmed in `0006`. The ID's year comes from each student's first enrolment.

## Product decisions

- **Academic periods.** Terms are whole numbers: `1`, `2`, `3`, `4`, and onward, with no two-term limit. Use `0` for a full-year enrolment. The database stores terms as PostgreSQL integers (maximum `2147483647`). Settings, new enrolments, re-enrolments, and directory filters all accept the same range; negative, fractional, blank, and out-of-range values are rejected. The seed starts in Term 3. Staff can change the current year and term under **Academic period**. An active full-year enrolment covers numbered terms in its academic year. Numbered enrolments must match both the configured year and term to submit assessments. When no period has been configured, the active enrolment determines submission eligibility.
- **Student and enrolment records.** Contact details belong to the lifelong student identity. One active enrolment is allowed at a time, backed by a PostgreSQL partial unique index. A new enrolment snapshots its programme fee. Completion, deferral and withdrawal preserve past enrolment and fee records.
- **Time and charges.** Every application table has `createdAt` and `updatedAt` timestamps. Timestamp fields store UTC instants in PostgreSQL `timestamptz` columns. Both portals display timestamps in the browser/device timezone, shown in the header and time-input labels. Local form values are converted to UTC before submission; API timestamp input requires an explicit offset or `Z`. A timezone cookie makes server-side deadline filters and fee overdue calculations use the same local calendar day. Birth dates and fee due dates remain calendar dates and are never shifted between timezones. Default fee due dates are 30 days after the local enrolment date. A positive balance becomes overdue the day after its due date in the viewer's timezone. Currency is GBP. Overpayments leave an outstanding balance of zero and are shown on the statement.
- **Clock changes.** Date-range filters cover the whole local day. Nonexistent local times during a clock change are rejected. Newly entered repeated autumn times use the first occurrence; saving an unchanged timestamp preserves its original occurrence, seconds and milliseconds. Existing stored timestamps are not reinterpreted or rewritten.
- **Student-reported payments.** A student reports the amount, payment time, method, transaction reference, and an optional note for their own fee account. Reports start as `PENDING` and do not affect paid amounts, outstanding fees, or overdue status. Staff approval creates one confirmed payment and marks the report `APPROVED` in the same transaction. Rejection requires a reason visible to the student, marks the report `REJECTED`, and keeps the balance unchanged. Decisions cannot be edited or replayed. A rejected reference may be corrected and resubmitted as a new report, preserving the rejected history.
- **Payment verification and duplicates.** Staff still set charges and can directly record payments they have already verified. Case-insensitive transaction references cannot be reused within a fee account while a matching report is pending or approved, or when a confirmed payment already uses the reference. Account locks serialize student submissions, manual recording, and reviews, so simultaneous approvals cannot credit the account twice. The form reports external payments; staff verification confirms the receipt of funds.
- **Submissions.** An eligible student can submit a PDF or DOCX up to 10 MB. The first upload can arrive late and is flagged. A replacement is accepted through the deadline. Staff can remove a file to reopen the assessment for a first upload. Uploaded files live under `uploads/` or `UPLOAD_DIR`, and the download route checks the current demo identity.
- **Results.** Scores run from 0 to 100. The classification bands are Fail (0–39), Pass (40–59), Merit (60–69) and Distinction (70–100). Staff can grade exams without a file, release each result individually, and edit a published score. Assessments with submissions or grades are retained.
- **Access.** Staff is the default local demo workspace. The role switch and student ID entry use browser cookies to demonstrate the two workspaces. Student entry verifies that the public ID exists; it does not prove the person's identity. Use synthetic data and keep this version on loopback until real authentication and authorisation are added.

## Additional edge cases considered and implemented

These implementation decisions and boundary cases were not explicitly specified in the requirements. They provide additional handling around the requested features to keep the workflows reliable.

- **Unspecified due dates and overdue boundaries:** An omitted fee due date defaults to 30 days after enrolment. A positive balance becomes overdue on the day after its due date, so an account is not marked overdue while payment is still due that day. The overdue boundary uses the viewer's local calendar date.
- **Partial payments, overpayments, and rounding:** Balances use Decimal arithmetic. Partial payments leave the remaining debt outstanding; overpayments never produce a negative outstanding amount and are shown separately. Fully paid and overpaid accounts are excluded from overdue totals.
- **Programme prices changing later:** Each new enrolment snapshots the programme fee into its own charge. Updating the current programme price therefore does not retroactively change an existing student's debt.
- **Duplicate or simultaneous payment recording:** References are trimmed and compared without case sensitivity within an enrolment's fee account. Account row locks and duplicate checks prevent repeated or concurrent staff recording from posting the same reference twice. The check also covers pending and approved student payment reports.
- **Returning students and concurrent enrolment:** A student keeps one lifelong public ID and receives separate enrolments and fee accounts for new periods. Duplicate programme/period combinations and multiple `ENROLLED` records are blocked, including concurrent requests. Student creation, initial enrolment, and fee charge creation share a transaction to avoid partial registration. Public IDs use a PostgreSQL sequence rather than a row count, so concurrent registrations do not allocate the same number.
- **Duplicate or invalid identity data:** Emails are trimmed and lower-cased before uniqueness checks. Invalid calendar dates and future birth dates are rejected. These checks prevent duplicate identities caused by formatting differences and unusable student records.
- **Empty, oversized, or disguised uploads:** In addition to the required PDF/DOCX formats, uploads have a 10 MB size limit, content checks, and filename sanitisation. Storage uses generated filenames instead of the submitted name, and downloads check ownership for a student session.
- **Failed or concurrent resubmission:** A replacement keeps the original file until the database update succeeds. A failed update retains the existing submission and attempts to remove the new file. A successful replacement attempts to remove the old file; cleanup failures are logged. Submission writes are serialised, retaining one current record. The server records submission time, and a submission recorded exactly at the deadline is on time.
- **Accidental result disclosure:** New grades default to withheld. Student-facing database queries and API responses enforce publication status, and module filter choices are derived only from the student's published results. This protects the required publication rule beyond hiding rows in the UI.
- **Inconsistent grades and lost assessment history:** Database checks keep stored classifications consistent with score bands. An assessment with submissions or grades cannot be deleted or moved to another programme through the application, preserving the meaning of existing student records.
- **Payment review replay and competing decisions:** Approval creates one confirmed payment and links it to the request in a single transaction. The account lock is taken before re-reading the request, so repeated approval or simultaneous approval/rejection cannot post it twice. Final decisions cannot be replayed. Rejection requires a reason visible to the student; a corrected submission may reuse a rejected reference while preserving the rejected record. Pending and rejected reports do not reduce balances. Student reports reject future payment times and do not accept injected approval or ownership fields.
- **Timezone boundaries and clock changes:** Calendar-only birth dates and fee due dates are not shifted. Local timestamp inputs are converted to UTC once. Whole-day deadline filters handle 23-hour and 25-hour days; nonexistent clock-change times are rejected. Newly entered repeated autumn times use the first occurrence, while unchanged edits preserve the original occurrence, seconds, and milliseconds.
- **Empty, invalid, or stale pagination:** Page sizes are bounded, invalid inputs are reported, empty results show a zero range, and a requested page beyond the last page is clamped. Stable ordering and a consistent database snapshot keep counts and rows aligned. Filters and page sizes survive navigation, the two fee sections keep independent state, totals cover every filtered account, and direct assessment links do not depend on a record being on the current page.
- **Student-ID formatting and identity protection:** IDs are trimmed and normalised to upper-case before lookup. Internal database IDs cannot be used in place of public student IDs. Failed validation does not overwrite the selected student identity or establish a new one.

## Database schema

The ER diagram shows the application's entities and relationships, with fields ordered **Name → Type → Keys** inside each entity. Full definitions are in [prisma/schema.prisma](prisma/schema.prisma), with database constraints in the [SQL migrations](prisma/migrations).

[![Registry ER diagram with Name, Type, and Keys columns](docs/schema.svg)](docs/schema.svg)

All entities also have `createdAt` and `updatedAt` audit fields, omitted from the diagram for clarity. An assessment with no programme applies to all programmes; an approved payment request links to one confirmed payment.

## Developer checks

`POST /api/session` accepts `{ "role": "student", "studentId": "SMS-2026-0001" }` for student entry. `studentId` here is the public student ID; internal database IDs are rejected. Unknown IDs return HTTP 404 and malformed IDs return HTTP 400, without setting a new session. Sending only `{ "role": "student" }` switches to the ID-entry screen. The session cookie retains the resolved internal identity for ownership checks.

Payment reporting uses `POST /api/enrolments/:id/payment-requests` (student session, own account). Review uses `PATCH /api/payment-requests/:id/review` (staff session), with `status: "APPROVED"` or `status: "REJECTED"` and a required `reviewNote` for rejection. The existing staff-only `POST /api/enrolments/:id/payments` still records an already verified payment. Account responses include confirmed `payments` and separate `paymentRequests` with their status, review time, and shared review note.

`GET /api/students` accepts `page` (default `1`) and `pageSize` (default `10`, allowed `1`–`100`) alongside the existing `q`, `programme`, `status`, `year`, and `term` filters. For example: `/api/students?term=3&page=2&pageSize=10`.

The list response is now `{ students, pagination }`, replacing the previous bare student array. Pagination includes `page`, `pageSize`, `total`, `totalPages`, `from`, `to`, `hasPreviousPage`, and `hasNextPage`. Invalid page numbers or sizes return HTTP 400. Requests past the last page resolve to the last available page; empty results use page 1 with a zero range. Students are ordered by name and unique ID, and the filtered count and page are read in one consistent database snapshot.

The unit tests run without PostgreSQL or a `DATABASE_URL`. They cover later term numbers, current-period eligibility, grade boundaries, fee calculations, uploads, and payment verification. List tests cover input validation, bounded queries, stable ordering, filter-preserving links, and independent fee pagination. Timezone tests cover UTC round trips, positive/negative/fractional offsets, daylight-saving gaps and repeated hours, unchanged timestamp edits, local-day deadline ranges, and calendar-date/overdue boundaries. Student ID tests cover normalisation, malformed/internal IDs, unknown IDs, and exact public-ID lookup.

Current verification: 98 unit tests, 23 PostgreSQL integration tests, 12 HTTP workflow groups, lint, TypeScript, and the production build passed. Browser checks covered independent fee pagination and totals, compact page-size selectors beside record counts, immediate page-size changes with filter preservation, local deadline filters, roster and marksheet filters, student assessment pagination, invalid/valid public ID entry, and local payment input/display. A database check confirmed that a browser-entered Dhaka payment time of 12:34 was stored as 06:34 UTC, and an unchanged deadline edit preserved its original seconds and milliseconds. Browser fixtures were removed after verification. This update requires no new database migration.
