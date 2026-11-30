import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { requireStaffPage } from "@/lib/session";
import { roleAtLeast } from "@/lib/auth";
import { DOC_FOLDERS } from "@/lib/modules";
import { addCompanyDocument } from "../actions";
import DocTable from "../DocTable";
import SubmitButton from "../../SubmitButton";
import { Icon } from "../../ModuleIcons";

export const dynamic = "force-dynamic";

export default async function DocumentFolder({ params }: { params: Promise<{ folder: string }> }) {
  const staff = await requireStaffPage("agent");
  const locale = await getLocale();
  const L = (k: Parameters<typeof tx>[1]) => tx(locale, k);
  const { folder } = await params;
  if (!(DOC_FOLDERS as readonly string[]).includes(folder)) notFound();
  const f = folder as (typeof DOC_FOLDERS)[number];
  const docs = await prisma.companyDocument.findMany({ where: { folder: f }, orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }] });
  const canEdit = roleAtLeast(staff.role, "manager");
  return (
    <div>
      <div className="crumbs"><Link href="/documents">{L("documentsTitle")}</Link> › {L(`folder_${f}`)}</div>
      <div className="page-head">
        <div>
          <h1 style={{ display: "flex", gap: 10, alignItems: "center" }}><Icon name="folder" size={24} className="gold-text" /> {L(`folder_${f}`)}</h1>
          <p className="muted">{L(`folder_${f}Desc`)}</p>
        </div>
      </div>
      <div className="panel">
        <DocTable docs={docs} locale={locale} canEdit={canEdit} />
      </div>
      {canEdit && (
        <div className="panel">
          <div className="panel-head"><h3>{L("addDocument")}</h3></div>
          <div className="panel-body">
            <form action={addCompanyDocument}>
              <input type="hidden" name="folder" value={f} />
              <div className="form-grid">
                <label className="field span-2">{L("docTitle")}<input type="text" name="title" required /></label>
                <label className="field">{L("reference")}<input type="text" name="reference" placeholder="auto" /></label>
                <label className="field">{L("issuedAt")}<input type="date" name="issuedAt" /></label>
                <label className="field">{L("expiresAt")}<input type="date" name="expiresAt" /></label>
                <label className="field span-2">{L("fileLink")}<input type="url" name="fileUrl" placeholder="https://drive.google.com/…" /></label>
                <label className="field span-all">{L("docDescription")}<input type="text" name="description" /></label>
              </div>
              <p className="muted" style={{ fontSize: "0.74rem", margin: "6px 0 0" }}>{L("fileLinkHelp")}</p>
              <div className="form-actions">
                <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("add")}</SubmitButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
