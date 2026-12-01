import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaffPage } from "@/lib/session";
import { ROLES } from "@/lib/auth";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { fmtDate } from "@/lib/format";
import { fmtDateTime, initials, TEMP_PW_COOKIE } from "@/lib/staff";
import { issueTempPassword, setStaffStatus, updateStaff } from "../actions";
import SubmitButton from "../../SubmitButton";
import ConfirmSubmitButton from "../../ConfirmSubmitButton";
import { Icon } from "../../ModuleIcons";

export const dynamic = "force-dynamic";

export default async function StaffMemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; created?: string }> }) {
  const me = await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: ErpKey, v?: Record<string, string | number>) => tx(locale, k, v);
  const { id } = await params;
  const { error, created } = await searchParams;
  const s = await prisma.staff.findUnique({ where: { id } });
  if (!s) notFound();
  const isMe = s.id === me.id;

  // A temporary password just issued for THIS account (flash cookie, 2-minute lifetime).
  const flash = (await cookies()).get(TEMP_PW_COOKIE)?.value;
  const tempPassword = flash && flash.startsWith(`${s.id}|`) ? flash.slice(s.id.length + 1) : null;

  return (
    <div>
      <div className="crumbs"><Link href="/staff">{L("backToTeam")}</Link></div>
      <div className="page-head">
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <span className="avatar lg">{initials(s.name)}</span>
          <div>
            <h1>{s.name} {isMe && <span className="gold-text" style={{ fontSize: "1rem" }}>{L("youTag")}</span>}</h1>
            <p className="muted" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {s.jobTitle && <span>{s.jobTitle} ·</span>}
              <span className={`pill${s.role === "administrator" ? " gold" : ""}`}>{L(`role_${s.role}` as ErpKey)}</span>
              <span className={`pill ${s.status === "active" ? "ok" : "off"}`}>{L(s.status === "active" ? "statusActive" : "statusDisabled")}</span>
              {s.mustChangePassword && <span className="pill dashed">{L("tempPasswordTag")}</span>}
            </p>
          </div>
        </div>
        <div className="muted" style={{ fontSize: "0.8rem", textAlign: "right" }}>
          {L("colLastLogin")} : {fmtDateTime(s.lastLoginAt, locale) ?? L("never")}
          <br />
          {L("createdOn", { date: fmtDate(s.createdAt, locale) })}
        </div>
      </div>

      {tempPassword && (
        <div className="temp-pw">
          <Icon name="lock" size={22} className="gold-text" />
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontWeight: 700, color: "var(--heading)" }}>{L("tempPasswordReady", { name: s.name })}</div>
            <div className="muted" style={{ fontSize: "0.8rem" }}>{L("tempPasswordReadyHelp", { name: s.name.split(" ")[0], username: s.username ?? s.email ?? "" })}</div>
          </div>
          <code>{tempPassword}</code>
        </div>
      )}
      {!tempPassword && created && <div className="alert-item warn" style={{ marginBottom: 14 }}><span className="dot" />{L("accountCreatedNeedsPassword")}</div>}
      {error && <div className="alert-item danger" style={{ marginBottom: 14 }}><span className="dot" />{L(`err_${error}` as ErpKey)}</div>}

      <div className="grid-2">
        <div className="panel">
          <div className="panel-head"><h3>{L("accountSection")}</h3></div>
          <div className="panel-body">
            <form action={updateStaff}>
              <input type="hidden" name="staffId" value={s.id} />
              <div className="form-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
                <label className="field span-all">{L("fullName")}<input type="text" name="name" defaultValue={s.name} required /></label>
                <label className="field span-all">{L("jobTitle")}<input type="text" name="jobTitle" defaultValue={s.jobTitle ?? ""} /></label>
                <label className="field">{L("colUsername")}<input type="text" name="username" defaultValue={s.username ?? ""} autoCapitalize="none" spellCheck={false} /></label>
                <label className="field">{L("emailOptional")}<input type="email" name="email" defaultValue={s.email ?? ""} /></label>
                <div className="field span-all">
                  {L("colAccess")}
                  {isMe && <span className="muted" style={{ fontWeight: 400 }}>{L("cannotChangeOwnAccess")}</span>}
                  <div className="role-options">
                    {ROLES.map((r) => (
                      <label key={r} className="role-option" style={isMe ? { opacity: 0.6, cursor: "not-allowed" } : undefined}>
                        <input type="radio" name="role" value={r} defaultChecked={s.role === r} disabled={isMe} />
                        <span>
                          <span className="ro-title">{L(`role_${r}` as ErpKey)}</span>
                          <br />
                          <span className="muted">{L(`roleHelp_${r}` as ErpKey)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="form-actions">
                <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("save")}</SubmitButton>
              </div>
            </form>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><h3>{L("accessSection")}</h3></div>
          <div className="panel-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {isMe ? (
              <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>{L("cannotChangeOwnAccess")} <Link className="link" href="/settings">{L("settings")} →</Link></p>
            ) : (
              <>
                {s.mustChangePassword && !s.lastLoginAt && !tempPassword && <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>{L("noPasswordYet")}</p>}
                <form action={issueTempPassword}>
                  <input type="hidden" name="staffId" value={s.id} />
                  <ConfirmSubmitButton className="btn btn-gold" confirmMessage={L("generateTempPasswordConfirm")}>
                    <Icon name="lock" size={15} /> {L("generateTempPassword")}
                  </ConfirmSubmitButton>
                </form>
                <form action={setStaffStatus}>
                  <input type="hidden" name="staffId" value={s.id} />
                  {s.status === "active" ? (
                    <>
                      <input type="hidden" name="status" value="disabled" />
                      <ConfirmSubmitButton className="btn btn-danger" confirmMessage={L("deactivateConfirm", { name: s.name })}>{L("deactivateAccount")}</ConfirmSubmitButton>
                    </>
                  ) : (
                    <>
                      <input type="hidden" name="status" value="active" />
                      <SubmitButton className="btn" pendingLabel={L("saving")}>{L("reactivateAccount")}</SubmitButton>
                    </>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
