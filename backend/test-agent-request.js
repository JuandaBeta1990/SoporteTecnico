import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function run() {
  console.log("Signing in as agent...");
  const { data, error } = await supabase.auth.signInWithPassword({
    email: "agente@correo.com",
    password: "password123"
  });

  if (error) {
    console.error("Sign in failed:", error.message);
    return;
  }

  const token = data.session.access_token;
  console.log("Sign in successful. Token retrieved.");

  console.log("Sending GET request to /api/chats/sesiones...");
  try {
    const response = await fetch("http://localhost:5000/api/chats/sesiones", {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    console.log("Response status:", response.status);
    const body = await response.text();
    console.log("Response body:");
    try {
      console.log(JSON.stringify(JSON.parse(body), null, 2));
    } catch {
      console.log(body);
    }
  } catch (err) {
    console.error("Fetch failed:", err.message);
  }
}

run();
