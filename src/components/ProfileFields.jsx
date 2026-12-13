import {
  ageRequirement,
  birthDateBounds,
  validBirthDate,
} from "../utils/validators";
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
          field.setCustomValidity(
            field.value && !validBirthDate(field.value)
              ? field.value > field.max &&
                /^\d{4}-\d{2}-\d{2}$/.test(field.value)
                ? ageRequirement
                : "Enter a valid birth date in YYYY-MM-DD format."
              : "",
          );
        }}
        {...birthDateBounds()}
        defaultValue={user?.dob ?? ""}
        aria-describedby="profileHint"
      />
      <small id="profileHint">
        {ageRequirement} Your date of birth stays private.
      </small>
    </div>
  );
}
