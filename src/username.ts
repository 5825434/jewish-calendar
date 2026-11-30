const suffix = '@jewish-calendar.example.com';

export function usernameEmail(input: string) {
  const name = input.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(name) ? name + suffix : undefined;
}

export function accountName(email?: string) {
  return email?.endsWith(suffix) ? email.slice(0, -suffix.length) : email;
}
