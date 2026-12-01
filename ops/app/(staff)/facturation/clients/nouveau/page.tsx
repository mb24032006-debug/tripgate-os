import Link from "next/link";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { createBillingClient } from "../actions";
import ClientForm from "../ClientForm";

export const dynamic = "force-dynamic";

export default async function NewBillingClientPage({ searchParams }: { searchParams: Promise<{ error?: string; existing?: string }> }) {
  await requireStaffPage("manager");
  const locale = await getLocale();
  const L = (k: ErpKey) => tx(locale, k);
  const { error, existing } = await searchParams;

  return (
    <div>
      <div className="crumbs">
        <Link href="/facturation/clients">{L("clientsTitle")}</Link> › {L("newClientTitle")}
      </div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("modFacturation")}</div>
          <h1>{L("newClientTitle")}</h1>
          <p className="muted">{L("newClientSubtitle")}</p>
        </div>
      </div>
      <div className="panel" style={{ maxWidth: 860 }}>
        <div className="panel-body">
          {error && (
            <p className="alert-item danger" style={{ marginTop: 0 }}>
              <span className="dot" />
              {L(`err_${error}` as ErpKey)}
              {error === "client_exists" && existing && (
                <>
                  {" "}
                  <Link className="link" href={`/facturation/clients/${existing}`}>{L("openExisting")} →</Link>
                </>
              )}
            </p>
          )}
          <ClientForm action={createBillingClient} locale={locale} />
        </div>
      </div>
    </div>
  );
}
