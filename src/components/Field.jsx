import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
export default function Field({
  label,
  name,
  type = "text",
  options,
  hint,
  ...props
}) {
  const [shown, setShown] = useState(false);
  const common = { required: true, name, ...props };
  if (type === "text" && !options) common.pattern ??= ".*\\S.*";
  return (
    <div className="field">
      <label>
        <span>{label}</span>
        {options ? (
          <select {...common}>
            {options.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        ) : type === "textarea" ? (
          <textarea rows="4" {...common} />
        ) : (
          <input type={shown ? "text" : type} {...common} />
        )}
      </label>
      {type === "password" && (
        <button
          type="button"
          className="eye icon"
          aria-label={(shown ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </button>
      )}
      {hint && <small>{hint}</small>}
    </div>
  );
}
