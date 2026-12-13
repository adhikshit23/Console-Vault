-- Apply once before the DOB release. An old age cannot tell us an exact birth date.
ALTER TABLE users ADD COLUMN dob DATE NULL;
ALTER TABLE links ADD COLUMN dob DATE NULL;
