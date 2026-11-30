"use client";

import { useState } from "react";
import { Icon } from "../(staff)/ModuleIcons";

// The one interactive bit of the sign-in card: the eye that reveals the password.
export default function PasswordField({
  label,
  toggleLabel,
  name = "password",
  autoComplete = "current-password",
  minLength,
}: {
  label: string;
  toggleLabel: string;
  name?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="login-field">
      <div className="lf-label">{label}</div>
      <div className="login-input">
        <Icon name="lock" size={16} className="lead" />
        <input type={visible ? "text" : "password"} name={name} required minLength={minLength} autoComplete={autoComplete} placeholder="••••••••" />
        <button type="button" className="eye" aria-label={toggleLabel} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
          <Icon name="eye" size={16} />
        </button>
      </div>
    </label>
  );
}
