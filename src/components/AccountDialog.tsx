import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { cloudConfigured, currentUser, signIn, signOut, signUp, supabase } from "../persistence/supabase";
import { useEditor } from "../store/editor";
import { Button } from "./ui/button";
import { Field } from "./Field";
import { Modal } from "./ui/dialog";

export function AccountDialog() {
  const open = useEditor((state) => state.accountOpen);
  const setOpen = useEditor((state) => state.setAccountOpen);
  const flash = useEditor((state) => state.flash);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !supabase) return;
    void currentUser().then(setUser);
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, [open]);

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Conta"
      description={cloudConfigured ? "Entre para gravar os projetos na nuvem." : "A nuvem ainda não está configurada neste ambiente."}
    >
      {cloudConfigured ? null : (
        <p className="text-sm leading-relaxed text-muted">
          Defina <span className="font-mono text-paper">VITE_SUPABASE_URL</span> e <span className="font-mono text-paper">VITE_SUPABASE_ANON_KEY</span> e execute o SQL em <span className="font-mono text-paper">supabase/schema.sql</span>. Até lá, Salvar grava no navegador.
        </p>
      )}
      {cloudConfigured && user ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-paper">{user.email}</p>
          <Button
            variant="line"
            onClick={() => {
              void signOut().then(() => {
                setUser(null);
                flash("Sessão encerrada.");
              });
            }}
          >
            Sair
          </Button>
        </div>
      ) : null}
      {cloudConfigured && !user ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <Field label="E-mail" value={email} onChange={setEmail} suffix="" />
          <Field label="Senha" value={password} onChange={setPassword} suffix="" type="password" />
          {error ? <p className="text-xs text-danger">{error}</p> : null}
          <div className="flex gap-2">
            <Button
              variant="gold"
              onClick={() => {
                void signIn(email, password).then((message) => {
                  setError(message ?? "");
                  if (!message) flash("Sessão iniciada.", "ok");
                });
              }}
            >
              Entrar
            </Button>
            <Button
              variant="line"
              onClick={() => {
                void signUp(email, password).then((message) => {
                  setError(message ?? "");
                  if (!message) flash("Conta criada. Confirme o e-mail se o projeto Supabase exigir.", "ok");
                });
              }}
            >
              Criar conta
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
