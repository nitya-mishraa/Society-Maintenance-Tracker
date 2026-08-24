import { Router, type IRouter } from "express";
import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { sendStatusChangeEmail, sendImportantNoticeEmail } from "../lib/email";

type Role = "resident" | "admin";
type Status = "Open" | "In Progress" | "Resolved";
type Priority = "Low" | "Medium" | "High";
type UserRecord = { id: number; name: string; email: string; passwordHash: string; role: Role; flatNumber: string };
type HistoryRecord = { id: number; oldStatus: Status | null; newStatus: Status; actorName: string; note: string | null; createdAt: string };
type ComplaintRecord = {
  id: number; residentId: number; category: string; description: string; photoUrl: string | null;
  status: Status; priority: Priority; createdAt: string; updatedAt: string; history: HistoryRecord[];
};
type NoticeRecord = { id: number; title: string; content: string; isImportant: boolean; createdAt: string; creatorName: string };
type NotificationRecord = {
  id: number; userId: number; message: string; complaintId?: number; noticeId?: number;
  read: boolean; createdAt: string;
};

const categories = new Set(["Plumbing", "Electrical", "Cleaning", "Security", "Lift", "Other"]);
const statuses = new Set<Status>(["Open", "In Progress", "Resolved"]);
const priorities = new Set<Priority>(["Low", "Medium", "High"]);
const hashPassword = (password: string) => scryptSync(password, "society-maintenance", 32).toString("hex");
const now = () => new Date().toISOString();
export const overdueDays = Number(process.env.OVERDUE_THRESHOLD_DAYS ?? 3);

// ── Valid status transitions: Admin can skip directly to Resolved ─────────────
const allowedTransitions: Record<Status, Status[]> = {
  "Open": ["In Progress", "Resolved"],
  "In Progress": ["Resolved"],
  "Resolved": [],
};

// ── Seed data ────────────────────────────────────────────────────────────────

const users: UserRecord[] = [
  { id: 1, name: "Maya Shah",   email: "maya@society.local",  passwordHash: hashPassword("resident123"), role: "resident", flatNumber: "A-402" },
  { id: 2, name: "Rohan Mehta", email: "admin@society.local", passwordHash: hashPassword("admin12345"),  role: "admin",    flatNumber: "Office" },
];
const complaints: ComplaintRecord[] = [
  {
    id: 1001, residentId: 1, category: "Electrical",
    description: "The corridor light outside Flat A-402 flickers repeatedly after sunset.",
    photoUrl: null, status: "In Progress", priority: "High",
    createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    history: [
      { id: 1, oldStatus: null, newStatus: "Open", actorName: "Maya Shah", note: "Hallway light is unstable in the evenings.", createdAt: new Date(Date.now() - 4 * 86400000).toISOString() },
      { id: 2, oldStatus: "Open", newStatus: "In Progress", actorName: "Rohan Mehta", note: "Electrician assigned for inspection.", createdAt: new Date(Date.now() - 2 * 3600000).toISOString() },
    ],
  },
  {
    id: 1002, residentId: 1, category: "Plumbing",
    description: "Water leaking from the pipe under the kitchen sink, causing dampness on the cabinet floor.",
    photoUrl: null, status: "Open", priority: "Medium",
    createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 6 * 86400000).toISOString(),
    history: [
      { id: 3, oldStatus: null, newStatus: "Open", actorName: "Maya Shah", note: null, createdAt: new Date(Date.now() - 6 * 86400000).toISOString() },
    ],
  },
];
const notices: NoticeRecord[] = [
  { id: 1, title: "Water tank cleaning this Saturday", content: "Water supply will be paused from 10 AM to 1 PM while the overhead tank is cleaned. Please store water in advance.", isImportant: true, createdAt: now(), creatorName: "Rohan Mehta" },
  { id: 2, title: "Parking line repainting", content: "Visitor parking markings will be refreshed on Sunday morning.", isImportant: false, createdAt: new Date(Date.now() - 86400000).toISOString(), creatorName: "Rohan Mehta" },
];
const notifications: NotificationRecord[] = [
  {
    id: 1, userId: 1,
    message: 'Your complaint #1001 (Electrical) has been updated to "In Progress" — by Rohan Mehta. Note: Electrician assigned for inspection.',
    complaintId: 1001, read: false, createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
  {
    id: 2, userId: 1,
    message: '📢 New important notice: "Water tank cleaning this Saturday"',
    noticeId: 1, read: false, createdAt: now(),
  },
];

const sessions = new Map<string, number>();
let nextUserId    = 3;
let nextComplaintId = 1003;
let nextHistoryId = 4;
let nextNoticeId  = 3;
let nextNotifId   = 3;

// ── Helpers ───────────────────────────────────────────────────────────────────

function safeUser(user: UserRecord) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, flatNumber: user.flatNumber };
}
function isOverdue(complaint: ComplaintRecord) {
  return complaint.status !== "Resolved" && Date.now() - new Date(complaint.createdAt).getTime() > overdueDays * 86400000;
}
function toComplaint(complaint: ComplaintRecord) {
  const resident = users.find((u) => u.id === complaint.residentId);
  return {
    id: complaint.id, category: complaint.category, description: complaint.description,
    photoUrl: complaint.photoUrl, status: complaint.status, priority: complaint.priority,
    residentName: resident?.name ?? null, flatNumber: resident?.flatNumber ?? null,
    createdAt: complaint.createdAt, updatedAt: complaint.updatedAt, overdue: isOverdue(complaint),
  };
}
function currentUser(authorization?: string): UserRecord | undefined {
  const token = authorization?.replace(/^Bearer\s+/i, "");
  const id = token ? sessions.get(token) : undefined;
  return users.find((u) => u.id === id);
}
function requireUser(authorization: string | undefined): UserRecord | null {
  return currentUser(authorization) ?? null;
}
function parseId(input: string | string[] | undefined) {
  return Number(Array.isArray(input) ? input[0] : input);
}
function createNotification(userId: number, message: string, extra?: { complaintId?: number; noticeId?: number }) {
  notifications.push({
    id: nextNotifId++,
    userId,
    message,
    complaintId: extra?.complaintId,
    noticeId: extra?.noticeId,
    read: false,
    createdAt: now(),
  });
}

// ── Router ────────────────────────────────────────────────────────────────────

const router: IRouter = Router();

// ── Auth ──────────────────────────────────────────────────────────────────────

router.post("/auth/register", (req, res): void => {
  const { name, email, password, flatNumber } = req.body ?? {};
  if (
    typeof name !== "string" || typeof email !== "string" ||
    typeof password !== "string" || typeof flatNumber !== "string" ||
    name.trim().length < 2 || password.length < 8
  ) { res.status(400).json({ error: "Provide a name, valid email, password of at least 8 characters, and flat number." }); return; }
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    res.status(400).json({ error: "An account already exists for that email." }); return;
  }
  const user: UserRecord = {
    id: nextUserId++, name: name.trim(), email: email.trim().toLowerCase(),
    passwordHash: hashPassword(password), role: "resident", flatNumber: flatNumber.trim(),
  };
  users.push(user);
  const token = randomUUID(); sessions.set(token, user.id);
  res.status(201).json({ token, user: safeUser(user) });
});

router.post("/auth/login", (req, res): void => {
  const { email, password } = req.body ?? {};
  const user = typeof email === "string" ? users.find((u) => u.email === email.trim().toLowerCase()) : undefined;
  if (!user || typeof password !== "string" || !timingSafeEqual(Buffer.from(user.passwordHash), Buffer.from(hashPassword(password)))) {
    res.status(401).json({ error: "Invalid email or password." }); return;
  }
  const token = randomUUID(); sessions.set(token, user.id);
  res.json({ token, user: safeUser(user) });
});

router.get("/auth/me", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  res.json(safeUser(user));
});

// ── Notifications ─────────────────────────────────────────────────────────────

router.get("/notifications", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  const userNotifs = notifications
    .filter((n) => n.userId === user.id)
    .sort((a, b) => Number(a.read) - Number(b.read) || b.createdAt.localeCompare(a.createdAt));
  res.json(userNotifs);
});

router.patch("/notifications/:id/read", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  const notif = notifications.find((n) => n.id === parseId(req.params.id) && n.userId === user.id);
  if (!notif) { res.status(404).json({ error: "Notification not found." }); return; }
  notif.read = true;
  res.json(notif);
});

router.post("/notifications/read-all", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  notifications.filter((n) => n.userId === user.id).forEach((n) => { n.read = true; });
  res.json({ ok: true });
});

// ── Complaints ────────────────────────────────────────────────────────────────

router.get("/complaints", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  const category  = typeof req.query.category === "string" ? req.query.category : undefined;
  const status    = typeof req.query.status === "string" ? req.query.status : undefined;
  const dateFrom  = typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined;
  const dateTo    = typeof req.query.dateTo === "string" ? req.query.dateTo : undefined;
  const fromTime  = dateFrom ? new Date(dateFrom).getTime() : undefined;
  const toTime    = dateTo ? new Date(dateTo + "T23:59:59.999Z").getTime() : undefined;
  const visible = complaints.filter((item) => {
    if (user.role !== "admin" && item.residentId !== user.id) return false;
    if (category && item.category !== category) return false;
    if (status && item.status !== status) return false;
    const created = new Date(item.createdAt).getTime();
    if (fromTime && created < fromTime) return false;
    if (toTime && created > toTime) return false;
    return true;
  });
  res.json(visible.map(toComplaint).sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.createdAt.localeCompare(a.createdAt)));
});

router.post("/complaints", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user || user.role !== "resident") { res.status(403).json({ error: "Only residents can raise complaints." }); return; }
  const { category, description, photoUrl } = req.body ?? {};
  if (!categories.has(category) || typeof description !== "string" || description.trim().length < 10) {
    res.status(400).json({ error: "Choose a category and provide a detailed description (at least 10 characters)." }); return;
  }
  if (photoUrl != null && typeof photoUrl !== "string") {
    res.status(400).json({ error: "photoUrl must be a string." }); return;
  }
  const createdAt = now();
  const complaint: ComplaintRecord = {
    id: nextComplaintId++, residentId: user.id, category, description: description.trim(),
    photoUrl: photoUrl || null, status: "Open", priority: "Medium", createdAt, updatedAt: createdAt,
    history: [{ id: nextHistoryId++, oldStatus: null, newStatus: "Open", actorName: user.name, note: null, createdAt }],
  };
  complaints.push(complaint);
  res.status(201).json(toComplaint(complaint));
});

router.get("/complaints/:id", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  const complaint = complaints.find((c) => c.id === parseId(req.params.id));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  if (!complaint || (user.role !== "admin" && complaint.residentId !== user.id)) {
    res.status(404).json({ error: "Complaint not found." }); return;
  }
  res.json({ ...toComplaint(complaint), history: complaint.history });
});

router.patch("/complaints/:id", async (req, res): Promise<void> => {
  const user = requireUser(req.header("authorization"));
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Only admins can update complaints." }); return; }
  const complaint = complaints.find((c) => c.id === parseId(req.params.id));
  if (!complaint) { res.status(404).json({ error: "Complaint not found." }); return; }

  const { status, priority, note } = req.body ?? {};

  if (priority != null && !priorities.has(priority)) {
    res.status(400).json({ error: "Invalid priority." }); return;
  }
  if (status != null) {
    if (!statuses.has(status)) { res.status(400).json({ error: "Invalid status." }); return; }
    const allowed = allowedTransitions[complaint.status];
    if (!allowed.includes(status as Status)) {
      res.status(400).json({ error: `Cannot transition from ${complaint.status} to ${status}. Allowed: ${allowed.join(", ") || "none (resolved complaints are closed)"}` }); return;
    }
    if (status !== complaint.status) {
      const oldStatus = complaint.status;
      const noteText = typeof note === "string" && note.trim() ? note.trim() : null;
      const changedAt = now();
      complaint.history.push({ id: nextHistoryId++, oldStatus, newStatus: status as Status, actorName: user.name, note: noteText, createdAt: changedAt });
      complaint.status = status as Status;
      complaint.updatedAt = changedAt;

      // Create in-app notification for the resident
      const resident = users.find((u) => u.id === complaint.residentId);
      if (resident) {
        const notifMsg = `Your complaint #${complaint.id} (${complaint.category}) has been updated to "${status}" by ${user.name}${noteText ? `. Note: "${noteText}"` : ''}`;
        createNotification(resident.id, notifMsg, { complaintId: complaint.id });

        // Also send email (non-blocking)
        void sendStatusChangeEmail({
          to: resident.email, residentName: resident.name,
          category: complaint.category,
          complaintId: complaint.id, description: complaint.description,
          oldStatus, newStatus: status, actorName: user.name, note: noteText,
          timestamp: changedAt,
        });
      }
    }
  }
  if (priority != null) complaint.priority = priority as Priority;
  complaint.updatedAt = now();
  res.json({ ...toComplaint(complaint), history: complaint.history });
});

router.delete("/complaints/:id", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  const id = parseId(req.params.id);
  const index = complaints.findIndex((c) => c.id === id);
  if (index === -1) { res.status(404).json({ error: "Complaint not found." }); return; }
  const complaint = complaints[index];
  if (user.role !== "admin") {
    if (complaint.residentId !== user.id) { res.status(403).json({ error: "You can only delete your own complaints." }); return; }
    if (complaint.status !== "Open") { res.status(403).json({ error: "Only Open complaints can be deleted." }); return; }
  }
  complaints.splice(index, 1);
  res.sendStatus(204);
});

// ── Notices ───────────────────────────────────────────────────────────────────

router.get("/notices", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user) { res.status(401).json({ error: "Sign in is required." }); return; }
  res.json([...notices].sort((a, b) => Number(b.isImportant) - Number(a.isImportant) || b.createdAt.localeCompare(a.createdAt)));
});

router.post("/notices", async (req, res): Promise<void> => {
  const user = requireUser(req.header("authorization"));
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Only admins can publish notices." }); return; }
  const { title, content, isImportant } = req.body ?? {};
  if (
    typeof title !== "string" || typeof content !== "string" || typeof isImportant !== "boolean" ||
    title.trim().length < 3 || content.trim().length < 5
  ) { res.status(400).json({ error: "Provide a title, message, and importance setting." }); return; }

  const notice: NoticeRecord = { id: nextNoticeId++, title: title.trim(), content: content.trim(), isImportant, createdAt: now(), creatorName: user.name };
  notices.push(notice);
  res.status(201).json(notice);

  // Create in-app notifications for all residents + send emails for important notices
  const residents = users.filter((u) => u.role === "resident");
  for (const resident of residents) {
    if (isImportant) {
      createNotification(
        resident.id,
        `📢 New important notice: "${notice.title}" — from ${user.name}`,
        { noticeId: notice.id }
      );
      void sendImportantNoticeEmail({
        to: resident.email, residentName: resident.name,
        noticeTitle: notice.title, noticeContent: notice.content, postedBy: user.name,
        timestamp: notice.createdAt,
      });
    } else {
      createNotification(
        resident.id,
        `New notice from ${user.name}: "${notice.title}"`,
        { noticeId: notice.id }
      );
    }
  }
});

// ── Admin stats ───────────────────────────────────────────────────────────────

router.get("/admin/stats", (req, res): void => {
  const user = requireUser(req.header("authorization"));
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Only admins can view dashboard statistics." }); return; }
  const byStatus: Record<string, number> = { Open: 0, "In Progress": 0, Resolved: 0 };
  const byCategory: Record<string, number> = {};
  for (const c of complaints) {
    byStatus[c.status]++;
    byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
  }
  const overdueComplaints = complaints.filter(isOverdue);
  const recent = [...complaints]
    .map(toComplaint)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
  res.json({ byStatus, byCategory, overdueCount: overdueComplaints.length, overdueThresholdDays: overdueDays, recentComplaints: recent });
});

export default router;
