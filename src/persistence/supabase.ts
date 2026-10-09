import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { isProjectFile } from "../cad/project";
import type { ProjectFile } from "../cad/types";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;
export const cloudConfigured = supabase !== null;

export type CloudPush =
  | { status: "saved" }
  | { status: "skipped" }
  | { status: "error"; message: string };

export async function currentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!supabase) return "A nuvem não está configurada.";
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error?.message ?? null;
}

export async function signUp(email: string, password: string): Promise<string | null> {
  if (!supabase) return "A nuvem não está configurada.";
  const { error } = await supabase.auth.signUp({ email, password });
  return error?.message ?? null;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

export async function pushProject(project: ProjectFile): Promise<CloudPush> {
  if (!supabase) return { status: "skipped" };
  const user = await currentUser();
  if (!user) return { status: "skipped" };
  const { error } = await supabase.from("projects").upsert({
    id: project.id,
    user_id: user.id,
    name: project.name,
    document: project,
    updated_at: project.updatedAt,
  });
  if (error) return { status: "error", message: error.message };
  return { status: "saved" };
}

export async function pullProjects(): Promise<{ projects: ProjectFile[]; error?: string }> {
  if (!supabase) return { projects: [] };
  const user = await currentUser();
  if (!user) return { projects: [], error: "Entre na conta para ler os projetos da nuvem." };
  const { data, error } = await supabase.from("projects").select("document").order("updated_at", { ascending: false });
  if (error) return { projects: [], error: error.message };
  const projects = (data ?? []).map((row) => row.document).filter(isProjectFile);
  return { projects };
}
