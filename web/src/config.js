const env = import.meta.env;

export const API_BASE_URL = (env.VITE_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");
export const SWAGGER_URL = env.VITE_SWAGGER_URL || `${API_BASE_URL}/docs`;
export const APK_URL = env.VITE_APK_URL || "";

// Bələdçi səhifəsindəki "bir kliklə kopyala" DBeaver məlumatları.
// Supabase pooler-də xüsusi rolun istifadəçi adı  <rol>.<PROJECT_REF>  formatındadır.
export const DB = {
  host: env.VITE_DB_HOST || "aws-0-eu-central-1.pooler.supabase.com",
  port: env.VITE_DB_PORT || "5432",
  database: env.VITE_DB_NAME || "postgres",
  user: env.VITE_DB_USER || "qa_guest.YOUR_PROJECT_REF",
  password: env.VITE_DB_PASSWORD || "PublicQaPassword2026!",
  sslmode: env.VITE_DB_SSLMODE || "require",
};

// Bazadakı seed data ilə eyni olmalıdır (database/01_qa_sandbox.sql)
export const DEMO_ACCOUNTS = [
  { id: 1, username: "ali", password: "ali123", role: "user" },
  { id: 2, username: "leyla", password: "leyla123", role: "user" },
  { id: 3, username: "murad", password: "murad123", role: "user" },
  { id: 4, username: "nigar", password: "nigar123", role: "user" },
  { id: 5, username: "admin", password: "admin123", role: "admin" },
];
