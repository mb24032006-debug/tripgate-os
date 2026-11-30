import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaffPage } from "@/lib/session";
import { ROLES } from "@/lib/auth";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { fmtDateTime, initials } from "@/lib/staff";
import { createStaff } from "./actions";
import SubmitButton from "../SubmitButton";
import { Icon } from "../ModuleIcons";

export const dynamic = "force-dynamic";

// Équipe & accès — Administrator-only. One row per account: who, identifiant, access level,
// status (with "MDP provisoire" until the holder sets their own password), last sign-in.
export default async function StaffPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireStaffPage("administrator");
  const locale = await getLocale();
  const L = (k: ErpKey, v?: Record<string, string | number>) => tx(locale, k, v);
  const { error } = await searchParams;
  const staff = await prisma.staff.findMany({ orderBy: [{ status: "asc" }, { createdAt: "asc" }] });
  // Order: you first, then Administrators, then everyone else — the screen reads top-down by responsibility.
  const rank = (r: string) => (r === "administrator" ? 0 : r === "manager" ? 1 : 2);
  staff.sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id) || (a.status === b.status ? 0 : a.status === "active" ? -1 : 1) || rank(a.role) - rank(b.role));
  const active = staff.filter((s) => s.status === "active").length;

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="eyebrow">{L("team")}</div>
          <h1>{L("teamTitle")}</h1>
          <p className="muted">{L("teamSubtitle")}</p>
        </div>
        <a href="#new" className="btn btn-gold"><Icon name="plus" size={15} /> {L("newCollaborator")}</a>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>{L("teamTitle")}</h2>
          <span className="muted" style={{ fontSize: "0.8rem" }}>{L("teamCount", { n: staff.length, a: active })}</span>
        </div>
        <div className="table-wrap">
          <table className="team-table">
            <thead>
              <tr>
                <th>{L("colCollaborator")}</th>
                <th>{L("colUsername")}</th>
                <th>{L("colAccess")}</th>
                <th>{L("status")}</th>
                <th>{L("colLastLogin")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => {
                const isMe = s.id === me.id;
                return (
                  <tr key={s.id} className={isMe ? "me" : undefined}>
                    <td>
                      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                        <span className="avatar">{initials(s.name)}</span>
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--heading)" }}>
                            {s.name} {isMe && <span className="gold-text" style={{ fontSize: "0.8rem" }}>{L("youTag")}</span>}
                          </div>
                          <div className="muted" style={{ fontSize: "0.8rem" }}>{s.jobTitle ?? s.email ?? ""}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{s.username ?? s.email ?? "—"}</td>
                    <td>
                      <span className={`pill${s.role === "administrator" ? " gold" : ""}`}>{L(`role_${s.role}` as ErpKey)}</span>
                    </td>
                    <td>
                      <div className="stack">
                        <span className={`pill ${s.status === "active" ? "ok" : "off"}`}>{L(s.status === "active" ? "statusActive" : "statusDisabled")}</span>
                        {s.mustChangePassword && s.status === "active" && <span className="pill dashed">{L("tempPasswordTag")}</span>}
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(s.lastLoginAt, locale) ?? <span className="muted">{L("never")}</span>}</td>
                    <td style={{ textAlign: "right" }}>
                      <Link href={`/staff/${s.id}`} className="btn">
                        <Icon name="pen" size={14} /> {L("editButton")}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel" id="new">
        <div className="panel-head">
          <h3>{L("newCollaborator")}</h3>
        </div>
        <div className="panel-body">
          {error && <p className="alert-item danger" style={{ marginTop: 0 }}><span className="dot" />{L(`err_${error}` as ErpKey)}</p>}
          <form action={createStaff}>
            <div className="form-grid">
              <label className="field">{L("fullName")}<input type="text" name="name" placeholder={L("fullNamePlaceholder")} required /></label>
              <label className="field">{L("jobTitle")}<input type="text" name="jobTitle" /></label>
              <label className="field">
                {L("colUsername")}
                <input type="text" name="username" autoCapitalize="none" spellCheck={false} placeholder="prenom.nom" />
                <span className="muted" style={{ fontWeight: 400, fontSize: "0.72rem" }}>{L("usernameAutoHelp")}</span>
              </label>
              <label className="field">{L("emailOptional")}<input type="email" name="email" /></label>
              <div className="field span-all">
                {L("colAccess")}
                <div className="role-options" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                  {ROLES.map((r) => (
                    <label key={r} className="role-option">
                      <input type="radio" name="role" value={r} defaultChecked={r === "agent"} />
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
              <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("createCollaborator")}</SubmitButton>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
