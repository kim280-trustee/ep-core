import { supabase } from "@/core/database";

export interface PlatformAdminConsole {
  access_level: "owner" | "operations" | "support";
  metrics: {
    tenants: number;
    organizations: number;
    active_organizations: number;
    users: number;
    active_memberships: number;
    active_subscriptions: number;
    trial_subscriptions: number;
    open_invoices: number;
    overdue_invoices: number;
  };
  revenue_by_currency: Array<{ currency: string; amount: number }>;
  organizations: Array<{
    id: string; tenant_id: string; tenant_name: string; name: string; code: string;
    country: string; institution_type: string; currency: string; timezone: string; status: string;
    created_at: string; user_count: number | null;
  }>;
  plans: Array<{
    id: string; code: string; name: string; description: string | null;
    billing_interval: "monthly" | "yearly"; amount: number; currency: string;
    features: Record<string, unknown>; is_active: boolean; created_at: string;
  }>;
  subscriptions: Array<{
    id: string; tenant_id: string | null; tenant_name: string; account_type: "institution" | "individual"; plan_name: string;
    plan_code: string; amount: number; currency: string; status: string;
    current_period_start: string | null; current_period_end: string | null;
    trial_ends_at: string | null; cancel_at_period_end: boolean; created_at: string;
  }>;
  invoices: Array<{
    id: string; tenant_id: string; tenant_name: string; invoice_number: string;
    status: string; currency: string; subtotal: number; tax_amount: number;
    total_amount: number; due_at: string | null; paid_at: string | null; created_at: string;
  }>;
  audit_log: Array<{
    id: string; actor_auth_user_id: string; action: string; target_type: string;
    target_id: string | null; reason: string | null; created_at: string;
  }>;
  admins: Array<{
    auth_user_id: string; access_level: "owner" | "operations" | "support";
    is_active: boolean; created_at: string; updated_at: string;
  }>;
}

type RpcClient = {
  rpc: (name: string, args?: Record<string, unknown>) => Promise<{
    data: unknown; error: { message: string } | null;
  }>;
};

const rpcClient = supabase as unknown as RpcClient;

export async function getPlatformAdminConsole(): Promise<PlatformAdminConsole> {
  const { data, error } = await rpcClient.rpc("platform_admin_get_console");
  if (error) throw new Error(error.message);
  if (!data || typeof data !== "object") {
    throw new Error("The platform administrator response was empty.");
  }
  const consoleData = data as PlatformAdminConsole;
  if (consoleData.access_level === "owner") {
    const { data: admins, error: adminError } = await rpcClient.rpc("platform_admin_list_admins");
    if (adminError) throw new Error(adminError.message);
    consoleData.admins = Array.isArray(admins) ? admins as PlatformAdminConsole["admins"] : [];
  } else {
    consoleData.admins = [];
  }
  return consoleData;
}

export async function updateOrganizationStatus(
  organizationId: string,
  status: "active" | "suspended" | "pending",
  reason: string,
): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_update_organization_status", {
    p_organization_id: organizationId,
    p_status: status,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function saveBillingPlan(input: {
  code: string; name: string; billingInterval: "monthly" | "yearly";
  amount: number; currency: string; description: string;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_save_billing_plan", {
    p_code: input.code,
    p_name: input.name,
    p_billing_interval: input.billingInterval,
    p_amount: input.amount,
    p_currency: input.currency,
    p_description: input.description || null,
    p_features: {},
  });
  if (error) throw new Error(error.message);
}

export async function updateSubscriptionStatus(
  subscriptionId: string,
  accountType: "institution" | "individual",
  status: "trialing" | "active" | "past_due" | "canceled",
  reason: string,
): Promise<void> {
  const { error } = await rpcClient.rpc(accountType === "individual" ? "platform_admin_update_individual_subscription_status" : "platform_admin_update_subscription_status", {
    p_subscription_id: subscriptionId,
    p_status: status,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function createTenantSubscription(input: {
  tenantId: string; planId: string; periodStart: string; periodEnd: string; trialEndsAt: string | null;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_create_tenant_subscription", {
    p_tenant_id: input.tenantId,
    p_plan_id: input.planId,
    p_period_start: input.periodStart,
    p_period_end: input.periodEnd,
    p_trial_ends_at: input.trialEndsAt,
  });
  if (error) throw new Error(error.message);
}

export async function createInstitutionInvoice(input: {
  tenantId: string; invoiceNumber: string; currency: string;
  taxAmount: number; dueAt: string; lineItems: Array<{ description: string; quantity: number; unit_amount: number }>;
  reason: string;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_create_invoice", {
    p_tenant_id: input.tenantId,
    p_invoice_number: input.invoiceNumber,
    p_currency: input.currency,
    p_tax_amount: input.taxAmount,
    p_due_at: input.dueAt,
    p_line_items: input.lineItems,
    p_reason: input.reason,
  });
  if (error) throw new Error(error.message);
}

export async function createInstitution(input: {
  tenantName: string; institutionName: string; code: string; institutionType: string;
  country: string; currency: string; timezone: string;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_create_institution", {
    p_tenant_name: input.tenantName,
    p_institution_name: input.institutionName,
    p_code: input.code,
    p_institution_type: input.institutionType,
    p_country: input.country,
    p_currency: input.currency,
    p_timezone: input.timezone,
  });
  if (error) throw new Error(error.message);
}

export async function createIndividualSubscription(input: {
  authUserId: string; planId: string; periodStart: string; periodEnd: string; trialEndsAt: string | null;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_create_individual_subscription", {
    p_auth_user_id: input.authUserId,
    p_plan_id: input.planId,
    p_period_start: input.periodStart,
    p_period_end: input.periodEnd,
    p_trial_ends_at: input.trialEndsAt,
  });
  if (error) throw new Error(error.message);
}

export async function setPlatformAdminAccess(input: {
  authUserId: string; accessLevel: "operations" | "support"; isActive: boolean; reason: string;
}): Promise<void> {
  const { error } = await rpcClient.rpc("platform_admin_set_admin_access", {
    p_auth_user_id: input.authUserId,
    p_access_level: input.accessLevel,
    p_is_active: input.isActive,
    p_reason: input.reason,
  });
  if (error) throw new Error(error.message);
}
