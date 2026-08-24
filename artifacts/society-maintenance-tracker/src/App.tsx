import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  Info,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UsersRound,
  Wrench,
  X,
  Home,
  FileText,
} from 'lucide-react';
import {
  ComplaintCategory,
  ComplaintStatus,
  getGetComplaintsQueryKey,
  getGetCurrentUserQueryKey,
  getGetDashboardStatsQueryKey,
  getGetNoticesQueryKey,
  getGetComplaintQueryKey,
  useCreateComplaint,
  useCreateNotice,
  useDeleteComplaint,
  useGetComplaints,
  useGetComplaint,
  useGetCurrentUser,
  useGetDashboardStats,
  useGetNotices,
  useHealthCheck,
  useLogin,
  useRegister,
  useUpdateComplaint,
  type Complaint,
  type ComplaintDetail,
  type ComplaintHistory,
  type User,
  setAuthTokenGetter,
} from '@workspace/api-client-react';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Form } from '@/components/ui/form';
import { useForm } from 'react-hook-form';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000 } },
});

const TOKEN_KEY = 'homehub-token';
const categories = Object.values(ComplaintCategory);
const statuses = Object.values(ComplaintStatus);

// Valid status transitions — admin can skip directly to Resolved
const nextStatuses: Record<string, string[]> = {
  'Open': ['In Progress', 'Resolved'],
  'In Progress': ['Resolved'],
  'Resolved': [],
};

function formatDate(value?: string, long = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', long
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { day: 'numeric', month: 'short' }).format(date);
}

function initials(name?: string) {
  return (name || 'Resident').split(' ').map((word) => word[0]).slice(0, 2).join('').toUpperCase();
}

function categorySymbol(category: string) {
  const symbols: Record<string, string> = {
    Plumbing: 'PL', Electrical: 'EL', Cleaning: 'CL', Security: 'SE', Lift: 'LI', Other: 'OT',
  };
  return symbols[category] || 'OT';
}

function statusTone(status: string) {
  if (status === 'Resolved') return 'bg-[#d4ede0] text-[#14532d]';
  if (status === 'In Progress') return 'bg-[#f8ead2] text-[#9b6420]';
  return 'bg-[#e5eee8] text-[#2d5a3d]';
}

function priorityTone(priority: string) {
  if (priority === 'High') return 'text-[#c65442] bg-[#f9e3dd]';
  if (priority === 'Medium') return 'text-[#9b6420] bg-[#f8ead2]';
  return 'text-[#2d5a3d] bg-[#e0f0e6]';
}

// ── In-app notifications ──────────────────────────────────────────────────────

type AppNotification = {
  id: number;
  message: string;
  complaintId?: number;
  noticeId?: number;
  read: boolean;
  createdAt: string;
};

function getToken() { return sessionStorage.getItem(TOKEN_KEY); }

function useNotifications(isAdmin: boolean) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const fetch_ = useCallback(async () => {
    if (isAdmin) return; // Admin doesn't receive notifications
    const token = getToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/notifications', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setNotifications(await res.json());
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => {
    void fetch_();
    const interval = setInterval(() => void fetch_(), 30000);
    return () => clearInterval(interval);
  }, [fetch_]);

  async function markAllRead() {
    const token = getToken();
    if (!token) return;
    await fetch('/api/notifications/read-all', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  async function markRead(id: number) {
    const token = getToken();
    if (!token) return;
    await fetch(`/api/notifications/${id}/read`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } });
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  return { notifications, unreadCount, loading, markAllRead, markRead, refetch: fetch_ };
}

// ── Notification Bell ─────────────────────────────────────────────────────────

function NotificationBell({ isAdmin }: { isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, markAllRead, markRead } = useNotifications(isAdmin);
  const [, setLocation] = useLocation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  if (isAdmin) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-full border border-[#c5e8d4] bg-[#eef8f2] text-[#1e7a45] transition-colors hover:bg-[#d4ede0]"
        aria-label="Notifications"
        data-testid="button-notification-bell"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[#1e7a45] text-[9px] font-extrabold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[340px] rounded-2xl border border-[#c5e8d4] bg-white shadow-2xl" data-testid="panel-notifications">
          <div className="flex items-center justify-between border-b border-[#e0f0e6] px-4 py-3">
            <p className="font-bold text-[#0d3922] text-sm">Notifications</p>
            {unreadCount > 0 && (
              <button onClick={() => void markAllRead()} className="text-[11px] font-bold text-[#1e7a45] hover:underline">Mark all read</button>
            )}
          </div>
          <div className="max-h-[380px] overflow-y-auto divide-y divide-[#eef8f2]">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <Bell size={28} className="text-[#c5e8d4]" />
                <p className="text-sm text-[#6b8c76]">You're all caught up!</p>
              </div>
            ) : notifications.map((notif) => (
              <button
                key={notif.id}
                onClick={() => {
                  void markRead(notif.id);
                  setOpen(false);
                  if (notif.complaintId) setLocation(`/complaints/${notif.complaintId}`);
                  else if (notif.noticeId) setLocation('/notices');
                }}
                data-testid={`notif-${notif.id}`}
                className={`w-full px-4 py-3 text-left transition-colors hover:bg-[#eef8f2] ${notif.read ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start gap-3">
                  {!notif.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#1e7a45]" />}
                  {notif.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-transparent" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-5 text-[#0d3922]">{notif.message}</p>
                    <p className="mt-1 text-[10px] text-[#6b8c76]">{formatDate(notif.createdAt, true)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared UI primitives ──────────────────────────────────────────────────────

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-[0_4px_14px_rgba(0,0,0,.25)]">
        <Building2 size={21} strokeWidth={2.2} />
      </div>
      {!compact && (
        <div>
          <p className="font-display text-[20px] font-bold leading-none tracking-[-0.02em] text-white">
            Home<span className="text-[#5de28e]">Hub</span>
          </p>
          <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[.2em] text-white/55">Society Maintenance Tracker</p>
        </div>
      )}
    </div>
  );
}

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return <label htmlFor={htmlFor} className="mb-2 block text-[11px] font-extrabold uppercase tracking-[.12em] text-[#4a6b55]">{children}</label>;
}

function TextInput({ id, ...props }: InputHTMLAttributes<HTMLInputElement> & { id: string }) {
  return <input id={id} className="h-12 w-full rounded-xl border border-[#c5e8d4] bg-white px-4 text-sm text-[#0d3922] outline-none transition-colors placeholder:text-[#9bbba8] focus:border-[#1e7a45] focus:ring-2 focus:ring-[#1e7a45]/10" {...props} />;
}

function TextArea({ id, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { id: string }) {
  return <textarea id={id} className="min-h-[124px] w-full resize-y rounded-xl border border-[#c5e8d4] bg-white px-4 py-3 text-sm leading-6 text-[#0d3922] outline-none transition-colors placeholder:text-[#9bbba8] focus:border-[#1e7a45] focus:ring-2 focus:ring-[#1e7a45]/10" {...props} />;
}

function SelectInput({ id, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { id: string }) {
  return (
    <div className="relative">
      <select id={id} className="h-12 w-full appearance-none rounded-xl border border-[#c5e8d4] bg-white px-4 pr-10 text-sm text-[#0d3922] outline-none transition-colors focus:border-[#1e7a45] focus:ring-2 focus:ring-[#1e7a45]/10" {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-4 text-[#6b8c76]" size={16} />
    </div>
  );
}

function PrimaryButton({ children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1e7a45] px-4 text-sm font-bold text-white shadow-[0_4px_14px_rgba(30,122,69,.3)] transition-all hover:-translate-y-0.5 hover:bg-[#166036] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${className}`} {...props}>{children}</button>;
}

function QuietButton({ children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#c5e8d4] bg-white px-3 text-sm font-bold text-[#2d5a3d] transition-colors hover:border-[#9dccb2] hover:bg-[#eef8f2] disabled:opacity-50 ${className}`} {...props}>{children}</button>;
}

function DangerButton({ children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#f9c8c0] bg-[#fff5f3] px-3 text-sm font-bold text-[#b64b3c] transition-colors hover:bg-[#f9e3dd] disabled:opacity-50 ${className}`} {...props}>{children}</button>;
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[.08em] ${statusTone(status)}`}>
      <span className="size-1.5 rounded-full bg-current" />{status}
    </span>
  );
}

// ── Demo credentials banner ───────────────────────────────────────────────────

function DemoBanner({ role }: { role: 'resident' | 'admin' }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const isAdmin = role === 'admin';
  return (
    <div className={`relative mb-6 rounded-xl border px-4 py-3.5 text-sm ${isAdmin ? 'border-[#e8c986] bg-[#fffaf0] text-[#7a5e1a]' : 'border-[#b8ddc8] bg-[#eaf7f0] text-[#1a5c38]'}`} data-testid="banner-demo-credentials">
      <button onClick={() => setHidden(true)} className="absolute right-3 top-3 opacity-50 hover:opacity-100" aria-label="Dismiss"><X size={14} /></button>
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-[10px] font-extrabold uppercase tracking-[.1em]">{isAdmin ? 'Admin demo credentials' : 'Demo credentials'}</span>
        <span className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[.08em] ${isAdmin ? 'bg-[#f5c670]/30 text-[#9b6420]' : 'bg-[#1e7a45]/15 text-[#1e7a45]'}`}>{isAdmin ? 'Admin' : 'Residents'}</span>
      </div>
      <p>Email: <code className="font-mono font-bold">{isAdmin ? 'admin@society.local' : 'maya@society.local'}</code></p>
      <p className="mt-0.5">Password: <code className="font-mono font-bold">{isAdmin ? 'admin12345' : 'resident123'}</code></p>
    </div>
  );
}

// ── Delete confirmation modal ─────────────────────────────────────────────────

function ConfirmDeleteModal({ onConfirm, onCancel, isPending }: { onConfirm: () => void; onCancel: () => void; isPending: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d3922]/40 p-4 backdrop-blur-sm" data-testid="modal-confirm-delete">
      <div className="w-full max-w-sm rounded-2xl border border-[#e0f0e6] bg-white p-6 shadow-2xl">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#f9e3dd] text-[#c65442]"><Trash2 size={22} /></div>
        <h3 className="mt-4 font-display text-xl text-[#0d3922]">Delete this complaint?</h3>
        <p className="mt-2 text-sm leading-6 text-[#4a6b55]">This action cannot be undone. The complaint and its full history will be permanently removed.</p>
        <div className="mt-6 flex gap-3">
          <QuietButton onClick={onCancel} className="flex-1" disabled={isPending}>Cancel</QuietButton>
          <DangerButton onClick={onConfirm} className="flex-1" disabled={isPending} data-testid="button-confirm-delete">
            {isPending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            {isPending ? 'Deleting…' : 'Delete'}
          </DangerButton>
        </div>
      </div>
    </div>
  );
}

// ── Photo upload ──────────────────────────────────────────────────────────────

function PhotoUpload({ value, onChange }: { value: string; onChange: (dataUrl: string) => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(value || '');

  function handleFile(file: File | undefined) {
    if (!file) return;
    // Warn if file is very large (>5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Photo is too large. Please choose an image under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setPreview(dataUrl);
      onChange(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function clearPhoto() {
    setPreview('');
    onChange('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  return (
    <div className="space-y-3">
      {/* Single input without capture — browser shows native sheet (camera + gallery) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        id="complaint-photo-input"
        data-testid="input-complaint-photo"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {preview ? (
        <div className="relative">
          <img src={preview} alt="Complaint photo preview" className="h-48 w-full rounded-xl object-cover border border-[#c5e8d4]" data-testid="preview-complaint-photo" />
          <button type="button" onClick={clearPhoto} data-testid="button-remove-photo" className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[#0d3922]/70 text-white hover:bg-[#0d3922]"><X size={14} /></button>
        </div>
      ) : (
        <label htmlFor="complaint-photo-input" className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[#b8ddc8] bg-[#eef8f2] px-6 py-8 transition-colors hover:border-[#1e7a45] hover:bg-[#d4ede0]" data-testid="label-photo-upload">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#1e7a45]/10 text-[#1e7a45]"><Camera size={22} /></div>
          <div className="text-center">
            <p className="text-sm font-bold text-[#1a5c38]">Tap to take a photo or choose from gallery</p>
            <p className="mt-1 text-xs text-[#6b8c76]">JPG, PNG, HEIC up to 5 MB</p>
          </div>
        </label>
      )}
    </div>
  );
}

// ── App shell ─────────────────────────────────────────────────────────────────

function AppShell({ children, title, eyebrow, user }: { children: ReactNode; title: string; eyebrow: string; user: User }) {
  const [location, setLocation] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: health } = useHealthCheck();
  const isAdmin = user.role === 'admin';

  const links = [
    { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { href: '/complaints', label: isAdmin ? 'All complaints' : 'My complaints', icon: ClipboardList },
    { href: isAdmin ? '/admin/notices' : '/notices', label: isAdmin ? 'Manage notices' : 'Notice board', icon: Megaphone },
  ];

  const nav = (
    <nav className="space-y-1" aria-label="Main navigation">
      {links.map(({ href, label, icon: Icon }) => {
        const active = location === href || (href === '/complaints' && location.startsWith('/complaints/'));
        return (
          <Link href={href} key={href} data-testid={`link-${label.toLowerCase().replace(/\s/g, '-')}`}
            className={`group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${active ? 'bg-[#1e7a45] text-white shadow-[0_4px_14px_rgba(30,122,69,.35)]' : 'text-white/60 hover:bg-white/10 hover:text-white'}`}
            onClick={() => setMobileOpen(false)}>
            <Icon size={18} strokeWidth={active ? 2.4 : 1.8} />
            <span>{label}</span>
            {active && <span className="ml-auto size-1.5 rounded-full bg-[#5de28e]" />}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-[100dvh] bg-[#f5faf7]">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-[252px] flex-col bg-[#0d3922] px-5 py-6 transition-transform duration-300 md:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Logo />
        <div className="mt-3">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[.12em] ${isAdmin ? 'bg-[#f5c670]/20 text-[#f5c670]' : 'bg-[#5de28e]/20 text-[#5de28e]'}`}>
            {isAdmin ? '⚡ Admin' : '🏠 Resident'} · {user.flatNumber}
          </span>
        </div>
        <div className="mt-8 flex-1">{nav}</div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-white/50">
            <span className={`size-2 rounded-full ${health?.status === 'ok' ? 'bg-[#5de28e]' : 'bg-[#f5c670] animate-pulse'}`} />
            System status
          </div>
          <p className="mt-2 text-xs leading-5 text-white/60">{health?.status === 'ok' ? 'All systems running.' : 'Checking connection…'}</p>
        </div>
        <button
          onClick={() => { sessionStorage.removeItem(TOKEN_KEY); queryClient.clear(); setLocation('/login'); }}
          data-testid="button-sign-out"
          className="mt-4 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut size={18} /><span>Sign out</span>
        </button>
      </aside>
      {mobileOpen && <button aria-label="Close menu" className="fixed inset-0 z-20 bg-[#0d3922]/35 md:hidden" onClick={() => setMobileOpen(false)} />}
      <div className="md:pl-[252px]">
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-[#d4ede0]/80 bg-white/90 px-5 backdrop-blur-md md:px-10">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-[#2d5a3d] md:hidden"><Menu size={21} /></button>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[.13em] text-[#1e7a45]">{eyebrow}</p>
              <h1 className="mt-0.5 font-display text-[22px] font-semibold tracking-[-0.025em] text-[#0d3922]">{title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell isAdmin={isAdmin} />
            <Link href="/dashboard" className="group flex items-center gap-3 rounded-xl p-1">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-bold text-[#0d3922]">{user.name}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[.1em] text-[#6b8c76]">{isAdmin ? 'Building admin' : `Flat ${user.flatNumber}`}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-full bg-[#d4ede0] text-xs font-extrabold text-[#14532d] transition-colors group-hover:bg-[#1e7a45] group-hover:text-white" data-testid="avatar-current-user">
                {initials(user.name)}
              </div>
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-5 py-8 md:px-10 md:py-10">{children}</main>
      </div>
    </div>
  );
}

function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="space-y-6" data-testid="loading-state">
      <div className="h-8 w-52 animate-pulse rounded-lg bg-[#d4ede0]" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#d4ede0]" />)}</div>
      <p className="text-[11px] uppercase tracking-[.14em] text-[#6b8c76] animate-pulse">{label}…</p>
    </div>
  );
}

function ErrorState({ onRetry, label = 'We could not load this view.' }: { onRetry?: () => void; label?: string }) {
  return (
    <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-[#d4ede0] bg-white p-8 text-center" data-testid="error-state">
      <div className="flex size-12 items-center justify-center rounded-full bg-[#f9e3dd] text-[#c65442]"><AlertCircle size={23} /></div>
      <h2 className="mt-4 font-display text-xl text-[#0d3922]">A small hiccup</h2>
      <p className="mt-2 max-w-sm text-sm text-[#4a6b55]">{label}</p>
      {onRetry && <QuietButton onClick={onRetry} className="mt-5"><RefreshCw size={15} />Try again</QuietButton>}
    </div>
  );
}

function EmptyState({ icon: Icon, title, body, action }: { icon: typeof Wrench; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#c5e8d4] bg-white p-8 text-center" data-testid="empty-state">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-[#eef8f2] text-[#1e7a45]"><Icon size={25} strokeWidth={1.7} /></div>
      <h2 className="mt-5 font-display text-2xl text-[#0d3922]">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#4a6b55]">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

function ProtectedLayout({ title, eyebrow, children }: { title: string; eyebrow: string; children: (user: User) => ReactNode }) {
  const currentUser = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey() } });
  if (currentUser.isLoading) return <div className="min-h-[100dvh] bg-[#f5faf7] p-6 md:p-12"><LoadingState label="Opening HomeHub" /></div>;
  if (currentUser.isError || !currentUser.data) return (
    <div className="min-h-[100dvh] bg-[#f5faf7] p-6 md:p-12">
      <ErrorState label="Please sign in to continue." />
      <div className="mt-4 text-center"><Link href="/login" className="text-sm font-bold text-[#1e7a45] hover:underline">Go to sign in</Link></div>
    </div>
  );
  return <AppShell user={currentUser.data} title={title} eyebrow={eyebrow}>{children(currentUser.data)}</AppShell>;
}

// ── Auth layout ───────────────────────────────────────────────────────────────

function AuthLayout({ children, adminMode = false }: { children: ReactNode; adminMode?: boolean }) {
  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[minmax(380px,0.9fr)_1.1fr]">
      {/* Left panel — HomeHub branded */}
      <section className="relative hidden overflow-hidden lg:flex lg:flex-col bg-[#0d3922]">
        {/* Decorative circles */}
        <div className="absolute -right-32 -top-32 size-[500px] rounded-full border border-white/8" />
        <div className="absolute -right-16 -top-16 size-[300px] rounded-full border border-white/8" />
        <div className="absolute bottom-0 left-0 right-0 h-[55%] bg-gradient-to-t from-[#0a2e1c]/90 to-transparent" />
        {/* Building photo effect using gradient layers */}
        <div className="absolute inset-0 opacity-30"
          style={{ background: 'radial-gradient(ellipse at 60% 40%, #1a6b3c 0%, transparent 70%), radial-gradient(ellipse at 20% 80%, #0a3320 0%, transparent 60%)' }}
        />
        {/* Apartment building silhouette */}
        <div className="absolute bottom-0 left-0 right-0 flex items-end justify-center overflow-hidden opacity-25">
          <svg viewBox="0 0 400 280" className="w-full" fill="currentColor" style={{ color: '#1e7a45' }}>
            {/* Building blocks to simulate apartment complex */}
            <rect x="20" y="80" width="70" height="200" rx="3" />
            <rect x="95" y="120" width="50" height="160" rx="3" />
            <rect x="150" y="50" width="90" height="230" rx="3" />
            <rect x="245" y="90" width="65" height="190" rx="3" />
            <rect x="315" y="130" width="70" height="150" rx="3" />
            {/* Windows */}
            <rect x="30" y="95" width="12" height="10" rx="1" fill="#5de28e" opacity=".6" />
            <rect x="50" y="95" width="12" height="10" rx="1" fill="#5de28e" opacity=".4" />
            <rect x="70" y="95" width="12" height="10" rx="1" fill="#5de28e" opacity=".7" />
            <rect x="30" y="115" width="12" height="10" rx="1" fill="#5de28e" opacity=".3" />
            <rect x="50" y="115" width="12" height="10" rx="1" fill="#5de28e" opacity=".6" />
            <rect x="70" y="115" width="12" height="10" rx="1" fill="#5de28e" opacity=".5" />
            <rect x="160" y="65" width="14" height="11" rx="1" fill="#5de28e" opacity=".6" />
            <rect x="180" y="65" width="14" height="11" rx="1" fill="#5de28e" opacity=".4" />
            <rect x="200" y="65" width="14" height="11" rx="1" fill="#5de28e" opacity=".7" />
            <rect x="220" y="65" width="14" height="11" rx="1" fill="#5de28e" opacity=".3" />
            <rect x="160" y="85" width="14" height="11" rx="1" fill="#5de28e" opacity=".5" />
            <rect x="200" y="85" width="14" height="11" rx="1" fill="#5de28e" opacity=".6" />
            <rect x="220" y="85" width="14" height="11" rx="1" fill="#5de28e" opacity=".4" />
            <rect x="255" y="105" width="12" height="10" rx="1" fill="#5de28e" opacity=".7" />
            <rect x="275" y="105" width="12" height="10" rx="1" fill="#5de28e" opacity=".4" />
            <rect x="295" y="105" width="12" height="10" rx="1" fill="#5de28e" opacity=".6" />
            <rect x="325" y="145" width="12" height="10" rx="1" fill="#5de28e" opacity=".5" />
            <rect x="345" y="145" width="12" height="10" rx="1" fill="#5de28e" opacity=".7" />
            <rect x="365" y="145" width="12" height="10" rx="1" fill="#5de28e" opacity=".3" />
          </svg>
        </div>
        {/* Content */}
        <div className="relative z-10 flex h-full flex-col p-10">
          <Logo />
          <div className="mt-auto max-w-[400px] pb-10">
            <h2 className="font-display text-[46px] leading-[1.05] tracking-[-0.04em] text-white">
              Smarter living,<br />smoother society.
            </h2>
            <p className="mt-5 text-sm leading-7 text-white/65">
              Report issues, track progress, and stay informed<br />— all in one place.
            </p>
            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/12 pt-8">
              {[
                { icon: FileText, label: 'Report', sub: 'Raise maintenance issues in seconds' },
                { icon: Clock3, label: 'Track', sub: 'Monitor status in real-time' },
                { icon: Bell, label: 'Stay Informed', sub: 'Get updates and important notices' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="flex flex-col items-center gap-2 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white">
                    <Icon size={19} strokeWidth={1.8} />
                  </div>
                  <p className="text-[11px] font-bold text-white">{label}</p>
                  <p className="text-[10px] leading-4 text-white/50">{sub}</p>
                </div>
              ))}
            </div>
            <p className="mt-8 text-[11px] text-white/40">
              <ShieldCheck size={11} className="mr-1 inline" />Secure &nbsp;•&nbsp; Transparent &nbsp;•&nbsp; Reliable
            </p>
          </div>
        </div>
      </section>

      {/* Right panel — form area */}
      <section className="flex items-center justify-center bg-white px-6 py-12 sm:px-10">
        <div className="absolute left-6 top-6 lg:hidden"><Logo compact /></div>
        {children}
      </section>
    </div>
  );
}

// ── Login page (resident) ─────────────────────────────────────────────────────

type LoginValues = { email: string; password: string };
function LoginPage() {
  const [, setLocation] = useLocation();
  const login = useLogin();
  const form = useForm<LoginValues>({ defaultValues: { email: '', password: '' } });

  return (
    <AuthLayout>
      <div className="w-full max-w-[420px]">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#eef8f2] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.13em] text-[#1e7a45]">
            <ShieldCheck size={12} />Secure resident access
          </span>
          <h1 className="mt-5 font-display text-[40px] font-bold leading-[1.05] tracking-[-0.04em] text-[#0d3922]">Welcome back!</h1>
          <p className="mt-3 text-sm leading-6 text-[#4a6b55]">Sign in to continue to your community dashboard</p>
        </div>
        <DemoBanner role="resident" />
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => login.mutate({ data: values }, {
              onSuccess: (result) => {
                sessionStorage.setItem(TOKEN_KEY, result.token);
                queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
                setLocation('/dashboard');
              },
            }))}
            className="space-y-5"
          >
            <div>
              <FieldLabel htmlFor="login-email">Email address</FieldLabel>
              <TextInput id="login-email" type="email" placeholder="you@example.com" data-testid="input-login-email" {...form.register('email', { required: true })} />
            </div>
            <div>
              <FieldLabel htmlFor="login-password">Password</FieldLabel>
              <TextInput id="login-password" type="password" placeholder="Enter your password" data-testid="input-login-password" {...form.register('password', { required: true })} />
            </div>
            {login.isError && (
              <p className="rounded-xl bg-[#f9e3dd] px-3 py-2.5 text-xs font-semibold text-[#b64b3c]" data-testid="status-login-error">
                That sign-in did not work. Check your details and try again.
              </p>
            )}
            <PrimaryButton type="submit" className="h-12 w-full" disabled={login.isPending} data-testid="button-submit-login">
              {login.isPending ? <Loader2 size={17} className="animate-spin" /> : <ShieldCheck size={17} />}
              {login.isPending ? 'Signing you in…' : 'Sign in to HomeHub'}
            </PrimaryButton>
          </form>
        </Form>
        <p className="mt-6 text-center text-sm text-[#4a6b55]">New to your society? <Link href="/register" className="font-bold text-[#1e7a45] hover:underline">Create an account</Link></p>
        <div className="mt-4 border-t border-[#d4ede0] pt-4">
          <Link href="/admin/login" data-testid="link-admin-login" className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#d4ede0] bg-[#f5faf7] py-3 text-sm font-bold text-[#2d5a3d] transition-colors hover:bg-[#eef8f2]">
            <ShieldCheck size={16} />Sign in as Administrator
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}

// ── Admin login page ──────────────────────────────────────────────────────────

function AdminLoginPage() {
  const [, setLocation] = useLocation();
  const login = useLogin();
  const form = useForm<LoginValues>({ defaultValues: { email: '', password: '' } });

  return (
    <AuthLayout adminMode>
      <div className="w-full max-w-[420px]">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#fff8e6] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.13em] text-[#9b6420]">
            <ShieldCheck size={12} />Admin access only
          </span>
          <h1 className="mt-5 font-display text-[40px] font-bold leading-[1.05] tracking-[-0.04em] text-[#0d3922]">Admin sign in.</h1>
          <p className="mt-3 text-sm leading-6 text-[#4a6b55]">Access the building dashboard, manage all complaints, and publish notices.</p>
        </div>
        <DemoBanner role="admin" />
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => login.mutate({ data: values }, {
              onSuccess: (result) => {
                if (result.user.role !== 'admin') {
                  form.setError('email', { message: 'not-admin' });
                  sessionStorage.removeItem(TOKEN_KEY);
                  return;
                }
                sessionStorage.setItem(TOKEN_KEY, result.token);
                queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
                setLocation('/dashboard');
              },
            }))}
            className="space-y-5"
          >
            <div>
              <FieldLabel htmlFor="admin-login-email">Admin email</FieldLabel>
              <TextInput id="admin-login-email" type="email" placeholder="admin@society.local" data-testid="input-admin-login-email" {...form.register('email', { required: true })} />
            </div>
            <div>
              <FieldLabel htmlFor="admin-login-password">Password</FieldLabel>
              <TextInput id="admin-login-password" type="password" placeholder="Enter admin password" data-testid="input-admin-login-password" {...form.register('password', { required: true })} />
            </div>
            {(login.isError || form.formState.errors.email?.message === 'not-admin') && (
              <p className="rounded-xl bg-[#f9e3dd] px-3 py-2.5 text-xs font-semibold text-[#b64b3c]" data-testid="status-admin-login-error">
                {form.formState.errors.email?.message === 'not-admin' ? 'This account does not have admin access.' : 'That sign-in did not work. Check your credentials.'}
              </p>
            )}
            <PrimaryButton type="submit" className="h-12 w-full bg-[#0d3922] hover:bg-[#0a2e1c]" disabled={login.isPending} data-testid="button-submit-admin-login">
              {login.isPending ? <Loader2 size={17} className="animate-spin" /> : <ShieldCheck size={17} />}
              {login.isPending ? 'Signing you in…' : 'Sign in as admin'}
            </PrimaryButton>
          </form>
        </Form>
        <div className="mt-6 border-t border-[#d4ede0] pt-4 text-center">
          <Link href="/login" data-testid="link-resident-login" className="text-sm text-[#4a6b55] hover:text-[#0d3922]">
            Resident? <span className="font-bold text-[#1e7a45]">Sign in here</span>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}

// ── Register page ─────────────────────────────────────────────────────────────

type RegisterValues = { name: string; email: string; flatNumber: string; password: string };
function RegisterPage() {
  const [, setLocation] = useLocation();
  const register = useRegister();
  const form = useForm<RegisterValues>({ defaultValues: { name: '', email: '', flatNumber: '', password: '' } });
  return (
    <AuthLayout>
      <div className="w-full max-w-[460px]">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#eef8f2] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.13em] text-[#1e7a45]"><Sparkles size={13} />Create your account</span>
          <h1 className="mt-5 font-display text-[38px] font-bold leading-[1.05] tracking-[-0.04em] text-[#0d3922]">Join HomeHub.</h1>
          <p className="mt-3 text-sm leading-6 text-[#4a6b55]">Your flat, your requests, your updates — all in one place.</p>
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((values) => register.mutate({ data: values }, { onSuccess: (result) => { sessionStorage.setItem(TOKEN_KEY, result.token); queryClient.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() }); setLocation('/dashboard'); } }))} className="space-y-4">
            <div><FieldLabel htmlFor="register-name">Full name</FieldLabel><TextInput id="register-name" placeholder="Your name" data-testid="input-register-name" {...form.register('name', { required: true, minLength: 2 })} /></div>
            <div><FieldLabel htmlFor="register-email">Email address</FieldLabel><TextInput id="register-email" type="email" placeholder="you@example.com" data-testid="input-register-email" {...form.register('email', { required: true })} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><FieldLabel htmlFor="register-flat">Flat number</FieldLabel><TextInput id="register-flat" placeholder="A-402" data-testid="input-register-flat" {...form.register('flatNumber', { required: true })} /></div>
              <div><FieldLabel htmlFor="register-password">Password</FieldLabel><TextInput id="register-password" type="password" placeholder="8+ characters" data-testid="input-register-password" {...form.register('password', { required: true, minLength: 8 })} /></div>
            </div>
            {register.isError && <p className="rounded-xl bg-[#f9e3dd] px-3 py-2.5 text-xs font-semibold text-[#b64b3c]" data-testid="status-register-error">We could not create that account. Please check the details.</p>}
            <PrimaryButton type="submit" className="mt-2 h-12 w-full" disabled={register.isPending} data-testid="button-submit-register">
              {register.isPending ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
              {register.isPending ? 'Creating your account…' : 'Create resident account'}
            </PrimaryButton>
          </form>
        </Form>
        <p className="mt-7 text-center text-sm text-[#4a6b55]">Already have access? <Link href="/login" className="font-bold text-[#1e7a45] hover:underline">Sign in</Link></p>
      </div>
    </AuthLayout>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, detail, icon: Icon, tone = 'green' }: { label: string; value: string | number; detail: string; icon: typeof Wrench; tone?: 'green' | 'teal' | 'gold' }) {
  const colors = {
    green: 'bg-[#eef8f2] text-[#1e7a45]',
    teal: 'bg-[#d4ede0] text-[#14532d]',
    gold: 'bg-[#f8ead2] text-[#9b6420]',
  };
  return (
    <div className="rounded-2xl border border-[#d4ede0] bg-white p-5" data-testid={`stat-${label.toLowerCase().replace(/\s/g, '-')}`}>
      <div className="flex items-start justify-between">
        <div className={`flex size-10 items-center justify-center rounded-xl ${colors[tone]}`}><Icon size={19} /></div>
        <span className="text-[10px] uppercase tracking-[.08em] text-[#6b8c76]">Live</span>
      </div>
      <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[.12em] text-[#6b8c76]">{label}</p>
      <p className="mt-1 font-display text-[34px] leading-none tracking-[-0.04em] text-[#0d3922]" data-testid={`value-${label.toLowerCase().replace(/\s/g, '-')}`}>{value}</p>
      <p className="mt-2 text-xs text-[#6b8c76]">{detail}</p>
    </div>
  );
}

function BreakdownBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-xs font-bold text-[#2d5a3d]">{label}</span>
      <div className="flex-1 overflow-hidden rounded-full bg-[#eef8f2] h-2"><div className="h-2 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} /></div>
      <span className="w-6 text-right text-xs font-extrabold text-[#6b8c76]">{value}</span>
    </div>
  );
}

function DashboardPage() {
  return <ProtectedLayout title="Good morning" eyebrow="Overview">{(user) => <DashboardContent user={user} />}</ProtectedLayout>;
}

function DashboardContent({ user }: { user: User }) {
  const isAdmin = user.role === 'admin';
  const complaintsQuery = useGetComplaints(undefined, { query: { queryKey: getGetComplaintsQueryKey() } });
  const statsQuery = useGetDashboardStats({ query: { enabled: isAdmin, queryKey: getGetDashboardStatsQueryKey() } });
  const noticesQuery = useGetNotices({ query: { queryKey: getGetNoticesQueryKey() } });
  const complaints = complaintsQuery.data || [];
  const stats = statsQuery.data;
  const recent = stats?.recentComplaints || complaints.slice(0, 5);
  const active = complaints.filter((item) => item.status !== 'Resolved').length;
  const resolved = complaints.filter((item) => item.status === 'Resolved').length;
  const overdue = stats?.overdueCount ?? complaints.filter((item) => item.overdue).length;
  const totalByCategory = stats?.byCategory || {};
  const totalByStatus = stats?.byStatus || {};
  const maxCategory = Math.max(...Object.values(totalByCategory), 1);
  const categoryColors: Record<string, string> = { Plumbing: '#1e7a45', Electrical: '#c65442', Cleaning: '#2d8a72', Security: '#9b6420', Lift: '#14532d', Other: '#6b8c76' };

  if (complaintsQuery.isLoading || noticesQuery.isLoading || (isAdmin && statsQuery.isLoading)) return <LoadingState />;
  if (complaintsQuery.isError || noticesQuery.isError || (isAdmin && statsQuery.isError)) return <ErrorState onRetry={() => { complaintsQuery.refetch(); noticesQuery.refetch(); statsQuery.refetch(); }} />;

  return (
    <div className="space-y-8">
      {/* Hero banner */}
      <section className="relative overflow-hidden rounded-[22px] bg-[#0d3922] p-6 text-white md:p-8">
        <div className="absolute -right-20 -top-28 size-[300px] rounded-full border border-white/8" />
        <div className="absolute -right-5 -top-12 size-[170px] rounded-full border border-white/8" />
        <div className="relative flex flex-col justify-between gap-7 md:flex-row md:items-end">
          <div>
            <p className="text-[10px] uppercase tracking-[.16em] text-[#5de28e]">{isAdmin ? 'Building pulse' : `Flat ${user.flatNumber}`}</p>
            <h2 className="mt-3 max-w-2xl font-display text-[30px] leading-[1.08] tracking-[-0.035em] md:text-[37px]">
              {isAdmin ? 'A clear view of what needs care.' : `Everything in hand, ${user.name.split(' ')[0]}.`}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/60">
              {isAdmin ? 'Keep the small things moving before they become big things.' : "Raise a request when something feels off. We'll keep the trail visible from report to resolution."}
            </p>
          </div>
          {!isAdmin && (
            <Link href="/complaints/new" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1e7a45] px-4 text-sm font-extrabold text-white shadow-[0_4px_14px_rgba(30,122,69,.4)] transition-transform hover:-translate-y-0.5">
              <Plus size={17} />Raise a complaint
            </Link>
          )}
        </div>
      </section>

      {/* Top stat cards */}
      {isAdmin ? (
        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Open" value={totalByStatus['Open'] ?? 0} detail="Waiting for first action" icon={ClipboardList} tone="green" />
          <StatCard label="In progress" value={totalByStatus['In Progress'] ?? 0} detail="Currently being handled" icon={Wrench} tone="gold" />
          <StatCard label="Overdue" value={overdue} detail={`Open > ${(stats as { overdueThresholdDays?: number } | undefined)?.overdueThresholdDays ?? 3} days`} icon={Clock3} tone="teal" />
        </section>
      ) : (
        <section className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Active requests" value={active} detail="Being looked after" icon={ClipboardList} tone="green" />
          <StatCard label="Resolved" value={resolved} detail="Closed with a clear trail" icon={CheckCircle2} tone="teal" />
          <StatCard label="Notices" value={noticesQuery.data?.length || 0} detail="From your society desk" icon={Bell} tone="gold" />
        </section>
      )}

      {/* Admin breakdown panels */}
      {isAdmin && (
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-6" data-testid="panel-by-status">
            <p className="text-[10px] uppercase tracking-[.13em] text-[#1e7a45]">Breakdown</p>
            <h2 className="mt-1 font-display text-2xl tracking-[-0.025em] text-[#0d3922]">Complaints by status</h2>
            <div className="mt-6 space-y-4">
              {(['Open', 'In Progress', 'Resolved'] as const).map((s) => (
                <div key={s} className="flex items-center gap-3">
                  <StatusPill status={s} />
                  <div className="flex-1 overflow-hidden rounded-full bg-[#eef8f2] h-2.5">
                    <div className="h-2.5 rounded-full transition-all" style={{ width: `${(totalByStatus[s] ?? 0) / Math.max(complaints.length, 1) * 100}%`, backgroundColor: s === 'Resolved' ? '#14532d' : s === 'In Progress' ? '#9b6420' : '#1e7a45' }} />
                  </div>
                  <span className="w-8 text-right text-sm font-extrabold text-[#2d5a3d]" data-testid={`stat-status-${s.toLowerCase().replace(' ', '-')}`}>{totalByStatus[s] ?? 0}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-[#6b8c76]">{complaints.length} total complaint{complaints.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-6" data-testid="panel-by-category">
            <p className="text-[10px] uppercase tracking-[.13em] text-[#14532d]">Breakdown</p>
            <h2 className="mt-1 font-display text-2xl tracking-[-0.025em] text-[#0d3922]">Complaints by category</h2>
            <div className="mt-6 space-y-3">
              {Object.entries(totalByCategory).length === 0
                ? <p className="text-sm text-[#6b8c76]">No complaints filed yet.</p>
                : Object.entries(totalByCategory).sort((a, b) => b[1] - a[1]).map(([cat, count]) => (
                  <BreakdownBar key={cat} label={cat} value={count} max={maxCategory} color={categoryColors[cat] ?? '#6b8c76'} />
                ))}
            </div>
          </div>
        </section>
      )}

      {/* Recent + Notices */}
      <div className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
        <section className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[.13em] text-[#1e7a45]">Activity log</p>
              <h2 className="mt-1 font-display text-2xl tracking-[-0.025em] text-[#0d3922]">{isAdmin ? 'Latest across the building' : 'Your latest requests'}</h2>
            </div>
            <Link href="/complaints" className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1e7a45] hover:gap-2 transition-all">View all <ArrowRight size={14} /></Link>
          </div>
          <div className="mt-5">
            {recent.length
              ? recent.slice(0, 5).map((item) => <ComplaintRow key={item.id} complaint={item} admin={isAdmin} />)
              : <EmptyState icon={ClipboardList} title="A quiet desk" body="No complaints have been reported yet." action={!isAdmin ? <Link href="/complaints/new" className="font-bold text-[#1e7a45]">Raise the first request</Link> : undefined} />}
          </div>
        </section>
        <section className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[.13em] text-[#14532d]">From the desk</p>
              <h2 className="mt-1 font-display text-2xl tracking-[-0.025em] text-[#0d3922]">Notices</h2>
            </div>
            <Bell size={19} className="text-[#1e7a45]" />
          </div>
          <div className="mt-5 space-y-1">
            {(noticesQuery.data || []).slice(0, 3).map((notice) => (
              <Link href="/notices" key={notice.id} className="block rounded-xl p-3 transition-colors hover:bg-[#eef8f2]">
                <div className="flex items-center gap-2">
                  {notice.isImportant && <span className="size-1.5 rounded-full bg-[#1e7a45]" />}
                  <p className="line-clamp-1 text-sm font-bold text-[#0d3922]">{notice.title}</p>
                </div>
                <p className="mt-1 text-[11px] text-[#6b8c76]">{formatDate(notice.createdAt)} · {notice.creatorName}</p>
              </Link>
            ))}
            {!noticesQuery.data?.length && <p className="py-5 text-sm text-[#6b8c76]">No new notices right now.</p>}
          </div>
          <Link href="/notices" className="mt-4 flex items-center gap-1 text-xs font-extrabold text-[#1e7a45] hover:gap-2 transition-all">Open notice board <ArrowRight size={14} /></Link>
        </section>
      </div>
    </div>
  );
}

// ── Complaints list ───────────────────────────────────────────────────────────

function ComplaintRow({ complaint, admin = false }: { complaint: Complaint; admin?: boolean }) {
  return (
    <Link href={`/complaints/${complaint.id}`} data-testid={`row-complaint-${complaint.id}`} className="group grid grid-cols-[1fr_auto] gap-4 border-b border-[#e0f0e6] px-1 py-4 transition-colors last:border-0 hover:bg-[#f5faf7] sm:grid-cols-[minmax(0,1fr)_130px_90px]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#6b8c76]">#{String(complaint.id).padStart(4, '0')}</span>
          <span className="rounded-md bg-[#eef8f2] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] text-[#2d5a3d]">{categorySymbol(complaint.category)} · {complaint.category}</span>
          {complaint.overdue && <span className="rounded-md bg-[#f9e3dd] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] text-[#c65442]">Overdue</span>}
          {complaint.status === 'Resolved' && <span className="rounded-md bg-[#d4ede0] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] text-[#14532d]">Closed</span>}
        </div>
        <p className="mt-2 truncate text-sm font-bold text-[#0d3922] group-hover:text-[#1e7a45]">{complaint.description}</p>
        {admin && <p className="mt-1 text-xs text-[#6b8c76]">{complaint.residentName || 'Resident'} · Flat {complaint.flatNumber || '—'}</p>}
      </div>
      <div className="hidden items-center sm:flex"><StatusPill status={complaint.status} /></div>
      <div className="flex flex-col items-end justify-center gap-1">
        <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] ${priorityTone(complaint.priority)}`}>{complaint.priority}</span>
        <span className="text-[10px] text-[#6b8c76]">{formatDate(complaint.createdAt)}</span>
      </div>
    </Link>
  );
}

// Quick status update row (admin only — shown inline on complaint list)
function AdminComplaintRow({ complaint, onStatusUpdated }: { complaint: Complaint; onStatusUpdated: () => void }) {
  const update = useUpdateComplaint();
  const [expanding, setExpanding] = useState(false);
  const allowed = nextStatuses[complaint.status] ?? [];

  if (complaint.status === 'Resolved') return <ComplaintRow complaint={complaint} admin />;

  return (
    <div className="border-b border-[#e0f0e6] last:border-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1 py-3 sm:grid-cols-[minmax(0,1fr)_130px_auto]">
        <div className="min-w-0">
          <Link href={`/complaints/${complaint.id}`} className="group block">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#6b8c76]">#{String(complaint.id).padStart(4, '0')}</span>
              <span className="rounded-md bg-[#eef8f2] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] text-[#2d5a3d]">{categorySymbol(complaint.category)} · {complaint.category}</span>
              {complaint.overdue && <span className="rounded-md bg-[#f9e3dd] px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-[.06em] text-[#c65442]">Overdue</span>}
            </div>
            <p className="mt-1.5 truncate text-sm font-bold text-[#0d3922] group-hover:text-[#1e7a45]">{complaint.description}</p>
            <p className="mt-0.5 text-xs text-[#6b8c76]">{complaint.residentName || 'Resident'} · Flat {complaint.flatNumber || '—'}</p>
          </Link>
        </div>
        <div className="hidden sm:block"><StatusPill status={complaint.status} /></div>
        {/* Quick actions */}
        <div className="flex shrink-0 items-center gap-2">
          {!expanding && allowed.length > 0 && (
            <button
              onClick={() => setExpanding(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#c5e8d4] bg-[#eef8f2] px-2.5 py-1.5 text-[11px] font-bold text-[#1e7a45] transition-colors hover:bg-[#d4ede0]"
              title="Quick status update"
            >
              <ArrowRight size={12} />Resolve
            </button>
          )}
          {expanding && (
            <div className="flex items-center gap-2">
              {allowed.map((s) => (
                <button
                  key={s}
                  disabled={update.isPending}
                  onClick={() => {
                    update.mutate(
                      { id: complaint.id, data: { status: s, priority: null, note: null } },
                      { onSuccess: () => { setExpanding(false); onStatusUpdated(); } }
                    );
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-60 ${s === 'Resolved' ? 'bg-[#d4ede0] text-[#14532d] hover:bg-[#1e7a45] hover:text-white' : 'bg-[#f8ead2] text-[#9b6420] hover:bg-[#e8c986]'}`}
                >
                  {update.isPending ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                  {s}
                </button>
              ))}
              <button onClick={() => setExpanding(false)} className="rounded-lg p-1.5 text-[#6b8c76] hover:text-[#0d3922]"><X size={13} /></button>
            </div>
          )}
          <Link href={`/complaints/${complaint.id}`} className="rounded-lg border border-[#d4ede0] p-1.5 text-[#6b8c76] hover:text-[#1e7a45]" title="View details">
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ComplaintsPage() {
  return <ProtectedLayout title="Complaints" eyebrow="Service desk">{(user) => <ComplaintsContent user={user} />}</ProtectedLayout>;
}

function ComplaintsContent({ user }: { user: User }) {
  const isAdmin = user.role === 'admin';
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const params = {
    ...(category !== 'all' ? { category } : {}),
    ...(status !== 'all' ? { status } : {}),
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
  };
  const query = useGetComplaints(params, { query: { queryKey: getGetComplaintsQueryKey(params) } });
  const filtered = useMemo(() => (query.data || []).filter((item) =>
    `${item.description} ${item.category} ${item.residentName || ''} ${item.flatNumber || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [query.data, search]);

  const hasFilter = status !== 'all' || category !== 'all' || search || dateFrom || dateTo;

  const overdueFirst = useMemo(() => {
    const overdue = filtered.filter((c) => c.overdue);
    const rest = filtered.filter((c) => !c.overdue);
    return [...overdue, ...rest];
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <p className="max-w-xl text-sm leading-6 text-[#4a6b55]">{isAdmin ? 'Every request in one operating view, with the context to act quickly.' : "A transparent trail of everything you've asked the team to look after."}</p>
        {!isAdmin && (
          <Link href="/complaints/new" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1e7a45] px-4 text-sm font-bold text-white shadow-[0_4px_14px_rgba(30,122,69,.3)] transition-transform hover:-translate-y-0.5">
            <Plus size={17} />Raise a complaint
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#d4ede0] bg-white p-4 md:p-5">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search size={17} className="absolute left-3.5 top-3.5 text-[#6b8c76]" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={isAdmin ? 'Search resident, flat, or request…' : 'Search your requests…'} data-testid="input-search-complaints" className="h-11 w-full rounded-xl border border-[#c5e8d4] bg-white pl-10 pr-4 text-sm outline-none focus:border-[#1e7a45] focus:ring-2 focus:ring-[#1e7a45]/10" />
            </div>
            <SelectInput id="filter-status" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="select-filter-status">
              <option value="all">All statuses</option>
              {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
            </SelectInput>
            <SelectInput id="filter-category" value={category} onChange={(e) => setCategory(e.target.value)} data-testid="select-filter-category">
              <option value="all">All categories</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </SelectInput>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <CalendarDays size={15} className="absolute left-3.5 top-3.5 text-[#6b8c76]" />
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} data-testid="input-filter-date-from" className="h-11 w-full rounded-xl border border-[#c5e8d4] bg-white pl-10 pr-4 text-sm text-[#0d3922] outline-none focus:border-[#1e7a45]" title="From date" />
            </div>
            <div className="relative flex-1">
              <CalendarDays size={15} className="absolute left-3.5 top-3.5 text-[#6b8c76]" />
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} data-testid="input-filter-date-to" className="h-11 w-full rounded-xl border border-[#c5e8d4] bg-white pl-10 pr-4 text-sm text-[#0d3922] outline-none focus:border-[#1e7a45]" title="To date" />
            </div>
            {hasFilter && <QuietButton onClick={() => { setStatus('all'); setCategory('all'); setSearch(''); setDateFrom(''); setDateTo(''); }} data-testid="button-clear-filters" className="shrink-0"><X size={14} />Clear filters</QuietButton>}
          </div>
        </div>
      </div>

      {query.isLoading ? <LoadingState label="Gathering requests" /> : query.isError ? <ErrorState onRetry={() => query.refetch()} /> : overdueFirst.length ? (
        <section className="rounded-2xl border border-[#d4ede0] bg-white p-4 md:p-6">
          {isAdmin && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-[#c5e8d4] bg-[#eef8f2] px-3 py-2 text-xs text-[#2d5a3d]">
              <Check size={13} className="text-[#1e7a45]" />
              <span><strong>Quick resolve:</strong> click "Resolve" on any active complaint to update its status and notify the resident instantly.</span>
            </div>
          )}
          {isAdmin
            ? overdueFirst.map((item) => <AdminComplaintRow key={item.id} complaint={item} onStatusUpdated={() => { query.refetch(); queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() }); }} />)
            : overdueFirst.map((item) => <ComplaintRow key={item.id} complaint={item} admin={false} />)
          }
        </section>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title={hasFilter ? 'Nothing matches that' : 'No requests yet'}
          body={hasFilter ? 'Try a different filter or clear your search.' : isAdmin ? 'When residents report an issue, it will appear here.' : 'Your requests will live here with every update in one place.'}
          action={!isAdmin && !hasFilter ? <Link href="/complaints/new" className="font-bold text-[#1e7a45]">Raise a complaint</Link> : undefined}
        />
      )}
    </div>
  );
}

// ── New complaint ─────────────────────────────────────────────────────────────

type ComplaintValues = { category: string; description: string };
function NewComplaintPage() {
  const [, setLocation] = useLocation();
  const createComplaint = useCreateComplaint();
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const form = useForm<ComplaintValues>({ defaultValues: { category: 'Plumbing', description: '' } });

  return (
    <ProtectedLayout title="Raise a complaint" eyebrow="New request">{() =>
      <div className="mx-auto max-w-[900px]">
        <Link href="/complaints" className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4a6b55] transition-colors hover:text-[#1e7a45]"><ArrowLeft size={15} />Back to complaints</Link>
        <div className="mt-7 grid gap-8 lg:grid-cols-[1fr_280px]">
          <div>
            <h2 className="font-display text-[36px] leading-[1.05] tracking-[-0.04em] text-[#0d3922]">What needs attention?</h2>
            <p className="mt-3 text-sm leading-6 text-[#4a6b55]">Give the team enough detail to arrive prepared. You can follow every handoff after you submit.</p>
            <Form {...form}>
              <form onSubmit={form.handleSubmit((values) => createComplaint.mutate({ data: { category: values.category, description: values.description, photoUrl: photoDataUrl || null } }, { onSuccess: (created) => { queryClient.invalidateQueries({ queryKey: getGetComplaintsQueryKey() }); setLocation(`/complaints/${created.id}`); } }))} className="mt-8 space-y-6 rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-7">
                <div>
                  <FieldLabel htmlFor="complaint-category">Category</FieldLabel>
                  <SelectInput id="complaint-category" data-testid="select-complaint-category" {...form.register('category')}>
                    {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                  </SelectInput>
                </div>
                <div>
                  <FieldLabel htmlFor="complaint-description">Describe the issue</FieldLabel>
                  <TextArea id="complaint-description" placeholder="What happened, where is it, and when did you first notice it?" data-testid="textarea-complaint-description" {...form.register('description', { required: true, minLength: 10 })} />
                  <p className="mt-2 text-[11px] text-[#6b8c76]">A precise description helps the right person pick it up faster.</p>
                </div>
                <div>
                  <FieldLabel htmlFor="complaint-photo-input">Photo <span className="font-normal normal-case tracking-normal">(optional)</span></FieldLabel>
                  <PhotoUpload value={photoDataUrl} onChange={setPhotoDataUrl} />
                </div>
                {createComplaint.isError && <p className="rounded-xl bg-[#f9e3dd] px-3 py-2.5 text-xs font-semibold text-[#b64b3c]" data-testid="status-complaint-error">We could not submit this request. Please try again.</p>}
                <div className="flex flex-col-reverse gap-3 border-t border-[#e0f0e6] pt-5 sm:flex-row sm:justify-end">
                  <Link href="/complaints" className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-bold text-[#4a6b55] hover:bg-[#eef8f2]">Cancel</Link>
                  <PrimaryButton type="submit" disabled={createComplaint.isPending} data-testid="button-submit-complaint">
                    {createComplaint.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    {createComplaint.isPending ? 'Sending request…' : 'Submit complaint'}
                  </PrimaryButton>
                </div>
              </form>
            </Form>
          </div>
          <aside className="rounded-2xl bg-[#eef8f2] p-5 md:p-6">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#1e7a45] text-white"><ShieldCheck size={19} /></div>
            <h3 className="mt-5 font-display text-[22px] text-[#0d3922]">What happens next?</h3>
            <ol className="mt-4 space-y-4">
              {['Your request gets a clear reference number.', 'The society team reviews and assigns it.', 'You see every status change and note.', 'You receive an in-app notification at each step.'].map((text, i) => (
                <li className="flex gap-3" key={text}>
                  <span className="text-[11px] font-medium text-[#1e7a45]">0{i + 1}</span>
                  <span className="text-xs leading-5 text-[#2d5a3d]">{text}</span>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    }</ProtectedLayout>
  );
}

// ── Complaint detail ──────────────────────────────────────────────────────────

function ComplaintDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return <ProtectedLayout title={`Complaint #${String(id).padStart(4, '0')}`} eyebrow="Request detail">{(user) => <ComplaintDetailContent id={id} user={user} />}</ProtectedLayout>;
}

function ComplaintDetailContent({ id, user }: { id: number; user: User }) {
  const [, setLocation] = useLocation();
  const query = useGetComplaint(id, { query: { enabled: !!id, queryKey: getGetComplaintQueryKey(id) } });
  const update = useUpdateComplaint();
  const deleteComplaint = useDeleteComplaint();
  const [note, setNote] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const detail = query.data as ComplaintDetail | undefined;

  if (query.isLoading) return <LoadingState label="Opening the resolution trail" />;
  if (query.isError || !detail) return <ErrorState onRetry={() => query.refetch()} label="This complaint is not available." />;

  const canManage = user.role === 'admin';
  const canDelete = user.role === 'admin' || detail.status === 'Open';
  const isResolved = detail.status === 'Resolved';
  const allowedNextStatuses = nextStatuses[detail.status] ?? [];

  const effectiveStatus = newStatus || detail.status;
  const effectivePriority = priority || detail.priority;

  function saveUpdate() {
    const statusToSend = newStatus && newStatus !== detail!.status ? newStatus : null;
    const priorityToSend = priority && priority !== detail!.priority ? priority : null;
    const noteToSend = note.trim() || null;
    if (!statusToSend && !priorityToSend && !noteToSend) return;
    update.mutate(
      { id, data: { status: statusToSend, priority: priorityToSend, note: noteToSend } },
      { onSuccess: (updated) => { queryClient.setQueryData(getGetComplaintQueryKey(id), updated); setNote(''); setNewStatus(''); setPriority(''); } },
    );
  }

  function confirmDelete() {
    deleteComplaint.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetComplaintsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
        setShowDeleteModal(false);
        setLocation('/complaints');
      },
    });
  }

  return (
    <div className="space-y-6">
      {showDeleteModal && <ConfirmDeleteModal onConfirm={confirmDelete} onCancel={() => setShowDeleteModal(false)} isPending={deleteComplaint.isPending} />}
      <div className="flex items-center justify-between">
        <Link href="/complaints" className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4a6b55] transition-colors hover:text-[#1e7a45]"><ArrowLeft size={15} />Back to complaints</Link>
        {canDelete && <DangerButton onClick={() => setShowDeleteModal(true)} data-testid="button-delete-complaint"><Trash2 size={14} />Delete</DangerButton>}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#eef8f2] px-2 py-1 text-[10px] text-[#2d5a3d]">{categorySymbol(detail.category)} · {detail.category}</span>
                  <StatusPill status={detail.status} />
                  {detail.overdue && <span className="rounded-full bg-[#f9e3dd] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[.08em] text-[#c65442]">Overdue</span>}
                  {isResolved && <span className="rounded-full bg-[#d4ede0] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[.08em] text-[#14532d]">✓ Closed</span>}
                </div>
                <h2 className="mt-5 max-w-2xl font-display text-[30px] leading-[1.1] tracking-[-0.03em] text-[#0d3922]">{detail.description}</h2>
              </div>
              <span className={`self-start rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[.08em] ${priorityTone(detail.priority)}`}>{detail.priority} priority</span>
            </div>
            {detail.photoUrl && <img src={detail.photoUrl} alt="Complaint attachment" data-testid="img-complaint-attachment" className="mt-6 max-h-[320px] w-full rounded-xl object-cover" />}
            <div className="mt-7 grid gap-4 border-t border-[#e0f0e6] pt-5 sm:grid-cols-3">
              <div><p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#6b8c76]">Reported by</p><p className="mt-1 text-sm font-bold text-[#0d3922]">{detail.residentName || user.name}</p><p className="text-xs text-[#6b8c76]">Flat {detail.flatNumber || user.flatNumber}</p></div>
              <div><p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#6b8c76]">Reported</p><p className="mt-1 text-sm font-bold text-[#0d3922]">{formatDate(detail.createdAt, true)}</p></div>
              <div><p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#6b8c76]">Last updated</p><p className="mt-1 text-sm font-bold text-[#0d3922]">{formatDate(detail.updatedAt || detail.createdAt, true)}</p></div>
            </div>
          </section>

          <section className="rounded-2xl border border-[#d4ede0] bg-white p-5 md:p-7">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[.13em] text-[#1e7a45]">Immutable record</p>
                <h2 className="mt-1 font-display text-2xl tracking-[-0.025em] text-[#0d3922]">Resolution trail</h2>
              </div>
              <ShieldCheck size={18} className="text-[#1e7a45]" />
            </div>
            <div className="relative mt-7 space-y-7 before:absolute before:bottom-2 before:left-[10px] before:top-2 before:w-px before:bg-[#c5e8d4]">
              {detail.history?.map((item, index) => <HistoryItem key={item.id} item={item} first={index === 0} />)}
            </div>
          </section>
        </div>

        {/* Admin controls */}
        {canManage && (
          <aside className={`h-fit rounded-2xl border p-5 md:p-6 ${isResolved ? 'border-[#c5e8d4] bg-[#eef8f2]' : 'border-[#b8ddc8] bg-[#eaf7f0]'}`}>
            {isResolved ? (
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <div className="flex size-14 items-center justify-center rounded-full bg-[#d4ede0] text-[#14532d]"><CheckCircle2 size={28} /></div>
                <div>
                  <h3 className="font-display text-xl text-[#0d3922]">Complaint closed</h3>
                  <p className="mt-2 text-xs leading-5 text-[#2d5a3d]">This complaint has been resolved and is permanently closed. No further status changes are possible.</p>
                </div>
                <div className="w-full rounded-xl border border-[#b8ddc8] bg-[#d4ede0] px-3 py-2.5 text-xs text-[#14532d]">
                  <p className="font-bold">Resident notified in-app</p>
                  <p className="mt-0.5 text-[#2d5a3d]">The resident received a notification when this complaint was resolved.</p>
                </div>
              </div>
            ) : (
              <>
                <p className="text-[10px] uppercase tracking-[.13em] text-[#1e7a45]">Admin controls</p>
                <h3 className="mt-2 font-display text-2xl text-[#0d3922]">Move this forward</h3>
                <p className="mt-2 text-xs leading-5 text-[#2d5a3d]">Changes are added to the permanent trail. Resident receives an in-app notification on status change.</p>

                {/* In-app notification note */}
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#b8ddc8] bg-[#d4ede0] px-3 py-2.5">
                  <Bell size={13} className="mt-0.5 shrink-0 text-[#1e7a45]" />
                  <p className="text-[11px] leading-5 text-[#14532d]">Resident will be notified in-app on every status update.</p>
                </div>

                <div className="mt-5 space-y-4">
                  <div>
                    <FieldLabel htmlFor="detail-status">Next status</FieldLabel>
                    {allowedNextStatuses.length === 0 ? (
                      <p className="text-xs text-[#6b8c76]">No further status transitions available.</p>
                    ) : (
                      <SelectInput id="detail-status" value={effectiveStatus} onChange={(e) => setNewStatus(e.target.value)} data-testid="select-update-status">
                        <option value={detail.status}>{detail.status} (current)</option>
                        {allowedNextStatuses.map((s) => <option key={s} value={s}>{s}</option>)}
                      </SelectInput>
                    )}
                  </div>
                  <div>
                    <FieldLabel htmlFor="detail-priority">Priority</FieldLabel>
                    <SelectInput id="detail-priority" value={effectivePriority} onChange={(e) => setPriority(e.target.value)} data-testid="select-update-priority">
                      <option value="Low">Low</option><option value="Medium">Medium</option><option value="High">High</option>
                    </SelectInput>
                  </div>
                  <div>
                    <FieldLabel htmlFor="detail-note">Note for resident</FieldLabel>
                    <TextArea id="detail-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add context — this note will be visible to the resident in their notification…" data-testid="textarea-update-note" />
                  </div>
                  {update.isError && <p className="text-xs font-semibold text-[#b64b3c]" data-testid="status-update-error">Update failed. Please try again.</p>}
                  <PrimaryButton onClick={saveUpdate} disabled={update.isPending} className="w-full" data-testid="button-save-update">
                    {update.isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                    {update.isPending ? 'Saving update…' : 'Save update & notify resident'}
                  </PrimaryButton>
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

function HistoryItem({ item, first }: { item: ComplaintHistory; first: boolean }) {
  return (
    <div className="relative flex gap-4 pl-0" data-testid={`history-item-${item.id}`}>
      <div className={`relative z-[1] flex size-[21px] shrink-0 items-center justify-center rounded-full border-4 border-white ${first ? 'bg-[#1e7a45]' : 'bg-[#6b8c76]'}`}>
        <span className="size-1.5 rounded-full bg-white" />
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <div className="flex flex-col justify-between gap-1 sm:flex-row">
          <p className="text-sm font-bold text-[#0d3922]">
            {item.oldStatus ? <><span className="text-[#6b8c76]">{item.oldStatus}</span><ArrowRight size={12} className="mx-1 inline text-[#6b8c76]" />{item.newStatus}</> : item.newStatus}
          </p>
          <p className="text-[10px] text-[#6b8c76]">{formatDate(item.createdAt, true)}</p>
        </div>
        <p className="mt-1 text-xs text-[#4a6b55]">by {item.actorName}</p>
        {item.note && <p className="mt-3 rounded-lg bg-[#eef8f2] px-3 py-2 text-xs leading-5 text-[#2d5a3d]">{item.note}</p>}
      </div>
    </div>
  );
}

// ── Notices ───────────────────────────────────────────────────────────────────

function NoticesPage() {
  return <ProtectedLayout title="Notice board" eyebrow="Stay informed">{() => <NoticesContent />}</ProtectedLayout>;
}

function NoticesContent() {
  const query = useGetNotices({ query: { queryKey: getGetNoticesQueryKey() } });
  if (query.isLoading) return <LoadingState label="Gathering society notices" />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  const notices = query.data || [];
  return (
    <div className="max-w-[980px]">
      <p className="max-w-xl text-sm leading-6 text-[#4a6b55]">The shared board — important notices are pinned to the top.</p>
      {notices.length
        ? <div className="mt-8 space-y-4">{notices.map((notice, i) => <NoticeCard key={notice.id} notice={notice} featured={notice.isImportant && i === 0} />)}</div>
        : <div className="mt-8"><EmptyState icon={Megaphone} title="The board is clear" body="There are no society notices at the moment." /></div>}
    </div>
  );
}

function NoticeCard({ notice, featured = false }: { notice: import('@workspace/api-client-react').Notice; featured?: boolean }) {
  return (
    <article className={`rounded-2xl border bg-white p-5 md:p-6 ${featured ? 'border-[#e8c986] bg-[#fffaf0]' : 'border-[#d4ede0]'}`} data-testid={`card-notice-${notice.id}`}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row">
        <div className="flex items-center gap-2">
          {notice.isImportant && <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef8f2] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[.08em] text-[#1e7a45]"><AlertCircle size={12} />Important · Pinned</span>}
          <span className="text-[10px] uppercase tracking-[.08em] text-[#6b8c76]">{formatDate(notice.createdAt)}</span>
        </div>
        <MoreHorizontal size={17} className="text-[#6b8c76]" />
      </div>
      <h2 className="mt-4 font-display text-[25px] tracking-[-0.025em] text-[#0d3922]">{notice.title}</h2>
      <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#4a6b55]">{notice.content}</p>
      <div className="mt-5 flex items-center gap-2 border-t border-[#e0f0e6] pt-4 text-xs text-[#6b8c76]">
        <div className="flex size-7 items-center justify-center rounded-full bg-[#d4ede0] text-[9px] font-extrabold text-[#14532d]">{initials(notice.creatorName)}</div>
        <span>Posted by <strong className="text-[#2d5a3d]">{notice.creatorName}</strong></span>
        {notice.isImportant && <span className="ml-auto flex items-center gap-1 text-[#1e7a45]"><Bell size={11} />Residents notified in-app</span>}
      </div>
    </article>
  );
}

type NoticeValues = { title: string; content: string; isImportant: boolean };
function AdminNoticesPage() {
  const createNotice = useCreateNotice();
  const noticesQuery = useGetNotices({ query: { queryKey: getGetNoticesQueryKey() } });
  const form = useForm<NoticeValues>({ defaultValues: { title: '', content: '', isImportant: false } });
  const watchImportant = form.watch('isImportant');

  return (
    <ProtectedLayout title="Manage notices" eyebrow="Admin · notice board">{(user) =>
      user.role !== 'admin' ? <ErrorState label="Only building admins can publish notices." /> : (
        <div className="space-y-7">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <p className="max-w-xl text-sm leading-6 text-[#4a6b55]">Publish updates residents should see. Important notices are pinned and residents receive an in-app notification automatically.</p>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#eef8f2] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.11em] text-[#14532d]"><UsersRound size={13} />Visible to all residents</span>
          </div>
          <div className="grid gap-7 xl:grid-cols-[.85fr_1.15fr]">
            <section className="h-fit rounded-2xl border border-[#b8ddc8] bg-[#eaf7f0] p-5 md:p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-[#1e7a45] text-white"><Megaphone size={18} /></div>
                <div>
                  <p className="text-[10px] uppercase tracking-[.12em] text-[#1e7a45]">New announcement</p>
                  <h2 className="font-display text-2xl text-[#0d3922]">Share an update</h2>
                </div>
              </div>
              {watchImportant && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#b8ddc8] bg-[#d4ede0] px-3 py-2.5">
                  <Bell size={13} className="mt-0.5 shrink-0 text-[#1e7a45]" />
                  <p className="text-[11px] leading-5 text-[#14532d]">All residents will receive an in-app notification when this notice is published.</p>
                </div>
              )}
              <Form {...form}>
                <form onSubmit={form.handleSubmit((values) => createNotice.mutate({ data: values }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetNoticesQueryKey() }); form.reset(); } }))} className="mt-5 space-y-4">
                  <div><FieldLabel htmlFor="notice-title">Title</FieldLabel><TextInput id="notice-title" placeholder="e.g. Water tank cleaning, Saturday 10 AM" data-testid="input-notice-title" {...form.register('title', { required: true, minLength: 3 })} /></div>
                  <div><FieldLabel htmlFor="notice-content">Message</FieldLabel><TextArea id="notice-content" placeholder="What should residents know?" data-testid="textarea-notice-content" {...form.register('content', { required: true, minLength: 5 })} /></div>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#b8ddc8] bg-[#d4ede0] px-3 py-3 text-xs font-bold text-[#14532d]">
                    <input type="checkbox" className="size-4 accent-[#1e7a45]" data-testid="checkbox-notice-important" {...form.register('isImportant')} />
                    Mark as important (pins to top + notifies all residents in-app)
                  </label>
                  {createNotice.isError && <p className="text-xs font-semibold text-[#b64b3c]" data-testid="status-notice-error">The notice could not be published. Please try again.</p>}
                  <PrimaryButton type="submit" className="w-full" disabled={createNotice.isPending} data-testid="button-publish-notice">
                    {createNotice.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    {createNotice.isPending ? 'Publishing…' : 'Publish notice'}
                  </PrimaryButton>
                </form>
              </Form>
            </section>
            <section>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-[.13em] text-[#1e7a45]">Published updates</p>
                  <h2 className="mt-1 font-display text-2xl text-[#0d3922]">What residents see</h2>
                </div>
                <span className="text-[11px] text-[#6b8c76]">{noticesQuery.data?.length || 0} total</span>
              </div>
              {noticesQuery.isLoading ? <LoadingState label="Loading the board" /> : noticesQuery.isError ? <ErrorState onRetry={() => noticesQuery.refetch()} /> : noticesQuery.data?.length ? <div className="space-y-4">{noticesQuery.data.map((notice) => <NoticeCard key={notice.id} notice={notice} />)}</div> : <EmptyState icon={Megaphone} title="Nothing published yet" body="Your first notice will show up here after you publish it." />}
            </section>
          </div>
        </div>
      )
    }</ProtectedLayout>
  );
}

// ── 404 + root redirect ───────────────────────────────────────────────────────

function NotFound() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#f5faf7] p-6">
      <div className="text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#eef8f2] text-[#1e7a45]"><Search size={25} /></div>
        <p className="mt-5 text-[10px] uppercase tracking-[.15em] text-[#1e7a45]">404 · wrong corridor</p>
        <h1 className="mt-3 font-display text-4xl text-[#0d3922]">This page is not on the board.</h1>
        <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#1e7a45] hover:underline">Back to overview <ArrowRight size={15} /></Link>
      </div>
    </div>
  );
}

function HomeRedirect() {
  const [, setLocation] = useLocation();
  useEffect(() => { setLocation(sessionStorage.getItem(TOKEN_KEY) ? '/dashboard' : '/login'); }, [setLocation]);
  return <div className="min-h-[100dvh] bg-[#f5faf7] flex items-center justify-center"><Loader2 size={28} className="animate-spin text-[#1e7a45]" /></div>;
}

// ── Router + App ──────────────────────────────────────────────────────────────

function Router() {
  const [location] = useLocation();
  return (
    <ErrorBoundary resetKey={location}>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/login" component={LoginPage} />
        <Route path="/admin/login" component={AdminLoginPage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/dashboard" component={DashboardPage} />
        <Route path="/complaints/new" component={NewComplaintPage} />
        <Route path="/complaints/:id" component={ComplaintDetailPage} />
        <Route path="/complaints" component={ComplaintsPage} />
        <Route path="/notices" component={NoticesPage} />
        <Route path="/admin/notices" component={AdminNoticesPage} />
        <Route component={NotFound} />
      </Switch>
    </ErrorBoundary>
  );
}

function App() {
  useEffect(() => { setAuthTokenGetter(() => sessionStorage.getItem(TOKEN_KEY)); return () => setAuthTokenGetter(null); }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
