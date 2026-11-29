import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeAuthChanges } from "@/lib/auth-events";

function setup() {
  vi.useFakeTimers();
  let callback: ((event: AuthChangeEvent, session: Session | null) => void) | undefined;
  const unsubscribe = vi.fn();
  const handlers = { identityChanged: vi.fn(), userUpdated: vi.fn() };
  const stop = subscribeAuthChanges({
    onAuthStateChange: (cb) => {
      callback = cb;
      return { data: { subscription: { unsubscribe } } };
    },
  }, handlers);
  const emit = (event: AuthChangeEvent, id: string | null) => {
    const session = id === null ? null : { user: { id } } as Session;
    callback?.(event, session);
  };
  return { handlers, emit, stop, unsubscribe };
}

afterEach(() => vi.useRealTimers());

describe("Auth navigation updates", () => {
  it("does not refetch for repeated sign-in of the same user or token refresh", () => {
    const { emit, handlers } = setup();
    emit("INITIAL_SESSION", "owner");
    for (let i = 0; i < 10; i++) emit("SIGNED_IN", "owner");
    emit("TOKEN_REFRESHED", "owner");
    vi.runAllTimers();
    expect(handlers.identityChanged).not.toHaveBeenCalled();
    expect(handlers.userUpdated).not.toHaveBeenCalled();
  });

  it("defers a real identity change until after the auth callback", () => {
    const { emit, handlers } = setup();
    emit("INITIAL_SESSION", null);
    emit("SIGNED_IN", "owner");
    expect(handlers.identityChanged).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(handlers.identityChanged).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("still clears protected data on sign-out", () => {
    const { emit, handlers } = setup();
    emit("INITIAL_SESSION", "owner");
    emit("SIGNED_OUT", null);
    vi.runAllTimers();
    expect(handlers.identityChanged).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("refreshes user changes outside the callback and cancels pending work on cleanup", () => {
    const { emit, handlers, stop, unsubscribe } = setup();
    emit("USER_UPDATED", "owner");
    expect(handlers.userUpdated).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(handlers.userUpdated).toHaveBeenCalledTimes(1);
    emit("USER_UPDATED", "owner");
    stop();
    vi.runAllTimers();
    expect(handlers.userUpdated).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});