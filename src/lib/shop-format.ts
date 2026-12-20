/** Public order number shown to customers and staff, e.g. 123 -> "ZN-00123". */
export const orderCode = (n: number | string) => `ZN-${String(n).padStart(5, "0")}`;
