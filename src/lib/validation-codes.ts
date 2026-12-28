/** Every validation code has translations under `auth.validation` or `profile.validation`. */
export const VALIDATION_CODES = [
  "invalid",
  "phoneInvalid",
  "emailInvalid",
  "phoneTaken",
  "emailTaken",
  "usernameRequired",
  "usernameLength",
  "usernameChars",
  "usernameTaken",
  "passwordRequired",
  "passwordLength",
  "passwordTooLong",
  "passwordCommon",
  "passwordMismatch",
  "firstNameTooLong",
  "lastNameTooLong",
  "birthDateInvalid",
  "genderInvalid",
  "nationalIdInvalid",
  "federationCodeTooLong",
  "fideIdInvalid",
  "ratingInvalid",
  "clubsTooLong",
  "locationInvalid",
  "cityRequiresProvince",
  "provinceInvalid",
  "cityInvalid",
  "cityProvinceMismatch",
  "preferencesInvalid",
] as const;

const knownCodes: ReadonlySet<string> = new Set(VALIDATION_CODES);

export function safeValidationCode(code: string | null | undefined): string {
  return code && knownCodes.has(code) ? code : "invalid";
}
