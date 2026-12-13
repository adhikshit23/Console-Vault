import { birthDateBounds, validBirthDate } from "../utils/validators";
import Field from "./Field";

export default function ProfileFields({ user }) {
  return (
    <div className="profileFields">
      <Field
        name="name"
        label="Display name"
        autoComplete="name"
        defaultValue={user?.name}
        maxLength={80}
        placeholder="Your name"
      />
      <Field
        name="dob"
        label="Date of birth"
        type="date"
        autoComplete="bday"
        placeholder="YYYY-MM-DD"
        onChange={({ currentTarget: field }) => {
          // Some browsers expose date inputs as plain text without range checks.
          if (field.type === "text")
            field.setCustomValidity(
              field.value && !validBirthDate(field.value)
                ? "Enter a valid birth date in YYYY-MM-DD format (ages 1 to 125)."
                : "",
            );
        }}
        {...birthDateBounds()}
        defaultValue={user?.dob ?? ""}
        aria-describedby="profileHint"
      />
      <small id="profileHint">
        {user
          ? "Your date of birth is private."
          : "We save your date of birth privately. Only your name appears in the header."}
      </small>
    </div>
  );
}
