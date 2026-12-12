// EXPO_PUBLIC_ ilə başlayan dəyişənlər build zamanı koda yazılır (eas.json -> build.<profil>.env)
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || "http://10.0.2.2:8000").replace(/\/+$/, "");

// Bazadakı seed data ilə eyni olmalıdır (database/01_qa_sandbox.sql)
export const DEMO_ACCOUNTS = [
  { username: "ali", password: "ali123" },
  { username: "leyla", password: "leyla123" },
  { username: "murad", password: "murad123" },
  { username: "nigar", password: "nigar123" },
  { username: "admin", password: "admin123" },
];
