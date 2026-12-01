import { requireOrg } from "@/lib/session";
import { ImportForms } from "./forms";

export default async function ImportarPage() {
  await requireOrg();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Importar</h1>
      <ImportForms />
    </div>
  );
}
