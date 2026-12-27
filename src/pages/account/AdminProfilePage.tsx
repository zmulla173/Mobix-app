import {
  Bell,
  Building2,
  CheckCircle2,
  KeyRound,
  Layers,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Button, Card, Input, Notice, SectionHeader } from '../../components/ui/index.ts';
import {
  FIRESTORE_BOOTSTRAPPED_ADMIN_EMAIL,
  FIRESTORE_MAX_LENGTHS,
} from '../../config/firebaseSchema.ts';
import {
  countRecentAuditLogs,
  getAdminProfile,
  saveAdminProfile,
  validateIndianOrGeneralPhone,
} from '../../services/profileService.ts';
import type { AdminAlertPrefs, AdminProfileRecord } from '../../types/domain.ts';

interface AdminProfilePageProps {
  user: FirebaseUser;
  catalogSource: 'mock' | 'firestore';
  firestoreBusy: boolean;
  onSyncFirestoreCatalog?: () => void;
  onSeedFirestoreCatalog?: () => void;
  onSignOut: () => Promise<void>;
  onOpenAdminDashboard?: () => void;
  onOpenBusinessDashboard?: () => void;
  onOpenIndividualDashboard?: () => void;
  onOpenSell: () => void;
}

const DEFAULT_ALERTS: AdminAlertPrefs = {
  sellerApprovals: true,
  reportsQueue: true,
  systemHealth: true,
};

export function AdminProfilePage({
  user,
  catalogSource,
  firestoreBusy,
  onSyncFirestoreCatalog,
  onSeedFirestoreCatalog,
  onSignOut,
  onOpenAdminDashboard,
  onOpenBusinessDashboard,
  onOpenIndividualDashboard,
  onOpenSell,
}: AdminProfilePageProps) {
  const [existing, setExisting] = useState<AdminProfileRecord | null>(null);
  const [auditCount, setAuditCount] = useState(0);
  const [contactNumber, setContactNumber] = useState('');
  const [department, setDepartment] = useState('Marketplace Operations');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [defaultDashboardTab, setDefaultDashboardTab] = useState('overview');
  const [alertPrefs, setAlertPrefs] = useState<AdminAlertPrefs>(DEFAULT_ALERTS);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const isBootstrapped = user.email === FIRESTORE_BOOTSTRAPPED_ADMIN_EMAIL;

  useEffect(() => {
    let active = true;
    Promise.all([getAdminProfile(user.uid), countRecentAuditLogs()]).then(([docRes, count]) => {
      if (!active) return;
      setExisting(docRes);
      setAuditCount(count);
      if (docRes) {
        setContactNumber(docRes.contactNumber ?? '');
        setDepartment(docRes.department ?? 'Marketplace Operations');
        setTimezone(docRes.timezone || 'Asia/Kolkata');
        setDefaultDashboardTab(docRes.defaultDashboardTab || 'overview');
        setAlertPrefs(docRes.alertPrefs ?? DEFAULT_ALERTS);
      }
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    const phoneErr = validateIndianOrGeneralPhone(contactNumber, false);
    if (phoneErr) {
      setNotice({ tone: 'error', text: phoneErr });
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAdminProfile(
        user.uid,
        {
          contactNumber,
          department,
          timezone,
          defaultDashboardTab,
          alertPrefs,
        },
        !existing
      );
      setExisting(saved);
      setNotice({ tone: 'success', text: 'Admin preferences saved to Firestore.' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save admin preferences.',
      });
    } finally {
      setSaving(false);
    }
  };

  const initials = (user.displayName || user.email || 'AD').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-8">
      <SectionHeader
        as="h1"
        title="Admin Profile"
        description="Operational contact details, default workspace preferences, security status, and quick oversight tools."
      />

      {/* Verified Admin Identity */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Admin avatar'}
                className="h-14 w-14 rounded-2xl object-cover border border-[#0C1E28]/14 dark:border-white/18 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-[#0C1E28] text-[#F5B700] dark:bg-[#F5B700] dark:text-[#0B1820] flex items-center justify-center font-display font-bold text-lg shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-[#0C1E28] dark:text-[#F4F8FB] truncate">
                  {user.displayName || 'Marketplace Admin'}
                </h2>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#0C1E28] text-[#F5B700] dark:bg-[#F5B700] dark:text-[#0B1820]">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {isBootstrapped ? 'Super Admin' : 'Admin'}
                </span>
              </div>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD] truncate">
                {user.email} · Catalog:{' '}
                <span className="font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">
                  {catalogSource === 'firestore' ? 'Live Firestore' : 'Demo catalog'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {onOpenAdminDashboard && (
              <Button variant="primary" onClick={onOpenAdminDashboard}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Admin Center</span>
              </Button>
            )}
            <Button variant="secondary" onClick={() => void onSignOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </Card>

      {/* Security & Audit Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#456272] dark:text-[#A9C0CD]">
            <KeyRound className="h-3.5 w-3.5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
            <span>Auth Verification</span>
          </div>
          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Google OAuth Verified
          </p>
        </Card>
        <Card className="p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#456272] dark:text-[#A9C0CD]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
            <span>Privilege Source</span>
          </div>
          <p className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
            {isBootstrapped ? 'Bootstrapped Owner' : 'Admins Registry'}
          </p>
        </Card>
        <Card className="p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#456272] dark:text-[#A9C0CD]">
            <Layers className="h-3.5 w-3.5 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
            <span>Audit Log Entries</span>
          </div>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0C1E28] dark:text-[#F4F8FB]">
            {auditCount}
          </p>
        </Card>
      </div>

      {/* Editable Operational Preferences */}
      <Card className="space-y-5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#A36900] dark:text-[#F5B700]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
            Operational Preferences &amp; Alerts
          </h2>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Operational Contact Number (optional)"
              placeholder="+91 98765 43210"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              maxLength={FIRESTORE_MAX_LENGTHS.phoneNumber}
            />
            <Input
              label="Department / Responsibility"
              placeholder="Marketplace Operations"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              maxLength={FIRESTORE_MAX_LENGTHS.department}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-tz" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Timezone
              </label>
              <select
                id="admin-tz"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-tab" className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
                Default Admin Center Tab
              </label>
              <select
                id="admin-tab"
                value={defaultDashboardTab}
                onChange={(e) => setDefaultDashboardTab(e.target.value)}
                className="min-h-12 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB]"
              >
                <option value="overview">Overview</option>
                <option value="approvals">Seller Approvals</option>
                <option value="listings">Mobile Listings</option>
                <option value="demo">Demo Catalog</option>
                <option value="reports">Reports Queue</option>
                <option value="audit">Audit Logs</option>
                <option value="bi">BI Analytics</option>
                <option value="copilot">AI Copilot</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#0C1E28]/10 dark:border-white/12">
            <p className="text-sm font-medium text-[#1F3A47] dark:text-[#DCE8EF]">
              Alert Notifications
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#2D4856] dark:text-[#C8DCE6]">
              {(
                [
                  { key: 'sellerApprovals', label: 'New seller applications' },
                  { key: 'reportsQueue', label: 'Flagged listings & reports' },
                  { key: 'systemHealth', label: 'Maintenance & health alerts' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center gap-2.5 rounded-xl border border-[#0C1E28]/10 dark:border-white/12 bg-white/45 dark:bg-white/5 px-3.5 py-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={alertPrefs[key]}
                    onChange={(e) =>
                      setAlertPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#F5B700]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {notice && (
            <Notice tone={notice.tone} title={notice.tone === 'success' ? 'Saved' : 'Check details'}>
              {notice.text}
            </Notice>
          )}

          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save admin preferences'}
          </Button>
        </form>
      </Card>

      {/* Oversight & Catalog Actions */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
          Oversight Workspaces &amp; Catalog Tools
        </h2>
        <div className="flex flex-wrap gap-2">
          {onOpenAdminDashboard && (
            <Button variant="primary" onClick={onOpenAdminDashboard}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Admin Center</span>
            </Button>
          )}
          {onOpenBusinessDashboard && (
            <Button variant="secondary" onClick={onOpenBusinessDashboard}>
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span>Seller Console</span>
            </Button>
          )}
          {onOpenIndividualDashboard && (
            <Button variant="secondary" onClick={onOpenIndividualDashboard}>
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>My Listings</span>
            </Button>
          )}
          <Button variant="secondary" onClick={onOpenSell}>
            Sell a Phone
          </Button>
          {onSyncFirestoreCatalog && (
            <Button variant="secondary" disabled={firestoreBusy} onClick={onSyncFirestoreCatalog}>
              {firestoreBusy ? 'Syncing…' : 'Sync catalog from Firestore'}
            </Button>
          )}
          {onSeedFirestoreCatalog && (
            <Button variant="secondary" disabled={firestoreBusy} onClick={onSeedFirestoreCatalog}>
              Seed demo phones
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
