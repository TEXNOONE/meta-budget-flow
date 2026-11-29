import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

type AuthSource = {
  onAuthStateChange: (callback: (event: AuthChangeEvent, session: Session | null) => void) => {
    data: { subscription: { unsubscribe: () => void } };
  };
};

// Auth callbacks may run while the session lock is held. Never start queries
// inside them, and do not reload the app when the same user regains tab focus.
export function subscribeAuthChanges(auth: AuthSource, handlers: {
  identityChanged: (signedOut: boolean) => void;
  userUpdated: () => void;
}) {
  let userId: string | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const defer = (action: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      action();
    }, 0);
    timers.add(timer);
  };
  const { data } = auth.onAuthStateChange((event, session) => {
    const nextId = session?.user.id ?? null;
    if (event === "INITIAL_SESSION") {
      userId = nextId;
      return;
    }
    if (event === "USER_UPDATED") {
      defer(handlers.userUpdated);
      return;
    }
    if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
    if (nextId === userId) return;
    userId = nextId;
    defer(() => handlers.identityChanged(event === "SIGNED_OUT"));
  });
  return () => {
    data.subscription.unsubscribe();
    timers.forEach(clearTimeout);
    timers.clear();
  };
}