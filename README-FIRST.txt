ZENTO | CLEANING OPERATIONS

WINDOWS QUICK START
1. Extract the ZIP. Install Node.js 24 LTS and Docker Desktop with Linux containers.
2. Start Docker Desktop. Run SETUP-WINDOWS.bat to install locked dependencies, initialize
   the local PostgreSQL volume and build both apps. For an existing database, back it up
   before applying the schema. Setup uses Prisma db push for local development.
3. Run START-WINDOWS.bat. Leave both console windows open. Visit http://localhost:5173
   and register a company. PostgreSQL is published on localhost port 5433.
4. Add employees under Staff / Employees. Share the worker link under Company Settings.
   On a phone, use an HTTPS deployment reachable from the phone. A localhost QR code
   only opens the local app on the machine running Zento.
5. For Super Admin, run this from the extracted project root:
      node apps-api/scripts/super-admin.mjs admin@example.com
   Save the generated password, append the two printed settings to apps-api/.env,
   restart the API, then sign in at http://localhost:5173/platform.
6. With both services running, run TEST-WINDOWS.bat from a terminal. Run smoke tests
   against a disposable local database. The suite creates two persistent test companies.
   To include platform checks, set ZENTO_TEST_ADMIN_EMAIL and ZENTO_TEST_ADMIN_PASSWORD
   in the test terminal for the configured local Super Admin.
   Unit tests alone: cd apps-api and run node --test test/operations.test.mjs.

UPGRADING AN EXISTING LOCAL INSTALL
Close the Zento API and Web terminals, extract this release to a new folder, and
run SETUP-WINDOWS.bat, then START-WINDOWS.bat. Setup reuses the zento-new-db
container and its existing data volume. Keep the original project folder and
back up your database before upgrading. If you configured Super Admin in the
old API .env, transfer those settings securely to the new API .env after setup.

WORKFLOWS
- Service Sites stores customer locations, site contacts and access instructions.
- Service Contracts links agreements with customers and sites, tracks contract
  value, dates, status and scope.
- Quality Inspections records site scores, results and corrective actions.
- Equipment Register tracks asset tags, assignments, condition and service dates.
- Safety Incidents records severity, owner, corrective action and resolution status.
- Zento Field has separate Jobs and Attendance screens, job filters, navigation,
  job start/completion, shift clock and recent shift history.
- Platform admins can list companies, view employee and record counts, suspend and reactivate them.
- Company accounts run independent workspaces in shared PostgreSQL. Tenant scope is resolved
  from the signed login and current employee account.
- Create clients, assign and schedule bookings, then use Open as job. Bookings for the same
  employee and day cannot overlap. Pending jobs appear in the assigned worker's mobile list.
- Workers can start and complete assigned jobs and clock in and out of shifts. Job and attendance
  timestamps are assigned by the API. Attendance dates and dashboard date calculations use UTC.
- Link a manual payment to an invoice to recalculate its balance and status. Unlinked legacy
  payments are still visible. Use Print invoice and select your browser's Save as PDF destination.
- Payroll totals are base salary plus overtime pay minus deductions. Use a consistent company
  currency. Inventory tracks quantities and reorder levels. Reports show all-time company totals.
- Use the browser's install or Add to Home Screen action at /worker (HTTPS or localhost).
  The service worker serves an offline notice. Work data and updates require connectivity.

OPEN ITEMS
- No production deployment, HTTPS certificates, reverse proxy or production migrations are
  bundled. Vite preview is for local verification. For hosting serve apps-web/dist with SPA
  fallback and route /api to the API. Configure credentials, rate limiting, secure session
  management, password recovery, audit logging, backups and monitoring before customer use.
- Billing uses manual payment recording, with no card gateway, SaaS subscriptions, tax,
  line-item invoicing, automatic emails, refunds or payment reconciliation.
- Payroll has no automatic attendance-to-pay calculation, statutory tax, payout or payslips.
- Inventory has no purchase orders, movement ledger or per-job consumption.
- Schedule overlap is per employee, for same-day bookings. No recurrence, route dispatch,
  multi-worker shifts or continuous route tracking. Pending linked jobs follow booking edits.
- Reports are basic aggregates and JSON record exports. No custom date ranges or accounting exports.
- No offline job data, queued offline writes, push notifications, biometrics or native mobile apps.
- Super Admin covers company oversight and suspension. No account impersonation or usage billing.

VERIFICATION
API and web builds, three business-rule unit tests, and the HTTP health test
passed. The database smoke suite passed against a temporary PGlite instance
using the PostgreSQL wire protocol, including the Super Admin checks.
The Docker Desktop batch setup and mobile installation were not exercised here.

CUSTOMER AND LOCATION DETAILS IN ZENTO FIELD
1. Add the customer's name, phone, email and fallback address under Clients.
2. In Service Sites, link the client and enter the address, site contact,
   phone and access instructions. Optionally enter a map pin as latitude,
   longitude, for example 24.8607, 67.0011.
3. Select the service site on a booking or job. Assign an employee. Bookings
   carry their linked site into the generated job.
4. The assigned worker opens /worker, where the job shows customer contact,
   site access, cleaning instructions and directions. A job-specific address
   takes priority over the site address, then the client address. The site
   pin is used when the job does not supply a different address.

DISPATCH, SHIFTS AND JOB EVIDENCE
- Office: use Shift Schedule to create employee schedules. Attendance and Staff
  refresh while open. A worker sign-in from Zento Field starts an attendance
  shift. Use Clock out in the worker app at the end of the shift.
- Office: select an employee on a booking for manual dispatch, including workers
  who are offline or have not shared a location. Edit a pending booking to change
  the assignment. The selected worker sees the job. Leaving the employee blank
  enables nearby dispatch for same-day bookings with a saved service-site pin.
- Nearby dispatch considers active field workers with an open shift and a
  location newer than five minutes. It chooses the nearest available employee
  within 15 km by straight-line distance and avoids overlapping job windows.
  Bookings remain unassigned if no worker qualifies. Location needs HTTPS and
  browser permission on a phone. In-app assignment alerts refresh while the app
  is open. Device alerts also need permission and a supported service worker.
  Closed-app push delivery is not included.
- Worker: tap I have arrived, take/upload the before photo, start cleaning, then
  take/upload the after photo and mark work complete. Office: open Jobs > Visit
  record to see the job ID, worker, location, timestamps and both photos.
  Each job stores one photo per phase. Files are compressed on the phone.

WHATSAPP AND EMAIL BOOKING AUTOMATION
- Set rates in Finance > Service Rates. Use one active fixed rate per service.
  Customers can send five plain-text lines, for example:
      Name: Customer name
      Service: Deep clean
      Date: 2030-08-15
      Time: 10:00
      Address: 1 Main Street
  A matching rate and complete message create a requested booking and quote.
  The same channel receives an estimate. Incomplete messages receive a request
  for details. Unmatched services go to Booking Inbox for office review.
  Quotes do not confirm availability. Office reviews requested bookings and
  confirms or assigns them. Delivery status is visible in Booking Inbox.
- Configure the optional settings in apps-api/.env (see .env.example). Each
  running API instance routes the configured inbound channels to one company.
  Find the company ID from a signed-in /api/me response or platform companies.
  Set ZENTO_INBOUND_COMPANY_ID and a random 32+ character ZENTO_INBOUND_TOKEN.
- For Meta WhatsApp Cloud, set the app secret, verify token, business phone
  number ID, API version and access token. Subscribe to messages at the public
  HTTPS URL /api/integrations/whatsapp. Use the same verify token in Meta.
- For Resend, set the API key, verified sending address, inbound address and
  webhook signing secret. Subscribe to email.received at the public HTTPS URL
  /api/integrations/email. The API verifies signatures and reads plain text.
- An existing trusted gateway can POST to /api/integrations/booking-message
  with the inbound token as Bearer authentication and JSON containing channel
  (email or whatsapp), sender, messageId and text. Use the original message ID
  for duplicate suppression. Restart Zento after adding provider configuration.
- Submitted means the provider accepted the outbound request. Delivery receipts
  and automatic retry of ambiguous sends are not included. Live provider setup
  requires your business accounts and a public HTTPS deployment.

WORKFORCE AND SCHEDULING
- Use Bookings & Schedule and Shift Schedule for a date-based schedule. New bookings
  can repeat weekly for up to 12 additional visits. A conflicting assigned visit causes
  the recurring creation to roll back. Shift edits reject overlapping shifts and dates
  covered by approved time off. Office can assign a booking manually.
- Create reusable Checklist Templates and select a template on a booking or a job.
  You can also enter tasks directly, one per line. Workers check off tasks while cleaning.
  Completion requires the job checklist and after photo. Existing unconfigured jobs
  still use their before/after photo workflow.
- Set an optional arrival radius and pin at a Service Site to require precise browser
  location for arrival. Live Locations shows the last recent position of each worker
  sharing location while on shift. Phones need HTTPS and permission. No background
  route collection or NFC verification is included.
- Timesheets & Attendance shows elapsed minutes, approvals and audit history. Correct
  clock times through Review & approve and give a reason for changes. Export approved
  timesheets as CSV for payroll processing.
- Clients stores preferences and links to Service history. Generate or revoke a read-only
  seven-day schedule link from Service history. The link lists upcoming customer visits
  and requires the app to be reachable by the recipient.
- Team Messages includes company announcements, direct office-worker messages, and groups
  for workers assigned to a service site. Views refresh every eight seconds while open.
- From Resources on mobile, workers submit availability and leave requests, open assigned
  training and acknowledge completion, and view links to staff documents. Office records
  training due dates and document expiry. Reports includes approved hours, checklist-job
  count and expiring/expired document counts.
- Documents are links to your file storage. Provider payroll/Wix sync, auto-translation,
  AI form creation, NFC and closed-app push are not included.

PASSWORD RECOVERY
Forgot password is available from the office and worker login screens. Set a
verified Resend sending address (RESEND_FROM), its sending key (RESEND_API_KEY),
and the public HTTPS origin (ZENTO_PUBLIC_URL) in the API runtime environment.
Render supplies RENDER_EXTERNAL_URL automatically if ZENTO_PUBLIC_URL is unset.
Deploy the database schema before starting this release. On Windows rerun
SETUP-WINDOWS.bat. The included hosted setup already applies the schema.
Use the same Username or email field for either sign-in method. Account creation
and staff setup offer an optional username. Existing users can choose one in
Company Settings (office) or Resources (worker) after signing in by email.
