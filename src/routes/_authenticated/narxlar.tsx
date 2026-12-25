import { createFileRoute, redirect } from "@tanstack/react-router";

// Prices moved into the products page; old links keep working.
export const Route = createFileRoute("/_authenticated/narxlar")({ beforeLoad: () => { throw redirect({ to: "/tovarlar", replace: true }); } });
