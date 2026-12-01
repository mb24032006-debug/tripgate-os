import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/session";
import { getLocale } from "@/lib/i18n";
import { tx } from "@/lib/i18n-erp";
import { login } from "./actions";
import { setLocale } from "../(staff)/locale-actions";
import SubmitButton from "../(staff)/SubmitButton";
import { Icon } from "../(staff)/ModuleIcons";
import PasswordField from "./PasswordField";

export const dynamic = "force-dynamic";

// The staff sign-in card — navy and gold, same as the business cards: gold line logo, ornament
// divider, Cormorant title, gold button. Always the dark card, whatever theme the app is set to.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const staff = await getCurrentStaff();
  if (staff) redirect("/");

  const locale = await getLocale();
  const { error } = await searchParams;

  return (
    <div className="login-page">
      <div className="login-card fade-in">
        <form action={setLocale} className="locale-pill">
          <input type="hidden" name="returnTo" value="/login" />
          <button type="submit" name="locale" value="fr" className={locale === "fr" ? "on" : ""}>FR</button>
          <button type="submit" name="locale" value="en" className={locale === "en" ? "on" : ""}>EN</button>
        </form>

        <img src="/brand/tripgate-logo-gold.png" alt="TripGate" className="login-logo" />
        <div className="gold-divider narrow" style={{ margin: "14px auto 10px" }}>
          <span />
        </div>
        <div className="eyebrow" style={{ textAlign: "center" }}>{tx(locale, "loginEyebrow")}</div>
        <h1>{tx(locale, "loginTitle")}</h1>
        <p className="login-sub">{tx(locale, "loginSub")}</p>

        {error && <p className="login-error">{tx(locale, "loginError")}</p>}

        <form action={login}>
          <label className="login-field">
            <div className="lf-label">{tx(locale, "loginIdLabel")}</div>
            <div className="login-input">
              <Icon name="user" size={16} className="lead" />
              <input type="text" name="identifier" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder={tx(locale, "loginIdPlaceholder")} />
            </div>
          </label>
          <PasswordField label={tx(locale, "loginPwLabel")} toggleLabel={tx(locale, "showPassword")} />

          <div className="login-row">
            <label>
              <input type="checkbox" name="remember" defaultChecked />
              {tx(locale, "loginRemember")}
            </label>
            <details>
              <summary>{tx(locale, "loginForgot")}</summary>
              <p>{tx(locale, "loginForgotHelp")}</p>
            </details>
          </div>

          <SubmitButton className="btn btn-gold login-submit" pendingLabel={tx(locale, "loginSubmitting")}>
            <Icon name="login" size={16} />
            {tx(locale, "loginSubmit")}
          </SubmitButton>
        </form>

        <div className="login-foot">
          <Icon name="lock" size={14} />
          <span>{tx(locale, "loginFoot")}</span>
        </div>
      </div>
    </div>
  );
}
