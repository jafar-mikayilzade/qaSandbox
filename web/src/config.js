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

// Bazadakı demo kartlar (database/01_qa_sandbox.sql). CVV bazada hash-dir, bələdçidə göstərilir.
export const DEMO_CARDS = [
  { id: 1, owner: "ali", number: "4242 4242 4242 4242", expiry: "12/30", cvv: "123", balance: "2500.00", status: "ACTIVE", note: "" },
  { id: 2, owner: "ali", number: "5555 5555 5555 4444", expiry: "11/29", cvv: "456", balance: "1000.00", status: "ACTIVE", note: "" },
  { id: 3, owner: "leyla", number: "4111 1111 1111 1111", expiry: "10/30", cvv: "321", balance: "1500.00", status: "ACTIVE", note: "" },
  { id: 4, owner: "leyla", number: "4012 8888 8888 1881", expiry: "01/24", cvv: "111", balance: "300.00", status: "ACTIVE", note: "müddəti bitib" },
  { id: 5, owner: "murad", number: "5105 1051 0510 5100", expiry: "09/29", cvv: "789", balance: "800.00", status: "ACTIVE", note: "" },
  { id: 6, owner: "nigar", number: "4000 0566 5566 5556", expiry: "08/30", cvv: "654", balance: "600.00", status: "BLOCKED", note: "bloklanıb" },
  { id: 7, owner: "admin", number: "5200 8282 8282 8210", expiry: "07/31", cvv: "987", balance: "5000.00", status: "ACTIVE", note: "" },
];
