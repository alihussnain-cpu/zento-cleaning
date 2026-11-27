import { WorkforcePanel } from "./WorkforcePanel";
import { Fragment, lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardList,
  FileText,
  Receipt,
  CreditCard,
  Fingerprint,
  Wallet,
  Package,
  BarChart3,
  Settings,
  Bell,
  MapPin,
  Phone,
  Mail,
  Plus,
  Search,
  Download,
  LogOut,
  BriefcaseBusiness,
  Menu,
  X,
  Pencil,
  Trash2,
  Smartphone,
  QrCode,
  Navigation,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  RefreshCcw,
  Building2,
} from "lucide-react";
import "./App.css";
const API =
  (import.meta.env.VITE_API_URL === "http://localhost:3000/api"
    ? undefined
    : import.meta.env.VITE_API_URL) || "/api";
const modules = [
  ["Dashboard", LayoutDashboard, "dashboard"],
  ["Clients", Users, "clients", "Service delivery"],
  ["Service Sites", MapPin, "sites"],
  ["Service Contracts", FileText, "contracts"],
  ["Bookings & Schedule", CalendarDays, "bookings"],
  ["Jobs & Services", ClipboardList, "jobs"],
  ["Quality Inspections", ShieldCheck, "inspections"],
  ["Checklist Templates", ClipboardList, "checklist-templates"],
  ["Safety Incidents", Bell, "incidents"],
  ["Staff / Employees", Users, "staff", "People & assets"],
  ["Shift Schedule", CalendarDays, "shifts"],
  ["Timesheets & Attendance", Fingerprint, "attendance"],
  ["Live Locations", MapPin, "locations"],
  ["Team Messages", Mail, "messages"],
  ["Availability", CalendarDays, "availability"],
  ["Time Off", CalendarDays, "time-off"],
  ["Training", ClipboardList, "training"],
  ["Staff Documents", FileText, "staff-documents"],
  ["Payroll", Wallet, "payroll"],
  ["Equipment Register", Package, "equipment"],
  ["Inventory & Supplies", Package, "inventory"],
  ["Quotes & Estimates", FileText, "quotes", "Finance"],
  ["Service Rates", Wallet, "service-rates"],
  ["Booking Inbox", Mail, "inquiries"],
  ["Invoices & Billing", Receipt, "invoices"],
  ["Payments", CreditCard, "payments"],
  ["Expenses", CreditCard, "expenses"],
  ["Reports", BarChart3, "reports", "Administration"],
  ["Company Settings", Settings, "settings"],
] as const;
const fields: Record<string, { key: string; label: string; type?: string }[]> =
  {
    clients: [
      { key: "name", label: "Customer name" },
      { key: "email", label: "Email", type: "email" },
      { key: "phone", label: "Phone" },
      { key: "address", label: "Service address" },
      { key: "category", label: "Residential / Commercial" },
      { key: "preferences", label: "Service preferences", type: "textarea" },
    ],
    bookings: [
      { key: "title", label: "Booking title" },
      { key: "templateId", label: "Checklist template" },
      {
        key: "checklist",
        label: "Cleaning checklist (one task per line)",
        type: "textarea",
      },
      { key: "clientId", label: "Client" },
      { key: "siteId", label: "Service site" },
      { key: "date", label: "Booking date", type: "date" },
      { key: "time", label: "Time", type: "time" },
      { key: "duration", label: "Duration (minutes)", type: "number" },
      {
        key: "repeatWeeks",
        label: "Additional weekly visits (0–12, new bookings)",
        type: "number",
      },
      { key: "address", label: "Address" },
      { key: "assignedStaffId", label: "Assigned employee" },
      { key: "status", label: "Status" },
    ],
    jobs: [
      { key: "title", label: "Job / Service" },
      { key: "templateId", label: "Checklist template" },
      {
        key: "checklist",
        label: "Cleaning checklist (one task per line)",
        type: "textarea",
      },
      { key: "clientId", label: "Client" },
      { key: "siteId", label: "Service site" },
      { key: "address", label: "Job address override" },
      { key: "time", label: "Arrival time", type: "time" },
      { key: "date", label: "Job date", type: "date" },
      { key: "assignedStaffId", label: "Assigned employee" },
      { key: "price", label: "Price", type: "number" },
      { key: "status", label: "Status" },
      { key: "notes", label: "Cleaning instructions", type: "textarea" },
    ],
    "service-rates": [
      { key: "name", label: "Service name" },
      { key: "amount", label: "Flat rate", type: "number" },
      { key: "currency", label: "Currency (e.g. PKR)" },
      { key: "active", label: "Available for quotes (Yes / No)" },
    ],
    inquiries: [
      { key: "title", label: "Inquiry" },
      { key: "channel", label: "Channel" },
      { key: "sender", label: "Sender" },
      { key: "status", label: "Status" },
      { key: "delivery", label: "Reply delivery" },
      { key: "text", label: "Customer message", type: "textarea" },
      { key: "reply", label: "Auto reply", type: "textarea" },
    ],
    quotes: [
      { key: "title", label: "Estimate title" },
      { key: "clientId", label: "Client" },
      { key: "amount", label: "Amount", type: "number" },
      { key: "status", label: "Status" },
    ],
    invoices: [
      { key: "number", label: "Invoice number" },
      { key: "clientId", label: "Client" },
      { key: "amount", label: "Amount", type: "number" },
      { key: "dueDate", label: "Due date", type: "date" },
      { key: "status", label: "Status" },
    ],
    payments: [
      { key: "invoiceId", label: "Invoice" },
      { key: "clientId", label: "Client" },
      { key: "amount", label: "Amount", type: "number" },
      { key: "date", label: "Payment date", type: "date" },
      { key: "method", label: "Method" },
    ],
    shifts: [
      { key: "staffId", label: "Employee" },
      { key: "date", label: "Shift date", type: "date" },
      { key: "startTime", label: "Start time", type: "time" },
      { key: "endTime", label: "End time", type: "time" },
      { key: "notes", label: "Shift notes", type: "textarea" },
    ],
    attendance: [
      { key: "staffId", label: "Employee" },
      { key: "date", label: "Date", type: "date" },
      { key: "status", label: "Status" },
      { key: "checkIn", label: "Check in" },
      { key: "checkOut", label: "Check out" },
    ],
    "checklist-templates": [
      { key: "name", label: "Template name" },
      {
        key: "checklist",
        label: "Cleaning tasks (one per line)",
        type: "textarea",
      },
    ],
    availability: [
      { key: "staffId", label: "Employee" },
      { key: "startDate", label: "From", type: "date" },
      { key: "endDate", label: "Through", type: "date" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    "time-off": [
      { key: "staffId", label: "Employee" },
      { key: "startDate", label: "From", type: "date" },
      { key: "endDate", label: "Through", type: "date" },
      { key: "status", label: "Decision" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    training: [
      { key: "title", label: "Course or procedure" },
      { key: "staffId", label: "Employee" },
      { key: "link", label: "Training URL", type: "url" },
      { key: "endDate", label: "Due on", type: "date" },
      { key: "notes", label: "Instructions", type: "textarea" },
    ],
    "staff-documents": [
      { key: "title", label: "Document title" },
      { key: "staffId", label: "Employee" },
      { key: "link", label: "Secure document URL", type: "url" },
      { key: "endDate", label: "Expires on", type: "date" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    payroll: [
      { key: "staffId", label: "Employee" },
      { key: "month", label: "Month" },
      { key: "salary", label: "Base salary", type: "number" },
      { key: "overtime", label: "Overtime pay", type: "number" },
      { key: "deductions", label: "Deductions", type: "number" },
    ],
    inventory: [
      { key: "name", label: "Item name" },
      { key: "quantity", label: "Quantity", type: "number" },
      { key: "unit", label: "Unit" },
      { key: "cost", label: "Unit cost", type: "number" },
      { key: "reorderLevel", label: "Reorder level", type: "number" },
    ],
    expenses: [
      { key: "category", label: "Category" },
      { key: "description", label: "Description" },
      { key: "amount", label: "Amount", type: "number" },
      { key: "date", label: "Date", type: "date" },
    ],
    sites: [
      { key: "name", label: "Site name" },
      { key: "clientId", label: "Client" },
      { key: "address", label: "Service address" },
      { key: "contact", label: "Site contact" },
      { key: "contactPhone", label: "Site contact phone", type: "tel" },
      { key: "mapPin", label: "Map pin (latitude, longitude)" },
      {
        key: "radius",
        label: "Arrival geofence radius (meters, optional)",
        type: "number",
      },
      { key: "notes", label: "Access instructions", type: "textarea" },
    ],
    contracts: [
      { key: "title", label: "Contract title" },
      { key: "clientId", label: "Client" },
      { key: "siteId", label: "Service site" },
      { key: "startDate", label: "Start date", type: "date" },
      { key: "endDate", label: "End date", type: "date" },
      { key: "amount", label: "Contract value", type: "number" },
      { key: "status", label: "Status" },
      { key: "notes", label: "Service scope", type: "textarea" },
    ],
    inspections: [
      { key: "title", label: "Inspection title" },
      { key: "siteId", label: "Service site" },
      { key: "staffId", label: "Inspector" },
      { key: "date", label: "Inspection date", type: "date" },
      { key: "score", label: "Score (%)", type: "number" },
      { key: "status", label: "Result" },
      {
        key: "notes",
        label: "Findings and corrective action",
        type: "textarea",
      },
    ],
    equipment: [
      { key: "name", label: "Equipment name" },
      { key: "assetTag", label: "Asset tag" },
      { key: "siteId", label: "Current site" },
      { key: "staffId", label: "Assigned employee" },
      { key: "serviceDate", label: "Next service", type: "date" },
      { key: "status", label: "Condition" },
      { key: "notes", label: "Maintenance notes", type: "textarea" },
    ],
    incidents: [
      { key: "title", label: "Incident title" },
      { key: "siteId", label: "Service site" },
      { key: "staffId", label: "Responsible employee" },
      { key: "date", label: "Incident date", type: "date" },
      { key: "severity", label: "Severity" },
      { key: "status", label: "Resolution status" },
      {
        key: "notes",
        label: "Details and corrective action",
        type: "textarea",
      },
    ],
    reports: [
      { key: "title", label: "Report title" },
      { key: "period", label: "Period" },
      { key: "notes", label: "Notes" },
    ],
  };
type RecordItem = {
  id: string;
  data: Record<string, any>;
  createdAt: string;
  visit?: {
    customer: string;
    customerPhone: string;
    customerEmail: string;
    site: string;
    siteContact: string;
    sitePhone: string;
    access: string;
    address: string;
    pin: string;
    arrivalRadius?: number;
  };
};
type Session = {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    username?: string | null;
    role: string;
  };
  company: { id: string; name: string };
};

const DashboardCharts = lazy(() => import("./DashboardCharts"));
async function preparePhoto(file: File) {
  if (!file.type.startsWith("image/") || file.size > 25_000_000)
    throw new Error("Choose a photo smaller than 25 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("This browser cannot process the selected photo.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.56, 0.36]) {
      const jpeg = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (jpeg && jpeg.length <= 750_000) return jpeg;
    }
    throw new Error("Photo is too large. Try a lower-resolution photo.");
  } finally {
    bitmap.close();
  }
}

function PublishedSchedule({ code }: { code: string }) {
  const [rows, setRows] = useState<
    { title: string; date: string; time: string; status: string }[] | null
  >(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    void fetch(API + "/public/schedule/" + encodeURIComponent(code))
      .then((response) => {
        if (!response.ok)
          throw new Error("This schedule link has expired or was revoked.");
        return response.json();
      })
      .then((data) => {
        if (current) setRows(data);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [code]);
  return (
    <main className="worker-page">
      <div className="worker-content">
        <section className="panel workforce-panel">
          <h1>Upcoming cleaning visits</h1>
          {error ? (
            <p className="error">{error}</p>
          ) : rows === null ? (
            <p>Loading schedule…</p>
          ) : rows.length === 0 ? (
            <p>No upcoming visits.</p>
          ) : (
            rows.map((row, index) => (
              <div className="workforce-entry" key={index}>
                <strong>{row.title}</strong>
                <small>
                  {row.date} · {row.time || "Time to be confirmed"} ·{" "}
                  {row.status}
                </small>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}

function PasswordRecovery({
  mode,
  email,
  onBack,
}: {
  mode: "forgot" | "reset";
  email: string;
  onBack: () => void;
}) {
  const [address, setAddress] = useState(email);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const token = mode === "reset" ? location.hash.slice(1) : "";
  const validLink = mode !== "reset" || /^[A-Za-z0-9_-]{43}$/.test(token);
  return (
    <main className="auth-page">
      <form
        className="auth-card"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          if (mode === "reset" && password !== confirm) {
            setError("Passwords must match.");
            return;
          }
          setPending(true);
          try {
            const result = await fetch(
              API +
                "/auth/" +
                (mode === "forgot" ? "forgot-password" : "reset-password"),
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                  mode === "forgot" ? { email: address } : { token, password },
                ),
                signal: AbortSignal.timeout(15000),
              },
            );
            const data = await result.json();
            if (!result.ok)
              throw Error(
                data.message || "Could not complete password recovery.",
              );
            if (mode === "reset") {
              localStorage.removeItem("zento_session");
              history.replaceState(null, "", "/reset-password");
              setMessage("Password updated. Sign in with your new password.");
            } else
              setMessage(
                "If this email belongs to an active account, check your inbox for a reset link.",
              );
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="brand auth-brand">✦ ZENTO</div>
        <h1>
          {mode === "forgot" ? "Forgot password?" : "Choose a new password"}
        </h1>
        {message ? (
          <p role="status">{message}</p>
        ) : !validLink ? (
          <p className="error" role="alert">
            This reset link is invalid. Request a new one.
          </p>
        ) : (
          <>
            {mode === "forgot" ? (
              <label>
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            ) : (
              <>
                <label>
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </label>
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary full" disabled={pending}>
              {pending
                ? "Please wait…"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Reset password"}
            </button>
          </>
        )}
        <button type="button" className="text-button" onClick={onBack}>
          Back to sign in
        </button>
      </form>
    </main>
  );
}

function UsernameSettings({
  initial,
  onSave,
}: {
  initial?: string | null;
  onSave: (username: string) => Promise<void>;
}) {
  const [username, setUsername] = useState(initial || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="panel workforce-panel">
      <h3>Sign-in username</h3>
      <form
        className="workforce-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError("");
          setMessage("");
          try {
            await onSave(username);
            setUsername(username.trim().toLowerCase());
            setMessage("Username saved.");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setPending(false);
          }
        }}
      >
        <label>
          Username
          <input
            required
            value={username}
            minLength={3}
            maxLength={32}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <button className="secondary" disabled={pending}>
          Save username
        </button>
        {message && <p role="status">{message}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}

function App() {
  const [forgot, setForgot] = useState(false);
  const [session, setSession] = useState<Session | null>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(
          location.pathname === "/platform"
            ? "zento_platform_session"
            : "zento_session",
        ) || "null",
      );
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState("dashboard"),
    [items, setItems] = useState<RecordItem[]>([]),
    [staff, setStaff] = useState<any[]>([]),
    [modal, setModal] = useState(false),
    [edit, setEdit] = useState<RecordItem | null>(null),
    [form, setForm] = useState<Record<string, string>>({}),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mobileNav, setMobileNav] = useState(false),
    [register, setRegister] = useState(false),
    [qrData, setQrData] = useState(""),
    [authForm, setAuthForm] = useState({
      company: "",
      name: "",
      email: "",
      username: "",
      password: "",
    }),
    [overview, setOverview] = useState<Record<string, RecordItem[]>>({});
  const platform = location.pathname === "/platform";
  const worker =
    !platform &&
    (location.pathname.startsWith("/worker") ||
      session?.user.role === "WORKER");
  const [companies, setCompanies] = useState<
    {
      id: string;
      name: string;
      active: boolean;
      _count: { users: number; records: number };
    }[]
  >([]);
  const [summary, setSummary] = useState<Record<string, number>>({});
  const [references, setReferences] = useState<
    Record<string, { id: string; label: string }[]>
  >({});
  const [clock, setClock] = useState("");
  const [shiftLogin, setShiftLogin] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState("");
  const [newJobs, setNewJobs] = useState<string[]>([]);
  const knownJobs = useRef<Set<string> | null>(null);
  const [scheduledShifts, setScheduledShifts] = useState<RecordItem[]>([]);
  const [evidenceJob, setEvidenceJob] = useState<RecordItem | null>(null);
  const [photos, setPhotos] = useState<RecordItem[]>([]);
  const [evidenceError, setEvidenceError] = useState("");
  const [detail, setDetail] = useState<{
    title: string;
    rows: any[];
    clientId?: string;
  } | null>(null);
  const [sharedUrl, setSharedUrl] = useState("");
  const [fieldTab, setFieldTab] = useState<
    "jobs" | "attendance" | "messages" | "resources"
  >("jobs");
  const [jobFilter, setJobFilter] = useState("Active");
  const [shifts, setShifts] = useState<RecordItem[] | null>(null);
  async function request(path: string, method = "GET", body?: any) {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    const v = await r.json().catch(() => ({ message: "Server error" }));
    if (!r.ok) throw new Error(v.message || "Request failed");
    return v;
  }
  useEffect(() => {
    if (!session || worker) return;
    let current = true;
    setItems([]);
    const load = async () => {
      try {
        if (platform) {
          const result = await request("/platform/companies");
          if (current) setCompanies(result);
        } else if (page === "staff") {
          const result = await request("/staff");
          if (current) setStaff(result);
        } else if (fields[page]) {
          const [result, report] = await Promise.all([
            request(`/records/${page}`),
            page === "reports" ? request("/summary") : undefined,
          ]);
          if (current) {
            setItems(result);
            if (report) setSummary(report);
          }
        } else if (page === "dashboard") {
          const [jobs, clients, bookings, invoices, people] = await Promise.all(
            [
              request("/records/jobs"),
              request("/records/clients"),
              request("/records/bookings"),
              request("/records/invoices"),
              request("/staff"),
            ],
          );
          if (current) {
            setOverview({ jobs, clients, bookings, invoices });
            setStaff(people);
          }
        }
      } catch (error) {
        if (current) setError((error as Error).message);
      }
    };
    void load();
    return () => {
      current = false;
    };
  }, [page, session?.token, platform, worker]);
  const onShift = !!shifts?.some(
    (shift) => shift.data.checkIn && !shift.data.checkOut,
  );

  useEffect(() => {
    if (!session || !worker) return;
    let current = true;
    let fetching = false;
    async function refreshField() {
      if (fetching || document.visibilityState === "hidden") return;
      fetching = true;
      try {
        const [jobs, attendance, schedule]: [
          RecordItem[],
          RecordItem[],
          RecordItem[],
        ] = await Promise.all([
          request("/records/jobs"),
          request("/records/attendance"),
          request("/records/shifts"),
        ]);
        if (!current) return;
        const previous = knownJobs.current;
        const incoming = previous
          ? jobs.filter(
              (job) =>
                !previous.has(job.id) &&
                !["Cancelled", "Completed"].includes(job.data.status),
            )
          : [];
        knownJobs.current = new Set(jobs.map((job) => job.id));
        if (incoming.length) {
          setNewJobs((names) => [
            ...names,
            ...incoming.map((job) => job.data.title || "Cleaning job"),
          ]);
          if (
            "Notification" in window &&
            Notification.permission === "granted" &&
            "serviceWorker" in navigator
          ) {
            void navigator.serviceWorker
              .getRegistration()
              .then((registration) =>
                registration?.showNotification("Zento · New assignment", {
                  body: "Open Zento Field to view your new job.",
                  tag: "zento-assignment",
                }),
              )
              .catch(() => {});
          }
        }
        setItems(jobs);
        setScheduledShifts(schedule);
        setShifts(attendance);
      } catch (error) {
        if (current) setError((error as Error).message);
      } finally {
        fetching = false;
      }
    }
    void refreshField();
    const interval = window.setInterval(refreshField, 8000);
    document.addEventListener("visibilitychange", refreshField);
    return () => {
      current = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshField);
    };
  }, [session?.token, worker]);

  useEffect(() => {
    if (!worker || session?.user.role !== "WORKER" || !shiftLogin) return;
    let current = true;
    void request("/attendance/clock", "POST", { action: "in" })
      .then(() => request("/records/attendance"))
      .then((attendance: RecordItem[]) => {
        if (current) {
          setShifts(attendance);
          setSharingLocation(true);
        }
      })
      .catch((error) => {
        if (current) setError(error.message);
      })
      .finally(() => {
        if (current) setShiftLogin(false);
      });
    return () => {
      current = false;
    };
  }, [session?.token, worker, shiftLogin]);

  useEffect(() => {
    if (
      !worker ||
      session?.user.role !== "WORKER" ||
      !onShift ||
      !sharingLocation
    )
      return;
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationNotice(
        "Nearby dispatch needs HTTPS and location permission. The office can still assign jobs.",
      );
      return;
    }
    let current = true;
    let pending = false;
    function publishLocation() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          if (!current) return;
          const now = new Date();
          const localDate = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0"),
          ].join("-");
          try {
            await request("/attendance/location", "POST", {
              latitude: coords.latitude,
              longitude: coords.longitude,
              localDate,
            });
            if (current) setLocationNotice("Available for nearby bookings");
          } catch (error) {
            if (current) setLocationNotice((error as Error).message);
          } finally {
            pending = false;
          }
        },
        (error) => {
          pending = false;
          if (current)
            setLocationNotice(
              error.code === 1
                ? "Location permission is off. Allow it in your browser to receive nearby bookings."
                : "Location unavailable. Zento will retry.",
            );
        },
        { timeout: 10000, maximumAge: 20000 },
      );
    }
    publishLocation();
    const interval = window.setInterval(publishLocation, 45000);
    document.addEventListener("visibilitychange", publishLocation);
    return () => {
      current = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", publishLocation);
    };
  }, [session?.token, worker, onShift, sharingLocation]);

  useEffect(() => {
    if (
      !session ||
      platform ||
      worker ||
      !["dashboard", "attendance", "staff"].includes(page)
    )
      return;
    let active = true;
    const update = () =>
      void request("/records/attendance")
        .then((attendance: RecordItem[]) => {
          if (!active) return;
          setShifts(attendance);
          if (page === "attendance") setItems(attendance);
        })
        .catch(() => {});
    update();
    const interval = window.setInterval(update, 8000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session?.token, platform, worker, page]);

  useEffect(() => {
    if (
      !session ||
      worker ||
      platform ||
      !["jobs", "bookings", "shifts"].includes(page)
    )
      return;
    let active = true;
    async function refresh() {
      try {
        const rows = await request("/records/" + page);
        if (active) setItems(rows);
        if (page === "jobs" && evidenceJob) {
          const images = await request("/jobs/" + evidenceJob.id + "/evidence");
          if (active) {
            setPhotos(images);
            setEvidenceError("");
          }
        }
      } catch (error) {
        if (active && evidenceJob) setEvidenceError((error as Error).message);
      }
    }
    const interval = window.setInterval(refresh, 8000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [session?.token, worker, platform, page, evidenceJob?.id]);

  async function authenticate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const v = await request(
        platform
          ? "/platform/login"
          : register
            ? "/auth/register"
            : "/auth/login",
        "POST",
        authForm,
      );
      localStorage.setItem(
        location.pathname === "/platform"
          ? "zento_platform_session"
          : "zento_session",
        JSON.stringify(v),
      );
      setShiftLogin(v.user.role === "WORKER");
      setSession(v);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = { ...form };
      const client = references.clientId?.find(
        (option) => option.id === body.clientId,
      );
      if (client) body.client = client.label;
      if (page === "staff") {
        await request("/staff", "POST", body);
        setStaff(await request("/staff"));
      } else {
        await request(
          `/records/${page}${edit ? "/" + edit.id : ""}`,
          edit ? "PATCH" : "POST",
          body,
        );
        setItems(await request(`/records/${page}`));
      }
      setModal(false);
      setEdit(null);
      setForm({});
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    if (!confirm("Delete this record permanently?")) return;
    try {
      await request(`/records/${page}/${id}`, "DELETE");
      setItems(await request(`/records/${page}`));
    } catch (e: any) {
      setError(e.message);
    }
  }
  function openForm(item?: RecordItem) {
    setEdit(item || null);
    setForm(
      item
        ? Object.fromEntries(
            Object.entries(item.data).map(([k, v]) => [k, String(v ?? "")]),
          )
        : {},
    );
    setError("");
    setModal(true);
  }
  const logout = () => {
    localStorage.removeItem(
      location.pathname === "/platform"
        ? "zento_platform_session"
        : "zento_session",
    );
    setSession(null);
    setItems([]);
    setOverview({});
    setSummary({});
    setModal(false);
    setEdit(null);
    setForm({});
    setAuthForm({
      company: "",
      name: "",
      email: "",
      username: "",
      password: "",
    });
    setStaff([]);
    setCompanies([]);
    setReferences({});
    setClock("");
    setShifts(null);
    setDetail(null);
    setSharedUrl("");
    setEvidenceJob(null);
    setPhotos([]);
    setEvidenceError("");
    setScheduledShifts([]);
    setShiftLogin(false);
    setSharingLocation(false);
    setLocationNotice("");
    setNewJobs([]);
    knownJobs.current = null;
    setFieldTab("jobs");
    setJobFilter("Active");
    setError("");
    setPage("dashboard");
  };
  useEffect(() => {
    if (!session || worker || platform || !fields[page]) return;
    let current = true;
    Promise.all([
      request("/staff"),
      request("/records/clients"),
      request("/records/invoices"),
      request("/records/sites"),
      request("/records/checklist-templates"),
    ])
      .then(([staff, clients, invoices, sites, templates]) => {
        if (!current) return;
        const people = staff.map((person: any) => ({
          id: person.id,
          label: person.name,
        }));
        setReferences({
          templateId: templates.map((item: RecordItem) => ({
            id: item.id,
            label: item.data.name,
          })),
          assignedStaffId: people,
          staffId: people,
          clientId: clients.map((row: RecordItem) => ({
            id: row.id,
            label: row.data.name,
          })),
          siteId: sites.map((row: RecordItem) => ({
            id: row.id,
            label: row.data.name,
          })),
          invoiceId: invoices.map((row: RecordItem) => ({
            id: row.id,
            label: row.data.number || row.id,
          })),
        });
      })
      .catch((e: Error) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [page, session?.token, platform, worker, modal]);
  const tableFields = [
    ...(fields[page] || []),
    ...(page === "attendance"
      ? [
          { key: "minutes", label: "Minutes" },
          { key: "review", label: "Review" },
        ]
      : []),
    ...(page === "invoices"
      ? [
          { key: "paid", label: "Paid" },
          { key: "balance", label: "Balance" },
        ]
      : page === "payroll"
        ? [{ key: "netPay", label: "Net pay" }]
        : []),
  ];
  const statusOptions: Record<string, string[]> = {
    "time-off": ["Pending", "Approved", "Declined"],
    jobs: [
      "Pending",
      "Arrived",
      "In Progress",
      "Completed",
      "Cancelled",
      "Overdue",
    ],
    contracts: ["Draft", "Active", "Expired", "Terminated"],
    inspections: ["Scheduled", "Passed", "Needs Action", "Failed"],
    equipment: ["Available", "In Use", "Under Maintenance", "Retired"],
    incidents: ["Open", "Investigating", "Resolved"],
  };
  const active = modules.find((m) => m[2] === page) || modules[0];
  const visible = items.filter((i) =>
    JSON.stringify(i.data).toLowerCase().includes(search.toLowerCase()),
  );
  const jobs = overview.jobs || [],
    clients = overview.clients || [],
    bookings = overview.bookings || [],
    invoices = overview.invoices || [];
  const today = new Date().toISOString().slice(0, 10);
  const dataPoints = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - 6 + index);
    const day = date.toISOString().slice(0, 10);
    return {
      day: day.slice(5),
      jobs: jobs.filter((job) => job.data.date === day).length,
    };
  });
  const kpis = [
    ["Today’s Jobs", jobs.filter((j) => j.data.date === today).length],
    ["Completed", jobs.filter((j) => j.data.status === "Completed").length],
    ["In Progress", jobs.filter((j) => j.data.status === "In Progress").length],
    [
      "Overdue",
      jobs.filter(
        (j) =>
          j.data.status === "Overdue" ||
          (j.data.date &&
            j.data.date < today &&
            !["Completed", "Cancelled"].includes(j.data.status)),
      ).length,
    ],
    ["Total Clients", clients.length],
    [
      "Total invoiced",
      invoices
        .reduce((s, i) => s + Number(i.data.amount || 0), 0)
        .toLocaleString(),
    ],
  ];
  const mobileUrl = window.location.origin + "/worker";
  useEffect(() => {
    if (page !== "settings" || worker || !session) return;
    let current = true;
    void import("qrcode")
      .then((module) =>
        module.default.toDataURL(mobileUrl, { width: 170, margin: 1 }),
      )
      .then((value) => {
        if (current) setQrData(value);
      })
      .catch(() => {
        if (current) setQrData("");
      });
    return () => {
      current = false;
    };
  }, [mobileUrl, page, worker, session?.token]);
  const usernameSettings = session ? (
    <UsernameSettings
      initial={session.user.username}
      onSave={async (username) => {
        const saved = await request("/me/username", "PATCH", { username });
        const updated = {
          ...session,
          user: { ...session.user, username: saved.username },
        };
        localStorage.setItem("zento_session", JSON.stringify(updated));
        setSession(updated);
      }}
    />
  ) : null;
  if (location.pathname === "/reset-password")
    return (
      <PasswordRecovery
        mode="reset"
        email=""
        onBack={() => location.assign("/")}
      />
    );
  if (forgot && !session && !platform)
    return (
      <PasswordRecovery
        mode="forgot"
        email={authForm.email.includes("@") ? authForm.email : ""}
        onBack={() => setForgot(false)}
      />
    );
  if (location.pathname.startsWith("/schedule/"))
    return <PublishedSchedule code={location.pathname.split("/")[2] || ""} />;
  if (!session)
    return (
      <main className="auth-page">
        <form className="auth-card" onSubmit={authenticate}>
          <div className="brand auth-brand">✦ ZENTO</div>
          <h1>
            {platform
              ? "Zento Super Admin"
              : register
                ? "Create your company"
                : "Welcome to Zento"}
          </h1>
          <p>Professional cleaning business management</p>
          {register && (
            <>
              <label>
                Company name
                <input
                  required
                  value={authForm.company}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, company: e.target.value })
                  }
                />
              </label>
              <label>
                Your name
                <input
                  required
                  value={authForm.name}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, name: e.target.value })
                  }
                />
              </label>
            </>
          )}
          <label>
            {platform || register ? "Email address" : "Username or email"}
            <input
              required
              type={platform || register ? "email" : "text"}
              autoComplete={register ? "email" : "username"}
              value={authForm.email}
              onChange={(e) =>
                setAuthForm({ ...authForm, email: e.target.value })
              }
            />
          </label>
          {register && (
            <label>
              Username (optional)
              <input
                value={authForm.username}
                minLength={3}
                maxLength={32}
                autoComplete="username"
                onChange={(e) =>
                  setAuthForm({ ...authForm, username: e.target.value })
                }
              />
            </label>
          )}
          <label>
            Password
            <input
              required
              type="password"
              minLength={register ? 10 : 1}
              value={authForm.password}
              onChange={(e) =>
                setAuthForm({ ...authForm, password: e.target.value })
              }
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary full" disabled={busy}>
            {busy ? "Please wait…" : register ? "Create company" : "Sign in"}
          </button>
          {!platform && !register && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setError("");
                setForgot(true);
              }}
            >
              Forgot password?
            </button>
          )}
          <button
            type="button"
            hidden={platform || worker}
            className="text-button"
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register
              ? "Already registered? Sign in"
              : "New company? Create an account"}
          </button>
        </form>
      </main>
    );
  if (platform)
    return (
      <main className="worker-page">
        <header className="worker-head">
          <b>Zento Super Admin</b>
          <button onClick={logout}>Sign out</button>
        </header>
        <div className="worker-content">
          <h1>Companies</h1>
          {error && <p className="error">{error}</p>}
          {companies.map((company) => (
            <section className="worker-job" key={company.id}>
              <h3>{company.name}</h3>
              <p>
                {company.active ? "Active" : "Suspended"} ·{" "}
                {company._count.users} users · {company._count.records} records
              </p>
              <button
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await request(
                      "/platform/companies/" + company.id,
                      "PATCH",
                      { active: !company.active },
                    );
                    setCompanies(await request("/platform/companies"));
                    setError("");
                  } catch (e: any) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {company.active ? "Suspend" : "Reactivate"}
              </button>
            </section>
          ))}
        </div>
      </main>
    );
  if (worker) {
    const isClosed = (job: RecordItem) =>
      ["Completed", "Cancelled"].includes(job.data.status);
    const shownJobs = items.filter(
      (job) =>
        jobFilter === "All" ||
        (jobFilter === "Active" ? !isClosed(job) : isClosed(job)),
    );
    const openShift = shifts?.find(
      (shift) => shift.data.checkIn && !shift.data.checkOut,
    );
    const formatTime = (value: string) =>
      new Date(value).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    async function perform(action: () => Promise<void>) {
      setBusy(true);
      setError("");
      try {
        await action();
      } catch (error) {
        setError((error as Error).message);
      } finally {
        setBusy(false);
      }
    }
    const loadShifts = async () =>
      setShifts(await request("/records/attendance"));
    return (
      <main className="field-app">
        <header className="field-header">
          <div className="field-identity">
            <span className="brand-mark">Z</span>
            <div>
              <strong>Zento Field</strong>
              <small>{session.company.name}</small>
            </div>
          </div>
          <button className="field-icon" aria-label="Sign out" onClick={logout}>
            <LogOut size={20} />
          </button>
        </header>
        <div className="field-body">
          <section className="field-hero">
            <div className="field-date">
              <CalendarDays size={16} />
              {new Date().toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </div>
            <h1>
              {fieldTab === "jobs"
                ? "Your work, " + session.user.name.split(" ")[0]
                : "Your attendance"}
            </h1>
            <div className="field-metrics">
              <div>
                <strong>{items.filter((job) => !isClosed(job)).length}</strong>
                <span>Active jobs</span>
              </div>
              <div>
                <strong>
                  {
                    items.filter((job) => job.data.status === "In Progress")
                      .length
                  }
                </strong>
                <span>In progress</span>
              </div>
              <div>
                <strong>
                  {
                    items.filter((job) => job.data.status === "Completed")
                      .length
                  }
                </strong>
                <span>Completed</span>
              </div>
            </div>
          </section>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {session.user.role === "WORKER" && (
            <section className="field-card dispatch-status">
              <div>
                <strong>
                  {shiftLogin
                    ? "Starting shift…"
                    : onShift
                      ? "On shift"
                      : "Off shift"}
                </strong>
                {onShift && locationNotice && (
                  <p role="status">{locationNotice}</p>
                )}
              </div>
              {onShift && !sharingLocation && (
                <button
                  className="secondary"
                  onClick={() => setSharingLocation(true)}
                >
                  Enable nearby jobs
                </button>
              )}
              {"Notification" in window &&
                window.isSecureContext &&
                Notification.permission === "default" && (
                  <button
                    className="secondary"
                    onClick={() =>
                      void Notification.requestPermission().then((permission) =>
                        setLocationNotice(
                          permission === "granted"
                            ? "Device alerts enabled while Zento Field is open"
                            : "Device alerts are off. New jobs still appear here.",
                        ),
                      )
                    }
                  >
                    Enable alerts
                  </button>
                )}
            </section>
          )}
          {newJobs.length > 0 && (
            <section className="field-card dispatch-alert" role="status">
              <strong>New assignment</strong>
              <p>{newJobs.join(" · ")}</p>
              <button
                className="secondary"
                onClick={() => {
                  setFieldTab("jobs");
                  setJobFilter("Active");
                  setNewJobs([]);
                }}
              >
                View jobs
              </button>
            </section>
          )}
          {fieldTab === "jobs" ? (
            <>
              <div className="field-section-title">
                <h2>Assigned jobs</h2>
                <button
                  type="button"
                  className="field-icon"
                  disabled={busy}
                  aria-label="Refresh jobs"
                  onClick={() =>
                    void perform(async () =>
                      setItems(await request("/records/jobs")),
                    )
                  }
                >
                  <RefreshCcw size={18} />
                </button>
              </div>
              <div className="field-filters" aria-label="Filter jobs">
                {["Active", "Closed", "All"].map((filter) => (
                  <button
                    key={filter}
                    aria-pressed={jobFilter === filter}
                    onClick={() => setJobFilter(filter)}
                  >
                    {filter}
                  </button>
                ))}
              </div>
              {shownJobs.length === 0 && (
                <div className="field-empty">
                  <ClipboardList size={25} />
                  <strong>
                    No{" "}
                    {jobFilter === "All" ? "" : jobFilter.toLowerCase() + " "}
                    jobs
                  </strong>
                  <span>Jobs assigned to your account appear here.</span>
                </div>
              )}
              {shownJobs.map((job) => {
                const status = job.data.status || "Pending";
                const inProgress = status === "In Progress";
                const arrived = status === "Arrived";
                const tasks: string[] =
                  typeof job.data.checklist === "string"
                    ? job.data.checklist
                        .split(/\r?\n/)
                        .map((item: string) => item.trim())
                        .filter(Boolean)
                        .slice(0, 30)
                    : [];
                const checked: number[] = Array.isArray(job.data.checkedTasks)
                  ? job.data.checkedTasks
                  : [];
                const phase = arrived
                  ? "before"
                  : inProgress
                    ? "after"
                    : undefined;
                const hasPhoto =
                  phase &&
                  job.data[phase === "before" ? "beforePhoto" : "afterPhoto"];
                const nextStatus = inProgress
                  ? "Completed"
                  : arrived
                    ? "In Progress"
                    : "Arrived";
                const visit = job.visit;
                const address = visit?.address || job.data.address;
                const destination = visit?.pin || address;
                const phone = (
                  visit?.sitePhone ||
                  visit?.customerPhone ||
                  ""
                ).replace(/[^+\d]/g, "");
                const contact = visit?.siteContact || visit?.customer;
                return (
                  <article className="field-card" key={job.id}>
                    <div className="field-card-top">
                      <span className="field-card-icon">
                        <BriefcaseBusiness size={19} />
                      </span>
                      <span className="field-status" data-status={status}>
                        {status}
                      </span>
                    </div>
                    <h3>{job.data.title || "Cleaning job"}</h3>
                    {(visit?.customer || job.data.client) && (
                      <p>{visit?.customer || job.data.client}</p>
                    )}
                    <div className="field-details">
                      {job.data.date && (
                        <span>
                          <CalendarDays size={16} />
                          {job.data.date} {job.data.time || ""}
                        </span>
                      )}
                      {(address || visit?.site) && (
                        <span>
                          <MapPin size={16} />
                          <div>
                            <strong>{visit?.site || "Service location"}</strong>
                            {address && <div>{address}</div>}
                          </div>
                        </span>
                      )}
                    </div>
                    {(contact ||
                      phone ||
                      visit?.customerEmail ||
                      visit?.access) && (
                      <details className="visit-details" open>
                        <summary>Contact & site access</summary>
                        {contact && (
                          <p>
                            {contact}
                            {visit?.siteContact && <small>Site contact</small>}
                          </p>
                        )}
                        <div className="visit-links">
                          {phone && (
                            <a className="secondary" href={`tel:${phone}`}>
                              <Phone size={16} /> Call{" "}
                              {visit?.sitePhone ? "site" : "customer"}
                            </a>
                          )}
                          {visit?.customerEmail && (
                            <a
                              className="secondary"
                              href={`mailto:${encodeURIComponent(visit.customerEmail)}`}
                            >
                              <Mail size={16} /> Email customer
                            </a>
                          )}
                        </div>
                        {visit?.access && (
                          <p className="field-note">
                            <strong>Access instructions</strong>
                            {visit.access}
                          </p>
                        )}
                      </details>
                    )}
                    {job.data.notes && (
                      <p className="field-note">
                        <strong>Cleaning instructions</strong>
                        {job.data.notes}
                      </p>
                    )}
                    <div className="field-job-reference">
                      Job ID <code>{job.id}</code>
                    </div>
                    {tasks.length > 0 && (
                      <section className="task-list">
                        <strong>
                          Job checklist ·{" "}
                          {
                            tasks.filter((_, index) => checked.includes(index))
                              .length
                          }
                          /{tasks.length}
                        </strong>
                        {tasks.map((task, index) => (
                          <label key={index}>
                            <input
                              type="checkbox"
                              checked={checked.includes(index)}
                              disabled={!inProgress || busy}
                              onChange={(event) => {
                                const done = event.target.checked;
                                void perform(async () => {
                                  await request(
                                    "/jobs/" + job.id + "/checklist",
                                    "PATCH",
                                    { index, done },
                                  );
                                  setItems(await request("/records/jobs"));
                                });
                              }}
                            />
                            {task}
                          </label>
                        ))}
                      </section>
                    )}
                    {phase && (
                      <div className="field-photo">
                        <label>
                          <span>
                            {hasPhoto ? "Replace " : "Take or upload "}
                            {phase} photo
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={busy}
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";
                              if (!file) return;
                              void perform(async () => {
                                const jpeg = await preparePhoto(file);
                                await request(
                                  "/jobs/" + job.id + "/evidence",
                                  "POST",
                                  { phase, jpeg },
                                );
                                setItems(await request("/records/jobs"));
                              });
                            }}
                          />
                        </label>
                        {hasPhoto && (
                          <span role="status">Photo received by office</span>
                        )}
                      </div>
                    )}
                    {(destination || !isClosed(job)) && (
                      <div className="field-actions">
                        {(address || visit?.site) && (
                          <a
                            className="secondary"
                            target="_blank"
                            rel="noreferrer"
                            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`}
                          >
                            <Navigation size={16} />
                            Directions
                          </a>
                        )}
                        {!isClosed(job) && (
                          <button
                            className="primary"
                            disabled={
                              busy ||
                              (!!phase && !hasPhoto) ||
                              (inProgress &&
                                tasks.some(
                                  (_, index) => !checked.includes(index),
                                ))
                            }
                            onClick={() =>
                              void perform(async () => {
                                let position:
                                  GeolocationCoordinates | undefined;
                                if (
                                  nextStatus === "Arrived" &&
                                  job.visit?.arrivalRadius
                                ) {
                                  if (
                                    !window.isSecureContext ||
                                    !navigator.geolocation
                                  )
                                    throw new Error(
                                      "This site requires precise location and HTTPS.",
                                    );
                                  position =
                                    await new Promise<GeolocationCoordinates>(
                                      (resolve, reject) =>
                                        navigator.geolocation.getCurrentPosition(
                                          (result) => resolve(result.coords),
                                          () =>
                                            reject(
                                              new Error(
                                                "Allow precise location to verify arrival.",
                                              ),
                                            ),
                                          {
                                            enableHighAccuracy: true,
                                            timeout: 12000,
                                          },
                                        ),
                                    );
                                }
                                await request(
                                  `/records/jobs/${job.id}`,
                                  "PATCH",
                                  {
                                    status: nextStatus,
                                    ...(position
                                      ? {
                                          latitude: position.latitude,
                                          longitude: position.longitude,
                                          accuracy: position.accuracy,
                                        }
                                      : {}),
                                  },
                                );
                                setItems(await request("/records/jobs"));
                              })
                            }
                          >
                            {inProgress ? (
                              <CheckCircle2 size={17} />
                            ) : (
                              <Clock3 size={17} />
                            )}{" "}
                            {inProgress
                              ? "Complete job"
                              : arrived
                                ? "Start cleaning"
                                : "I have arrived"}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </>
          ) : fieldTab === "messages" || fieldTab === "resources" ? (
            <>
              {fieldTab === "resources" && usernameSettings}
              <WorkforcePanel
                key={fieldTab}
                view={fieldTab}
                request={request}
                worker={session.user.role === "WORKER"}
                userId={session.user.id}
              />
            </>
          ) : (
            <>
              <div className="field-section-title">
                <h2>Shift clock</h2>
                <button
                  className="field-icon"
                  aria-label="Refresh attendance"
                  disabled={busy}
                  onClick={() => void perform(loadShifts)}
                >
                  <RefreshCcw size={18} />
                </button>
              </div>
              <section className="field-card">
                <h3>
                  {shifts === null
                    ? "Attendance unavailable"
                    : openShift
                      ? "On shift"
                      : "Off shift"}
                </h3>
                {openShift && (
                  <p>Clocked in at {formatTime(openShift.data.checkIn)}</p>
                )}
                {clock && <p role="status">Attendance updated · {clock}</p>}
                <div className="field-actions">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      void perform(async () => {
                        if (shifts === null) return;
                        const action = openShift ? "out" : "in";
                        const shift = await request(
                          "/attendance/clock",
                          "POST",
                          { action },
                        );
                        setClock(
                          formatTime(
                            action === "in"
                              ? shift.data.checkIn
                              : shift.data.checkOut,
                          ),
                        );
                        await loadShifts();
                        setSharingLocation(action === "in");
                        setLocationNotice("");
                      })
                    }
                  >
                    <Clock3 size={17} />
                    {openShift ? "Clock out" : "Clock in"}
                  </button>
                </div>
              </section>
              <div className="field-section-title">
                <h2>Shift schedule</h2>
              </div>
              {scheduledShifts.length === 0 && (
                <div className="field-empty">
                  <CalendarDays size={24} />
                  <strong>No scheduled shifts</strong>
                </div>
              )}
              {[...scheduledShifts]
                .sort((a, b) =>
                  String(a.data.date).localeCompare(String(b.data.date)),
                )
                .map((shift) => (
                  <article className="field-card" key={shift.id}>
                    <div className="field-shift-line">
                      <strong>{shift.data.date}</strong>
                      <span>
                        {shift.data.startTime} – {shift.data.endTime}
                      </span>
                    </div>
                    {shift.data.notes && <p>{shift.data.notes}</p>}
                  </article>
                ))}
              <div className="field-section-title">
                <h2>Recent shifts</h2>
              </div>
              {shifts?.length === 0 && (
                <div className="field-empty">
                  <Clock3 size={25} />
                  <strong>No recorded shifts</strong>
                </div>
              )}
              {shifts?.slice(0, 10).map((shift) => (
                <div className="field-shift" key={shift.id}>
                  <strong>{shift.data.date}</strong>
                  <span>
                    {shift.data.checkIn ? formatTime(shift.data.checkIn) : "—"}{" "}
                    ·{" "}
                    {shift.data.checkOut
                      ? formatTime(shift.data.checkOut)
                      : "Open"}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
        <nav className="field-nav" aria-label="Field work">
          <button
            aria-current={fieldTab === "jobs" ? "page" : undefined}
            onClick={() => {
              setFieldTab("jobs");
              setError("");
            }}
          >
            <ClipboardList size={22} />
            Jobs
          </button>
          <button
            aria-current={fieldTab === "attendance" ? "page" : undefined}
            onClick={() => {
              setFieldTab("attendance");
              void perform(loadShifts);
            }}
          >
            <Clock3 size={22} />
            Attendance
          </button>
          <button
            aria-current={fieldTab === "messages" ? "page" : undefined}
            onClick={() => setFieldTab("messages")}
          >
            <Mail size={21} />
            Messages
          </button>
          <button
            aria-current={fieldTab === "resources" ? "page" : undefined}
            onClick={() => setFieldTab("resources")}
          >
            <FileText size={21} />
            Resources
          </button>
        </nav>
      </main>
    );
  }
  return (
    <div className="shell">
      <aside className={"sidebar " + (mobileNav ? "show" : "")}>
        <div className="brand">
          <span className="brand-mark">Z</span>
          <span>
            Zento<small>Operations workspace</small>
          </span>
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {modules.map(([label, Icon, key, group]) => (
            <Fragment key={key}>
              {group && <div className="side-group">{group}</div>}
              <button
                aria-current={page === key ? "page" : undefined}
                className={page === key ? "selected" : ""}
                onClick={() => {
                  setPage(key);
                  setSearch("");
                  setMobileNav(false);
                  setError("");
                }}
              >
                <Icon size={17} />
                {label}
              </button>
            </Fragment>
          ))}
        </nav>
        <div className="license">
          <ShieldCheck size={18} /> Company workspace{" "}
          <span>{session.company.name}</span>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="menu-toggle"
            onClick={() => setMobileNav(!mobileNav)}
          >
            {mobileNav ? <X /> : <Menu />}
          </button>
          <div className="top-brand">
            {session.company.name}
            <span>Company workspace</span>
          </div>
          <div className="topbar-spacer" />
          <div className="profile">
            {session.user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="account">
            <b>{session.user.name}</b>
            <small>{session.company.name}</small>
          </div>
          <button title="Sign out" className="icon-btn" onClick={logout}>
            <LogOut size={18} />
          </button>
        </header>
        <div className="content">
          <div className="pagehead">
            <div>
              <div className="crumb">Workspace / {active[0]}</div>
              <h1>{page === "dashboard" ? "Dashboard" : active[0]}</h1>
              <p>
                {page === "dashboard"
                  ? new Date().toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })
                  : "Manage company records and daily operations"}
              </p>
            </div>
            <div className="head-actions">
              {page === "dashboard" ? (
                <button
                  className="primary"
                  onClick={() => {
                    setPage("jobs");
                    openForm();
                  }}
                >
                  <Plus size={17} /> New Job
                </button>
              ) : fields[page] || page === "staff" ? (
                <button className="primary" onClick={() => openForm()}>
                  <Plus size={17} />{" "}
                  {page === "staff" ? "Add Employee" : "Add Record"}
                </button>
              ) : null}
            </div>
          </div>
          {error && !modal && <p className="error">{error}</p>}
          {page === "dashboard" ? (
            <>
              <div className="kpis">
                {kpis.map(([label, value], i) => (
                  <div className="panel kpi" key={label}>
                    <div className={"kpi-icon color" + i}>
                      {
                        [
                          <ClipboardList />,
                          <CheckCircle2 />,
                          <Clock3 />,
                          <Bell />,
                          <Users />,
                          <Wallet />,
                        ][i]
                      }
                    </div>
                    <small>{label}</small>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <div className="dash-grid">
                <Suspense
                  fallback={
                    <section className="panel chart-panel" aria-busy="true">
                      Loading charts…
                    </section>
                  }
                >
                  <DashboardCharts dataPoints={dataPoints} jobs={jobs} />
                </Suspense>
                <section className="panel">
                  <h3>Today's Schedule</h3>
                  <p>Upcoming appointments</p>
                  {bookings
                    .filter((b) => b.data.date === today)
                    .sort((a, b) =>
                      String(a.data.time).localeCompare(String(b.data.time)),
                    )
                    .slice(0, 5)
                    .map((b) => (
                      <div className="mini-row" key={b.id}>
                        <CalendarDays size={17} />
                        <span>
                          <b>{b.data.title || "Booking"}</b>
                          <small>
                            {b.data.date} {b.data.time}
                          </small>
                        </span>
                      </div>
                    ))}
                  {!bookings.some((b) => b.data.date === today) && (
                    <div className="empty">No bookings yet</div>
                  )}
                </section>
                <section className="panel">
                  <h3>Recent Jobs</h3>
                  <p>Latest work orders</p>
                  {jobs.slice(0, 5).map((j) => (
                    <div className="mini-row" key={j.id}>
                      <BriefcaseBusiness size={17} />
                      <span>
                        <b>{j.data.title || "Job"}</b>
                        <small>
                          {j.data.client || "Client"} ·{" "}
                          {j.data.status || "Pending"}
                        </small>
                      </span>
                    </div>
                  ))}
                  {!jobs.length && <div className="empty">No jobs yet</div>}
                </section>
                <section className="panel map-panel">
                  <h3>Job Locations (Today)</h3>
                  <p>Customer addresses and navigation</p>
                  <div className="map-placeholder">
                    <MapPin size={34} />
                    <b>Job Location Map</b>
                    <span>
                      Add jobs with addresses to navigate to customer sites
                    </span>
                  </div>
                  {jobs
                    .filter(
                      (j) => j.visit?.address || j.visit?.pin || j.data.address,
                    )
                    .slice(0, 3)
                    .map((j) => (
                      <a
                        key={j.id}
                        target="_blank"
                        rel="noreferrer"
                        className="mini-row"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(j.visit?.pin || j.visit?.address || j.data.address)}`}
                      >
                        <MapPin size={17} />
                        {j.visit?.address || j.data.address || j.visit?.site} ↗
                      </a>
                    ))}
                </section>
                <section className="panel">
                  <h3>Quick Actions</h3>
                  <p>Manage daily work faster</p>
                  <div className="quick-actions">
                    {[
                      ["New Client", "clients"],
                      ["New Booking", "bookings"],
                      ["New Job", "jobs"],
                      ["New Invoice", "invoices"],
                      ["Add Employee", "staff"],
                      ["Worker App", "settings"],
                    ].map(([name, key]) => (
                      <button
                        key={name}
                        onClick={() => {
                          setPage(key);
                          if (key !== "settings")
                            setTimeout(() => openForm(), 0);
                        }}
                      >
                        <Plus size={17} />
                        {name}
                      </button>
                    ))}
                  </div>
                </section>
                <section className="panel">
                  <h3>Employees</h3>
                  <p>Team overview</p>
                  {staff.slice(0, 6).map((s) => (
                    <div className="mini-row" key={s.id}>
                      <div className="avatar">{s.name[0]}</div>
                      <span>
                        <b>{s.name}</b>
                        <small>
                          {s.role} ·{" "}
                          {shifts?.some(
                            (shift) =>
                              shift.data.staffId === s.id &&
                              shift.data.checkIn &&
                              !shift.data.checkOut,
                          )
                            ? "On shift"
                            : "Off shift"}
                        </small>
                      </span>
                      <span className="status">
                        {s.active ? "Active" : "Inactive"}
                      </span>
                    </div>
                  ))}
                  {!staff.length && (
                    <div className="empty">No employees yet</div>
                  )}
                </section>
                <section className="panel">
                  <h3>Pending Invoices</h3>
                  <p>Billing follow-up</p>
                  {invoices
                    .filter((i) => i.data.status !== "Paid")
                    .slice(0, 6)
                    .map((i) => (
                      <div className="mini-row" key={i.id}>
                        <Receipt size={17} />
                        <span>
                          <b>{i.data.number || "Invoice"}</b>
                          <small>{i.data.client}</small>
                        </span>
                        <b>{i.data.amount}</b>
                      </div>
                    ))}
                  {!invoices.length && (
                    <div className="empty">No invoices yet</div>
                  )}
                </section>
              </div>
            </>
          ) : page === "messages" || page === "locations" ? (
            <WorkforcePanel
              view={page}
              request={request}
              worker={false}
              userId={session.user.id}
            />
          ) : page === "settings" ? (
            <div className="panel settings-panel">
              <h3>Company Settings</h3>
              {usernameSettings}
              <p>
                <Building2 size={16} /> {session.company.name}
              </p>
              <h3>Field Worker App</h3>
              <p>
                Share the link with staff. Employees sign in with accounts
                created under Staff / Employees.
              </p>
              <div className="worker-download">
                <div className="qr">
                  {qrData ? (
                    <img
                      src={qrData}
                      width="150"
                      height="150"
                      alt="Worker app installation QR code"
                    />
                  ) : (
                    <QrCode size={80} />
                  )}
                  <small>Scan to open worker app</small>
                </div>
                <div>
                  <b>Worker app URL</b>
                  <input readOnly value={mobileUrl} />
                  <button
                    className="primary"
                    onClick={() => navigator.clipboard.writeText(mobileUrl)}
                  >
                    Copy app link
                  </button>
                  <a
                    className="secondary link-button"
                    href="/worker"
                    target="_blank"
                  >
                    <Smartphone size={16} /> Open worker app
                  </a>
                </div>
              </div>
              <p className="hint">
                QR code opens the worker app. Install from a supported browser
                on HTTPS or localhost. Job and attendance actions require a
                connection.
              </p>
            </div>
          ) : (
            <section className="panel records-panel">
              {page === "reports" && (
                <div className="kpis">
                  {Object.entries(summary).map(([label, value]) => (
                    <div className="kpi" key={label}>
                      <small>{label.replace(/([A-Z])/g, " $1")}</small>
                      <strong>{value.toLocaleString()}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="record-toolbar">
                <div>
                  <h3>{active[0]} Records</h3>
                  <p>Company-specific records saved in PostgreSQL</p>
                </div>
                <div className="toolbar-actions">
                  <div className="search">
                    <Search size={17} />
                    <input
                      placeholder="Search records..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <button
                    className="secondary"
                    onClick={() => {
                      const rows = page === "staff" ? staff : visible;
                      const blob = new Blob([JSON.stringify(rows, null, 2)], {
                        type: "application/json",
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `zento-${page}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download size={16} /> Export
                  </button>
                </div>
              </div>
              {["bookings", "shifts"].includes(page) &&
                visible.some((row) => row.data.date) && (
                  <div className="calendar-board" aria-label="Schedule by date">
                    {[
                      ...new Set(
                        visible
                          .map((row) => String(row.data.date || ""))
                          .filter(Boolean),
                      ),
                    ]
                      .sort()
                      .slice(0, 14)
                      .map((date) => (
                        <section className="calendar-day" key={date}>
                          <strong>{date}</strong>
                          {visible
                            .filter((row) => row.data.date === date)
                            .sort((a, b) =>
                              String(
                                a.data.time || a.data.startTime || "",
                              ).localeCompare(
                                String(b.data.time || b.data.startTime || ""),
                              ),
                            )
                            .map((row) => (
                              <button
                                key={row.id}
                                onClick={() => openForm(row)}
                              >
                                {row.data.time ||
                                  row.data.startTime ||
                                  "Any time"}{" "}
                                ·{" "}
                                {row.data.title ||
                                  references.staffId?.find(
                                    (person) => person.id === row.data.staffId,
                                  )?.label ||
                                  "Shift"}
                                <small>
                                  {row.data.status ||
                                    (row.data.assignedStaffId
                                      ? "Assigned"
                                      : page === "bookings"
                                        ? "Unassigned"
                                        : "Scheduled")}
                                </small>
                              </button>
                            ))}
                        </section>
                      ))}
                  </div>
                )}
              {page === "attendance" && (
                <button
                  className="secondary"
                  onClick={() => {
                    const wrap = (value: unknown) => {
                      const text = String(value ?? "");
                      return (
                        '"' +
                        (/^[=+\-@\t\r]/.test(text) ? "'" : "") +
                        text.replace(/"/g, '""') +
                        '"'
                      );
                    };
                    const rows = visible
                      .filter((row) => row.data.review === "Approved")
                      .map((row) => [
                        references.staffId?.find(
                          (person) => person.id === row.data.staffId,
                        )?.label || row.data.staffId,
                        row.data.checkIn,
                        row.data.checkOut,
                        row.data.minutes,
                      ]);
                    const csv = [
                      ["Employee", "Clock in", "Clock out", "Approved minutes"],
                      ...rows,
                    ]
                      .map((row) => row.map(wrap).join(","))
                      .join("\r\n");
                    const url = URL.createObjectURL(
                      new Blob([csv], { type: "text/csv;charset=utf-8" }),
                    );
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = "zento-approved-timesheets.csv";
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  <Download size={16} />
                  Approved timesheets CSV
                </button>
              )}
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      {(page === "staff"
                        ? [
                            { key: "name", label: "Name" },
                            { key: "email", label: "Email" },
                            { key: "role", label: "Role" },
                          ]
                        : tableFields
                      ).map((f) => (
                        <th key={f.key}>{f.label}</th>
                      ))}
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(page === "staff" ? staff : visible).map((row: any) => (
                      <tr key={row.id}>
                        {(page === "staff"
                          ? [{ key: "name" }, { key: "email" }, { key: "role" }]
                          : tableFields
                        ).map((f) => (
                          <td key={f.key}>
                            {String(
                              references[f.key]?.find(
                                (option) => option.id === row.data?.[f.key],
                              )?.label ??
                                (f.key === "clientId"
                                  ? row.data?.client
                                  : undefined) ??
                                (page === "staff" ? row : row.data)[f.key] ??
                                "—",
                            )}
                          </td>
                        ))}
                        <td className="actions">
                          {page === "attendance" && row.data.checkOut && (
                            <button
                              onClick={async () => {
                                const checkIn = window.prompt(
                                  "Clock-in timestamp (ISO)",
                                  row.data.checkIn,
                                );
                                if (checkIn === null) return;
                                const checkOut = window.prompt(
                                  "Clock-out timestamp (ISO)",
                                  row.data.checkOut,
                                );
                                if (checkOut === null) return;
                                const reason =
                                  checkIn !== row.data.checkIn ||
                                  checkOut !== row.data.checkOut
                                    ? window.prompt("Reason for correction")
                                    : "";
                                if (reason === null) return;
                                try {
                                  await request(
                                    "/attendance/" + row.id + "/review",
                                    "PATCH",
                                    { checkIn, checkOut, reason },
                                  );
                                  setItems(
                                    await request("/records/attendance"),
                                  );
                                } catch (error) {
                                  setError((error as Error).message);
                                }
                              }}
                            >
                              {row.data.review === "Approved"
                                ? "Review approved"
                                : "Review & approve"}
                            </button>
                          )}
                          {page === "clients" && (
                            <button
                              onClick={async () => {
                                try {
                                  setSharedUrl("");
                                  setDetail({
                                    title: row.data.name + " · Service history",
                                    rows: await request(
                                      "/clients/" + row.id + "/history",
                                    ),
                                    clientId: row.id,
                                  });
                                } catch (e) {
                                  setError((e as Error).message);
                                }
                              }}
                            >
                              Service history
                            </button>
                          )}
                          {page === "attendance" && (
                            <button
                              onClick={async () => {
                                try {
                                  const history = await request(
                                    "/attendance/" + row.id + "/audit",
                                  );
                                  setDetail({
                                    title: "Timesheet audit",
                                    rows: history.map((entry: RecordItem) => ({
                                      id: entry.id,
                                      title: entry.data.reviewer,
                                      date: new Date(
                                        entry.createdAt,
                                      ).toLocaleString(),
                                      status: entry.data.reason || "Approved",
                                      notes: [
                                        entry.data.previousIn +
                                          " to " +
                                          entry.data.previousOut,
                                        entry.data.checkIn +
                                          " to " +
                                          entry.data.checkOut,
                                      ].join(" → "),
                                    })),
                                  });
                                } catch (e) {
                                  setError((e as Error).message);
                                }
                              }}
                            >
                              Audit history
                            </button>
                          )}
                          {page === "jobs" && (
                            <button
                              onClick={async () => {
                                setEvidenceError("");
                                setPhotos([]);
                                setEvidenceJob(row);
                                try {
                                  setPhotos(
                                    await request(
                                      "/jobs/" + row.id + "/evidence",
                                    ),
                                  );
                                } catch (error) {
                                  setEvidenceError((error as Error).message);
                                }
                              }}
                            >
                              Visit record
                            </button>
                          )}
                          {page === "bookings" && (
                            <button
                              disabled={busy || row.data.status === "Cancelled"}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await request(
                                    "/bookings/" + row.id + "/job",
                                    "POST",
                                  );
                                  setPage("jobs");
                                  setError("");
                                } catch (e: any) {
                                  setError(e.message);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              Open as job
                            </button>
                          )}
                          {page === "invoices" && (
                            <button
                              onClick={() => {
                                const print = window.open("", "_blank");
                                if (!print) {
                                  setError("Allow pop-ups to print invoices");
                                  return;
                                }
                                print.opener = null;
                                print.document.title = "Zento invoice";
                                const heading =
                                  print.document.createElement("h1");
                                heading.textContent =
                                  session.company.name +
                                  " · Invoice " +
                                  (row.data.number || row.id);
                                print.document.body.append(heading);
                                for (const [label, value] of Object.entries({
                                  Client: row.data.client,
                                  "Due date": row.data.dueDate,
                                  Amount: row.data.amount,
                                  Paid: row.data.paid,
                                  Balance: row.data.balance,
                                  Status: row.data.status,
                                })) {
                                  const line =
                                    print.document.createElement("p");
                                  line.textContent =
                                    label + ": " + String(value ?? "—");
                                  print.document.body.append(line);
                                }
                                print.print();
                              }}
                            >
                              Print invoice
                            </button>
                          )}
                          {page !== "staff" && (
                            <>
                              <button
                                title="Edit"
                                onClick={() => openForm(row)}
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                title="Delete"
                                onClick={() => remove(row.id)}
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                          {page === "staff" && (
                            <>
                              <span className="status">
                                {!row.active
                                  ? "Inactive"
                                  : shifts?.some(
                                        (shift) =>
                                          shift.data.staffId === row.id &&
                                          shift.data.checkIn &&
                                          !shift.data.checkOut,
                                      )
                                    ? "On shift"
                                    : "Off shift"}
                              </span>
                              {row.role !== "OWNER" &&
                                ["OWNER", "ADMIN"].includes(
                                  session.user.role,
                                ) && (
                                  <button
                                    onClick={async () => {
                                      try {
                                        await request(
                                          "/staff/" + row.id,
                                          "PATCH",
                                          { active: !row.active },
                                        );
                                        setStaff(await request("/staff"));
                                      } catch (e: any) {
                                        setError(e.message);
                                      }
                                    }}
                                  >
                                    {row.active ? "Deactivate" : "Activate"}
                                  </button>
                                )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(page === "staff" ? staff : visible).length === 0 && (
                  <div className="empty">
                    No records yet. Use Add Record to create your first entry.
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
        <footer className="footer">
          Zento Cloud Workspace · {session.company.name} · {session.user.role}{" "}
          <span>API-connected · Version 0.1</span>
        </footer>
      </div>
      {detail && (
        <div className="overlay">
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label={detail.title}
          >
            <div className="dialog-head">
              <h2>{detail.title}</h2>
              <button
                className="icon-btn"
                onClick={() => setDetail(null)}
                aria-label="Close details"
              >
                <X />
              </button>
            </div>
            {detail.clientId && (
              <div className="workforce-form">
                <div className="head-actions">
                  <button
                    className="secondary"
                    onClick={async () => {
                      try {
                        const result = await request(
                          "/clients/" + detail.clientId + "/schedule-link",
                          "POST",
                          {},
                        );
                        setSharedUrl(
                          location.origin + "/schedule/" + result.token,
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Create 7-day schedule link
                  </button>
                  <button
                    className="secondary"
                    onClick={async () => {
                      try {
                        await request(
                          "/clients/" + detail.clientId + "/schedule-link",
                          "POST",
                          { revoke: true },
                        );
                        setSharedUrl("");
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Revoke schedule link
                  </button>
                </div>
                {sharedUrl && (
                  <label>
                    Share this read-only URL
                    <input
                      readOnly
                      value={sharedUrl}
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </label>
                )}
              </div>
            )}
            {error && <p className="error">{error}</p>}
            {!detail.rows.length && <p>No history available.</p>}
            {detail.rows.map((row) => (
              <article className="workforce-entry" key={row.id}>
                <strong>{row.title || row.type}</strong>
                <small>
                  {[row.type, row.date, row.status].filter(Boolean).join(" · ")}
                </small>
                {row.notes && <p>{row.notes}</p>}
              </article>
            ))}
          </section>
        </div>
      )}
      {evidenceJob &&
        (() => {
          const job =
            items.find((row) => row.id === evidenceJob.id) || evidenceJob;
          return (
            <div className="overlay">
              <section
                className="dialog evidence-dialog"
                role="dialog"
                aria-modal="true"
                aria-label="Visit record"
              >
                <div className="dialog-head">
                  <div>
                    <h2>{job.data.title}</h2>
                    <p>Job ID {job.id}</p>
                  </div>
                  <button
                    className="icon-btn"
                    aria-label="Close visit record"
                    onClick={() => setEvidenceJob(null)}
                  >
                    <X />
                  </button>
                </div>
                <dl>
                  <dt>Worker</dt>
                  <dd>
                    {job.data.fieldWorker ||
                      references.assignedStaffId?.find(
                        (person) => person.id === job.data.assignedStaffId,
                      )?.label ||
                      "Unassigned"}
                  </dd>
                  <dt>Site</dt>
                  <dd>
                    {[job.visit?.site, job.visit?.address || job.data.address]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                  <dt>Status</dt>
                  <dd>{job.data.status || "Pending"}</dd>
                  {(
                    [
                      ["Arrived", "arrivedAt"],
                      ["Started", "checkIn"],
                      ["Completed", "checkOut"],
                    ] as const
                  ).map(
                    ([label, key]) =>
                      job.data[key] && (
                        <Fragment key={key}>
                          <dt>{label}</dt>
                          <dd>{new Date(job.data[key]).toLocaleString()}</dd>
                        </Fragment>
                      ),
                  )}
                </dl>
                {evidenceError && (
                  <p className="error" role="alert">
                    {evidenceError}
                  </p>
                )}
                {!photos.length && <p>No visit photos received yet.</p>}
                <div className="evidence-grid">
                  {photos.map((photo) => (
                    <figure key={photo.id}>
                      <img
                        src={"data:image/jpeg;base64," + photo.data.jpeg}
                        alt={photo.data.phase + " cleaning photo"}
                      />
                      <figcaption>
                        {photo.data.phase === "before" ? "Before" : "After"} ·{" "}
                        {photo.data.staffName} ·{" "}
                        {new Date(photo.data.capturedAt).toLocaleString()}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            </div>
          );
        })()}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(false);
          }}
        >
          <form className="dialog" onSubmit={save}>
            <div className="dialog-head">
              <div>
                <h2>
                  {edit ? "Edit" : "Create"}{" "}
                  {page === "staff" ? "Employee" : active[0]}
                </h2>
                <p>Enter details and save the record securely</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModal(false)}
              >
                <X />
              </button>
            </div>
            <div className="form-grid">
              {(page === "staff"
                ? [
                    { key: "name", label: "Full name" },
                    { key: "email", label: "Email", type: "email" },
                    {
                      key: "password",
                      label: "Temporary password (10+ chars)",
                      type: "password",
                    },
                    { key: "username", label: "Username (optional)" },
                    { key: "role", label: "Role (WORKER / MANAGER / ADMIN)" },
                  ]
                : fields[page] || []
              ).map((f) => (
                <label key={f.key}>
                  {f.label}
                  {f.type === "textarea" ? (
                    <textarea
                      rows={3}
                      value={form[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, [f.key]: e.target.value })
                      }
                    />
                  ) : (f.key === "status" && statusOptions[page]) ||
                    f.key === "severity" ? (
                    <select
                      value={form[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, [f.key]: e.target.value })
                      }
                    >
                      <option value="">Select</option>
                      {Array.from(
                        new Set([
                          ...(f.key === "severity"
                            ? ["Low", "Medium", "High", "Critical"]
                            : statusOptions[page]),
                          ...(form[f.key] ? [form[f.key]] : []),
                        ]),
                      ).map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  ) : references[f.key] ? (
                    <select
                      value={form[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, [f.key]: e.target.value })
                      }
                    >
                      <option value="">
                        {page === "bookings" && f.key === "assignedStaffId"
                          ? "Auto-assign nearby or leave unassigned"
                          : "Select"}
                      </option>
                      {references[f.key].map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      step={f.type === "number" ? "any" : undefined}
                      required={["name", "title", "email", "password"].includes(
                        f.key,
                      )}
                      type={f.type || "text"}
                      minLength={f.key === "password" ? 10 : undefined}
                      value={form[f.key] || ""}
                      onChange={(e) =>
                        setForm({ ...form, [f.key]: e.target.value })
                      }
                    />
                  )}
                </label>
              ))}
            </div>
            {error && <p className="error">{error}</p>}
            <div className="dialog-actions">
              <button
                className="secondary"
                type="button"
                onClick={() => setModal(false)}
              >
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {busy ? "Saving…" : "Save Record"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default App;
