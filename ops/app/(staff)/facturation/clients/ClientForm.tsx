import type { Locale } from "@/lib/i18n";
import { tx, type ErpKey } from "@/lib/i18n-erp";
import { CLIENT_TYPES, CURRENCIES, PAYMENT_TERMS } from "@/lib/invoicing";
import SubmitButton from "../../SubmitButton";

type Defaults = {
  id?: string;
  name?: string;
  clientType?: string | null;
  ice?: string | null;
  address?: string | null;
  vatApplicable?: boolean;
  paymentTerms?: string | null;
  currency?: string | null;
  notes?: string | null;
};

// The billing profile form — the same fields for "Nouveau client" and for editing a client, in the
// order the agency asked for: name, type, ICE, address, VAT, payment terms, currency, notes.
export default function ClientForm({
  action,
  locale,
  defaults = {},
}: {
  action: (formData: FormData) => Promise<void>;
  locale: Locale;
  defaults?: Defaults;
}) {
  const L = (k: ErpKey) => tx(locale, k);
  const type = defaults.clientType ?? "company";
  const vat = defaults.vatApplicable === false ? "no" : "yes";
  return (
    <form action={action}>
      {defaults.id && <input type="hidden" name="customerId" value={defaults.id} />}
      <div className="form-grid">
        <label className="field span-all">
          {L("clientName")} *
          <input type="text" name="name" required defaultValue={defaults.name ?? ""} autoComplete="organization" />
        </label>

        <div className="field span-all">
          {L("clientTypeLabel")}
          <div className="role-options choice-grid">
            {CLIENT_TYPES.map((k) => (
              <label key={k} className="role-option">
                <input type="radio" name="clientType" value={k} defaultChecked={k === type} />
                <span className="ro-title">{L(`clientType_${k}` as ErpKey)}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="field">
          {L("colIce")}
          <input
            type="text"
            name="ice"
            inputMode="numeric"
            pattern="[0-9 ]{15,19}"
            maxLength={19}
            placeholder="000000000000000"
            defaultValue={defaults.ice ?? ""}
          />
          <span className="muted field-note">{L("iceHelp")}</span>
        </label>

        <div className="field">
          {L("vatLabel")}
          <div className="role-options">
            <label className="role-option">
              <input type="radio" name="vatApplicable" value="yes" defaultChecked={vat === "yes"} />
              <span className="ro-title">{L("vatYes")}</span>
            </label>
            <label className="role-option">
              <input type="radio" name="vatApplicable" value="no" defaultChecked={vat === "no"} />
              <span className="ro-title">{L("vatNo")}</span>
            </label>
          </div>
        </div>

        <label className="field span-all">
          {L("clientAddress")}
          <textarea name="address" rows={2} defaultValue={defaults.address ?? ""} autoComplete="street-address" />
        </label>

        <label className="field">
          {L("paymentTermsLabel")}
          <select name="paymentTerms" defaultValue={defaults.paymentTerms ?? "days_30"}>
            {PAYMENT_TERMS.map((k) => (
              <option key={k} value={k}>{L(`term_${k}` as ErpKey)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          {L("defaultCurrency")}
          <select name="currency" defaultValue={defaults.currency ?? "MAD"}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>

        <label className="field span-all">
          {L("notes")}
          <textarea name="notes" rows={3} defaultValue={defaults.notes ?? ""} />
        </label>
      </div>
      <div className="form-actions">
        <SubmitButton className="btn btn-gold" pendingLabel={L("saving")}>{L("saveClient")}</SubmitButton>
      </div>
    </form>
  );
}
