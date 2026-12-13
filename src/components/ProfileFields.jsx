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
        name="age"
        label="Age"
        type="number"
        inputMode="numeric"
        autoComplete="off"
        min={1}
        max={125}
        step={1}
        defaultValue={user?.age ?? ""}
        aria-describedby="profileHint"
      />
      <small id="profileHint">
        {user
          ? "Your age is private."
          : "We save both to your profile. Only your name appears in the header."}
      </small>
    </div>
  );
}
