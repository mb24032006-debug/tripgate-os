import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/session";
import { getLocale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { setOwnPassword } from "./actions";
import { logout } from "../login/actions";
import SubmitButton from "../(staff)/SubmitButton";
import { Icon } from "../(staff)/ModuleIcons";
import PasswordField from "../login/PasswordField";

export const dynamic = "force-dynamic";

// First sign-in with a temporary password: the same navy-and-gold card as the sign-in page,
// asking for a personal password before anything else opens.
export default async function ChangePasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/login");
  if (!staff.mustChangePassword) redirect("/");
  const locale = await getLocale();
  const { error } = await searchParams;

  return (
    <div className="login-page">
      <div className="login-card fade-in">
        <img src="/brand/tripgate-logo-gold.png" alt="TripGate" className="login-logo" />
        <div className="gold-divider narrow" style={{ margin: "14px auto 10px" }}>
          <span />
        </div>
        <div className="eyebrow" style={{ textAlign: "center" }}>{tx(locale, "changePwEyebrow")}</div>
        <h1>{tx(locale, "changePwTitle")}</h1>
        <p className="login-sub">
          {tx(locale, "signedInAs", { name: staff.name })}
          <br />
          {tx(locale, "changePwSub")}
        </p>
        {error && <p className="login-error">{tx(locale, `err_${error}` as ErpKey)}</p>}
        <form action={setOwnPassword}>
          <PasswordField label={tx(locale, "newPassword")} toggleLabel={tx(locale, "showPassword")} name="password" autoComplete="new-password" minLength={8} />
          <PasswordField label={tx(locale, "confirmPassword")} toggleLabel={tx(locale, "showPassword")} name="confirm" autoComplete="new-password" minLength={8} />
          <SubmitButton className="btn btn-gold login-submit" pendingLabel={tx(locale, "saving")}>
            <Icon name="lock" size={16} />
            {tx(locale, "changePwSubmit")}
          </SubmitButton>
        </form>
        <form action={logout} style={{ textAlign: "center", marginTop: 14 }}>
          <button type="submit" className="btn btn-sm btn-ghost" style={{ color: "#c3c8d4", borderColor: "rgba(255,255,255,.12)" }}>
            ← {tx(locale, "logoutShort")}
          </button>
        </form>
      </div>
    </div>
  );
}
