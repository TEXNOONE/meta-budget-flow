import { useRouter } from "@tanstack/react-router";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

export function FinancialLoadError() {
  const router = useRouter();
  const boundary = useQueryErrorResetBoundary();
  return <div role="alert" className="p-6"><p>Hisobot yuklanmadi.</p><Button className="mt-3" onClick={() => {
    boundary.reset();
    void router.invalidate();
  }}>Qayta urinish</Button></div>;
}