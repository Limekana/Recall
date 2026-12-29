export function SwitchRow({ label, description, checked, onChange }: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button type="button" className="switch-row" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span className="switch-row__text"><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}
