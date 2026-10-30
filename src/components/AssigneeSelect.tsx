import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Pick a responsible person from the user's own team list; can add/remove members inline. */
export function AssigneeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const members = useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const { data, error } = await supabase.from("team_members").select("id,name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async () => {
      const n = name.trim();
      if (!n) throw new Error("Ismni kiriting");
      const { error } = await supabase.from("team_members").insert({ name: n });
      if (error) throw new Error(error.code === "23505" ? "Bu a'zo allaqachon bor" : error.message);
      return n;
    },
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["team"] }); onChange(n); setName(""); setAdding(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("team_members").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  const list = members.data ?? [];
  const current = list.find((m) => m.name === value);

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Select value={value || "none"} onValueChange={(v) => onChange(v === "none" ? "" : v)}>
          <SelectTrigger><SelectValue placeholder="Tanlang" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">—</SelectItem>
            {value && !current && <SelectItem value={value}>{value}</SelectItem>}
            {list.map((m) => <SelectItem key={m.id} value={m.name}>{m.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" size="icon" variant="outline" onClick={() => setAdding(!adding)} aria-label="Jamoa a'zosi qo'shish"><Plus /></Button>
        {current && <Button type="button" size="icon" variant="ghost" onClick={() => { del.mutate(current.id); onChange(""); }} aria-label="A'zoni o'chirish"><Trash2 /></Button>}
      </div>
      {adding && (
        <div className="flex gap-2">
          <Input placeholder="Jamoa a'zosi ismi" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          <Button type="button" variant="ink" disabled={add.isPending} onClick={() => add.mutate()}>Qo'shish</Button>
        </div>
      )}
    </div>
  );
}
