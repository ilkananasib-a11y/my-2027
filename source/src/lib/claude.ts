/** Thin wrapper over the page host. Everything resolves to null when the app runs outside Claude. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export const use = async (name: string): Promise<any> => {
  const c = (window as any).claude;
  if (!c?.use) return null;
  try { return await c.use(name); } catch { return null; }
};
