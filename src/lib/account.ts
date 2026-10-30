import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AccountType = "targetolog" | "crm";
export const ACCOUNT_TYPES = [
  { value: "targetolog", label: "Targetolog", hint: "Meta reklama, byudjet va kampaniyalar" },
  { value: "crm", label: "CRM", hint: "Savdo, bitimlar, vazifalar va lidlar" },
] as const;

export const homeFor = (t: string | null | undefined) => (t === "crm" ? "/savdo" : "/dashboard");

export async function fetchHome() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return "/dashboard";
  const { data } = await supabase.from("profiles").select("account_type").eq("id", u.user.id).maybeSingle();
  return homeFor(data?.account_type);
}

const KEY = "targetly.activeClient";
/** Active company (client) filter shared across CRM pages; "" = all companies. */
export function useActiveClient() {
  const [id, setId] = useState("");
  useEffect(() => {
    setId(localStorage.getItem(KEY) ?? "");
    const h = () => setId(localStorage.getItem(KEY) ?? "");
    window.addEventListener("targetly-client", h);
    return () => window.removeEventListener("targetly-client", h);
  }, []);
  const set = (v: string) => { localStorage.setItem(KEY, v); window.dispatchEvent(new Event("targetly-client")); };
  return [id, set] as const;
}
