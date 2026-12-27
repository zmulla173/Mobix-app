import {
  BarChart3,
  CheckCircle2,
  Database,
  Edit3,
  FileText,
  Flag,
  LayoutDashboard,
  MessageSquare,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiAdminCopilot } from '../../components/admin/AiAdminCopilot.tsx';
import { AiBiDashboard } from '../../components/admin/AiBiDashboard.tsx';
import { AdminMobileListingsPanel } from '../../components/admin/AdminMobileListingsPanel.tsx';
import { ListingForm, type ListingFormValues } from '../../components/phones/ListingForm.tsx';
import { Button, Card, EmptyState, Notice, SectionHeader } from '../../components/ui/index.ts';
import { DEMO_CATALOG_SEED, type DemoListingSeedItem } from '../../data/demoCatalogSeed.ts';
import {
  deleteAdminDemoListing,
  deleteAdminDemoSeller,
  fetchAdminDemoOverview,
  resetAdminDemoStore,
  setAdminDemoMode,
  type DemoSellerListing,
  type DemoSellerProfile,
} from '../../services/demoSellerService.ts';
import {
  deleteDemoListing,
  deleteRealPhoneListing,
  importDemoListingsBatch,
  listAllPhonesForAdmin,
  listAllSellerProfiles,
  listAllUsersForAdmin,
  listAuditLogsForAdmin,
  listDemoListings,
  listReportsForAdmin,
  moderateSellerApplication,
  resetDemoListingsToSeed,
  savePlatformSettings,
  updatePhoneListingStatus,
  updateReportStatus,
  upsertDemoListing,
  type AdminUserSummary,
} from '../../services/marketplaceService.ts';
import type {
  AuditLogEntry,
  ListingReport,
  Order,
  PhoneListing,
  PlatformSettings,
  SellerProfileRecord,
} from '../../types/domain.ts';

type AdminTab =
  | 'overview'
  | 'bi'
  | 'copilot'
  | 'users'
  | 'approvals'
  | 'listings'
  | 'demo'
  | 'orders'
  | 'reports'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  orders: readonly Order[];
  platformSettings: PlatformSettings;
  onPlatformSettingsChange: (next: PlatformSettings) => void;
  onDemoCatalogChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const ADMIN_TABS: ReadonlyArray<{ id: AdminTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'bi', label: 'AI Business Intelligence', Icon: BarChart3 },
  { id: 'copilot', label: 'AI Copilot', Icon: MessageSquare },
  { id: 'users', label: 'Users', Icon: Users },
  { id: 'approvals', label: 'Seller Approvals', Icon: ShieldCheck },
  { id: 'listings', label: 'Mobile Listings', Icon: Smartphone },
  { id: 'demo', label: 'Demo Data', Icon: Database },
  { id: 'reports', label: 'Reports', Icon: Flag },
  { id: 'settings', label: 'Settings', Icon: Settings },
  { id: 'audit', label: 'Audit Log', Icon: FileText },
];

/**
 * Full Admin Control Center wired to Cloud Firestore with hardened rules.
 * Strictly separates real `phones` records from `demoListings` records.
 */
export function AdminDashboard({
  orders,
  platformSettings,
  onPlatformSettingsChange,
  onDemoCatalogChanged,
  onNotify,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [sellers, setSellers] = useState<SellerProfileRecord[]>([]);
  const [realPhones, setRealPhones] = useState<PhoneListing[]>([]);
  const [demoItems, setDemoItems] = useState<DemoListingSeedItem[]>([]);
  const [serverDemoSellers, setServerDemoSellers] = useState<DemoSellerProfile[]>([]);
  const [serverDemoListings, setServerDemoListings] = useState<DemoSellerListing[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [demoQuery, setDemoQuery] = useState('');
  const [demoBrandFilter, setDemoBrandFilter] = useState('');
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [editingDemo, setEditingDemo] = useState<DemoListingSeedItem | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [u, s, p, d, r, a, demoServer] = await Promise.all([
        listAllUsersForAdmin().catch(() => []),
        listAllSellerProfiles().catch(() => []),
        listAllPhonesForAdmin().catch(() => []),
        listDemoListings(true).catch(() => []),
        listReportsForAdmin().catch(() => []),
        listAuditLogsForAdmin().catch(() => []),
        fetchAdminDemoOverview().catch(() => null),
      ]);
      setUsers(u);
      setSellers(s);
      setRealPhones(p);
      setDemoItems(d);
      setReports(r);
      setAuditLogs(a);
      if (demoServer) {
        setServerDemoSellers(demoServer.sellers);
        setServerDemoListings(demoServer.listings);
      }
    } catch {
      // Errors surfaced inline via toast when actions run.
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredDemos = useMemo(() => {
    return demoItems.filter((item) => {
      if (demoBrandFilter && item.brand !== demoBrandFilter) return false;
      if (!demoQuery.trim()) return true;
      const needle = demoQuery.toLowerCase();
      return (
        item.brand.toLowerCase().includes(needle) ||
        item.model.toLowerCase().includes(needle) ||
        item.sellerName.toLowerCase().includes(needle) ||
        item.sellerLocation.toLowerCase().includes(needle)
      );
    });
  }, [demoItems, demoQuery, demoBrandFilter]);

  const demoBrands = useMemo(
    () => Array.from(new Set(demoItems.map((i) => i.brand))).sort(),
    [demoItems]
  );

  const handleToggleDemoMode = async () => {
    setBusy(true);
    try {
      const targetEnabled = !platformSettings.demoModeEnabled;
      const [next] = await Promise.all([
        savePlatformSettings({
          demoModeEnabled: targetEnabled,
          maintenanceEnabled: platformSettings.maintenanceEnabled,
        }),
        setAdminDemoMode(targetEnabled).catch(() => null),
      ]);
      onPlatformSettingsChange(next);
      await onDemoCatalogChanged();
      onNotify(`DEMO_MODE is now ${next.demoModeEnabled ? 'ENABLED' : 'DISABLED'}.`);
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update DEMO_MODE.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMaintenance = async () => {
    setBusy(true);
    try {
      const next = await savePlatformSettings({
        demoModeEnabled: platformSettings.demoModeEnabled,
        maintenanceEnabled: !platformSettings.maintenanceEnabled,
      });
      onPlatformSettingsChange(next);
      onNotify(`Maintenance mode ${next.maintenanceEnabled ? 'ENABLED' : 'OFF'}.`);
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update maintenance flag.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportSeed = async () => {
    setBusy(true);
    try {
      const count = await importDemoListingsBatch(DEMO_CATALOG_SEED);
      await onDemoCatalogChanged();
      await loadAll();
      onNotify(`Imported ${count} DEMO smartphone listings into demoListings.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to import demo listings.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    if (
      !window.confirm(
        'Reset ALL demo sellers, demo listings, and uploaded demo images back to the 10-phone default seed? Real marketplace data will NOT be touched.'
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const [serverRes] = await Promise.all([
        resetAdminDemoStore().catch(() => null),
        resetDemoListingsToSeed().catch(() => 0),
      ]);
      await onDemoCatalogChanged();
      await loadAll();
      onNotify(
        serverRes
          ? `Demo reset complete: ${serverRes.listingCount} seed listings restored, ${serverRes.deletedSellers} demo sellers cleared (real data untouched).`
          : 'Demo reset complete (real phones untouched).'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reset demo data.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDemoForm = async (values: ListingFormValues) => {
    setBusy(true);
    try {
      const primary = values.images.find((i) => i.isPrimary) ?? values.images[0];
      const safeImage = primary && !primary.localPreview ? primary.url : '';
      const id = editingDemo?.id || `demo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const item: DemoListingSeedItem = {
        id,
        slug: `${values.brand}-${values.model}-${id.slice(-5)}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        brand: values.brand,
        model: values.model,
        variant: values.variant,
        title: values.title,
        listingType: values.listingType,
        conditionGrade: values.conditionGrade,
        ramGb: values.ramGb,
        storageGb: values.storageGb,
        color: values.color,
        displaySpec: values.displaySpec || 'AMOLED 120Hz',
        processor: values.processor || 'Snapdragon Series',
        cameraSpec: values.cameraSpec || '50MP Rear',
        batteryCapacityMah: values.batteryCapacityMah,
        batteryHealthPct: values.batteryHealthPct ? Number(values.batteryHealthPct) : null,
        batterySource: values.batterySource,
        os: values.os,
        network: values.network,
        priceInr: Number(values.priceInr),
        originalPriceInr: values.originalPriceInr ? Number(values.originalPriceInr) : null,
        isNegotiable: values.isNegotiable,
        sellerType: values.listingType === 'used' ? 'individual' : 'business',
        sellerName: editingDemo?.sellerName || 'Demo Marketplace Store',
        sellerLocation: values.sellerLocation,
        deliveryMode: values.deliveryMode,
        stockQty: values.stockQty,
        description: values.description || 'DEMO listing managed by Admin.',
        imageUrl: safeImage,
        imageAlt: primary?.altText || values.title,
        countryCode: 'IN',
        isActive: values.status !== 'archived',
        createdAt: editingDemo?.createdAt || new Date().toISOString(),
      };
      await upsertDemoListing(item, !editingDemo);
      await onDemoCatalogChanged();
      await loadAll();
      setShowDemoForm(false);
      setEditingDemo(null);
      onNotify(editingDemo ? 'Demo listing updated.' : 'Demo listing added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save demo listing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        as="h1"
        title="Admin Control Center"
        description="Manage users, seller approvals, real vs. separated DEMO listings, reports, settings, and audit logs."
      />

      <div className="flex flex-wrap gap-2 pb-3 border-b border-[#0C1E28]/12 dark:border-white/12">
        {ADMIN_TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0C1E28] text-white border-[#0C1E28] dark:bg-[#F5B700] dark:text-[#0B1820] dark:border-[#F5B700] font-bold'
                  : 'bg-white/55 dark:bg-[#0B1A24]/50 text-[#456272] dark:text-[#A9C0CD] border-[#0C1E28]/12 dark:border-white/12 hover:border-[#0C1E28]/25 dark:hover:border-white/28 hover:text-[#0C1E28] dark:hover:text-[#F4F8FB]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Registered Users</p>
              <p className="text-2xl font-extrabold font-mono text-[#0C1E28] dark:text-[#F4F8FB] tabular-nums">{users.length}</p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Pending Sellers</p>
              <p className="text-2xl font-extrabold font-mono text-[#A36900] dark:text-[#F5B700] tabular-nums">
                {sellers.filter((s) => s.approvalStatus === 'pending').length}
              </p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Real / Demo Listings</p>
              <p className="text-2xl font-extrabold font-mono text-sky-700 dark:text-[#60A5FA] tabular-nums">
                {realPhones.length} / {demoItems.length}
              </p>
            </Card>
            <Card className="p-5 space-y-1">
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">DEMO_MODE</p>
              <p className={`text-2xl font-extrabold font-mono ${platformSettings.demoModeEnabled ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>
                {platformSettings.demoModeEnabled ? 'ON' : 'OFF'}
              </p>
            </Card>
          </div>
          <Notice tone="info" title="Separation guarantee">
            DEMO listings live strictly inside the <code>demoListings</code> collection. Resetting demo data never touches real seller listings in <code>phones</code>.
            Session preview orders: {orders.length}.
          </Notice>
        </div>
      )}

      {tab === 'bi' && <AiBiDashboard onNotify={onNotify} />}

      {tab === 'copilot' && <AiAdminCopilot onNotify={onNotify} />}

      {tab === 'users' && (
        users.length === 0 ? (
          <EmptyState title="No user records loaded" description="Ensure you are signed in with your verified Admin Google account." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#0C1E28]/12 dark:border-white/12 text-xs text-[#456272] dark:text-[#A9C0CD]">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2">Country</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 pr-4 font-medium text-[#0C1E28] dark:text-[#F4F8FB]">{u.fullName}</td>
                    <td className="py-3 pr-4 text-[#314E5E] dark:text-[#C8DCE6]">{u.email}</td>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#A36900] dark:text-[#F5B700]">{u.role}</td>
                    <td className="py-3 text-[#456272] dark:text-[#A9C0CD]">{u.countryCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}

      {tab === 'approvals' && (
        sellers.length === 0 ? (
          <EmptyState title="No seller applications" description="Account upgrade requests from Individual and Business sellers appear here." />
        ) : (
          <div className="space-y-3">
            {sellers.map((s) => (
              <Card key={s.id} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{s.businessName || s.fullName}</p>
                    <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                    <span className="text-[11px] uppercase font-mono font-medium text-[#456272] dark:text-[#A9C0CD]">
                      {s.sellerType === 'business_seller' ? 'Business' : 'Individual'}
                    </span>
                    <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                    <span className="text-[11px] uppercase font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">
                      {s.approvalStatus}
                    </span>
                  </div>
                  <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                    {s.fullName} · {s.email} · {s.contactNumber} · {s.cityLocation}
                  </p>
                  {s.businessAddress && <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">Address: {s.businessAddress}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await moderateSellerApplication(s.userId, s.sellerType, 'approved', 'Verified by Admin.');
                        onNotify(`Approved ${s.businessName || s.fullName}.`);
                        await loadAll();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approve</span>
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await moderateSellerApplication(s.userId, s.sellerType, 'rejected', 'More verification details needed.');
                        onNotify(`Rejected ${s.businessName || s.fullName}.`);
                        await loadAll();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reject</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'listings' && (
        <div className="space-y-4">
          {showDemoForm && editingDemo && (
            <ListingForm
              mode="admin_demo"
              submitting={busy}
              initialValues={{
                id: editingDemo.id,
                brand: editingDemo.brand,
                model: editingDemo.model,
                variant: editingDemo.variant,
                ramGb: editingDemo.ramGb,
                storageGb: editingDemo.storageGb,
                color: editingDemo.color,
                title: editingDemo.title,
                description: editingDemo.description,
                listingType: editingDemo.listingType,
                conditionGrade: editingDemo.conditionGrade,
                displaySpec: editingDemo.displaySpec,
                processor: editingDemo.processor,
                cameraSpec: editingDemo.cameraSpec,
                batteryCapacityMah: editingDemo.batteryCapacityMah,
                batteryHealthPct:
                  editingDemo.batteryHealthPct !== null ? String(editingDemo.batteryHealthPct) : '',
                batterySource: editingDemo.batterySource,
                os: editingDemo.os,
                network: editingDemo.network,
                priceInr: String(editingDemo.priceInr),
                originalPriceInr: editingDemo.originalPriceInr ? String(editingDemo.originalPriceInr) : '',
                stockQty: editingDemo.stockQty,
                isNegotiable: editingDemo.isNegotiable,
                sellerLocation: editingDemo.sellerLocation,
                deliveryMode: editingDemo.deliveryMode,
                status: editingDemo.isActive ? 'available' : 'archived',
                images: editingDemo.imageUrl
                  ? [{ url: editingDemo.imageUrl, altText: editingDemo.imageAlt, isPrimary: true }]
                  : [],
              }}
              onCancel={() => {
                setShowDemoForm(false);
                setEditingDemo(null);
              }}
              onSubmit={handleSaveDemoForm}
            />
          )}

          <AdminMobileListingsPanel
            realPhones={realPhones}
            demoItems={demoItems}
            busy={busy}
            onUpdateRealStatus={async (phoneId, status) => {
              setBusy(true);
              try {
                await updatePhoneListingStatus(phoneId, status, true);
                await loadAll();
                onNotify(
                  status === 'available'
                    ? 'Listing approved & published.'
                    : `Listing updated to ${status.replace('_', ' ')}.`
                );
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to update listing status.');
              } finally {
                setBusy(false);
              }
            }}
            onDeleteReal={async (phoneId, title) => {
              if (!window.confirm(`Delete real listing "${title}"?`)) return;
              setBusy(true);
              try {
                await deleteRealPhoneListing(phoneId, true);
                await loadAll();
                onNotify('Real listing deleted.');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to delete real listing.');
              } finally {
                setBusy(false);
              }
            }}
            onToggleDemoActive={async (item) => {
              setBusy(true);
              try {
                await upsertDemoListing({ ...item, isActive: !item.isActive }, false);
                await onDemoCatalogChanged();
                await loadAll();
                onNotify(item.isActive ? 'Demo listing deactivated.' : 'Demo listing activated.');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to update demo listing.');
              } finally {
                setBusy(false);
              }
            }}
            onEditDemo={(item) => {
              setEditingDemo(item);
              setShowDemoForm(true);
            }}
            onDeleteDemo={async (item) => {
              if (!window.confirm(`Delete DEMO listing "${item.title}"?`)) return;
              setBusy(true);
              try {
                await deleteDemoListing(item.id);
                await onDemoCatalogChanged();
                await loadAll();
                onNotify('Demo listing deleted.');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to delete demo listing.');
              } finally {
                setBusy(false);
              }
            }}
          />
        </div>
      )}

      {tab === 'demo' && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Demo Data Management (Separated Collection)</h3>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                DEMO_MODE is currently{' '}
                <span className={`font-bold ${platformSettings.demoModeEnabled ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-[#A36900] dark:text-[#F5B700]'}`}>
                  {platformSettings.demoModeEnabled ? 'ON (visible)' : 'OFF (hidden from marketplace)'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant={platformSettings.demoModeEnabled ? 'secondary' : 'primary'} disabled={busy} onClick={() => void handleToggleDemoMode()}>
                {platformSettings.demoModeEnabled ? 'Disable DEMO_MODE' : 'Enable DEMO_MODE'}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => void handleImportSeed()}>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Import 10-brand seed</span>
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => void handleResetDemo()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset demo data</span>
              </Button>
              <Button variant="primary" onClick={() => { setEditingDemo(null); setShowDemoForm((v) => !v); }}>
                Add Demo Phone
              </Button>
            </div>
          </Card>

          {showDemoForm && (
            <ListingForm
              mode="admin_demo"
              submitting={busy}
              initialValues={
                editingDemo
                  ? {
                      id: editingDemo.id,
                      brand: editingDemo.brand,
                      model: editingDemo.model,
                      variant: editingDemo.variant,
                      ramGb: editingDemo.ramGb,
                      storageGb: editingDemo.storageGb,
                      color: editingDemo.color,
                      title: editingDemo.title,
                      description: editingDemo.description,
                      listingType: editingDemo.listingType,
                      conditionGrade: editingDemo.conditionGrade,
                      displaySpec: editingDemo.displaySpec,
                      processor: editingDemo.processor,
                      cameraSpec: editingDemo.cameraSpec,
                      batteryCapacityMah: editingDemo.batteryCapacityMah,
                      batteryHealthPct: editingDemo.batteryHealthPct !== null ? String(editingDemo.batteryHealthPct) : '',
                      batterySource: editingDemo.batterySource,
                      os: editingDemo.os,
                      network: editingDemo.network,
                      priceInr: String(editingDemo.priceInr),
                      originalPriceInr: editingDemo.originalPriceInr ? String(editingDemo.originalPriceInr) : '',
                      stockQty: editingDemo.stockQty,
                      isNegotiable: editingDemo.isNegotiable,
                      sellerLocation: editingDemo.sellerLocation,
                      deliveryMode: editingDemo.deliveryMode,
                      status: editingDemo.isActive ? 'available' : 'archived',
                      images: editingDemo.imageUrl
                        ? [{ url: editingDemo.imageUrl, altText: editingDemo.imageAlt, isPrimary: true }]
                        : [],
                    }
                  : undefined
              }
              onCancel={() => { setShowDemoForm(false); setEditingDemo(null); }}
              onSubmit={handleSaveDemoForm}
            />
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={demoQuery}
              onChange={(e) => setDemoQuery(e.target.value)}
              placeholder="Search demo listings by brand, model, seller, city..."
              className="flex-1 min-h-11 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] placeholder:text-[#66808E] dark:placeholder:text-[#86A1B0] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            />
            <select
              value={demoBrandFilter}
              onChange={(e) => setDemoBrandFilter(e.target.value)}
              className="min-h-11 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 px-4 text-sm text-[#0C1E28] dark:text-[#F4F8FB] focus:border-[#B47A00] dark:focus:border-[#F5B700] focus:outline-none"
            >
              <option value="">All brands ({demoItems.length})</option>
              {demoBrands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {filteredDemos.length === 0 ? (
            <EmptyState
              title="No demo listings found"
              description="Click 'Import 10-brand seed' to load sample Apple, Samsung, OnePlus, Xiaomi, Google Pixel, Vivo, Oppo, Realme & Motorola phones."
            />
          ) : (
            <div className="space-y-3">
              {filteredDemos.map((item) => (
                <Card key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-bold uppercase text-[#A36900] dark:text-[#F5B700]">
                        DEMO
                      </span>
                      <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                      <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{item.title}</p>
                      <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                      <span className={`text-[11px] font-mono font-semibold uppercase ${item.isActive ? 'text-emerald-700 dark:text-[#4ADE80]' : 'text-[#456272] dark:text-[#A9C0CD]'}`}>
                        {item.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                      ₹{item.priceInr.toLocaleString('en-IN')} · {item.listingType} · {item.sellerName} ({item.sellerLocation})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => { setEditingDemo(item); setShowDemoForm(true); }}>
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={async () => {
                        await upsertDemoListing({ ...item, isActive: !item.isActive }, false);
                        await onDemoCatalogChanged();
                        await loadAll();
                      }}
                    >
                      {item.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={async () => {
                        if (!window.confirm(`Delete DEMO listing "${item.title}"?`)) return;
                        await deleteDemoListing(item.id);
                        await onDemoCatalogChanged();
                        await loadAll();
                        onNotify('Demo listing deleted.');
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Temporary No-Auth Demo Sellers & Visitor Listings */}
          <Card className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                Temporary Demo Seller Profiles ({serverDemoSellers.length})
              </h3>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Created via Start Selling / Become a Seller without login. Strictly isolated from real user accounts.
              </p>
            </div>
            {serverDemoSellers.length === 0 ? (
              <p className="text-xs text-[#7A94A3] dark:text-[#86A1B0]">No visitor-created demo seller profiles yet.</p>
            ) : (
              <div className="space-y-2">
                {serverDemoSellers.map((ds) => (
                  <div
                    key={ds.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 p-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#A36900] dark:text-[#F5B700]">
                          DEMO
                        </span>
                        <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                        <span className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{ds.sellerName}</span>
                        <span className="text-[11px] text-[#456272] dark:text-[#A9C0CD] uppercase">{ds.sellerType}</span>
                      </div>
                      <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                        {ds.location}
                        {ds.phoneNumber ? ` · ${ds.phoneNumber}` : ''}
                        {ds.email ? ` · ${ds.email}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="danger"
                      className="min-h-10 px-3 text-xs"
                      onClick={async () => {
                        if (!window.confirm(`Delete demo seller "${ds.sellerName}" and their demo listings?`)) return;
                        await deleteAdminDemoSeller(ds.id);
                        await onDemoCatalogChanged();
                        await loadAll();
                        onNotify('Demo seller profile and listings deleted.');
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete Seller</span>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">
                Demo Store Listings ({serverDemoListings.length})
              </h3>
              <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                Includes default 10-brand seed phones plus phones uploaded by no-auth demo sellers.
              </p>
            </div>
            <div className="space-y-2">
              {serverDemoListings.map((dl) => (
                <div
                  key={dl.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#0C1E28]/12 dark:border-white/12 bg-white/75 dark:bg-[#08151E]/55 p-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#A36900] dark:text-[#F5B700]">
                        DEMO
                      </span>
                      <span className="text-[11px] text-[#7A94A3] dark:text-[#86A1B0]" aria-hidden="true">·</span>
                      <span className="text-sm font-bold text-[#0C1E28] dark:text-[#F4F8FB] truncate">{dl.title}</span>
                    </div>
                    <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
                      ₹{dl.priceInr.toLocaleString('en-IN')} · {dl.sellerName} · {dl.sellerLocation}
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    className="min-h-10 px-3 text-xs shrink-0"
                    onClick={async () => {
                      await deleteAdminDemoListing(dl.id);
                      await onDemoCatalogChanged();
                      await loadAll();
                      onNotify('Demo store listing deleted.');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'reports' && (
        reports.length === 0 ? (
          <EmptyState title="No open reports" description="Flagged listings, users, or reviews submitted by users will appear here." />
        ) : (
          <div className="space-y-3">
            {reports.map((rpt) => (
              <Card key={rpt.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-bold text-[#0C1E28] dark:text-[#F4F8FB]">{rpt.targetLabel} ({rpt.targetType})</p>
                  <p className="text-xs text-[#314E5E] dark:text-[#C8DCE6]">{rpt.reason}</p>
                  <p className="text-[11px] uppercase font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">{rpt.status}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="primary" onClick={async () => { await updateReportStatus(rpt.id, 'resolved', 'Resolved by Admin.'); await loadAll(); }}>Resolve</Button>
                  <Button variant="secondary" onClick={async () => { await updateReportStatus(rpt.id, 'dismissed', 'No policy violation found.'); await loadAll(); }}>Dismiss</Button>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">DEMO_MODE Control</h3>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              When disabled, all listings from <code className="text-[#314E5E] dark:text-[#C8DCE6]">demoListings</code> are hidden from public marketplace views.
            </p>
            <Button variant={platformSettings.demoModeEnabled ? 'primary' : 'secondary'} disabled={busy} onClick={() => void handleToggleDemoMode()}>
              {platformSettings.demoModeEnabled ? 'DEMO_MODE: ON (Click to disable)' : 'DEMO_MODE: OFF (Click to enable)'}
            </Button>
          </Card>
          <Card className="space-y-3">
            <h3 className="text-base font-bold text-[#0C1E28] dark:text-[#F4F8FB]">Maintenance Mode Banner</h3>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">
              Shows a platform maintenance banner across marketplace views.
            </p>
            <Button variant={platformSettings.maintenanceEnabled ? 'danger' : 'secondary'} disabled={busy} onClick={() => void handleToggleMaintenance()}>
              {platformSettings.maintenanceEnabled ? 'Disable maintenance mode' : 'Enable maintenance mode'}
            </Button>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        auditLogs.length === 0 ? (
          <EmptyState title="No audit events yet" description="Admin actions (seller approvals, demo data edits, settings changes) are logged append-only here." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#0C1E28]/12 dark:border-white/12 text-[#456272] dark:text-[#A9C0CD]">
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Target</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1E28]/10 dark:divide-white/10">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-2.5 pr-4 font-mono font-semibold text-[#A36900] dark:text-[#F5B700]">{log.action}</td>
                    <td className="py-2.5 pr-4 text-[#0C1E28] dark:text-[#F4F8FB]">{log.targetPath}</td>
                    <td className="py-2.5 pr-4 font-mono text-[#314E5E] dark:text-[#C8DCE6]">{log.actorId.slice(0, 10)}</td>
                    <td className="py-2.5 text-[#456272] dark:text-[#A9C0CD] tabular-nums">{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      )}
    </div>
  );
}
