export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Built-in blocklist of very common passwords (compared lowercase).
 * This only rejects passwords that are trivially guessable; the strength meter
 * below is advisory and never blocks a password that passes these rules.
 */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  "123456", "password", "12345678", "qwerty", "123456789", "12345", "1234", "111111",
  "1234567", "dragon", "123123", "baseball", "abc123", "football", "monkey", "letmein",
  "shadow", "master", "666666", "qwertyuiop", "123321", "mustang", "1234567890", "michael",
  "654321", "superman", "1qaz2wsx", "7777777", "fuckyou", "121212", "000000", "qazwsx",
  "123qwe", "killer", "trustno1", "jordan", "jennifer", "zxcvbnm", "asdfgh", "hunter",
  "buster", "soccer", "harley", "batman", "andrew", "tigger", "sunshine", "iloveyou",
  "fuckme", "2000", "charlie", "robert", "thomas", "hockey", "ranger", "daniel",
  "starwars", "klaster", "112233", "george", "asshole", "computer", "michelle", "jessica",
  "pepper", "1111", "zxcvbn", "555555", "11111111", "131313", "freedom", "777777",
  "pass", "fuck", "maggie", "159753", "aaaaaa", "ginger", "princess", "joshua",
  "cheese", "amanda", "summer", "love", "ashley", "696969", "nicole", "chelsea",
  "biteme", "matthew", "access", "yankees", "987654321", "dallas", "austin", "thunder",
  "taylor", "matrix", "mom", "monitor", "montana", "moon", "moscow", "welcome",
  "password1", "password123", "admin", "admin123", "root", "qwerty123", "1q2w3e4r",
  "1qaz2wsx3edc", "iloveyou1", "sunshine1", "princess1", "football1", "monkey1", "abc12345",
  "aa123456", "qwer1234", "123456a", "123456789a", "1234qwer", "12345a", "12345678a",
  "changeme", "default", "guest", "login", "passw0rd", "p@ssw0rd", "secret", "test",
  "test123", "demo", "demo123", "chess", "chess123", "demo1234", "demopass", "iran1234",
  "ali12345", "reza1234", "mohammad", "mahdi123", "ahmad123", "asdf1234", "zxcv1234",
  "1234abcd", "abcd1234", "password12", "password!", "qwerty1", "qwerty12", "letmein1",
]);

export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(password.toLowerCase());
}

export type PasswordStrength = 0 | 1 | 2 | 3 | 4;

/**
 * Advisory 0–4 strength score. 0 means empty; 1 is weak. It never rejects input.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length === 0) return 0;
  if (password.length < PASSWORD_MIN_LENGTH || isCommonPassword(password)) return 1;

  let points = 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;

  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length;
  if (classes >= 3) points += 1;
  if (classes >= 4 && password.length >= 10) points += 1;
  if (/^(.)\1+$/.test(password)) points = 1;

  return Math.min(4, points) as PasswordStrength;
}
