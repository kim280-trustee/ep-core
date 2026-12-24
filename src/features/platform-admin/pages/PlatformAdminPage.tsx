import { useCallback, useEffect, useState } from "react";
import {
  getPlatformAdminConsole,
  createInstitution,
  createInstitutionInvoice,
  createIndividualSubscription,
  createTenantSubscription,
  saveBillingPlan,
  setPlatformAdminAccess,
  updateOrganizationStatus,
  updateSubscriptionStatus,
  type PlatformAdminConsole,
} from "../services/platform-admin.service";
import "./platform-admin.css";

type Tab = "overview" | "institutions" | "billing" | "access" | "audit";

const emptyConsole: PlatformAdminConsole = {
  access_level: "support",
  metrics: {
    tenants: 0, organizations: 0, active_organizations: 0, users: 0,
    active_memberships: 0, active_subscriptions: 0, trial_subscriptions: 0,
    open_invoices: 0, overdue_invoices: 0,
  },
  revenue_by_currency: [], organizations: [], plans: [], subscriptions: [],
  invoices: [], audit_log: [], admins: [],
};

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
}

export default function PlatformAdminPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<PlatformAdminConsole>(emptyConsole);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [institutionForm, setInstitutionForm] = useState({
    tenantName: "", institutionName: "", code: "", institutionType: "school",
    country: "TH", currency: "THB", timezone: "Asia/Bangkok",
  });
  const [subscriptionForm, setSubscriptionForm] = useState({
    tenantId: "", planId: "", periodStart: "", periodEnd: "", trialEndsAt: "",
  });
  const [individualSubscriptionForm, setIndividualSubscriptionForm] = useState({
    authUserId: "", planId: "", periodStart: "", periodEnd: "", trialEndsAt: "",
  });
  const [invoiceForm, setInvoiceForm] = useState({
    tenantId: "", invoiceNumber: "", currency: "THB", description: "", subtotal: "", taxAmount: "0", dueAt: "",
  });
  const [adminForm, setAdminForm] = useState({ authUserId: "", accessLevel: "operations" as "operations" | "support" });
  const [plan, setPlan] = useState({
    code: "", name: "", billingInterval: "monthly" as "monthly" | "yearly",
    amount: "", currency: "THB", description: "",
  });

  const refresh = useCallback(async () => {
    try {
      const nextData = await getPlatformAdminConsole();
      setData(nextData);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the platform console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getPlatformAdminConsole()
      .then((nextData) => {
        if (active) {
          setData(nextData);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to load the platform console.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const runAction = async (action: () => Promise<void>, success: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      setReason("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The operation could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  const isOwner = data.access_level === "owner";

  return (
    <main className="ep-platform-admin">
      <header className="ep-platform-admin__header">
        <div>
          <p className="ep-platform-admin__eyebrow">E&amp;P TECHNOLOGIES · PLATFORM CONTROL</p>
          <h1>Central Super Admin</h1>
          <p>Platform-wide operations, institutions, subscriptions and billing.</p>
        </div>
        <div className="ep-platform-admin__identity">
          <span className="ep-platform-admin__access">{data.access_level.toUpperCase()} ACCESS</span>
          <button type="button" onClick={() => { setLoading(true); void refresh(); }} disabled={loading}>Refresh data</button>
        </div>
      </header>

      {error && <div className="ep-platform-admin__alert ep-platform-admin__alert--error" role="alert">{error}</div>}
      {notice && <div className="ep-platform-admin__alert" role="status">{notice}</div>}

      <nav className="ep-platform-admin__tabs" aria-label="Platform administration sections">
        {(["overview", "institutions", "billing", ...(isOwner ? ["access" as Tab, "audit" as Tab] : [])] as Tab[]).map((item) => (
          <button key={item} type="button" className={tab === item ? "is-active" : ""} onClick={() => setTab(item)}>
            {item === "overview" ? "Overview" : item === "institutions" ? "Institutions" : item === "billing" ? "Billing & plans" : item === "access" ? "Admin access" : "Audit trail"}
          </button>
        ))}
      </nav>

      {loading ? <div className="ep-platform-admin__loading">Loading secured platform data…</div> : (
        <>
          {tab === "overview" && (
            <>
              <section className="ep-platform-admin__metrics" aria-label="Platform metrics">
                {[
                  ["Tenants", data.metrics.tenants],
                  ["Institutions", data.metrics.organizations],
                  ["Active institutions", data.metrics.active_organizations],
                  ["Platform users", data.metrics.users],
                  ["Active memberships", data.metrics.active_memberships],
                  ["Active subscriptions", data.metrics.active_subscriptions],
                  ["Trial subscriptions", data.metrics.trial_subscriptions],
                  ["Open invoices", data.metrics.open_invoices],
                  ["Overdue invoices", data.metrics.overdue_invoices],
                ].map(([label, value]) => (
                  <article className="ep-platform-admin__metric" key={label}>
                    <span>{label}</span><strong>{Number(value).toLocaleString()}</strong>
                  </article>
                ))}
              </section>
              <section className="ep-platform-admin__panel">
                <div className="ep-platform-admin__section-heading"><h2>Collected subscription revenue</h2><span>Paid invoices only</span></div>
                {data.revenue_by_currency.length ? data.revenue_by_currency.map((item) => (
                  <div className="ep-platform-admin__revenue" key={item.currency}>
                    <strong>{formatMoney(Number(item.amount), item.currency)}</strong><span>{item.currency}</span>
                  </div>
                )) : <p className="ep-platform-admin__empty">No paid subscription invoices recorded yet.</p>}
              </section>
              <section className="ep-platform-admin__panel">
                <div className="ep-platform-admin__section-heading"><h2>Recently added institutions</h2><button type="button" onClick={() => setTab("institutions")}>View all</button></div>
                <InstitutionTable rows={data.organizations.slice(0, 8)} isOwner={isOwner} reason={reason} setReason={setReason} busy={busy} onStatus={(id, status) => void runAction(() => updateOrganizationStatus(id, status, reason), "Institution status updated and recorded.")}/>
              </section>
            </>
          )}

          {tab === "institutions" && (
            <section className="ep-platform-admin__panel">
              <div className="ep-platform-admin__section-heading"><h2>Institution directory</h2><span>Up to 100 most recent records</span></div>
              <p className="ep-platform-admin__muted">Institutions share the existing tenant and organization structure. User records and learning activity are not exposed here.</p>
              {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
                event.preventDefault();
                void runAction(() => createInstitution({
                  ...institutionForm,
                  code: institutionForm.code.toUpperCase(),
                  country: institutionForm.country.toUpperCase(),
                  currency: institutionForm.currency.toUpperCase(),
                }), "Institution registered in pending approval state.");
                setInstitutionForm({
                  tenantName: "", institutionName: "", code: "", institutionType: "school",
                  country: "TH", currency: "THB", timezone: "Asia/Bangkok",
                });
              }}>
                <h3>Register a new institution</h3>
                <div className="ep-platform-admin__form-grid">
                  <label>Tenant / customer name<input required value={institutionForm.tenantName} onChange={(event) => setInstitutionForm({ ...institutionForm, tenantName: event.target.value })} /></label>
                  <label>Institution name<input required value={institutionForm.institutionName} onChange={(event) => setInstitutionForm({ ...institutionForm, institutionName: event.target.value })} /></label>
                  <label>Institution code<input required value={institutionForm.code} onChange={(event) => setInstitutionForm({ ...institutionForm, code: event.target.value.toUpperCase() })} /></label>
                  <label>Institution type<select value={institutionForm.institutionType} onChange={(event) => setInstitutionForm({ ...institutionForm, institutionType: event.target.value })}>
                    {["school", "hospital", "bank", "hotel", "business", "other"].map((type) => <option key={type}>{type}</option>)}
                  </select></label>
                  <label>Country code<input required maxLength={2} minLength={2} value={institutionForm.country} onChange={(event) => setInstitutionForm({ ...institutionForm, country: event.target.value.toUpperCase() })} /></label>
                  <label>Currency<input required maxLength={3} minLength={3} value={institutionForm.currency} onChange={(event) => setInstitutionForm({ ...institutionForm, currency: event.target.value.toUpperCase() })} /></label>
                  <label>Timezone<input required value={institutionForm.timezone} onChange={(event) => setInstitutionForm({ ...institutionForm, timezone: event.target.value })} /></label>
                </div>
                <button type="submit" disabled={busy}>Register institution</button>
              </form>}
              <InstitutionTable rows={data.organizations} isOwner={isOwner} reason={reason} setReason={setReason} busy={busy} onStatus={(id, status) => void runAction(() => updateOrganizationStatus(id, status, reason), "Institution status updated and recorded.")}/>
            </section>
          )}

          {tab === "billing" && (
            <div className="ep-platform-admin__billing-grid">
              <section className="ep-platform-admin__panel">
                <h2>Subscription plans</h2>
                <label className="ep-platform-admin__reason">Reason for subscription status changes<input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required audit reason" /></label>
                <div className="ep-platform-admin__plan-list">
                  {data.plans.map((item) => <article className="ep-platform-admin__plan" key={item.id}>
                    <div><strong>{item.name}</strong><span>{item.code} · {item.billing_interval}</span></div>
                    <strong>{formatMoney(Number(item.amount), item.currency)}</strong>
                    <span>{item.is_active ? "Active" : "Inactive"}</span>
                  </article>)}
                  {!data.plans.length && <p className="ep-platform-admin__empty">No plans created yet.</p>}
                </div>
                {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
                  event.preventDefault();
                  void runAction(() => saveBillingPlan({
                    ...plan, amount: Number(plan.amount), currency: plan.currency.toUpperCase(),
                  }), "Billing plan saved.");
                  setPlan({ code: "", name: "", billingInterval: "monthly", amount: "", currency: "THB", description: "" });
                }}>
                  <h3>Create or update a plan</h3>
                  <div className="ep-platform-admin__form-grid">
                    <label>Plan code<input required value={plan.code} onChange={(event) => setPlan({ ...plan, code: event.target.value })} placeholder="SCHOOL_STANDARD" /></label>
                    <label>Plan name<input required value={plan.name} onChange={(event) => setPlan({ ...plan, name: event.target.value })} placeholder="School Standard" /></label>
                    <label>Billing interval<select value={plan.billingInterval} onChange={(event) => setPlan({ ...plan, billingInterval: event.target.value as "monthly" | "yearly" })}><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>
                    <label>Amount<input required min="0" step="0.01" type="number" value={plan.amount} onChange={(event) => setPlan({ ...plan, amount: event.target.value })} /></label>
                    <label>Currency<input required maxLength={3} minLength={3} value={plan.currency} onChange={(event) => setPlan({ ...plan, currency: event.target.value.toUpperCase() })} /></label>
                    <label>Description<input value={plan.description} onChange={(event) => setPlan({ ...plan, description: event.target.value })} /></label>
                  </div>
                  <button type="submit" disabled={busy}>Save plan</button>
                </form>}
                {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
                  event.preventDefault();
                  void runAction(() => createIndividualSubscription({
                    authUserId: individualSubscriptionForm.authUserId.trim(),
                    planId: individualSubscriptionForm.planId,
                    periodStart: new Date(individualSubscriptionForm.periodStart).toISOString(),
                    periodEnd: new Date(individualSubscriptionForm.periodEnd).toISOString(),
                    trialEndsAt: individualSubscriptionForm.trialEndsAt ? new Date(individualSubscriptionForm.trialEndsAt).toISOString() : null,
                  }), "Individual learner subscription created and audited.");
                  setIndividualSubscriptionForm({ authUserId: "", planId: "", periodStart: "", periodEnd: "", trialEndsAt: "" });
                }}>
                  <h3>Start an individual learner subscription</h3>
                  <p className="ep-platform-admin__muted">Use the learner's verified Supabase Auth UUID. Do not use an email address or profile ID.</p>
                  <div className="ep-platform-admin__form-grid">
                    <label>Learner Auth UUID<input required pattern="[0-9a-fA-F-]{36}" value={individualSubscriptionForm.authUserId} onChange={(event) => setIndividualSubscriptionForm({ ...individualSubscriptionForm, authUserId: event.target.value })} placeholder="00000000-0000-4000-8000-000000000000" /></label>
                    <label>Plan<select required value={individualSubscriptionForm.planId} onChange={(event) => setIndividualSubscriptionForm({ ...individualSubscriptionForm, planId: event.target.value })}>
                      <option value="">Select plan</option>
                      {data.plans.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(Number(item.amount), item.currency)}</option>)}
                    </select></label>
                    <label>Period starts<input required type="date" value={individualSubscriptionForm.periodStart} onChange={(event) => setIndividualSubscriptionForm({ ...individualSubscriptionForm, periodStart: event.target.value })} /></label>
                    <label>Period ends<input required type="date" value={individualSubscriptionForm.periodEnd} onChange={(event) => setIndividualSubscriptionForm({ ...individualSubscriptionForm, periodEnd: event.target.value })} /></label>
                    <label>Trial ends (optional)<input type="date" value={individualSubscriptionForm.trialEndsAt} onChange={(event) => setIndividualSubscriptionForm({ ...individualSubscriptionForm, trialEndsAt: event.target.value })} /></label>
                  </div>
                  <button type="submit" disabled={busy || !data.plans.some((item) => item.is_active)}>Create individual subscription</button>
                </form>}
                {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
                  event.preventDefault();
                  void runAction(() => createTenantSubscription({
                    tenantId: subscriptionForm.tenantId,
                    planId: subscriptionForm.planId,
                    periodStart: new Date(subscriptionForm.periodStart).toISOString(),
                    periodEnd: new Date(subscriptionForm.periodEnd).toISOString(),
                    trialEndsAt: subscriptionForm.trialEndsAt ? new Date(subscriptionForm.trialEndsAt).toISOString() : null,
                  }), "Institution subscription created and audited.");
                  setSubscriptionForm({ tenantId: "", planId: "", periodStart: "", periodEnd: "", trialEndsAt: "" });
                }}>
                  <h3>Start an institution subscription</h3>
                  <div className="ep-platform-admin__form-grid">
                    <label>Institution<select required value={subscriptionForm.tenantId} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, tenantId: event.target.value })}>
                      <option value="">Select institution</option>
                      {data.organizations.map((org) => <option key={org.id} value={org.tenant_id}>{org.name} · {org.tenant_name}</option>)}
                    </select></label>
                    <label>Plan<select required value={subscriptionForm.planId} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, planId: event.target.value })}>
                      <option value="">Select plan</option>
                      {data.plans.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name} · {formatMoney(Number(item.amount), item.currency)}</option>)}
                    </select></label>
                    <label>Period starts<input required type="date" value={subscriptionForm.periodStart} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, periodStart: event.target.value })} /></label>
                    <label>Period ends<input required type="date" value={subscriptionForm.periodEnd} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, periodEnd: event.target.value })} /></label>
                    <label>Trial ends (optional)<input type="date" value={subscriptionForm.trialEndsAt} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, trialEndsAt: event.target.value })} /></label>
                  </div>
                  <button type="submit" disabled={busy || !data.organizations.length || !data.plans.some((item) => item.is_active)}>Create subscription</button>
                </form>}
              </section>
              <section className="ep-platform-admin__panel">
                <h2>Subscriptions</h2>
                {data.subscriptions.map((item) => <article className="ep-platform-admin__record" key={item.id}>
                  <div><strong>{item.tenant_name}</strong><span>{item.plan_name} · {item.plan_code}</span></div>
                  <span className="ep-platform-admin__status">{item.account_type} · {item.status}</span>
                  <small>{item.current_period_end ? `Period ends ${new Date(item.current_period_end).toLocaleDateString()}` : "No billing period set"}</small>
                  {isOwner && <div className="ep-platform-admin__actions">
                    <select aria-label={`Change subscription status for ${item.tenant_name}`} value={item.status} disabled={busy || !reason.trim()} onChange={(event) => {
                      const next = event.target.value as "trialing" | "active" | "past_due" | "canceled";
                      if (next !== item.status) void runAction(() => updateSubscriptionStatus(item.id, item.account_type, next, reason), "Subscription status updated and audited.");
                    }}>
                      {["trialing", "active", "past_due", "canceled"].map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </div>}
                </article>)}
                {!data.subscriptions.length && <p className="ep-platform-admin__empty">No subscriptions recorded yet.</p>}
                <h2>Invoices</h2>
                {data.invoices.map((item) => <article className="ep-platform-admin__record" key={item.id}>
                  <div><strong>{item.invoice_number}</strong><span>{item.tenant_name}</span></div>
                  <strong>{formatMoney(Number(item.total_amount), item.currency)}</strong>
                  <span className="ep-platform-admin__status">{item.status}</span>
                  <small>{item.due_at ? `Due ${new Date(item.due_at).toLocaleDateString()}` : "No due date"}</small>
                </article>)}
                {!data.invoices.length && <p className="ep-platform-admin__empty">No invoices recorded yet.</p>}
                {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
                  event.preventDefault();
                  void runAction(() => createInstitutionInvoice({
                    tenantId: invoiceForm.tenantId,
                    invoiceNumber: invoiceForm.invoiceNumber,
                    currency: invoiceForm.currency.toUpperCase(),
                    taxAmount: Number(invoiceForm.taxAmount),
                    dueAt: new Date(invoiceForm.dueAt).toISOString(),
                    lineItems: [{ description: invoiceForm.description.trim(), quantity: 1, unit_amount: Number(invoiceForm.subtotal) }],
                    reason,
                  }), "Invoice issued and recorded.");
                  setInvoiceForm({ tenantId: "", invoiceNumber: "", currency: "THB", description: "", subtotal: "", taxAmount: "0", dueAt: "" });
                }}>
                  <h3>Issue an institution invoice</h3>
                  <label className="ep-platform-admin__reason">Audit reason<input required value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this invoice being issued?" /></label>
                  <div className="ep-platform-admin__form-grid">
                    <label>Institution<select required value={invoiceForm.tenantId} onChange={(event) => setInvoiceForm({ ...invoiceForm, tenantId: event.target.value })}>
                      <option value="">Select institution</option>
                      {data.organizations.map((org) => <option key={org.id} value={org.tenant_id}>{org.name} · {org.tenant_name}</option>)}
                    </select></label>
                    <label>Invoice number<input required value={invoiceForm.invoiceNumber} onChange={(event) => setInvoiceForm({ ...invoiceForm, invoiceNumber: event.target.value })} placeholder="EP-2026-0001" /></label>
                    <label>Currency<input required minLength={3} maxLength={3} value={invoiceForm.currency} onChange={(event) => setInvoiceForm({ ...invoiceForm, currency: event.target.value.toUpperCase() })} /></label>
                    <label>Line item description<input required value={invoiceForm.description} onChange={(event) => setInvoiceForm({ ...invoiceForm, description: event.target.value })} placeholder="Annual English learning platform licence" /></label>
                    <label>Line item amount<input required type="number" min="0" step="0.01" value={invoiceForm.subtotal} onChange={(event) => setInvoiceForm({ ...invoiceForm, subtotal: event.target.value })} /></label>
                    <label>Tax amount<input required type="number" min="0" step="0.01" value={invoiceForm.taxAmount} onChange={(event) => setInvoiceForm({ ...invoiceForm, taxAmount: event.target.value })} /></label>
                    <label>Due date<input required type="date" value={invoiceForm.dueAt} onChange={(event) => setInvoiceForm({ ...invoiceForm, dueAt: event.target.value })} /></label>
                  </div>
                  <button type="submit" disabled={busy || !data.organizations.length || !reason.trim()}>Issue invoice</button>
                </form>}
              </section>
            </div>
          )}

          {tab === "access" && <section className="ep-platform-admin__panel">
            <h2>Platform administrator access</h2>
            <p className="ep-platform-admin__muted">Grant Edna or another approved team member limited operations/support access. Owner access cannot be granted or changed here.</p>
            {isOwner && <form className="ep-platform-admin__form" onSubmit={(event) => {
              event.preventDefault();
              void runAction(() => setPlatformAdminAccess({
                authUserId: adminForm.authUserId.trim(),
                accessLevel: adminForm.accessLevel,
                isActive: true,
                reason,
              }), "Platform administrator access granted and audited.");
              setAdminForm({ authUserId: "", accessLevel: "operations" });
            }}>
              <h3>Grant platform access</h3>
              <label>Verified Supabase Auth UUID<input required pattern="[0-9a-fA-F-]{36}" value={adminForm.authUserId} onChange={(event) => setAdminForm({ ...adminForm, authUserId: event.target.value })} placeholder="00000000-0000-4000-8000-000000000000" /></label>
              <label>Access level<select value={adminForm.accessLevel} onChange={(event) => setAdminForm({ ...adminForm, accessLevel: event.target.value as "operations" | "support" })}>
                <option value="operations">Operations — institution and subscription operations</option>
                <option value="support">Support — institution directory and basic counts</option>
              </select></label>
              <label className="ep-platform-admin__reason">Audit reason<input required value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is this access being granted?" /></label>
              <button type="submit" disabled={busy || !reason.trim()}>Grant access</button>
            </form>}
            {data.admins.map((admin) => <article className="ep-platform-admin__record" key={admin.auth_user_id}>
              <div><strong>{admin.access_level.toUpperCase()} ACCESS</strong><span>{admin.auth_user_id}</span></div>
              <span className="ep-platform-admin__status">{admin.is_active ? "active" : "inactive"}</span>
              {isOwner && admin.access_level !== "owner" && <button type="button" disabled={busy || !reason.trim() || !admin.is_active} onClick={() => void runAction(() => setPlatformAdminAccess({
                authUserId: admin.auth_user_id,
                accessLevel: admin.access_level === "owner" ? "operations" : admin.access_level,
                isActive: false,
                reason,
              }), "Platform administrator access revoked and audited.")}>Revoke access</button>}
            </article>)}
            {!data.admins.length && <p className="ep-platform-admin__empty">No platform administrators have been assigned yet.</p>}
          </section>}

          {tab === "audit" && <section className="ep-platform-admin__panel">
            <h2>Platform administrator audit trail</h2>
            <p className="ep-platform-admin__muted">Sensitive platform changes are recorded with actor, target, reason and before/after data.</p>
            {data.audit_log.map((item) => <article className="ep-platform-admin__record" key={item.id}>
              <div><strong>{item.action}</strong><span>{item.target_type} · {item.target_id ?? "—"}</span></div>
              <small>{item.reason ?? "No reason supplied"}</small>
              <time>{new Date(item.created_at).toLocaleString()}</time>
            </article>)}
            {!data.audit_log.length && <p className="ep-platform-admin__empty">No platform admin actions have been recorded.</p>}
          </section>}
        </>
      )}
      <footer className="ep-platform-admin__footer">Platform-owner access is separate from School Admin. Passwords, authentication secrets and unrestricted student records are never displayed here.</footer>
    </main>
  );
}

function InstitutionTable({
  rows, isOwner, reason, setReason, busy, onStatus,
}: {
  rows: PlatformAdminConsole["organizations"];
  isOwner: boolean; reason: string; setReason: (value: string) => void; busy: boolean;
  onStatus: (id: string, status: "active" | "suspended" | "pending") => void;
}) {
  return (
    <div className="ep-platform-admin__table-wrap">
      <table>
        <thead><tr><th>Institution</th><th>Tenant</th><th>Type</th><th>Country</th><th>Users</th><th>Status</th>{isOwner && <th>Action</th>}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.id}>
            <td><strong>{row.name}</strong><small>{row.code}</small></td>
            <td>{row.tenant_name}</td><td>{row.institution_type}</td><td>{row.country}</td><td>{row.user_count}</td>
            <td><span className={`ep-platform-admin__status ep-platform-admin__status--${row.status}`}>{row.status}</span></td>
            {isOwner && <td><button type="button" disabled={busy || !reason.trim()} onClick={() => onStatus(row.id, row.status === "active" ? "suspended" : "active")}>{row.status === "active" ? "Suspend" : "Activate"}</button></td>}
          </tr>)}
          {!rows.length && <tr><td colSpan={isOwner ? 7 : 6} className="ep-platform-admin__empty">No institutions found.</td></tr>}
        </tbody>
      </table>
      {isOwner && <label className="ep-platform-admin__reason ep-platform-admin__reason--table">Audit reason<input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required before changing status" /></label>}
    </div>
  );
}
