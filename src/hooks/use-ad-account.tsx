import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMetaStatus, listAdAccounts } from "@/lib/meta.functions";

const KEY = "targetly.adAccount";

export function useMetaStatus() {
  const fn = useServerFn(getMetaStatus);
  return useQuery({ queryKey: ["meta-status"], queryFn: () => fn() });
}

export function useAdAccount() {
  const status = useMetaStatus();
  const fn = useServerFn(listAdAccounts);
  const accounts = useQuery({
    queryKey: ["ad-accounts"],
    queryFn: () => fn(),
    enabled: !!status.data?.connected,
  });
  const [accountId, setAccountIdState] = useState<string | null>(null);
  useEffect(() => {
    setAccountIdState(localStorage.getItem(KEY));
  }, []);
  useEffect(() => {
    const list = accounts.data;
    if (list?.length && (!accountId || !list.some((a) => a.id === accountId))) setAccountId(list[0]!.id);
  }, [accounts.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const setAccountId = (id: string) => {
    localStorage.setItem(KEY, id);
    setAccountIdState(id);
  };
  const account = accounts.data?.find((a) => a.id === accountId) ?? null;
  return { status, accounts, accountId, account, setAccountId };
}
